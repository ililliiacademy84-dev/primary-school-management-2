import { z } from 'zod';
import { signedInFn, ZiteError } from 'zitejs/start';
import { zite } from 'zitejs/db';
import { audit, currentYear, first, ids, notify, requireRead, requireWrite, today, type Actor } from './actor.server';
import { HEALTH_ROLES } from './roles';

function scopeCheck(a: Actor, classId: string | null) {
  if ((a.role === 'Teacher' || a.role === 'Homeroom Teacher') && (!classId || !a.classIds.includes(classId))) {
    throw new ZiteError('NOT_FOUND', 'No such student');
  }
}

export const listStudents = signedInFn({ method: 'GET', description: 'Student register with class and guardian' }).handler(
  async ({ context }) => {
    const a = await requireRead(context.user, 'students');
    const { rows } = await zite.sql({
      query: `
        SELECT s.id, s."fullName", s."studentNumber", s."gender", s."status", s."dateOfBirth", s."enrollmentDate",
               s."hasAllergyAlert", s."photo",
               MAX(cs."classesId"::text) AS "classId",
               MAX(g."fullName") AS "guardianName", MAX(g."phone") AS "guardianPhone"
        FROM "Students" s
        LEFT JOIN "ClassesStudents" cs ON cs."studentsId" = s.id
        LEFT JOIN "GuardiansStudents" gs ON gs."studentsId" = s.id
        LEFT JOIN "Guardians" g ON g.id = gs."guardiansId"
        GROUP BY s.id
        ORDER BY s."fullName"
        LIMIT 2000`,
    });
    const list = rows.map(r => {
      const photo = Array.isArray(r.photo) ? (r.photo as { url?: string }[])[0]?.url ?? null : null;
      return {
        id: String(r.id), fullName: String(r.fullName ?? ''), studentNumber: String(r.studentNumber ?? ''),
        gender: String(r.gender ?? ''), status: String(r.status ?? 'Active'), dateOfBirth: r.dateOfBirth ? String(r.dateOfBirth).slice(0, 10) : '',
        enrollmentDate: r.enrollmentDate ? String(r.enrollmentDate).slice(0, 10) : '',
        classId: r.classId ? String(r.classId) : null, guardianName: String(r.guardianName ?? ''), guardianPhone: String(r.guardianPhone ?? ''),
        allergy: !!r.hasAllergyAlert, photo,
      };
    });
    return (a.role === 'Teacher' || a.role === 'Homeroom Teacher') ? list.filter(s => s.classId && a.classIds.includes(s.classId)) : list;
  },
);

export const getStudent = signedInFn({ method: 'GET', description: 'One student with history, attendance and fees' })
  .validator(z.object({ id: z.string() }))
  .handler(async ({ data, context }) => {
    const a = await requireRead(context.user, 'students');
    const s = await zite.students.findOne({ id: data.id });
    if (!s) return null;
    scopeCheck(a, first(s.class));
    const guardianId = first(s.guardian);
    const showHealth = !!a.role && HEALTH_ROLES.includes(a.role);
    const [guardian, enrollments, att, invoices, health] = await Promise.all([
      guardianId ? zite.guardians.findOne({ id: guardianId }) : null,
      zite.sql({
        query: `SELECT e.id, e."label", e."enrollmentType", e."effectiveDate", e."notes" FROM "Enrollments" e
                JOIN "EnrollmentsStudents" es ON es."enrollmentsId" = e.id WHERE es."studentsId"::text = $1
                ORDER BY e."effectiveDate" DESC NULLS LAST`,
        params: [data.id],
      }),
      zite.sql({
        query: `SELECT to_char(a."date", 'YYYY-MM') AS m, a."status" AS st, COUNT(*) AS n FROM "AttendanceRecords" a
                JOIN "AttendanceRecordsStudents" l ON l."attendanceRecordsId" = a.id WHERE l."studentsId"::text = $1
                GROUP BY 1, 2 ORDER BY 1`,
        params: [data.id],
      }),
      (a.role === 'Teacher' || a.role === 'Homeroom Teacher') ? { rows: [] } : zite.sql({
        query: `SELECT i.id, i."invoiceNumber", i."billingPeriod", i."amount", i."discount", i."amountPaid", i."status", i."dueDate"
                FROM "Invoices" i JOIN "InvoicesStudents" l ON l."invoicesId" = i.id WHERE l."studentsId"::text = $1
                ORDER BY i."issueDate" DESC NULLS LAST`,
        params: [data.id],
      }),
      showHealth ? zite.sql({
        query: `SELECT h.id, h."title", h."recordType", h."severity", h."recordDate", h."healthStatus" FROM "HealthRecords" h
                JOIN "HealthRecordsStudents" l ON l."healthRecordsId" = h.id WHERE l."studentsId"::text = $1 ORDER BY h."recordDate" DESC NULLS LAST`,
        params: [data.id],
      }) : { rows: [] },
    ]);
    if (showHealth) await audit(a, 'Health', 'Viewed student health summary', data.id);
    const months = new Map<string, Record<string, number>>();
    for (const r of att.rows) {
      const m = String(r.m);
      months.set(m, { ...(months.get(m) ?? {}), [String(r.st)]: Number(r.n) });
    }
    return {
      student: {
        id: s.id, fullName: s.fullName ?? '', studentNumber: s.studentNumber ?? '', gender: s.gender ?? '', dateOfBirth: s.dateOfBirth ?? '',
        photo: s.photo?.[0]?.url ?? null, address: s.address ?? '', emergencyContactName: s.emergencyContactName ?? '',
        emergencyContactPhone: s.emergencyContactPhone ?? '', classId: first(s.class), enrollmentDate: s.enrollmentDate ?? '',
        status: s.status ?? 'Active', allergy: !!s.hasAllergyAlert, email: s.email ?? '', busRoute: s.busRoute ?? '',
      },
      guardian: guardian ? {
        id: guardian.id, fullName: guardian.fullName ?? '', relationship: guardian.relationship ?? '', phone: guardian.phone ?? '',
        email: guardian.email ?? '', address: guardian.address ?? '', nationalId: guardian.nationalId ?? '', occupation: guardian.occupation ?? '',
      } : null,
      enrollments: enrollments.rows.map(r => ({ id: String(r.id), label: String(r.label ?? ''), type: String(r.enrollmentType ?? ''), date: r.effectiveDate ? String(r.effectiveDate).slice(0, 10) : '', notes: String(r.notes ?? '') })),
      attendance: [...months.entries()].map(([month, c]) => ({ month, ...c })),
      invoices: invoices.rows.map(r => ({ id: String(r.id), number: String(r.invoiceNumber ?? ''), period: String(r.billingPeriod ?? ''), amount: Number(r.amount ?? 0), discount: Number(r.discount ?? 0), paid: Number(r.amountPaid ?? 0), status: String(r.status ?? ''), dueDate: r.dueDate ? String(r.dueDate).slice(0, 10) : '' })),
      health: health.rows.map(r => ({ id: String(r.id), title: String(r.title ?? ''), type: String(r.recordType ?? ''), severity: String(r.severity ?? ''), date: r.recordDate ? String(r.recordDate).slice(0, 10) : '', status: String(r.healthStatus ?? '') })),
      canSeeHealth: showHealth,
    };
  });

