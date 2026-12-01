import { z } from 'zod';
import { signedInFn, ZiteError } from 'zitejs/start';
import { zite } from 'zitejs/db';
import { audit, ids, notify, requireRead, requireWrite } from './actor.server';

const d = (v: unknown) => (v ? String(v).slice(0, 10) : '');

export const listPlayground = signedInFn({ method: 'GET', description: 'Playground schedules between two dates' })
  .validator(z.object({ from: z.string(), to: z.string() }))
  .handler(async ({ data, context }) => {
    await requireRead(context.user, 'playground');
    const { rows } = await zite.sql({
      query: `SELECT p.id, p."activityName", p."activityDate", p."startTime", p."endTime", p."description", p."status",
                COALESCE(json_agg(DISTINCT pc."classesId"::text) FILTER (WHERE pc."classesId" IS NOT NULL), '[]') AS "classIds",
                MAX(ps."staffMembersId"::text) AS "supervisorId",
                (SELECT COUNT(*) FROM "PlaygroundRecordsPlaygroundSchedules" r WHERE r."playgroundSchedulesId" = p.id) AS "recordCount"
              FROM "PlaygroundSchedules" p
              LEFT JOIN "ClassesPlaygroundSchedules" pc ON pc."playgroundSchedulesId" = p.id
              LEFT JOIN "PlaygroundSchedulesStaffMembers" ps ON ps."playgroundSchedulesId" = p.id
              WHERE p."activityDate"::date BETWEEN $1::date AND $2::date
              GROUP BY p.id ORDER BY p."activityDate", p."startTime"`,
      params: [data.from, data.to],
    });
    return rows.map(r => ({
      id: String(r.id), name: String(r.activityName ?? ''), date: d(r.activityDate), start: String(r.startTime ?? ''), end: String(r.endTime ?? ''),
      description: String(r.description ?? ''), status: String(r.status ?? 'Scheduled'),
      classIds: (Array.isArray(r.classIds) ? r.classIds : JSON.parse(String(r.classIds ?? '[]'))) as string[],
      supervisorId: r.supervisorId ? String(r.supervisorId) : '', recordCount: Number(r.recordCount ?? 0),
    }));
  });

const time = z.string().regex(/^\d{2}:\d{2}$/);

export const savePlayground = signedInFn({ method: 'POST', description: 'Create or update a playground activity' })
  .validator(z.object({
    id: z.string().optional(), name: z.string().min(2), date: z.string().min(1), start: time, end: time,
    classIds: z.array(z.string()).min(1), supervisorId: z.string().min(1), description: z.string(),
    status: z.enum(['Scheduled', 'Completed', 'Cancelled']),
  }))
  .handler(async ({ data, context }) => {
    const a = await requireWrite(context.user, 'playground');
    if (data.end <= data.start) throw new ZiteError('BAD_REQUEST', 'End time must be after start time');
    const { rows } = await zite.sql({
      query: `SELECT "activityName" FROM "PlaygroundSchedules" WHERE "activityDate"::date = $1::date AND COALESCE("status",'') <> 'Cancelled'
              AND id::text <> $2 AND "startTime" < $4 AND "endTime" > $3 LIMIT 1`,
      params: [data.date, data.id ?? '', data.start, data.end],
    });
    if (rows.length && data.status !== 'Cancelled') throw new ZiteError('CONFLICT', `Overlaps with "${rows[0].activityName}"`);
    const record = {
      activityName: data.name, activityDate: data.date, startTime: data.start, endTime: data.end, classes: data.classIds,
      supervisor: data.supervisorId, description: data.description, status: data.status,
    };
    const r = data.id ? await zite.playgroundSchedules.update({ id: data.id, record }) : await zite.playgroundSchedules.create({ record });
    await audit(a, 'Playground', data.id ? 'Updated activity' : 'Scheduled activity', r.id, data.name);
    await notify({
      title: data.id ? 'Playground schedule changed' : 'New playground activity',
      message: `${data.name} on ${data.date}, ${data.start}–${data.end}${data.status === 'Cancelled' ? ' (cancelled)' : ''}`,
      category: 'Playground', roles: ['Teacher', 'Homeroom Teacher', 'School Director'], link: '/playground',
    });
  });

