import { z } from 'zod';
import { signedInFn } from 'zitejs/start';
import { zite } from 'zitejs/db';
import { audit, requireRead, requireWrite } from './actor.server';

const d = (v: unknown) => (v ? String(v).slice(0, 10) : '');
const s = (v: unknown) => String(v ?? '');
const n = (v: unknown) => Number(v ?? 0);

export const getEmisData = signedInFn({ method: 'GET', description: 'EMIS dataset and validation for an academic year' })
  .validator(z.object({ yearId: z.string() }))
  .handler(async ({ data, context }) => {
    await requireRead(context.user, 'emis');
    const yearScope = `EXISTS (SELECT 1 FROM "AcademicYearsClasses" yc WHERE yc."classesId" = c.id AND yc."academicYearsId"::text = $1)`;
    const [settings, year, students, teachers, att] = await Promise.all([
      zite.schoolSettings.findAll({ limit: 1 }),
      zite.academicYears.findOne({ id: data.yearId }),
      zite.sql({
        query: `SELECT st."studentNumber", st."fullName", st."gender", st."dateOfBirth", st."enrollmentDate", c."name" AS cls, g."name" AS grade, lv."code" AS level, lv."fullName" AS "levelName"
                FROM "Students" st JOIN "ClassesStudents" cs ON cs."studentsId" = st.id JOIN "Classes" c ON c.id = cs."classesId"
                LEFT JOIN "ClassesGrades" cg ON cg."classesId" = c.id LEFT JOIN "Grades" g ON g.id = cg."gradesId"
                LEFT JOIN "EducationalLevelsGrades" lg ON lg."gradesId" = g.id LEFT JOIN "EducationalLevels" lv ON lv.id = lg."educationalLevelsId"
                WHERE COALESCE(st."status",'Active') = 'Active' AND ${yearScope} ORDER BY lv."sortOrder", g."sortOrder", c."name", st."fullName"`,
        params: [data.yearId],
      }),
      zite.sql({
        query: `SELECT "staffNumber", "fullName", "gender", "qualification", "specialization", "employmentDate", "status" FROM "StaffMembers"
                WHERE "role" IN ('Teacher','Homeroom Teacher') AND COALESCE("status",'Active') <> 'Inactive' ORDER BY "fullName"`,
      }),
      zite.sql({
        query: `SELECT to_char(a."date",'YYYY-MM') AS m, COUNT(*) AS total, COUNT(*) FILTER (WHERE a."status" IN ('Present','Late')) AS present
                FROM "AttendanceRecords" a JOIN "AttendanceRecordsClasses" ac ON ac."attendanceRecordsId" = a.id JOIN "Classes" c ON c.id = ac."classesId"
                WHERE ${yearScope} GROUP BY 1 ORDER BY 1`,
        params: [data.yearId],
      }),
    ]);
    const sch = settings.records[0];
    const roster = students.rows.map(r => ({
      studentId: s(r.studentNumber), name: s(r.fullName), gender: s(r.gender), dateOfBirth: d(r.dateOfBirth), enrolled: d(r.enrollmentDate),
      level: s(r.level), levelName: s(r.levelName), grade: s(r.grade), className: s(r.cls),
    }));
    const teacherRows = teachers.rows.map(r => ({
      teacherId: s(r.staffNumber), name: s(r.fullName), gender: s(r.gender), qualification: s(r.qualification), specialization: s(r.specialization), employed: d(r.employmentDate),
    }));
    const groupBy = (key: 'grade' | 'level') => {
      const m = new Map<string, { name: string; male: number; female: number }>();
      for (const r of roster) {
        const k = r[key] || '—';
        const cur = m.get(k) ?? { name: k, male: 0, female: 0 };
        if (r.gender === 'Male') cur.male++; else if (r.gender === 'Female') cur.female++;
        m.set(k, cur);
      }
      return [...m.values()].map(x => ({ ...x, total: x.male + x.female }));
    };
    const issues: string[] = [];
    const noDob = roster.filter(r => !r.dateOfBirth).length;
    const noGender = roster.filter(r => !r.gender).length;
    const noId = roster.filter(r => !r.studentId).length;
    const noQual = teacherRows.filter(t => !t.qualification).length;
    const noTGender = teacherRows.filter(t => !t.gender).length;
    if (noDob) issues.push(`${noDob} student(s) missing date of birth`);
    if (noGender) issues.push(`${noGender} student(s) missing gender`);
    if (noId) issues.push(`${noId} student(s) missing student ID`);
    if (noQual) issues.push(`${noQual} teacher(s) missing qualification`);
    if (noTGender) issues.push(`${noTGender} teacher(s) missing gender`);
    if (!sch?.emisSchoolCode) issues.push('School EMIS code is not set in Settings');
    const attendance = att.rows.map(r => ({ month: s(r.m), records: n(r.total), present: n(r.present), rate: n(r.total) ? Math.round((n(r.present) / n(r.total)) * 1000) / 10 : 0 }));
    return {
      school: { name: sch?.schoolName ?? '', code: sch?.emisSchoolCode ?? '', address: sch?.address ?? '', phone: sch?.phone ?? '', year: year?.name ?? '' },
      roster, teachers: teacherRows, byGrade: groupBy('grade'), byLevel: groupBy('level'), attendance, issues,
      errorCount: noDob + noGender + noId + noQual + noTGender + (sch?.emisSchoolCode ? 0 : 1),
      avgAttendance: attendance.length ? Math.round((attendance.reduce((x, a) => x + a.present, 0) / Math.max(1, attendance.reduce((x, a) => x + a.records, 0))) * 1000) / 10 : 0,
    };
  });