async function checkCapacity(classId: string, excludingStudent?: string) {
  const c = await zite.classes.findOne({ id: classId });
  if (!c) throw new ZiteError('NOT_FOUND', 'Class not found');
  const count = ids(c.students).filter(id => id !== excludingStudent).length;
  if (c.capacity && count >= c.capacity) throw new ZiteError('CONFLICT', `${c.name} is full (${c.capacity} seats)`);
  return c;
}

async function nextStudentNumber() {
  const year = new Date().getFullYear();
  const { rows } = await zite.sql({
    query: `SELECT MAX(CAST(SUBSTRING("studentNumber" FROM 10) AS INT)) AS n FROM "Students" WHERE "studentNumber" LIKE $1`,
    params: [`STU-${year}-%`],
  });
  const n = Number(rows[0]?.n ?? 0) + 1;
  return `STU-${year}-${String(n).padStart(4, '0')}`;
}

const studentInput = z.object({
  id: z.string().optional(),
  fullName: z.string().min(2), gender: z.enum(['Male', 'Female']), dateOfBirth: z.string().min(1),
  address: z.string(), classId: z.string().min(1), enrollmentDate: z.string().min(1), email: z.string(), busRoute: z.string().optional(),
  emergencyContactName: z.string(), emergencyContactPhone: z.string(), photoUrl: z.string().nullable(),
  guardian: z.object({
    id: z.string().optional(), fullName: z.string().min(2), relationship: z.string(), phone: z.string().min(5),
    email: z.string(), address: z.string(), nationalId: z.string(), occupation: z.string(),
  }),
});

