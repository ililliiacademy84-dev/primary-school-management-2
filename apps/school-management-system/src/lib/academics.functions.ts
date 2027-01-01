import { z } from 'zod';
import { signedInFn, ZiteError } from 'zitejs/start';
import { zite } from 'zitejs/db';
import { audit, first, ids, notify, requireRead, requireWrite } from './actor.server';
import { assertClassWrite, isFamily, readerOrFamily, visibleClassIds } from './family.server';
import { gradeFor } from './grading';

const d = (v: unknown) => (v ? String(v).slice(0, 10) : '');
const time = z.string().regex(/^\d{2}:\d{2}$/);

// ---------- Subjects ----------
export const listSubjects = signedInFn({ method: 'GET', description: 'All subjects with the grades that take them' }).handler(async ({ context }) => {
  await readerOrFamily(context.user, 'academics');
  const { records } = await zite.subjects.findAll({ sort: [{ field: 'name', direction: 'asc' }], limit: 500 });
  return records.map(s => ({ id: s.id, name: s.name ?? '', code: s.code ?? '', gradeIds: ids(s.grades) }));
});

export const saveSubject = signedInFn({ method: 'POST', description: 'Create or update a subject' })
  .validator(z.object({ id: z.string().optional(), name: z.string().min(2), code: z.string(), gradeIds: z.array(z.string()) }))
  .handler(async ({ data, context }) => {
    const a = await requireWrite(context.user, 'academics');
    if (a.role === 'Teacher' || a.role === 'Homeroom Teacher') throw new ZiteError('FORBIDDEN', 'Only administrators manage subjects');
    const record = { name: data.name, code: data.code, grades: data.gradeIds };
    const r = data.id ? await zite.subjects.update({ id: data.id, record }) : await zite.subjects.create({ record });
    await audit(a, 'Academics', data.id ? 'Updated subject' : 'Created subject', r.id, data.name);
  });

export const deleteSubject = signedInFn({ method: 'POST', description: 'Delete a subject that has no marks' })
  .validator(z.object({ id: z.string() }))
  .handler(async ({ data, context }) => {
    const a = await requireWrite(context.user, 'academics');
    const s = await zite.subjects.findOne({ id: data.id });
    if (!s) throw new ZiteError('NOT_FOUND', 'Not found');
    if (ids(s.examMarks).length) throw new ZiteError('CONFLICT', 'This subject already has marks recorded');
    await Promise.all(ids(s.timetableEntries).map(id => zite.timetableEntries.delete({ id })));
    await zite.subjects.delete({ id: data.id });
    await audit(a, 'Academics', 'Deleted subject', data.id, s.name);
  });

// ---------- Class timetable ----------
export const listTimetable = signedInFn({ method: 'GET', description: 'Weekly timetable for a class' })
  .validator(z.object({ classId: z.string() }))
  .handler(async ({ data, context }) => {
    const a = await readerOrFamily(context.user, 'academics');
    const vis = await visibleClassIds(a);
    if (vis && isFamily(a) && !vis.includes(data.classId)) throw new ZiteError('FORBIDDEN', 'Not your class');
    const { records } = await zite.timetableEntries.findAll({ filters: { class: data.classId }, limit: 500 });
    return records.map(r => ({
      id: r.id, day: r.day ?? '', start: r.startTime ?? '', end: r.endTime ?? '', room: r.room ?? '',
      subjectId: first(r.subject) ?? '', teacherId: first(r.teacher) ?? '',
    })).sort((x, y) => x.start.localeCompare(y.start));
  });

