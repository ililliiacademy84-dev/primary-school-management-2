import { z } from 'zod';
import { signedInFn, ZiteError } from 'zitejs/start';
import { zite } from 'zitejs/db';
import { getActor } from './actor.server';
import { canSeeReport, REPORT_TYPES } from './roles';
import { classScope } from './scope.server';

type Col = { key: string; label: string; numeric?: boolean };
export type ReportResult = {
  columns: Col[];
  rows: Record<string, string | number>[];
  chart: { xKey: string; series: { key: string; label: string }[] } | null;
  totals: Record<string, number> | null;
};

const d = (v: unknown) => (v ? String(v).slice(0, 10) : '');
const n = (v: unknown) => Number(v ?? 0);
const s = (v: unknown) => String(v ?? '');

const CLASS_STATS = `
  SELECT c.id, c."name" AS cls, c."capacity", MAX(g."name") AS grade, MAX(g."sortOrder") AS gord, MAX(lv."code") AS level, MAX(lv."sortOrder") AS lord,
    COUNT(DISTINCT st.id) FILTER (WHERE st."gender"='Male') AS boys, COUNT(DISTINCT st.id) FILTER (WHERE st."gender"='Female') AS girls
  FROM "Classes" c
  LEFT JOIN "ClassesGrades" cg ON cg."classesId" = c.id LEFT JOIN "Grades" g ON g.id = cg."gradesId"
  LEFT JOIN "EducationalLevelsGrades" lg ON lg."gradesId" = g.id LEFT JOIN "EducationalLevels" lv ON lv.id = lg."educationalLevelsId"
  LEFT JOIN "ClassesStudents" cs ON cs."classesId" = c.id
  LEFT JOIN "Students" st ON st.id = cs."studentsId" AND COALESCE(st."status",'Active') = 'Active'
  WHERE ($1::text[] IS NULL OR c.id::text = ANY($1::text[]))
  GROUP BY c.id`;

