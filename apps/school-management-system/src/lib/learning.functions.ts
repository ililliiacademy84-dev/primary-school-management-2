import { z } from 'zod';
import { signedInFn, ZiteError } from 'zitejs/start';
import { zite } from 'zitejs/db';
import { audit, first, getActor, ids, today } from './actor.server';
import { canRead, canWrite } from './roles';
import { assertClassWrite, isFamily, isTeacher, visibleClassIds } from './family.server';

const WINDOW = 15_000;
const photoOf = (p: unknown) => (Array.isArray(p) ? (p as { url?: string }[])[0]?.url ?? null : null);

async function classNames() {
  const { records } = await zite.classes.findAll({ limit: 500 });
  return new Map(records.map(c => [c.id, c.name ?? '']));
}

async function staffOrFamily(user: Parameters<typeof getActor>[0]) {
  const a = await getActor(user);
  if (!isFamily(a) && !canRead(a.role, 'classroom')) throw new ZiteError('FORBIDDEN', 'No access');
  return a;
}

// ---------- Tasks & projects ----------
export const listTasks = signedInFn({ method: 'GET', description: 'Tasks and projects for the classes the signed-in person may see' }).handler(async ({ context }) => {
  const a = await staffOrFamily(context.user);
  const visible = await visibleClassIds(a);
  const [tasks, subs, names, students] = await Promise.all([
    zite.assignments.findAll({ limit: 2000 }), zite.assignmentSubmissions.findAll({ limit: 2000 }), classNames(),
    isFamily(a) ? Promise.all(a.studentIds.map(id => zite.students.findOne({ id }))) : Promise.resolve([]),
  ]);
  const byTask = new Map<string, typeof subs.records>();
  for (const s of subs.records) { const k = first(s.assignment) ?? ''; byTask.set(k, [...(byTask.get(k) ?? []), s]); }
  const family = isFamily(a);
  return {
    canManage: canWrite(a.role, 'classroom'),
    children: students.filter(Boolean).map(s => ({ id: s!.id, name: s!.fullName ?? '' })),
    tasks: tasks.records
      .filter(t => (visible === null || visible.includes(first(t.class) ?? '')) && (!family || t.open !== false))
      .map(t => {
        const all = byTask.get(t.id) ?? [];
        return {
          id: t.id, title: t.title ?? '', description: t.description ?? '', kind: t.kind ?? 'Task', classId: first(t.class) ?? '',
          className: names.get(first(t.class) ?? '') ?? '', subject: t.subject ?? '', dueAt: t.dueAt ?? '', maxScore: t.maxScore ?? 100, open: t.open !== false,
          submitted: all.length,
          mine: family ? all.filter(s => a.studentIds.includes(first(s.student) ?? '')).map(s => ({
            id: s.id, studentId: first(s.student) ?? '', status: s.status ?? 'Submitted', score: s.score ?? null, feedback: s.feedback ?? '',
            answer: s.answer ?? '', link: s.link ?? '', files: (s.files ?? []).map(f => ({ url: f.url, name: f.filename ?? 'file' })),
          })) : [],
        };
      })
      .sort((x, y) => (y.dueAt || '').localeCompare(x.dueAt || '')),
  };
});

export const saveTask = signedInFn({ method: 'POST', description: 'Create or update a task or project' })
  .validator(z.object({
    id: z.string().optional(), title: z.string().min(2).max(200), description: z.string().max(5000), kind: z.enum(['Task', 'Project']),
    classId: z.string().min(1), subject: z.string().max(100), dueAt: z.string().optional(), maxScore: z.number().positive(), open: z.boolean(),
  }))
  .handler(async ({ data, context }) => {
    const a = await getActor(context.user);
    assertClassWrite(a, 'classroom', data.classId);
    if (data.id) {
      const cur = await zite.assignments.findOne({ id: data.id });
      if (!cur) throw new ZiteError('NOT_FOUND', 'Task not found');
      assertClassWrite(a, 'classroom', first(cur.class) ?? '');
    }
    const record = { title: data.title, description: data.description, kind: data.kind, class: data.classId, subject: data.subject, dueAt: data.dueAt || null, maxScore: data.maxScore, open: data.open };
    const r = data.id ? await zite.assignments.update({ id: data.id, record }) : await zite.assignments.create({ record: { ...record, createdBy: context.user.id } });
    await audit(a, 'Tasks', data.id ? 'Updated task' : 'Created task', r.id, data.title);
    return { id: r.id };
  });