export const saveTimetableEntry = signedInFn({ method: 'POST', description: 'Add or change a period in a class timetable' })
  .validator(z.object({
    id: z.string().optional(), classId: z.string(), subjectId: z.string().min(1), teacherId: z.string(),
    day: z.enum(['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']), start: time, end: time, room: z.string(),
  }))
  .handler(async ({ data, context }) => {
    const a = await requireWrite(context.user, 'academics');
    assertClassWrite(a, 'academics', data.classId);
    if (data.end <= data.start) throw new ZiteError('BAD_REQUEST', 'End time must be after start time');
    const [own, teacherClash] = await Promise.all([
      zite.timetableEntries.findAll({ filters: { class: data.classId, day: data.day }, limit: 100 }),
      data.teacherId ? zite.timetableEntries.findAll({ filters: { teacher: data.teacherId, day: data.day }, limit: 100 }) : Promise.resolve({ records: [] }),
    ]);
    const overlap = (r: { id: string; startTime?: string; endTime?: string }) => r.id !== data.id && (r.startTime ?? '') < data.end && (r.endTime ?? '') > data.start;
    if (own.records.some(overlap)) throw new ZiteError('CONFLICT', 'This class already has a period at that time');
    if (teacherClash.records.some(overlap)) throw new ZiteError('CONFLICT', 'That teacher is already teaching another class at that time');
    const record = {
      label: `${data.day} ${data.start}`, class: data.classId, subject: data.subjectId, teacher: data.teacherId || null,
      day: data.day, startTime: data.start, endTime: data.end, room: data.room,
    };
    if (data.id) await zite.timetableEntries.update({ id: data.id, record });
    else await zite.timetableEntries.create({ record });
    await audit(a, 'Academics', 'Saved timetable period', data.classId, `${data.day} ${data.start}-${data.end}`);
  });

export const deleteTimetableEntry = signedInFn({ method: 'POST', description: 'Remove a period from a class timetable' })
  .validator(z.object({ id: z.string() }))
  .handler(async ({ data, context }) => {
    const a = await requireWrite(context.user, 'academics');
    const r = await zite.timetableEntries.findOne({ id: data.id });
    if (!r) throw new ZiteError('NOT_FOUND', 'Not found');
    assertClassWrite(a, 'academics', first(r.class) ?? '');
    await zite.timetableEntries.delete({ id: data.id });
  });

// ---------- Exams & tests ----------
export const listExams = signedInFn({ method: 'GET', description: 'Exams, tests and terms with their status' }).handler(async ({ context }) => {
  const a = await readerOrFamily(context.user, 'academics');
  const { records } = await zite.exams.findAll({ sort: [{ field: 'startDate', direction: 'desc' }], limit: 500 });
  return records
    .filter(e => !isFamily(a) || e.status === 'Published')
    .map(e => ({
      id: e.id, name: e.name ?? '', type: e.examType ?? 'Test', yearId: first(e.academicYear) ?? '', start: d(e.startDate), end: d(e.endDate),
      maxMarks: e.maxMarks ?? 100, weight: e.weight ?? 1, status: e.status ?? 'Upcoming', locked: Boolean(e.marksLocked),
    }));
});

export const setMarksLock = signedInFn({ method: 'POST', description: 'Lock or unlock marks entry for an exam' })
  .validator(z.object({ id: z.string(), locked: z.boolean() }))
  .handler(async ({ data, context }) => {
    const a = await requireWrite(context.user, 'academics');
    if (a.role === 'Teacher' || a.role === 'Homeroom Teacher') throw new ZiteError('FORBIDDEN', 'Only administrators lock marks');
    const exam = await zite.exams.findOne({ id: data.id, fields: ['name'] });
    if (!exam) throw new ZiteError('NOT_FOUND', 'Exam not found');
    await zite.exams.update({ id: data.id, record: { marksLocked: data.locked } });
    await audit(a, 'Academics', data.locked ? 'Locked marks' : 'Unlocked marks', data.id, exam.name ?? '');
  });

