import { z } from 'zod';
import { signedInFn, ZiteError } from 'zitejs/start';
import { zite } from 'zitejs/db';
import { canWrite } from './roles';
import { audit, first, ids, notify, requireRead, requireWrite, type Actor } from './actor.server';

function checkClass(a: Actor, classId: string) {
  if ((a.role === 'Teacher' || a.role === 'Homeroom Teacher') && !a.classIds.includes(classId)) throw new ZiteError('FORBIDDEN', 'Not your class');
}

const STATUSES = ['Present', 'Absent', 'Late', 'Excused'] as const;

export const getRoll = signedInFn({ method: 'GET', description: 'Class roll with saved attendance for a date' })
  .validator(z.object({ classId: z.string(), date: z.string() }))
  .handler(async ({ data, context }) => {
    const a = await requireRead(context.user, 'attendance');
    checkClass(a, data.classId);
    const [students, saved, recent] = await Promise.all([
      zite.sql({
        query: `SELECT s.id, s."fullName", s."studentNumber" FROM "Students" s JOIN "ClassesStudents" cs ON cs."studentsId" = s.id
                WHERE cs."classesId"::text = $1 AND COALESCE(s."status", 'Active') = 'Active' ORDER BY s."fullName"`,
        params: [data.classId],
      }),
      zite.sql({
        query: `SELECT l."studentsId"::text AS sid, a."status", a."note" FROM "AttendanceRecords" a
                JOIN "AttendanceRecordsStudents" l ON l."attendanceRecordsId" = a.id
                JOIN "AttendanceRecordsClasses" c ON c."attendanceRecordsId" = a.id
                WHERE c."classesId"::text = $1 AND a."date"::date = $2::date`,
        params: [data.classId, data.date],
      }),
      zite.sql({
        query: `SELECT l."studentsId"::text AS sid, COUNT(*) AS n FROM "AttendanceRecords" a
                JOIN "AttendanceRecordsStudents" l ON l."attendanceRecordsId" = a.id
                JOIN "AttendanceRecordsClasses" c ON c."attendanceRecordsId" = a.id
                WHERE c."classesId"::text = $1 AND a."status" = 'Absent'
                  AND a."date"::date > $2::date - 7 AND a."date"::date <= $2::date
                GROUP BY 1`,
        params: [data.classId, data.date],
      }),
    ]);
    const savedMap = new Map(saved.rows.map(r => [String(r.sid), { status: String(r.status), note: String(r.note ?? '') }]));
    const recentMap = new Map(recent.rows.map(r => [String(r.sid), Number(r.n)]));
    return {
      alreadySaved: saved.rows.length > 0,
      canEdit: canWrite(a.role, 'attendance'),
      students: students.rows.map(r => ({
        id: String(r.id), fullName: String(r.fullName ?? ''), studentNumber: String(r.studentNumber ?? ''),
        status: savedMap.get(String(r.id))?.status ?? 'Present', note: savedMap.get(String(r.id))?.note ?? '',
        recentAbsences: recentMap.get(String(r.id)) ?? 0,
      })),
    };
  });