export const deleteTask = signedInFn({ method: 'POST', description: 'Delete a task and its submissions' })
  .validator(z.object({ id: z.string() }))
  .handler(async ({ data, context }) => {
    const a = await getActor(context.user);
    const t = await zite.assignments.findOne({ id: data.id });
    if (!t) throw new ZiteError('NOT_FOUND', 'Task not found');
    assertClassWrite(a, 'classroom', first(t.class) ?? '');
    await Promise.all(ids(t.assignmentSubmissions).map(id => zite.assignmentSubmissions.delete({ id })));
    await zite.assignments.delete({ id: data.id });
  });

export const submitTask = signedInFn({ method: 'POST', description: 'A student (or their parent) hands in a task or project' })
  .validator(z.object({
    assignmentId: z.string(), studentId: z.string(), answer: z.string().max(10000), link: z.string().url().or(z.literal('')),
    files: z.array(z.object({ url: z.string().url(), filename: z.string() })).max(10),
  }))
  .handler(async ({ data, context }) => {
    const a = await getActor(context.user);
    if (!isFamily(a) || !a.studentIds.includes(data.studentId)) throw new ZiteError('FORBIDDEN', 'Only the student or their parent can submit');
    const [t, s] = await Promise.all([zite.assignments.findOne({ id: data.assignmentId }), zite.students.findOne({ id: data.studentId })]);
    if (!t || t.open === false) throw new ZiteError('BAD_REQUEST', 'This task is closed');
    if (!ids(s?.class).includes(first(t.class) ?? '')) throw new ZiteError('FORBIDDEN', 'Not your class');
    const reference = `${data.assignmentId}|${data.studentId}`;
    const existing = (await zite.assignmentSubmissions.findAll({ filters: { reference }, limit: 1 })).records[0];
    if (existing && existing.status === 'Graded') throw new ZiteError('CONFLICT', 'Already graded');
    await zite.assignmentSubmissions.bulkCreate({
      matchOn: ['reference'],
      records: [{ reference, assignment: data.assignmentId, student: data.studentId, answer: data.answer, link: data.link || null, files: data.files, status: 'Submitted', submittedAt: new Date().toISOString() }],
    });
  });

export const listSubmissions = signedInFn({ method: 'GET', description: 'Submissions for one task, with every student of the class' })
  .validator(z.object({ assignmentId: z.string() }))
  .handler(async ({ data, context }) => {
    const a = await getActor(context.user);
    const t = await zite.assignments.findOne({ id: data.assignmentId });
    if (!t) throw new ZiteError('NOT_FOUND', 'Task not found');
    const classId = first(t.class) ?? '';
    if (!canRead(a.role, 'classroom') || (isTeacher(a) && !a.classIds.includes(classId))) throw new ZiteError('FORBIDDEN', 'No access');
    const [studs, subs] = await Promise.all([
      zite.students.findAll({ filters: { class: classId }, limit: 500 }),
      Promise.all(ids(t.assignmentSubmissions).map(id => zite.assignmentSubmissions.findOne({ id }))),
    ]);
    const byStudent = new Map(subs.filter(Boolean).map(s => [first(s!.student) ?? '', s!]));
    return studs.records.filter(s => (s.status ?? 'Active') === 'Active').map(s => {
      const x = byStudent.get(s.id);
      return {
        id: s.id, name: s.fullName ?? '', number: s.studentNumber ?? '', subId: x?.id ?? null, status: x?.status ?? 'Missing', score: x?.score ?? null,
        feedback: x?.feedback ?? '', answer: x?.answer ?? '', link: x?.link ?? '', submittedAt: x?.submittedAt ?? '',
        files: (x?.files ?? []).map(f => ({ url: f.url, name: f.filename ?? 'file' })),
      };
    }).sort((p, q) => p.name.localeCompare(q.name));
  });

