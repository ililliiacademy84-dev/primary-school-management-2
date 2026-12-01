import { z } from 'zod';
import { signedInFn, ZiteError } from 'zitejs/start';
import { zite } from 'zitejs/db';
import { audit, first, getActor, ids, notify } from './actor.server';
import { assertClassWrite, isFamily, readerOrFamily, visibleClassIds } from './family.server';

const d = (v: unknown) => (v ? String(v).slice(0, 10) : '');

/** For parents and students: their children and the classes they sit in. */
export const getMyFamily = signedInFn({ method: 'GET', description: "Signed-in parent's or student's children and classes" }).handler(async ({ context }) => {
  const a = await readerOrFamily(context.user, 'classroom').catch(() => readerOrFamily(context.user, 'academics'));
  if (!isFamily(a)) return { children: [], classes: [] };
  const students = (await Promise.all(a.studentIds.map(id => zite.students.findOne({ id })))).filter(Boolean);
  const classIds = [...new Set(students.flatMap(s => ids(s!.class)))];
  const classes = (await Promise.all(classIds.map(id => zite.classes.findOne({ id })))).filter(Boolean);
  return {
    children: students.map(s => ({ id: s!.id, name: s!.fullName ?? '', classId: first(s!.class) ?? '' })),
    classes: classes.map(c => ({ id: c!.id, name: c!.name ?? '' })),
  };
});

// ---------- Homework diary ----------
export const listDiaries = signedInFn({ method: 'GET', description: 'Homework diary entries between two dates' })
  .validator(z.object({ from: z.string(), to: z.string(), classId: z.string().optional() }))
  .handler(async ({ data, context }) => {
    const a = await readerOrFamily(context.user, 'classroom');
    const vis = await visibleClassIds(a);
    const { rows } = await zite.sql({
      query: `SELECT h.id, h."title", h."diaryDate", h."dueDate", h."details",
                (SELECT l."classesId"::text FROM "ClassesHomeworkDiaries" l WHERE l."homeworkDiariesId" = h.id LIMIT 1) AS "classId",
                (SELECT l."subjectsId"::text FROM "HomeworkDiariesSubjects" l WHERE l."homeworkDiariesId" = h.id LIMIT 1) AS "subjectId"
              FROM "HomeworkDiaries" h WHERE h."diaryDate"::date BETWEEN $1::date AND $2::date ORDER BY h."diaryDate" DESC LIMIT 1000`,
      params: [data.from, data.to],
    });
    return rows
      .map(r => ({ id: String(r.id), title: String(r.title ?? ''), date: d(r.diaryDate), due: d(r.dueDate), details: String(r.details ?? ''), classId: String(r.classId ?? ''), subjectId: String(r.subjectId ?? '') }))
      .filter(r => (!vis || vis.includes(r.classId)) && (!data.classId || r.classId === data.classId));
  });

export const saveDiary = signedInFn({ method: 'POST', description: 'Post or edit a homework diary entry' })
  .validator(z.object({ id: z.string().optional(), classId: z.string().min(1), subjectId: z.string(), title: z.string().min(2), date: z.string().min(1), due: z.string(), details: z.string().min(2) }))
  .handler(async ({ data, context }) => {
    const a = await getActor(context.user);
    assertClassWrite(a, 'classroom', data.classId);
    const record = { title: data.title, class: data.classId, subject: data.subjectId || null, diaryDate: data.date, dueDate: data.due || null, details: data.details, postedBy: context.user.id };
    const r = data.id ? await zite.homeworkDiaries.update({ id: data.id, record }) : await zite.homeworkDiaries.create({ record });
    await audit(a, 'Classroom', data.id ? 'Edited diary' : 'Posted diary', r.id, data.title);
    if (!data.id) {
      const c = await zite.classes.findOne({ id: data.classId });
      await notify({ title: `Homework: ${data.title}`, message: `${c?.name ?? 'Class'}${data.due ? ` · due ${data.due}` : ''}`, category: 'Announcement', roles: ['Parent', 'Student'], link: '/classroom' });
    }
  });