export const getReport = signedInFn({ method: 'GET', description: 'Build a report from live records' })
  .validator(z.object({
    type: z.enum(REPORT_TYPES), yearId: z.string().optional(), levelId: z.string().optional(), gradeId: z.string().optional(),
    classId: z.string().optional(), from: z.string(), to: z.string(),
  }))
  .handler(async ({ data, context }): Promise<ReportResult> => {
    const a = await getActor(context.user);
    if (!canSeeReport(a.role, data.type)) throw new ZiteError('FORBIDDEN', 'You cannot view this report');
    const cls = await classScope(data, a);
    const q = (query: string, params: unknown[]) => zite.sql({ query, params });

    switch (data.type) {
      case 'enrollment': {
        const { rows } = await q(`${CLASS_STATS} ORDER BY lord, gord, cls`, [cls]);
        const out = rows.map(r => ({ level: s(r.level), grade: s(r.grade), cls: s(r.cls), boys: n(r.boys), girls: n(r.girls), total: n(r.boys) + n(r.girls), capacity: n(r.capacity) }));
        return {
          columns: [{ key: 'level', label: 'Level' }, { key: 'grade', label: 'Grade' }, { key: 'cls', label: 'Class' }, { key: 'boys', label: 'Boys', numeric: true }, { key: 'girls', label: 'Girls', numeric: true }, { key: 'total', label: 'Total', numeric: true }, { key: 'capacity', label: 'Capacity', numeric: true }],
          rows: out, chart: { xKey: 'cls', series: [{ key: 'boys', label: 'Boys' }, { key: 'girls', label: 'Girls' }] },
          totals: { boys: sum(out, 'boys'), girls: sum(out, 'girls'), total: sum(out, 'total'), capacity: sum(out, 'capacity') },
        };
      }
      case 'gender':
      case 'grades': {
        const { rows } = await q(`${CLASS_STATS}`, [cls]);
        const key = data.type === 'gender' ? 'level' : 'grade';
        const m = new Map<string, { name: string; ord: number; classes: number; boys: number; girls: number }>();
        for (const r of rows) {
          const k = s(r[key]) || '—';
          const cur = m.get(k) ?? { name: k, ord: n(data.type === 'gender' ? r.lord : r.gord), classes: 0, boys: 0, girls: 0 };
          cur.classes++; cur.boys += n(r.boys); cur.girls += n(r.girls);
          m.set(k, cur);
        }
        const out = [...m.values()].sort((x, y) => x.ord - y.ord).map(x => ({
          name: x.name, classes: x.classes, boys: x.boys, girls: x.girls, total: x.boys + x.girls,
          girlsPct: x.boys + x.girls ? Math.round((x.girls / (x.boys + x.girls)) * 1000) / 10 : 0,
        }));
        return {
          columns: [{ key: 'name', label: data.type === 'gender' ? 'Level' : 'Grade' }, { key: 'classes', label: 'Classes', numeric: true }, { key: 'boys', label: 'Boys', numeric: true }, { key: 'girls', label: 'Girls', numeric: true }, { key: 'total', label: 'Total', numeric: true }, { key: 'girlsPct', label: 'Girls %', numeric: true }],
          rows: out, chart: { xKey: 'name', series: [{ key: 'boys', label: 'Boys' }, { key: 'girls', label: 'Girls' }] },
          totals: { classes: sum(out, 'classes'), boys: sum(out, 'boys'), girls: sum(out, 'girls'), total: sum(out, 'total') },
        };
      }
      case 'registration': {
        const { rows } = await q(`
          SELECT st."studentNumber", st."fullName", st."gender", st."dateOfBirth", st."enrollmentDate", st."status", MAX(c."name") AS cls, MAX(g."fullName") AS guardian, MAX(g."phone") AS phone
          FROM "Students" st LEFT JOIN "ClassesStudents" cs ON cs."studentsId" = st.id LEFT JOIN "Classes" c ON c.id = cs."classesId"
          LEFT JOIN "GuardiansStudents" gs ON gs."studentsId" = st.id LEFT JOIN "Guardians" g ON g.id = gs."guardiansId"
          WHERE st."enrollmentDate"::date BETWEEN $2::date AND $3::date AND ($1::text[] IS NULL OR cs."classesId"::text = ANY($1::text[]))
          GROUP BY st.id ORDER BY st."enrollmentDate" DESC`, [cls, data.from, data.to]);
        return {
          columns: [{ key: 'num', label: 'Student ID' }, { key: 'name', label: 'Name' }, { key: 'gender', label: 'Gender' }, { key: 'dob', label: 'Date of birth' }, { key: 'cls', label: 'Class' }, { key: 'guardian', label: 'Guardian' }, { key: 'phone', label: 'Phone' }, { key: 'enrolled', label: 'Enrolled' }, { key: 'status', label: 'Status' }],
          rows: rows.map(r => ({ num: s(r.studentNumber), name: s(r.fullName), gender: s(r.gender), dob: d(r.dateOfBirth), cls: s(r.cls), guardian: s(r.guardian), phone: s(r.phone), enrolled: d(r.enrollmentDate), status: s(r.status) })),
          chart: null, totals: null,
        };
      }
      case 'teachers': {
        const { rows } = await q(`
          SELECT sm."staffNumber", sm."fullName", sm."gender", sm."qualification", sm."specialization", sm."phone", sm."employmentDate", sm."status",
            COALESCE(string_agg(DISTINCT c."name", ', '), '') AS classes
          FROM "StaffMembers" sm LEFT JOIN "ClassesStaffMembers" l ON l."staffMembersId" = sm.id LEFT JOIN "Classes" c ON c.id = l."classesId"
          WHERE sm."role" IN ('Teacher','Homeroom Teacher') AND ($1::text[] IS NULL OR l."classesId"::text = ANY($1::text[]))
          GROUP BY sm.id ORDER BY sm."fullName"`, [cls]);
        return {
          columns: [{ key: 'num', label: 'Teacher ID' }, { key: 'name', label: 'Name' }, { key: 'gender', label: 'Gender' }, { key: 'qual', label: 'Qualification' }, { key: 'spec', label: 'Specialization' }, { key: 'classes', label: 'Classes' }, { key: 'phone', label: 'Phone' }, { key: 'since', label: 'Employed' }, { key: 'status', label: 'Status' }],
          rows: rows.map(r => ({ num: s(r.staffNumber), name: s(r.fullName), gender: s(r.gender), qual: s(r.qualification), spec: s(r.specialization), classes: s(r.classes), phone: s(r.phone), since: d(r.employmentDate), status: s(r.status) })),
          chart: null, totals: null,
        };
      }
      case 'attendance': {
        const { rows } = await q(`
          SELECT c."name" AS cls, COUNT(*) FILTER (WHERE a."status"='Present') AS present, COUNT(*) FILTER (WHERE a."status"='Absent') AS absent,
            COUNT(*) FILTER (WHERE a."status"='Late') AS late, COUNT(*) FILTER (WHERE a."status"='Excused') AS excused, COUNT(*) AS total
          FROM "AttendanceRecords" a JOIN "AttendanceRecordsClasses" ac ON ac."attendanceRecordsId" = a.id JOIN "Classes" c ON c.id = ac."classesId"
          WHERE a."date"::date BETWEEN $2::date AND $3::date AND ($1::text[] IS NULL OR c.id::text = ANY($1::text[]))
          GROUP BY c."name" ORDER BY c."name"`, [cls, data.from, data.to]);
        const out = rows.map(r => ({ cls: s(r.cls), present: n(r.present), absent: n(r.absent), late: n(r.late), excused: n(r.excused), rate: n(r.total) ? Math.round(((n(r.present) + n(r.late)) / n(r.total)) * 1000) / 10 : 0 }));
        return {
          columns: [{ key: 'cls', label: 'Class' }, { key: 'present', label: 'Present', numeric: true }, { key: 'absent', label: 'Absent', numeric: true }, { key: 'late', label: 'Late', numeric: true }, { key: 'excused', label: 'Excused', numeric: true }, { key: 'rate', label: 'Attendance %', numeric: true }],
          rows: out, chart: { xKey: 'cls', series: [{ key: 'rate', label: 'Attendance %' }] },
          totals: { present: sum(out, 'present'), absent: sum(out, 'absent'), late: sum(out, 'late'), excused: sum(out, 'excused') },
        };
      }
      case 'health': {
        const { rows } = await q(`
          SELECT h."recordDate", h."title", h."recordType", h."severity", h."healthStatus", h."actionTaken", MAX(st."fullName") AS student
          FROM "HealthRecords" h LEFT JOIN "HealthRecordsStudents" l ON l."healthRecordsId" = h.id LEFT JOIN "Students" st ON st.id = l."studentsId"
          LEFT JOIN "ClassesStudents" cs ON cs."studentsId" = st.id
          WHERE h."recordDate"::date BETWEEN $2::date AND $3::date AND ($1::text[] IS NULL OR cs."classesId"::text = ANY($1::text[]))
          GROUP BY h.id ORDER BY h."recordDate" DESC`, [cls, data.from, data.to]);
        return {
          columns: [{ key: 'date', label: 'Date' }, { key: 'student', label: 'Student' }, { key: 'type', label: 'Type' }, { key: 'title', label: 'Title' }, { key: 'severity', label: 'Severity' }, { key: 'status', label: 'Status' }, { key: 'action', label: 'Action taken' }],
          rows: rows.map(r => ({ date: d(r.recordDate), student: s(r.student), type: s(r.recordType), title: s(r.title), severity: s(r.severity), status: s(r.healthStatus), action: s(r.actionTaken) })),
          chart: null, totals: null,
        };
      }
      case 'playground': {
        const { rows } = await q(`
          SELECT p."activityDate", p."activityName", p."startTime", p."endTime", p."status", MAX(sm."fullName") AS sup,
            COALESCE(string_agg(DISTINCT c."name", ', '), '') AS classes,
            (SELECT COUNT(*) FROM "PlaygroundRecordsPlaygroundSchedules" x JOIN "PlaygroundRecords" r ON r.id = x."playgroundRecordsId" WHERE x."playgroundSchedulesId" = p.id AND r."participation"='Participated') AS part,
            (SELECT COUNT(*) FROM "PlaygroundRecordsPlaygroundSchedules" x JOIN "PlaygroundRecords" r ON r.id = x."playgroundRecordsId" WHERE x."playgroundSchedulesId" = p.id AND r."hadIncident" = true) AS inc
          FROM "PlaygroundSchedules" p LEFT JOIN "ClassesPlaygroundSchedules" pc ON pc."playgroundSchedulesId" = p.id LEFT JOIN "Classes" c ON c.id = pc."classesId"
          LEFT JOIN "PlaygroundSchedulesStaffMembers" ps ON ps."playgroundSchedulesId" = p.id LEFT JOIN "StaffMembers" sm ON sm.id = ps."staffMembersId"
          WHERE p."activityDate"::date BETWEEN $2::date AND $3::date AND ($1::text[] IS NULL OR pc."classesId"::text = ANY($1::text[]))
          GROUP BY p.id ORDER BY p."activityDate" DESC`, [cls, data.from, data.to]);
        return {
          columns: [{ key: 'date', label: 'Date' }, { key: 'name', label: 'Activity' }, { key: 'time', label: 'Time' }, { key: 'classes', label: 'Classes' }, { key: 'sup', label: 'Supervisor' }, { key: 'status', label: 'Status' }, { key: 'part', label: 'Participants', numeric: true }, { key: 'inc', label: 'Incidents', numeric: true }],
          rows: rows.map(r => ({ date: d(r.activityDate), name: s(r.activityName), time: `${s(r.startTime)}–${s(r.endTime)}`, classes: s(r.classes), sup: s(r.sup), status: s(r.status), part: n(r.part), inc: n(r.inc) })),
          chart: null, totals: null,
        };
      }
      case 'finance': {
        const { rows } = await q(`
          SELECT m, SUM(inc) AS income, SUM(exp) AS expense FROM (
            SELECT to_char("paidOn",'YYYY-MM') AS m, "amount" AS inc, 0 AS exp FROM "Payments" WHERE "paidOn"::date BETWEEN $1::date AND $2::date
            UNION ALL SELECT to_char("expenseDate",'YYYY-MM'), 0, "amount" FROM "Expenses" WHERE "expenseDate"::date BETWEEN $1::date AND $2::date
          ) t GROUP BY m ORDER BY m`, [data.from, data.to]);
        const out = rows.map(r => ({ month: s(r.m), income: n(r.income), expense: n(r.expense), profit: n(r.income) - n(r.expense) }));
        return {
          columns: [{ key: 'month', label: 'Month' }, { key: 'income', label: 'Income', numeric: true }, { key: 'expense', label: 'Expense', numeric: true }, { key: 'profit', label: 'Profit', numeric: true }],
          rows: out, chart: { xKey: 'month', series: [{ key: 'income', label: 'Income' }, { key: 'expense', label: 'Expense' }] },
          totals: { income: sum(out, 'income'), expense: sum(out, 'expense'), profit: sum(out, 'profit') },
        };
      }
      case 'academicYear': {
        const { rows } = await q(`
          SELECT y."name", y."startDate", y."endDate", y."isCurrent",
            (SELECT COUNT(*) FROM "AcademicYearsClasses" x WHERE x."academicYearsId" = y.id) AS classes,
            COUNT(e.id) FILTER (WHERE e."enrollmentType"='New') AS new, COUNT(e.id) FILTER (WHERE e."enrollmentType"='Promotion') AS promoted,
            COUNT(e.id) FILTER (WHERE e."enrollmentType" IN ('Transfer In')) AS tin, COUNT(e.id) FILTER (WHERE e."enrollmentType" IN ('Transfer Out')) AS tout
          FROM "AcademicYears" y LEFT JOIN "AcademicYearsEnrollments" ye ON ye."academicYearsId" = y.id LEFT JOIN "Enrollments" e ON e.id = ye."enrollmentsId"
          GROUP BY y.id ORDER BY y."startDate" DESC NULLS LAST`, []);
        return {
          columns: [{ key: 'name', label: 'Year' }, { key: 'period', label: 'Period' }, { key: 'classes', label: 'Classes', numeric: true }, { key: 'new', label: 'New', numeric: true }, { key: 'promoted', label: 'Promoted', numeric: true }, { key: 'tin', label: 'Transfer in', numeric: true }, { key: 'tout', label: 'Transfer out', numeric: true }],
          rows: rows.map(r => ({ name: `${s(r.name)}${r.isCurrent ? ' ★' : ''}`, period: `${d(r.startDate)} – ${d(r.endDate)}`, classes: n(r.classes), new: n(r.new), promoted: n(r.promoted), tin: n(r.tin), tout: n(r.tout) })),
          chart: { xKey: 'name', series: [{ key: 'new', label: 'New' }, { key: 'promoted', label: 'Promoted' }] }, totals: null,
        };
      }
      case 'emis': {
        const [{ rows: cs }, t, at] = await Promise.all([
          q(`${CLASS_STATS}`, [cls]),
          q(`SELECT COUNT(*) FILTER (WHERE "gender"='Male') AS m, COUNT(*) FILTER (WHERE "gender"='Female') AS f FROM "StaffMembers" WHERE "role" IN ('Teacher','Homeroom Teacher') AND COALESCE("status",'Active') <> 'Inactive'`, []),
          q(`SELECT ROUND(100.0 * COUNT(*) FILTER (WHERE "status" IN ('Present','Late')) / NULLIF(COUNT(*),0),1) AS rate FROM "AttendanceRecords" WHERE "date"::date BETWEEN $1::date AND $2::date`, [data.from, data.to]),
        ]);
        const boys = cs.reduce((x, r) => x + n(r.boys), 0), girls = cs.reduce((x, r) => x + n(r.girls), 0);
        const tm = n(t.rows[0]?.m), tf = n(t.rows[0]?.f);
        const out = [
          { indicator: 'Total enrollment', value: boys + girls }, { indicator: 'Boys enrolled', value: boys }, { indicator: 'Girls enrolled', value: girls },
          { indicator: 'Gender parity index (girls/boys)', value: boys ? Math.round((girls / boys) * 100) / 100 : 0 },
          { indicator: 'Classes', value: cs.length }, { indicator: 'Teachers (male)', value: tm }, { indicator: 'Teachers (female)', value: tf },
          { indicator: 'Pupil–teacher ratio', value: tm + tf ? Math.round(((boys + girls) / (tm + tf)) * 10) / 10 : 0 },
          { indicator: 'Average attendance %', value: n(at.rows[0]?.rate) },
        ];
        return { columns: [{ key: 'indicator', label: 'Indicator' }, { key: 'value', label: 'Value', numeric: true }], rows: out, chart: null, totals: null };
      }
    }
  });

function sum(rows: Record<string, string | number>[], k: string) {
  return rows.reduce((x, r) => x + Number(r[k] ?? 0), 0);
}