export const saveExam = signedInFn({ method: 'POST', description: 'Create or update an exam, test or term' })
  .validator(z.object({
    id: z.string().optional(), name: z.string().min(2), type: z.enum(['Test', 'Term Exam', 'Final Exam']), yearId: z.string().min(1),
    start: z.string(), end: z.string(), maxMarks: z.number().min(1).max(1000), weight: z.number().min(0).max(100),
    status: z.enum(['Upcoming', 'Marks Entry', 'Published']),
  }))
  .handler(async ({ data, context }) => {
    const a = await requireWrite(context.user, 'academics');
    if (a.role === 'Teacher' || a.role === 'Homeroom Teacher') throw new ZiteError('FORBIDDEN', 'Only administrators manage exams');
    if (data.start && data.end && data.end < data.start) throw new ZiteError('BAD_REQUEST', 'End date is before start date');
    const prev = data.id ? await zite.exams.findOne({ id: data.id }) : null;
    const record = {
      name: data.name, examType: data.type, academicYear: data.yearId, startDate: data.start || null, endDate: data.end || null,
      maxMarks: data.maxMarks, weight: data.weight, status: data.status,
    };
    const r = data.id ? await zite.exams.update({ id: data.id, record }) : await zite.exams.create({ record });
    await audit(a, 'Academics', data.id ? 'Updated exam' : 'Created exam', r.id, `${data.name} (${data.status})`);
    if (data.status === 'Published' && prev?.status !== 'Published') {
      await notify({ title: 'Results published', message: `${data.name} results are now available.`, category: 'Announcement', roles: ['Parent', 'Student', 'Teacher', 'Homeroom Teacher'], link: '/academics' });
    } else if (!data.id) {
      await notify({ title: `New ${data.type.toLowerCase()} scheduled`, message: `${data.name}${data.start ? ` starts ${data.start}` : ''}.`, category: 'Announcement', roles: ['Teacher', 'Homeroom Teacher', 'Parent', 'Student'], link: '/academics' });
    }
  });

export const deleteExam = signedInFn({ method: 'POST', description: 'Delete an exam with all its marks and remarks' })
  .validator(z.object({ id: z.string() }))
  .handler(async ({ data, context }) => {
    const a = await requireWrite(context.user, 'academics');
    if (a.role === 'Teacher' || a.role === 'Homeroom Teacher') throw new ZiteError('FORBIDDEN', 'Only administrators manage exams');
    const e = await zite.exams.findOne({ id: data.id });
    if (!e) throw new ZiteError('NOT_FOUND', 'Not found');
    await Promise.all([
      ...ids(e.examMarks).map(id => zite.examMarks.delete({ id })),
      ...ids(e.resultRemarks).map(id => zite.resultRemarks.delete({ id })),
      ...ids(e.examTimetable).map(id => zite.examTimetable.delete({ id })),
    ]);
    await zite.exams.delete({ id: data.id });
    await audit(a, 'Academics', 'Deleted exam', data.id, e.name);
  });

// ---------- Exam timetable (date sheet) ----------
export const listExamPapers = signedInFn({ method: 'GET', description: 'Paper schedule for an exam' })
  .validator(z.object({ examId: z.string() }))
  .handler(async ({ data, context }) => {
    await readerOrFamily(context.user, 'academics');
    const { records } = await zite.examTimetable.findAll({ filters: { exam: data.examId }, limit: 500 });
    return records.map(r => ({ id: r.id, gradeId: first(r.grade) ?? '', subjectId: first(r.subject) ?? '', date: d(r.paperDate), start: r.startTime ?? '', end: r.endTime ?? '' }))
      .sort((x, y) => (x.date + x.start).localeCompare(y.date + y.start));
  });

export const saveExamPaper = signedInFn({ method: 'POST', description: 'Schedule a paper in an exam timetable' })
  .validator(z.object({ id: z.string().optional(), examId: z.string(), gradeId: z.string().min(1), subjectId: z.string().min(1), date: z.string().min(1), start: time, end: time }))
  .handler(async ({ data, context }) => {
    const a = await requireWrite(context.user, 'academics');
    if (a.role === 'Teacher' || a.role === 'Homeroom Teacher') throw new ZiteError('FORBIDDEN', 'Only administrators manage exam timetables');
    if (data.end <= data.start) throw new ZiteError('BAD_REQUEST', 'End time must be after start time');
    const record = { label: `${data.date} ${data.start}`, exam: data.examId, grade: data.gradeId, subject: data.subjectId, paperDate: data.date, startTime: data.start, endTime: data.end };
    if (data.id) await zite.examTimetable.update({ id: data.id, record });
    else await zite.examTimetable.create({ record });
  });

export const deleteExamPaper = signedInFn({ method: 'POST', description: 'Remove a paper from an exam timetable' })
  .validator(z.object({ id: z.string() }))
  .handler(async ({ data, context }) => {
    await requireWrite(context.user, 'academics');
    await zite.examTimetable.delete({ id: data.id });
  });

