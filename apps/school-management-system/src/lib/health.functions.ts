import { z } from 'zod';
import { signedInFn, ZiteError } from 'zitejs/start';
import { zite } from 'zitejs/db';
import { audit, first, ids, requireRead, requireWrite } from './actor.server';

export const listHealth = signedInFn({ method: 'GET', description: 'Health records and follow-ups (health staff only)' }).handler(async ({ context }) => {
  const a = await requireRead(context.user, 'health');
  const [recs, fus] = await Promise.all([
    zite.sql({
      query: `SELECT h.id, h."title", h."recordType", h."severity", h."recordDate", h."details", h."actionTaken", h."healthStatus",
                MAX(s.id::text) AS "studentId", MAX(s."fullName") AS "studentName"
              FROM "HealthRecords" h LEFT JOIN "HealthRecordsStudents" l ON l."healthRecordsId" = h.id
              LEFT JOIN "Students" s ON s.id = l."studentsId"
              GROUP BY h.id ORDER BY h."recordDate" DESC NULLS LAST LIMIT 2000`,
    }),
    zite.sql({
      query: `SELECT f.id, f."title", f."dueDate", f."status", f."outcome", MAX(s.id::text) AS "studentId", MAX(s."fullName") AS "studentName",
                MAX(hl."healthRecordsId"::text) AS "recordId"
              FROM "HealthFollowUps" f LEFT JOIN "HealthFollowUpsStudents" l ON l."healthFollowUpsId" = f.id
              LEFT JOIN "Students" s ON s.id = l."studentsId"
              LEFT JOIN "HealthFollowUpsHealthRecords" hl ON hl."healthFollowUpsId" = f.id
              GROUP BY f.id ORDER BY f."dueDate" ASC NULLS LAST LIMIT 2000`,
    }),
  ]);
  await audit(a, 'Health', 'Opened health records list');
  const d = (v: unknown) => (v ? String(v).slice(0, 10) : '');
  return {
    records: recs.rows.map(r => ({
      id: String(r.id), title: String(r.title ?? ''), type: String(r.recordType ?? ''), severity: String(r.severity ?? ''), date: d(r.recordDate),
      details: String(r.details ?? ''), actionTaken: String(r.actionTaken ?? ''), status: String(r.healthStatus ?? ''),
      studentId: r.studentId ? String(r.studentId) : '', studentName: String(r.studentName ?? ''),
    })),
    followUps: fus.rows.map(r => ({
      id: String(r.id), title: String(r.title ?? ''), dueDate: d(r.dueDate), status: String(r.status ?? 'Scheduled'), outcome: String(r.outcome ?? ''),
      studentId: r.studentId ? String(r.studentId) : '', studentName: String(r.studentName ?? ''), recordId: r.recordId ? String(r.recordId) : '',
    })),
  };
});

export const saveHealthRecord = signedInFn({ method: 'POST', description: 'Create or update a student health record' })
  .validator(z.object({
    id: z.string().optional(), studentId: z.string().min(1), title: z.string().min(2),
    type: z.enum(['Condition', 'Allergy', 'Medical History', 'Examination', 'Incident']),
    severity: z.enum(['Low', 'Moderate', 'High']), date: z.string().min(1), details: z.string(), actionTaken: z.string(),
    status: z.enum(['Ongoing', 'Resolved', 'Monitoring']), followUpDate: z.string().optional(), followUpTitle: z.string().optional(),
  }))
  .handler(async ({ data, context }) => {
    const a = await requireWrite(context.user, 'health');
    const record = {
      title: data.title, student: data.studentId, recordType: data.type, severity: data.severity, recordDate: data.date,
      details: data.details, actionTaken: data.actionTaken, healthStatus: data.status, recordedBy: a.userId,
    };
    const r = data.id ? await zite.healthRecords.update({ id: data.id, record }) : await zite.healthRecords.create({ record });
    if (data.type === 'Allergy') await zite.students.update({ id: data.studentId, record: { hasAllergyAlert: true } });
    if (data.followUpDate) {
      await zite.healthFollowUps.create({
        record: { title: data.followUpTitle || `Follow-up: ${data.title}`, healthRecord: r.id, student: data.studentId, dueDate: data.followUpDate, status: 'Scheduled' },
      });
    }
    await audit(a, 'Health', data.id ? 'Updated health record' : 'Created health record', r.id, data.title);
  });

export const deleteHealthRecord = signedInFn({ method: 'POST', description: 'Delete a health record' })
  .validator(z.object({ id: z.string() }))
  .handler(async ({ data, context }) => {
    const a = await requireWrite(context.user, 'health');
    const r = await zite.healthRecords.findOne({ id: data.id });
    if (!r) throw new ZiteError('NOT_FOUND', 'No such record');
    await Promise.all(ids(r.healthFollowUps).map(id => zite.healthFollowUps.delete({ id })));
    await zite.healthRecords.delete({ id: data.id });
    await audit(a, 'Health', 'Deleted health record', data.id, `${r.title} (student ${first(r.student)})`);
  });

export const saveFollowUp = signedInFn({ method: 'POST', description: 'Update a health follow-up' })
  .validator(z.object({ id: z.string(), status: z.enum(['Scheduled', 'Done', 'Missed']), outcome: z.string(), dueDate: z.string() }))
  .handler(async ({ data, context }) => {
    const a = await requireWrite(context.user, 'health');
    await zite.healthFollowUps.update({ id: data.id, record: { status: data.status, outcome: data.outcome, dueDate: data.dueDate } });
    await audit(a, 'Health', `Follow-up ${data.status}`, data.id);
  });