export const saveStudent = signedInFn({ method: 'POST', description: 'Register a new student or update one' })
  .validator(studentInput)
  .handler(async ({ data, context }) => {
    const a = await requireWrite(context.user, 'students');
    const g = data.guardian;
    const gRecord = {
      fullName: g.fullName, relationship: g.relationship || null, phone: g.phone, email: g.email.trim().toLowerCase() || null,
      address: g.address, nationalId: g.nationalId, occupation: g.occupation,
    };
    const guardian = g.id ? await zite.guardians.update({ id: g.id, record: gRecord }) : await zite.guardians.create({ record: gRecord });
    const existing = data.id ? await zite.students.findOne({ id: data.id }) : null;
    if (data.id && !existing) throw new ZiteError('NOT_FOUND', 'No such student');
    if (!existing || first(existing.class) !== data.classId) await checkCapacity(data.classId, data.id);
    const record = {
      fullName: data.fullName, gender: data.gender, dateOfBirth: data.dateOfBirth, address: data.address,
      class: data.classId, enrollmentDate: data.enrollmentDate, email: data.email.trim().toLowerCase() || null,
      ...(data.busRoute !== undefined ? { busRoute: data.busRoute || null } : {}),
      emergencyContactName: data.emergencyContactName, emergencyContactPhone: data.emergencyContactPhone,
      guardian: guardian.id, ...(data.photoUrl !== null ? { photo: data.photoUrl ? [data.photoUrl] : [] } : {}),
    };
    if (existing) {
      await zite.students.update({ id: existing.id, record });
      await audit(a, 'Students', 'Updated student', existing.id, data.fullName);
      return { id: existing.id };
    }
    const studentNumber = await nextStudentNumber();
    const created = await zite.students.create({ record: { ...record, studentNumber, status: 'Active' } });
    const year = await currentYear();
    await zite.enrollments.create({
      record: { label: `${data.fullName} · New`, student: created.id, class: data.classId, academicYear: year?.id ?? null, enrollmentType: 'New', effectiveDate: data.enrollmentDate },
    });
    await audit(a, 'Students', 'Registered student', created.id, `${studentNumber} ${data.fullName}`);
    await notify({
      title: 'New student registered', message: `${data.fullName} (${studentNumber}) was registered.`,
      category: 'Registration', roles: ['Super Administrator', 'School Director', 'Registrar'], link: `/students/${created.id}`,
    });
    return { id: created.id };
  });

export const moveStudent = signedInFn({ method: 'POST', description: 'Promote, repeat, transfer or archive a student' })
  .validator(z.object({
    id: z.string(), action: z.enum(['promote', 'repeat', 'transferIn', 'transferOut', 'archive', 'restore', 'graduate', 'suspend', 'disable', 'withdraw', 'admit', 'reject']),
    classId: z.string().optional(), notes: z.string().default(''),
  }))
  .handler(async ({ data, context }) => {
    const a = await requireWrite(context.user, 'students');
    const s = await zite.students.findOne({ id: data.id });
    if (!s) throw new ZiteError('NOT_FOUND', 'No such student');
    await applyMove(s.id, s.fullName ?? '', data.action, data.classId, data.notes);
    await audit(a, 'Students', `Student ${data.action}`, s.id, data.notes);
  });

async function applyMove(id: string, name: string, action: string, classId: string | undefined, notes: string) {
  const typeMap: Record<string, string> = { promote: 'Promotion', repeat: 'Repeat', transferIn: 'Transfer In', transferOut: 'Transfer Out' };
  if (['promote', 'repeat', 'transferIn'].includes(action)) {
    if (!classId) throw new ZiteError('BAD_REQUEST', 'Choose a class');
    const c = await checkCapacity(classId, id);
    await zite.students.update({ id, record: { class: classId, status: 'Active' } });
    await zite.enrollments.create({
      record: { label: `${name} · ${typeMap[action]}`, student: id, class: classId, academicYear: first(c.academicYear), enrollmentType: typeMap[action], effectiveDate: today(), notes },
    });
  } else if (action === 'transferOut') {
    await zite.students.update({ id, record: { status: 'Transferred' } });
    await zite.enrollments.create({ record: { label: `${name} · Transfer Out`, student: id, enrollmentType: 'Transfer Out', effectiveDate: today(), notes } });
  } else {
    const map: Record<string, string> = { archive: 'Archived', graduate: 'Graduated', suspend: 'Suspended', disable: 'Disabled', withdraw: 'Withdrawn', admit: 'Admitted', reject: 'Rejected' };
    const status = map[action] ?? 'Active';
    await zite.students.update({ id, record: { status } });
  }
}

export const bulkPromote = signedInFn({ method: 'POST', description: 'Promote selected students of a class to another class' })
  .validator(z.object({ fromClassId: z.string(), toClassId: z.string(), studentIds: z.array(z.string()).min(1) }))
  .handler(async ({ data, context }) => {
    const a = await requireWrite(context.user, 'classes');
    const [from, to] = await Promise.all([zite.classes.findOne({ id: data.fromClassId }), zite.classes.findOne({ id: data.toClassId })]);
    if (!from || !to) throw new ZiteError('NOT_FOUND', 'Class not found');
    const inFrom = new Set(ids(from.students));
    const moving = data.studentIds.filter(id => inFrom.has(id));
    const room = (to.capacity || 9999) - ids(to.students).length;
    if (moving.length > room) throw new ZiteError('CONFLICT', `${to.name} only has ${room} free seats`);
    const records = (await Promise.all(moving.map(id => zite.students.findOne({ id })))).filter(s => !!s);
    for (const s of records) {
      await zite.students.update({ id: s.id, record: { class: to.id } });
    }
    for (let i = 0; i < records.length; i += 100) {
      await zite.enrollments.bulkCreate({
        records: records.slice(i, i + 100).map(s => ({
          label: `${s.fullName} · Promotion`, student: s.id, class: to.id, academicYear: first(to.academicYear), enrollmentType: 'Promotion', effectiveDate: today(),
        })),
      });
    }
    await audit(a, 'Classes', 'Bulk promotion', to.id, `${records.length} students from ${from.name} to ${to.name}`);
    return { moved: records.length };
  });