// ---------- Marks entry ----------
async function classStudents(classId: string) {
  const { rows } = await zite.sql({
    query: `SELECT s.id::text AS id, s."fullName", s."studentNumber", s."gender" FROM "Students" s
            JOIN "ClassesStudents" cs ON cs."studentsId" = s.id WHERE cs."classesId"::text = $1
            AND COALESCE(s."status",'Active') = 'Active' ORDER BY s."fullName"`,
    params: [classId],
  });
  return rows.map(r => ({ id: String(r.id), name: String(r.fullName ?? ''), number: String(r.studentNumber ?? ''), gender: String(r.gender ?? '') }));
}

async function marksFor(examIds: string[]) {
  if (!examIds.length) return [];
  const { rows } = await zite.sql({
    query: `SELECT "markKey", "marksObtained", "maxMarks", "absent" FROM "ExamMarks" WHERE split_part("markKey", '|', 1) = ANY($1::text[])`,
    params: [examIds],
  });
  return rows.map(r => {
    const [examId, studentId, subjectId] = String(r.markKey ?? '').split('|');
    return { examId, studentId, subjectId, obtained: r.marksObtained == null ? null : Number(r.marksObtained), max: Number(r.maxMarks ?? 100), absent: !!r.absent };
  });
}

export const getMarkSheet = signedInFn({ method: 'GET', description: 'Students of a class with their marks for one exam and subject' })
  .validator(z.object({ examId: z.string(), classId: z.string(), subjectId: z.string() }))
  .handler(async ({ data, context }) => {
    const a = await requireRead(context.user, 'academics');
    if ((a.role === 'Teacher' || a.role === 'Homeroom Teacher') && !a.classIds.includes(data.classId)) throw new ZiteError('FORBIDDEN', 'Not your class');
    const [students, marks, exam] = await Promise.all([classStudents(data.classId), marksFor([data.examId]), zite.exams.findOne({ id: data.examId })]);
    const m = new Map(marks.filter(x => x.subjectId === data.subjectId).map(x => [x.studentId, x]));
    return {
      maxMarks: exam?.maxMarks ?? 100, locked: exam?.status === 'Published' || Boolean(exam?.marksLocked),
      rows: students.map(s => ({ ...s, obtained: m.get(s.id)?.obtained ?? null, absent: m.get(s.id)?.absent ?? false })),
    };
  });

export const saveMarks = signedInFn({ method: 'POST', description: 'Save marks for one exam, class and subject' })
  .validator(z.object({
    examId: z.string(), classId: z.string(), subjectId: z.string(),
    entries: z.array(z.object({ studentId: z.string(), obtained: z.number().min(0).nullable(), absent: z.boolean() })).max(300),
  }))
  .handler(async ({ data, context }) => {
    const a = await requireWrite(context.user, 'academics');
    assertClassWrite(a, 'academics', data.classId);
    const exam = await zite.exams.findOne({ id: data.examId });
    if (!exam) throw new ZiteError('NOT_FOUND', 'Exam not found');
    if (exam.status === 'Published' && a.role !== 'Super Administrator') throw new ZiteError('CONFLICT', 'Results are published; ask an administrator to reopen marks entry');
    if (exam.marksLocked) throw new ZiteError('CONFLICT', 'Marks for this exam are locked; unlock it first');
    const max = exam.maxMarks ?? 100;
    const allowed = new Set((await classStudents(data.classId)).map(s => s.id));
    const entries = data.entries.filter(e => allowed.has(e.studentId) && (e.absent || e.obtained != null));
    const bad = entries.find(e => (e.obtained ?? 0) > max);
    if (bad) throw new ZiteError('BAD_REQUEST', `Marks cannot be more than ${max}`);
    for (let i = 0; i < entries.length; i += 100) {
      await zite.examMarks.bulkCreate({
        matchOn: ['markKey'],
        records: entries.slice(i, i + 100).map(e => ({
          markKey: `${data.examId}|${e.studentId}|${data.subjectId}`, exam: data.examId, student: e.studentId, subject: data.subjectId,
          class: data.classId, marksObtained: e.absent ? 0 : e.obtained, maxMarks: max, absent: e.absent, enteredBy: context.user.id,
        })),
      });
    }
    await audit(a, 'Academics', 'Entered marks', data.examId, `${entries.length} students`);
    return { saved: entries.length };
  });

// ---------- Results: tabulation, positions, remarks ----------
type ResultRow = {
  studentId: string; name: string; number: string; gender: string;
  subjects: Record<string, { obtained: number; max: number; pct: number; grade: string; absent: boolean }>;
  total: number; max: number; pct: number; grade: string; position: number; remark: string;
};