export const saveRoll = signedInFn({ method: 'POST', description: 'Save a class attendance for a date (one record per student per date)' })
  .validator(z.object({
    classId: z.string(), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    entries: z.array(z.object({ studentId: z.string(), status: z.enum(STATUSES), note: z.string() })).min(1),
  }))
  .handler(async ({ data, context }) => {
    const a = await requireWrite(context.user, 'attendance');
    checkClass(a, data.classId);
    const cls = await zite.classes.findOne({ id: data.classId });
    if (!cls) throw new ZiteError('NOT_FOUND', 'Class not found');
    const inClass = new Set(ids(cls.students));
    const entries = data.entries.filter(e => inClass.has(e.studentId));
    for (let i = 0; i < entries.length; i += 100) {
      await zite.attendanceRecords.bulkCreate({
        matchOn: ['attendanceKey'],
        records: entries.slice(i, i + 100).map(e => ({
          attendanceKey: `${e.studentId}|${data.date}`, student: e.studentId, class: data.classId, date: data.date,
          status: e.status, note: e.note, recordedBy: a.userId,
        })),
      });
    }
    await audit(a, 'Attendance', 'Saved attendance', data.classId, `${cls.name} ${data.date}: ${entries.length} students`);

    // Repeated absence: 3+ absences within 7 days that include this date
    const absentIds = entries.filter(e => e.status === 'Absent').map(e => e.studentId);
    if (absentIds.length) {
      const { rows } = await zite.sql({
        query: `SELECT l."studentsId"::text AS sid, MAX(s."fullName") AS name, COUNT(*) AS n FROM "AttendanceRecords" a
                JOIN "AttendanceRecordsStudents" l ON l."attendanceRecordsId" = a.id
                JOIN "Students" s ON s.id = l."studentsId"
                WHERE l."studentsId"::text = ANY($1::text[]) AND a."status" = 'Absent'
                  AND a."date"::date > $2::date - 7 AND a."date"::date <= $2::date
                GROUP BY 1 HAVING COUNT(*) >= 3`,
        params: [absentIds, data.date],
      });
      if (rows.length) {
        const teacherAccounts = (await Promise.all(ids(cls.teachers).map(id => zite.staffMembers.findOne({ id }))))
          .flatMap(t => ids(t?.account));
        for (const r of rows) {
          const st = await zite.students.findOne({ id: String(r.sid) });
          const g = first(st?.guardian) ? await zite.guardians.findOne({ id: first(st?.guardian)! }) : null;
          await notify({
            title: `Repeated absence: ${r.name}`,
            message: `${r.name} has been absent ${r.n} times in the last 7 days (${cls.name}).`,
            category: 'Repeated Absence', roles: ['Registrar', 'School Director'],
            recipients: [...teacherAccounts, ...ids(g?.account)], link: `/students/${r.sid}`,
          });
        }
      }
    }
    return { saved: entries.length };
  });

export const attendanceHistory = signedInFn({ method: 'GET', description: 'Per-student attendance counts for a class and month' })
  .validator(z.object({ classId: z.string(), month: z.string().regex(/^\d{4}-\d{2}$/) }))
  .handler(async ({ data, context }) => {
    const a = await requireRead(context.user, 'attendance');
    checkClass(a, data.classId);
    const [perStudent, perDay] = await Promise.all([
      zite.sql({
        query: `SELECT s.id, MAX(s."fullName") AS name,
                  COUNT(*) FILTER (WHERE a."status" = 'Present') AS present, COUNT(*) FILTER (WHERE a."status" = 'Absent') AS absent,
                  COUNT(*) FILTER (WHERE a."status" = 'Late') AS late, COUNT(*) FILTER (WHERE a."status" = 'Excused') AS excused
                FROM "AttendanceRecords" a
                JOIN "AttendanceRecordsStudents" l ON l."attendanceRecordsId" = a.id
                JOIN "Students" s ON s.id = l."studentsId"
                JOIN "AttendanceRecordsClasses" c ON c."attendanceRecordsId" = a.id
                WHERE c."classesId"::text = $1 AND to_char(a."date", 'YYYY-MM') = $2
                GROUP BY s.id ORDER BY 2`,
        params: [data.classId, data.month],
      }),
      zite.sql({
        query: `SELECT to_char(a."date", 'YYYY-MM-DD') AS d,
                  ROUND(100.0 * COUNT(*) FILTER (WHERE a."status" IN ('Present','Late')) / NULLIF(COUNT(*),0), 1) AS rate
                FROM "AttendanceRecords" a JOIN "AttendanceRecordsClasses" c ON c."attendanceRecordsId" = a.id
                WHERE c."classesId"::text = $1 AND to_char(a."date", 'YYYY-MM') = $2 GROUP BY 1 ORDER BY 1`,
        params: [data.classId, data.month],
      }),
    ]);
    return {
      students: perStudent.rows.map(r => {
        const p = Number(r.present), ab = Number(r.absent), l = Number(r.late), e = Number(r.excused);
        const total = p + ab + l + e;
        return { id: String(r.id), name: String(r.name), present: p, absent: ab, late: l, excused: e, rate: total ? Math.round(((p + l) / total) * 1000) / 10 : 0 };
      }),
      trend: perDay.rows.map(r => ({ date: String(r.d), rate: Number(r.rate ?? 0) })),
    };
  });