export const deleteDiary = signedInFn({ method: 'POST', description: 'Delete a homework diary entry' })
  .validator(z.object({ id: z.string() }))
  .handler(async ({ data, context }) => {
    const a = await getActor(context.user);
    const r = await zite.homeworkDiaries.findOne({ id: data.id });
    if (!r) throw new ZiteError('NOT_FOUND', 'Not found');
    assertClassWrite(a, 'classroom', first(r.class) ?? '');
    await zite.homeworkDiaries.delete({ id: data.id });
    await audit(a, 'Classroom', 'Deleted diary', data.id, r.title);
  });

// ---------- Study materials & online classes ----------
export const listMaterials = signedInFn({ method: 'GET', description: 'Study materials, lectures and online class links' })
  .validator(z.object({ classId: z.string().optional() }))
  .handler(async ({ data, context }) => {
    const a = await readerOrFamily(context.user, 'classroom');
    const vis = await visibleClassIds(a);
    const { records } = await zite.studyMaterials.findAll({ sort: [{ field: 'createdAt' as never, direction: 'desc' }], limit: 1000 }).catch(() => zite.studyMaterials.findAll({ limit: 1000 }));
    return records
      .map(m => ({
        id: m.id, title: m.title ?? '', type: m.materialType ?? 'Notes', description: m.description ?? '', link: m.link ?? '',
        files: (m.files ?? []).map(f => ({ url: f.url, name: f.originalName || f.filename })), scheduledFor: m.scheduledFor ?? '',
        classId: first(m.class) ?? '', subjectId: first(m.subject) ?? '',
      }))
      .filter(m => (!vis || vis.includes(m.classId)) && (!data.classId || m.classId === data.classId));
  });

export const saveMaterial = signedInFn({ method: 'POST', description: 'Share or edit a study material or online class' })
  .validator(z.object({
    id: z.string().optional(), classId: z.string().min(1), subjectId: z.string(), title: z.string().min(2),
    type: z.enum(['Notes', 'Lecture Video', 'Worksheet', 'Online Class', 'Other']), description: z.string(),
    link: z.string().url().or(z.literal('')), files: z.array(z.object({ url: z.string().url(), name: z.string() })).max(10), scheduledFor: z.string(),
  }))
  .handler(async ({ data, context }) => {
    const a = await getActor(context.user);
    assertClassWrite(a, 'classroom', data.classId);
    if (data.type === 'Online Class' && !data.link) throw new ZiteError('BAD_REQUEST', 'Add the meeting link (Zoom, Google Meet, Jitsi…)');
    const record = {
      title: data.title, class: data.classId, subject: data.subjectId || null, materialType: data.type, description: data.description,
      link: data.link || null, files: data.files.map(f => ({ url: f.url, filename: f.name })), scheduledFor: data.scheduledFor || null, postedBy: context.user.id,
    };
    const r = data.id ? await zite.studyMaterials.update({ id: data.id, record }) : await zite.studyMaterials.create({ record });
    await audit(a, 'Classroom', data.id ? 'Edited material' : 'Shared material', r.id, data.title);
    if (!data.id) await notify({ title: data.type === 'Online Class' ? `Online class: ${data.title}` : `New study material: ${data.title}`, message: data.scheduledFor ? `Scheduled ${data.scheduledFor.replace('T', ' ').slice(0, 16)}` : data.description.slice(0, 120), category: 'Announcement', roles: ['Parent', 'Student'], link: '/classroom' });
  });

export const deleteMaterial = signedInFn({ method: 'POST', description: 'Delete a study material' })
  .validator(z.object({ id: z.string() }))
  .handler(async ({ data, context }) => {
    const a = await getActor(context.user);
    const r = await zite.studyMaterials.findOne({ id: data.id });
    if (!r) throw new ZiteError('NOT_FOUND', 'Not found');
    assertClassWrite(a, 'classroom', first(r.class) ?? '');
    await zite.studyMaterials.delete({ id: data.id });
  });