async function buildResults(examIds: string[], classId: string, onlyStudents?: string[]) {
  const [students, marks, remarks] = await Promise.all([
    classStudents(classId), marksFor(examIds),
    zite.sql({ query: `SELECT "remarkKey", "remark" FROM "ResultRemarks" WHERE split_part("remarkKey", '|', 1) = $1`, params: [examIds.join('+')] }),
  ]);
  const remarkMap = new Map(remarks.rows.map(r => [String(r.remarkKey).split('|')[1], String(r.remark ?? '')]));
  const subjectIds = new Set<string>();
  const rows: ResultRow[] = students.map(s => {
    const subjects: ResultRow['subjects'] = {};
    for (const m of marks.filter(x => x.studentId === s.id)) {
      subjectIds.add(m.subjectId);
      const cur = subjects[m.subjectId] ?? { obtained: 0, max: 0, pct: 0, grade: '', absent: true };
      cur.obtained += m.obtained ?? 0; cur.max += m.max; cur.absent = cur.absent && m.absent;
      subjects[m.subjectId] = cur;
    }
    let total = 0, max = 0;
    for (const v of Object.values(subjects)) {
      v.pct = v.max ? Math.round((v.obtained / v.max) * 1000) / 10 : 0; v.grade = gradeFor(v.pct); total += v.obtained; max += v.max;
    }
    const pct = max ? Math.round((total / max) * 1000) / 10 : 0;
    return { studentId: s.id, name: s.name, number: s.number, gender: s.gender, subjects, total, max, pct, grade: max ? gradeFor(pct) : '—', position: 0, remark: remarkMap.get(s.id) ?? '' };
  });
  const ranked = rows.filter(r => r.max > 0).sort((x, y) => y.pct - x.pct);
  ranked.forEach((r, i) => { r.position = i > 0 && ranked[i - 1].pct === r.pct ? ranked[i - 1].position : i + 1; });
  const out = onlyStudents ? rows.filter(r => onlyStudents.includes(r.studentId)) : rows;
  return { subjectIds: [...subjectIds], rows: out.sort((x, y) => (x.position || 9999) - (y.position || 9999) || x.name.localeCompare(y.name)), classSize: rows.length };
}

export const getResults = signedInFn({ method: 'GET', description: 'Tabulation sheet with totals, grades and positions for one or more exams' })
  .validator(z.object({ examIds: z.array(z.string()).min(1).max(12), classId: z.string() }))
  .handler(async ({ data, context }) => {
    const a = await readerOrFamily(context.user, 'academics');
    const vis = await visibleClassIds(a);
    if (vis && !vis.includes(data.classId)) throw new ZiteError('FORBIDDEN', 'Not your class');
    if (isFamily(a)) {
      const exams = await Promise.all(data.examIds.map(id => zite.exams.findOne({ id })));
      if (exams.some(e => e?.status !== 'Published')) throw new ZiteError('FORBIDDEN', 'Results are not published yet');
      return buildResults(data.examIds, data.classId, a.studentIds);
    }
    return buildResults(data.examIds, data.classId);
  });

export const saveRemarks = signedInFn({ method: 'POST', description: "Save the class teacher's remarks for a result" })
  .validator(z.object({ examIds: z.array(z.string()).min(1), classId: z.string(), remarks: z.array(z.object({ studentId: z.string(), remark: z.string().max(500) })).max(300) }))
  .handler(async ({ data, context }) => {
    const a = await requireWrite(context.user, 'academics');
    assertClassWrite(a, 'academics', data.classId);
    const key = data.examIds.join('+');
    const list = data.remarks.filter(r => r.remark.trim());
    for (let i = 0; i < list.length; i += 100) {
      await zite.resultRemarks.bulkCreate({
        matchOn: ['remarkKey'],
        records: list.slice(i, i + 100).map(r => ({ remarkKey: `${key}|${r.studentId}`, exam: data.examIds[0], student: r.studentId, remark: r.remark.trim(), writtenBy: context.user.id })),
      });
    }
    await audit(a, 'Academics', 'Saved teacher remarks', data.classId, `${list.length} remarks`);
  });
