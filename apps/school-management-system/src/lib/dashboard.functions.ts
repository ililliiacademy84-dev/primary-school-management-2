import { z } from 'zod';
import { signedInFn } from 'zitejs/start';
import { zite } from 'zitejs/db';
import { currentYear, first, requireRead, today } from './actor.server';
import { FINANCE_ROLES } from './roles';

const n = (v: unknown) => Number(v ?? 0);

export const dashboardFilters = z.object({
  yearId: z.string().optional(), levelId: z.string().optional(), gradeId: z.string().optional(), classId: z.string().optional(),
  from: z.string(), to: z.string(),
});

export const getDashboard = signedInFn({ method: 'GET', description: 'Dashboard KPIs and charts from live records' })
  .validator(dashboardFilters)
  .handler(async ({ data, context }) => {
    const a = await requireRead(context.user, 'dashboard');
    const [classesRes, gradesRes, levelsRes, year] = await Promise.all([
      zite.classes.findAll({ limit: 2000 }), zite.grades.findAll({ limit: 500 }), zite.educationalLevels.findAll({ limit: 100 }), currentYear(),
    ]);
    const gradeLevel = new Map(gradesRes.records.map(g => [g.id, first(g.educationalLevel)]));
    let classes = classesRes.records;
    if (data.yearId) classes = classes.filter(c => first(c.academicYear) === data.yearId);
    if (data.levelId) classes = classes.filter(c => gradeLevel.get(first(c.grade) ?? '') === data.levelId);
    if (data.gradeId) classes = classes.filter(c => first(c.grade) === data.gradeId);
    if (data.classId) classes = classes.filter(c => c.id === data.classId);
    if ((a.role === 'Teacher' || a.role === 'Homeroom Teacher')) classes = classes.filter(c => a.classIds.includes(c.id));
    const filtered = !!(data.yearId || data.levelId || data.gradeId || data.classId || (a.role === 'Teacher' || a.role === 'Homeroom Teacher'));
    const cls = filtered ? classes.map(c => c.id) : null;
    const day = data.to < today() ? data.to : today();

    const q = (query: string, params: unknown[] = []) => zite.sql({ query, params });
    const studentScope = `COALESCE(s."status",'Active') = 'Active' AND ($1::text[] IS NULL OR EXISTS (
      SELECT 1 FROM "ClassesStudents" cs WHERE cs."studentsId" = s.id AND cs."classesId"::text = ANY($1::text[])))`;
    const attScope = `($1::text[] IS NULL OR EXISTS (SELECT 1 FROM "AttendanceRecordsClasses" ac WHERE ac."attendanceRecordsId" = a.id AND ac."classesId"::text = ANY($1::text[])))`;

    const [students, byGrade, enrollTrend, teachers, attToday, attTrend, health, play] = await Promise.all([
      q(`SELECT COUNT(*) AS total, COUNT(*) FILTER (WHERE s."gender"='Male') AS male, COUNT(*) FILTER (WHERE s."gender"='Female') AS female
         FROM "Students" s WHERE ${studentScope}`, [cls]),
      q(`SELECT g."name" AS grade, MIN(g."sortOrder") AS ord, COUNT(*) FILTER (WHERE s."gender"='Male') AS male, COUNT(*) FILTER (WHERE s."gender"='Female') AS female
         FROM "Students" s JOIN "ClassesStudents" cs ON cs."studentsId" = s.id JOIN "ClassesGrades" cg ON cg."classesId" = cs."classesId"
         JOIN "Grades" g ON g.id = cg."gradesId" WHERE ${studentScope} GROUP BY g."name" ORDER BY ord`, [cls]),
      q(`SELECT to_char(s."enrollmentDate", 'YYYY-MM') AS m, COUNT(*) AS n FROM "Students" s
         WHERE ${studentScope} AND s."enrollmentDate" >= (now() - interval '12 months') GROUP BY 1 ORDER BY 1`, [cls]),
      q(`SELECT COUNT(*) FILTER (WHERE "role" IN ('Teacher','Homeroom Teacher')) AS teachers, COUNT(*) FILTER (WHERE "role" IN ('Teacher','Homeroom Teacher') AND "gender"='Male') AS male,
         COUNT(*) FILTER (WHERE "role" IN ('Teacher','Homeroom Teacher') AND "gender"='Female') AS female FROM "StaffMembers" WHERE COALESCE("status",'Active') <> 'Inactive'`),
      q(`SELECT COUNT(*) AS total, COUNT(*) FILTER (WHERE a."status" IN ('Present','Late')) AS present, COUNT(*) FILTER (WHERE a."status"='Absent') AS absent
         FROM "AttendanceRecords" a WHERE a."date"::date = $2::date AND ${attScope}`, [cls, day]),
      q(`SELECT to_char(a."date", 'YYYY-MM-DD') AS d, ROUND(100.0 * COUNT(*) FILTER (WHERE a."status" IN ('Present','Late')) / NULLIF(COUNT(*),0), 1) AS rate
         FROM "AttendanceRecords" a WHERE a."date"::date BETWEEN $2::date AND $3::date AND ${attScope} GROUP BY 1 ORDER BY 1`, [cls, data.from, data.to]),
      q(`SELECT COUNT(*) AS total, COUNT(*) FILTER (WHERE "healthStatus" <> 'Resolved') AS open,
           COUNT(*) FILTER (WHERE "recordType"='Incident') AS incidents, COUNT(*) FILTER (WHERE "recordType"='Allergy') AS allergies,
           COUNT(*) FILTER (WHERE "recordType"='Examination') AS exams, COUNT(*) FILTER (WHERE "recordType" IN ('Condition','Medical History')) AS conditions
         FROM "HealthRecords" WHERE "recordDate"::date BETWEEN $1::date AND $2::date`, [data.from, data.to]),
      q(`SELECT COUNT(*) AS total, COUNT(*) FILTER (WHERE "status"='Completed') AS completed,
           (SELECT COUNT(*) FROM "PlaygroundRecords" r WHERE r."participation"='Participated') AS participations,
           (SELECT COUNT(*) FROM "PlaygroundRecords" r WHERE r."hadIncident" = true) AS incidents
         FROM "PlaygroundSchedules" WHERE "activityDate"::date BETWEEN $1::date AND $2::date`, [data.from, data.to]),
    ]);

    let finance = null as null | Record<string, number | { month: string; income: number; expense: number }[]>;
    if (a.role && FINANCE_ROLES.includes(a.role)) {
      const [inv, inc, exp, monthly] = await Promise.all([
        q(`SELECT COUNT(*) FILTER (WHERE "status" IN ('Unpaid','Partial')) AS unpaid,
             COALESCE(SUM(COALESCE("amount",0) - COALESCE("discount",0) + COALESCE("lateFee",0) - COALESCE("amountPaid",0)) FILTER (WHERE "status" IN ('Unpaid','Partial')),0) AS dues,
             COALESCE(SUM(COALESCE("amount",0) - COALESCE("discount",0) + COALESCE("lateFee",0) - COALESCE("amountPaid",0)) FILTER (WHERE "status" IN ('Unpaid','Partial') AND "dueDate" < now()),0) AS overdue
           FROM "Invoices"`),
        q(`SELECT COALESCE(SUM("amount") FILTER (WHERE ("paidOn" AT TIME ZONE 'Africa/Nairobi')::date = $1::date),0) AS today,
             COALESCE(SUM("amount") FILTER (WHERE to_char("paidOn" AT TIME ZONE 'Africa/Nairobi','YYYY-MM') = substr($1,1,7)),0) AS month,
             COALESCE(SUM("amount") FILTER (WHERE to_char("paidOn" AT TIME ZONE 'Africa/Nairobi','YYYY') = substr($1,1,4)),0) AS year FROM "Payments"`, [today()]),
        q(`SELECT COALESCE(SUM("amount") FILTER (WHERE "expenseDate"::date = $1::date),0) AS today,
             COALESCE(SUM("amount") FILTER (WHERE to_char("expenseDate",'YYYY-MM') = substr($1,1,7)),0) AS month,
             COALESCE(SUM("amount") FILTER (WHERE to_char("expenseDate",'YYYY') = substr($1,1,4)),0) AS year FROM "Expenses"`, [today()]),
        q(`SELECT m, SUM(inc) AS income, SUM(exp) AS expense FROM (
             SELECT to_char("paidOn" AT TIME ZONE 'Africa/Nairobi','MM') AS m, "amount" AS inc, 0 AS exp FROM "Payments" WHERE to_char("paidOn",'YYYY') = substr($1,1,4)
             UNION ALL SELECT to_char("expenseDate",'MM'), 0, "amount" FROM "Expenses" WHERE to_char("expenseDate",'YYYY') = substr($1,1,4)
           ) t GROUP BY m ORDER BY m`, [today()]),
      ]);
      const i = inc.rows[0] ?? {}, e = exp.rows[0] ?? {};
      const mm = new Map(monthly.rows.map(r => [String(r.m), r]));
      finance = {
        unpaidInvoices: n(inv.rows[0]?.unpaid), dues: n(inv.rows[0]?.dues), overdue: n(inv.rows[0]?.overdue),
        incomeToday: n(i.today), incomeMonth: n(i.month), incomeYear: n(i.year),
        expenseToday: n(e.today), expenseMonth: n(e.month), expenseYear: n(e.year),
        profitToday: n(i.today) - n(e.today), profitMonth: n(i.month) - n(e.month), profitYear: n(i.year) - n(e.year),
        monthly: Array.from({ length: 12 }, (_, k) => {
          const key = String(k + 1).padStart(2, '0');
          const r = mm.get(key);
          return { month: key, income: n(r?.income), expense: n(r?.expense) };
        }),
      };
    }

    const st = students.rows[0] ?? {}, at = attToday.rows[0] ?? {};
    return {
      session: year?.name ?? '—',
      attendanceDate: day,
      students: { total: n(st.total), male: n(st.male), female: n(st.female) },
      teachers: { total: n(teachers.rows[0]?.teachers), male: n(teachers.rows[0]?.male), female: n(teachers.rows[0]?.female) },
      classrooms: classes.length,
      levels: levelsRes.records.length,
      attendance: { total: n(at.total), present: n(at.present), absent: n(at.absent), rate: n(at.total) ? Math.round((n(at.present) / n(at.total)) * 1000) / 10 : 0 },
      attendanceTrend: attTrend.rows.map(r => ({ date: String(r.d), rate: n(r.rate) })),
      byGrade: byGrade.rows.map(r => ({ grade: String(r.grade), male: n(r.male), female: n(r.female) })),
      enrollmentTrend: enrollTrend.rows.map(r => ({ month: String(r.m), count: n(r.n) })),
      health: { total: n(health.rows[0]?.total), open: n(health.rows[0]?.open), incidents: n(health.rows[0]?.incidents), allergies: n(health.rows[0]?.allergies), exams: n(health.rows[0]?.exams), conditions: n(health.rows[0]?.conditions) },
      playground: { total: n(play.rows[0]?.total), completed: n(play.rows[0]?.completed), participations: n(play.rows[0]?.participations), incidents: n(play.rows[0]?.incidents) },
      finance,
    };
  });