export const logEmisExport = signedInFn({ method: 'POST', description: 'Record an EMIS file export in the sync log' })
  .validator(z.object({
    yearId: z.string(), mode: z.enum(['Excel Export', 'CSV Export']), recordCount: z.number(), errorCount: z.number(),
    errors: z.string(), fileUrl: z.string().url().nullable(), fileName: z.string(),
  }))
  .handler(async ({ data, context }) => {
    const a = await requireWrite(context.user, 'emis');
    const r = await zite.emisSyncLogs.create({
      record: {
        batchName: data.fileName, academicYear: data.yearId, mode: data.mode,
        status: data.fileUrl ? (data.errorCount ? 'Success With Warnings' : 'Success') : 'Failed',
        recordCount: data.recordCount, errorCount: data.errorCount, errorDetails: data.errors,
        exportFile: data.fileUrl ? [{ url: data.fileUrl, filename: data.fileName }] : [],
      },
    });
    await audit(a, 'EMIS', 'Exported EMIS data', r.id, `${data.mode}: ${data.recordCount} records`);
  });

export const listEmisLogs = signedInFn({ method: 'GET', description: 'EMIS export history' }).handler(async ({ context }) => {
  await requireRead(context.user, 'emis');
  const { rows } = await zite.sql({
    query: `SELECT e.id, e."batchName", e."mode", e."status", e."recordCount", e."errorCount", e."errorDetails", e."exportFile", e.created_at AS at,
              MAX(y."name") AS year, MAX(u."name") AS who
            FROM "EmisSyncLogs" e LEFT JOIN "AcademicYearsEmisSyncLogs" l ON l."emisSyncLogsId" = e.id LEFT JOIN "AcademicYears" y ON y.id = l."academicYearsId"
            LEFT JOIN "ziteUsers" u ON u.id = e.created_by GROUP BY e.id ORDER BY e.created_at DESC LIMIT 200`,
  });
  return rows.map(r => ({
    id: s(r.id), name: s(r.batchName), mode: s(r.mode), status: s(r.status), records: n(r.recordCount), errors: n(r.errorCount),
    details: s(r.errorDetails), at: s(r.at), year: s(r.year), who: s(r.who),
    file: Array.isArray(r.exportFile) ? ((r.exportFile as { url?: string }[])[0]?.url ?? null) : null,
  }));
});