export const gradeSubmission = signedInFn({ method: 'POST', description: 'Grade, accept or return a student submission' })
  .validator(z.object({ id: z.string(), status: z.enum(['Accepted', 'Graded', 'Returned']), score: z.number().min(0).nullable(), feedback: z.string().max(2000) }))
  .handler(async ({ data, context }) => {
    const a = await getActor(context.user);
    const s = await zite.assignmentSubmissions.findOne({ id: data.id });
    if (!s) throw new ZiteError('NOT_FOUND', 'Submission not found');
    const t = await zite.assignments.findOne({ id: first(s.assignment) ?? '' });
    assertClassWrite(a, 'classroom', first(t?.class) ?? '');
    if (data.score != null && data.score > (t?.maxScore ?? 100)) throw new ZiteError('BAD_REQUEST', `Score can't exceed ${t?.maxScore ?? 100}`);
    await zite.assignmentSubmissions.update({ id: data.id, record: { status: data.status, score: data.score, feedback: data.feedback } });
    await audit(a, 'Tasks', `Submission ${data.status}`, data.id);
  });

// ---------- Groups ----------
export const listGroups = signedInFn({ method: 'GET', description: 'Student groups the signed-in person may see' }).handler(async ({ context }) => {
  const a = await staffOrFamily(context.user);
  const visible = await visibleClassIds(a);
  const [groups, students, staff, names] = await Promise.all([
    zite.studentGroups.findAll({ limit: 1000 }), zite.students.findAll({ limit: 2000 }), zite.staffMembers.findAll({ limit: 1000 }), classNames(),
  ]);
  const st = new Map(students.records.map(s => [s.id, s]));
  const family = isFamily(a);
  return {
    canManage: canWrite(a.role, 'classroom'),
    groups: groups.records
      .filter(g => family ? ids(g.members).some(m => a.studentIds.includes(m)) : visible === null || visible.includes(first(g.class) ?? ''))
      .map(g => ({
        id: g.id, name: g.name ?? '', topic: g.topic ?? '', classId: first(g.class) ?? '', className: names.get(first(g.class) ?? '') ?? '',
        mentorId: first(g.mentor), mentor: staff.records.find(s => s.id === first(g.mentor))?.fullName ?? '',
        members: ids(g.members).map(m => st.get(m)).filter(Boolean).map(s => ({ id: s!.id, name: s!.fullName ?? '', number: s!.studentNumber ?? '', photo: photoOf(s!.photo), mine: a.studentIds.includes(s!.id) })),
      })),
  };
});

export const saveGroup = signedInFn({ method: 'POST', description: 'Create or update a student group' })
  .validator(z.object({ id: z.string().optional(), name: z.string().min(1).max(120), topic: z.string().max(120), classId: z.string().min(1), memberIds: z.array(z.string()), mentorId: z.string().nullable() }))
  .handler(async ({ data, context }) => {
    const a = await getActor(context.user);
    assertClassWrite(a, 'classroom', data.classId);
    const record = { name: data.name, topic: data.topic, class: data.classId, members: data.memberIds, mentor: data.mentorId };
    if (data.id) await zite.studentGroups.update({ id: data.id, record }); else await zite.studentGroups.create({ record });
  });

export const deleteGroup = signedInFn({ method: 'POST', description: 'Delete a student group' })
  .validator(z.object({ id: z.string() }))
  .handler(async ({ data, context }) => {
    const a = await getActor(context.user);
    const g = await zite.studentGroups.findOne({ id: data.id });
    if (!g) throw new ZiteError('NOT_FOUND', 'Group not found');
    assertClassWrite(a, 'classroom', first(g.class) ?? '');
    await zite.studentGroups.delete({ id: data.id });
  });