export const deletePlayground = signedInFn({ method: 'POST', description: 'Delete a playground activity' })
  .validator(z.object({ id: z.string() }))
  .handler(async ({ data, context }) => {
    const a = await requireWrite(context.user, 'playground');
    const p = await zite.playgroundSchedules.findOne({ id: data.id });
    if (!p) throw new ZiteError('NOT_FOUND', 'Not found');
    await Promise.all(ids(p.playgroundRecords).map(id => zite.playgroundRecords.delete({ id })));
    await zite.playgroundSchedules.delete({ id: data.id });
    await audit(a, 'Playground', 'Deleted activity', data.id, p.activityName);
  });

export const getParticipation = signedInFn({ method: 'GET', description: 'Students for a playground activity with their participation' })
  .validator(z.object({ id: z.string() }))
  .handler(async ({ data, context }) => {
    await requireRead(context.user, 'playground');
    const [students, recs] = await Promise.all([
      zite.sql({
        query: `SELECT DISTINCT s.id, s."fullName" FROM "Students" s JOIN "ClassesStudents" cs ON cs."studentsId" = s.id
                JOIN "ClassesPlaygroundSchedules" pc ON pc."classesId" = cs."classesId"
                WHERE pc."playgroundSchedulesId"::text = $1 AND COALESCE(s."status",'Active') = 'Active' ORDER BY s."fullName"`,
        params: [data.id],
      }),
      zite.sql({
        query: `SELECT r.id, r."participation", r."hadIncident", r."incidentDetails", l."studentsId"::text AS sid FROM "PlaygroundRecords" r
                JOIN "PlaygroundRecordsPlaygroundSchedules" ps ON ps."playgroundRecordsId" = r.id
                JOIN "PlaygroundRecordsStudents" l ON l."playgroundRecordsId" = r.id WHERE ps."playgroundSchedulesId"::text = $1`,
        params: [data.id],
      }),
    ]);
    const m = new Map(recs.rows.map(r => [String(r.sid), r]));
    return students.rows.map(s => {
      const r = m.get(String(s.id));
      return {
        studentId: String(s.id), name: String(s.fullName ?? ''), participation: String(r?.participation ?? 'Participated'),
        incident: !!r?.hadIncident, details: String(r?.incidentDetails ?? ''),
      };
    });
  });

export const completePlayground = signedInFn({ method: 'POST', description: 'Record participation and incidents and mark the activity complete' })
  .validator(z.object({
    id: z.string(),
    entries: z.array(z.object({ studentId: z.string(), participation: z.enum(['Participated', 'Absent', 'Excused']), incident: z.boolean(), details: z.string() })),
  }))
  .handler(async ({ data, context }) => {
    const a = await requireWrite(context.user, 'playground');
    const p = await zite.playgroundSchedules.findOne({ id: data.id });
    if (!p) throw new ZiteError('NOT_FOUND', 'Not found');
    await Promise.all(ids(p.playgroundRecords).map(id => zite.playgroundRecords.delete({ id })));
    for (let i = 0; i < data.entries.length; i += 100) {
      await zite.playgroundRecords.bulkCreate({
        records: data.entries.slice(i, i + 100).map(e => ({
          label: `${p.activityName} · ${e.studentId.slice(0, 6)}`, schedule: p.id, student: e.studentId,
          participation: e.participation, hadIncident: e.incident, incidentDetails: e.details,
        })),
      });
    }
    await zite.playgroundSchedules.update({ id: p.id, record: { status: 'Completed' } });
    const incidents = data.entries.filter(e => e.incident);
    for (const e of incidents) {
      await zite.healthRecords.create({
        record: {
          title: `Playground incident: ${p.activityName}`, student: e.studentId, recordType: 'Incident', severity: 'Low',
          recordDate: d(p.activityDate), details: e.details, actionTaken: '', healthStatus: 'Ongoing', recordedBy: a.userId,
        },
      });
    }
    if (incidents.length) {
      await notify({
        title: 'Playground incident reported', message: `${incidents.length} incident(s) during ${p.activityName} need a health review.`,
        category: 'Playground', roles: ['Health Officer'], link: '/health',
      });
    }
    await audit(a, 'Playground', 'Completed activity', p.id, `${data.entries.length} students, ${incidents.length} incidents`);
  });