export const classStudents = signedInFn({ method: 'GET', description: 'Active students of one class for pickers' })
  .validator(z.object({ classId: z.string() }))
  .handler(async ({ data, context }) => {
    const a = await getActor(context.user);
    if (!canRead(a.role, 'classroom') || (isTeacher(a) && !a.classIds.includes(data.classId))) throw new ZiteError('FORBIDDEN', 'No access');
    const { records } = await zite.students.findAll({ filters: { class: data.classId }, limit: 500 });
    return records.filter(s => (s.status ?? 'Active') === 'Active').map(s => ({ id: s.id, name: `${s.fullName ?? ''} (${s.studentNumber ?? ''})` })).sort((x, y) => x.name.localeCompare(y.name));
  });

// ---------- QR attendance ----------
const tokenFor = (code: string, w: number) => `${code}.${w.toString(36)}`;

export const openSession = signedInFn({ method: 'POST', description: 'Open a QR check-in session for a class' })
  .validator(z.object({ classId: z.string(), title: z.string().max(120), minutes: z.number().int().min(5).max(240), lateAfter: z.number().int().min(0).max(120) }))
  .handler(async ({ data, context }) => {
    const a = await getActor(context.user);
    assertClassWrite(a, 'attendance', data.classId);
    const now = Date.now();
    const code = crypto.randomUUID().replace(/-/g, '').slice(0, 16);
    const r = await zite.attendanceSessions.create({ record: {
      title: data.title || 'Class session', class: data.classId, code, opensAt: new Date(now).toISOString(),
      closesAt: new Date(now + data.minutes * 60_000).toISOString(), lateAfterMinutes: data.lateAfter, openedBy: context.user.id,
    } });
    return { id: r.id };
  });

export const sessionToken = signedInFn({ method: 'GET', description: 'Current rotating QR token for an open session' })
  .validator(z.object({ id: z.string() }))
  .handler(async ({ data, context }) => {
    const a = await getActor(context.user);
    const s = await zite.attendanceSessions.findOne({ id: data.id });
    if (!s) throw new ZiteError('NOT_FOUND', 'Session not found');
    assertClassWrite(a, 'attendance', first(s.class) ?? '');
    const { records } = await zite.attendanceRecords.findAll({ filters: { class: first(s.class) ?? '', date: today() }, limit: 500 });
    const w = Math.floor(Date.now() / WINDOW);
    return {
      token: tokenFor(s.code ?? '', w), refreshInMs: WINDOW - (Date.now() % WINDOW), closesAt: s.closesAt ?? '', open: Date.now() < Date.parse(s.closesAt ?? ''),
      checkedIn: records.filter(r => r.status === 'Present' || r.status === 'Late').length,
    };
  });

export const closeSession = signedInFn({ method: 'POST', description: 'Close a QR check-in session now' })
  .validator(z.object({ id: z.string() }))
  .handler(async ({ data, context }) => {
    const a = await getActor(context.user);
    const s = await zite.attendanceSessions.findOne({ id: data.id });
    if (!s) throw new ZiteError('NOT_FOUND', 'Session not found');
    assertClassWrite(a, 'attendance', first(s.class) ?? '');
    await zite.attendanceSessions.update({ id: data.id, record: { closesAt: new Date().toISOString() } });
  });

export const checkIn = signedInFn({ method: 'POST', description: 'Student checks in with a scanned QR token or attendance link' })
  .validator(z.object({ token: z.string().min(5).max(200) }))
  .handler(async ({ data, context }) => {
    const a = await getActor(context.user);
    if (a.role !== 'Student' || !a.studentIds[0]) throw new ZiteError('FORBIDDEN', 'Only students can check in');
    const raw = data.token.includes('code=') ? new URL(data.token, 'https://x').searchParams.get('code') ?? '' : data.token.trim();
    const [code, wStr] = raw.split('.');
    const w = parseInt(wStr ?? '', 36);
    const nowW = Math.floor(Date.now() / WINDOW);
    if (!code || !(w === nowW || w === nowW - 1)) throw new ZiteError('BAD_REQUEST', 'This code has expired — scan the current one');
    const s = (await zite.attendanceSessions.findAll({ filters: { code }, limit: 1 })).records[0];
    if (!s || Date.now() > Date.parse(s.closesAt ?? '')) throw new ZiteError('BAD_REQUEST', 'This session is closed');
    const classId = first(s.class) ?? '';
    const studentId = a.studentIds[0];
    const stu = await zite.students.findOne({ id: studentId });
    if (!ids(stu?.class).includes(classId)) throw new ZiteError('FORBIDDEN', 'This session is for another class');
    const late = Date.now() - Date.parse(s.opensAt ?? '') > (s.lateAfterMinutes ?? 15) * 60_000;
    const date = today();
    const key = `${studentId}|${date}`;
    const prev = (await zite.attendanceRecords.findAll({ filters: { attendanceKey: key }, limit: 1 })).records[0];
    if (prev?.status === 'Present' || prev?.status === 'Late') return { status: prev.status, already: true };
    const status = late ? 'Late' : 'Present';
    await zite.attendanceRecords.bulkCreate({ matchOn: ['attendanceKey'], records: [{ attendanceKey: key, student: studentId, class: classId, date, status, note: 'QR check-in' }] });
    return { status, already: false };
  });

export const myAttendance = signedInFn({ method: 'GET', description: "A student's or child's attendance for a month" })
  .validator(z.object({ month: z.string().regex(/^\d{4}-\d{2}$/), studentId: z.string().optional() }))
  .handler(async ({ data, context }) => {
    const a = await getActor(context.user);
    if (!isFamily(a) || !a.studentIds.length) throw new ZiteError('FORBIDDEN', 'For students and parents');
    const sid = data.studentId && a.studentIds.includes(data.studentId) ? data.studentId : a.studentIds[0];
    const { records } = await zite.attendanceRecords.findAll({ filters: { student: sid }, limit: 2000 });
    const all = records.map(r => ({ date: (r.date ?? '').slice(0, 10), status: r.status ?? '' }));
    const count = (s: string) => all.filter(r => r.status === s).length;
    const total = all.length;
    return {
      studentId: sid, isStudent: a.role === 'Student',
      days: all.filter(r => r.date.startsWith(data.month)),
      totals: { present: count('Present'), late: count('Late'), absent: count('Absent'), excused: count('Excused'), rate: total ? Math.round(((count('Present') + count('Late')) / total) * 100) : 0, total },
    };
  });

// ---------- Yearbook ----------
export const getYearbook = signedInFn({ method: 'GET', description: 'Yearbook: students with photo and quote, by class' })
  .validator(z.object({ classId: z.string().optional() }))
  .handler(async ({ data, context }) => {
    const a = await getActor(context.user);
    if (!isFamily(a) && !canRead(a.role, 'students') && !canRead(a.role, 'classroom')) throw new ZiteError('FORBIDDEN', 'No access');
    const visible = await visibleClassIds(a);
    const [{ records }, names] = await Promise.all([zite.students.findAll({ limit: 2000 }), classNames()]);
    return records
      .filter(s => (s.status ?? 'Active') === 'Active')
      .filter(s => { const c = first(s.class) ?? ''; return (visible === null || visible.includes(c)) && (!data.classId || c === data.classId); })
      .map(s => ({ id: s.id, name: s.fullName ?? '', className: names.get(first(s.class) ?? '') ?? '', photo: photoOf(s.photo), quote: s.yearbookQuote ?? '', mine: a.studentIds.includes(s.id) }))
      .sort((x, y) => x.className.localeCompare(y.className) || x.name.localeCompare(y.name));
  });

export const saveYearbookQuote = signedInFn({ method: 'POST', description: 'Student or parent sets the yearbook quote' })
  .validator(z.object({ studentId: z.string(), quote: z.string().max(280) }))
  .handler(async ({ data, context }) => {
    const a = await getActor(context.user);
    if (!isFamily(a) || !a.studentIds.includes(data.studentId)) throw new ZiteError('FORBIDDEN', 'Not allowed');
    await zite.students.update({ id: data.studentId, record: { yearbookQuote: data.quote } });
  });
