import { z } from 'zod';
import { signedInFn, ZiteError } from 'zitejs/start';
import { zite } from 'zitejs/db';
import { audit, first, getActor, today } from './actor.server';
import { canRead, canWrite } from './roles';

const LATE_AFTER = '08:30';
const eatTime = () => new Date(Date.now() + 3 * 3600_000).toISOString().slice(11, 16);

async function need(user: Parameters<typeof getActor>[0], write: boolean) {
  const a = await getActor(user);
  if (!(write ? canWrite(a.role, 'attendance') : canRead(a.role, 'attendance'))) throw new ZiteError('FORBIDDEN', 'Attendance access needed');
  return a;
}

const parseIds = (s?: string | null) => (s ?? '').split('\n').map(x => x.trim()).filter(Boolean);

export const listEnrollments = signedInFn({ method: 'GET', description: 'Face and fingerprint enrollments for biometric attendance' }).handler(async ({ context }) => {
  await need(context.user, false);
  const { records } = await zite.biometricEnrollments.findAll({ limit: 2000 });
  return records.map(r => {
    let face: number[] | null = null;
    try { face = r.faceDescriptor ? (JSON.parse(r.faceDescriptor) as number[]) : null; } catch { face = null; }
    return { id: r.id, name: r.personName ?? '', type: (r.personType ?? 'Student') as 'Student' | 'Staff', personRef: r.personRef ?? '', classRef: r.classRef ?? '', face, photo: r.facePhoto ?? '', credentialIds: parseIds(r.credentialIds) };
  });
});

export const saveEnrollment = signedInFn({ method: 'POST', description: 'Enroll a person’s face or fingerprint for attendance' })
  .validator(z.object({
    personType: z.enum(['Student', 'Staff']), personRef: z.string().min(1), personName: z.string().min(1), classRef: z.string().optional(),
    faceDescriptor: z.array(z.number()).length(128).optional(), facePhoto: z.string().url().optional(), credentialId: z.string().max(1024).optional(),
  }))
  .handler(async ({ data, context }) => {
    const a = await need(context.user, true);
    const { records } = await zite.biometricEnrollments.findAll({ filters: { personRef: data.personRef }, limit: 1 });
    const cur = records[0];
    const creds = parseIds(cur?.credentialIds);
    if (data.credentialId && !creds.includes(data.credentialId)) creds.push(data.credentialId);
    const record = {
      personName: data.personName, personType: data.personType, personRef: data.personRef, classRef: data.classRef ?? cur?.classRef ?? null,
      faceDescriptor: data.faceDescriptor ? JSON.stringify(data.faceDescriptor.map(n => Math.round(n * 1e5) / 1e5)) : cur?.faceDescriptor ?? null,
      facePhoto: data.facePhoto ?? cur?.facePhoto ?? null, credentialIds: creds.join('\n') || null, enrolledAt: new Date().toISOString(),
    };
    const r = cur ? await zite.biometricEnrollments.update({ id: cur.id, record }) : await zite.biometricEnrollments.create({ record });
    await audit(a, 'Biometrics', data.faceDescriptor ? 'Enrolled face' : 'Enrolled fingerprint', r.id, data.personName);
    return { id: r.id };
  });

export const deleteEnrollment = signedInFn({ method: 'POST', description: 'Remove a biometric enrollment' })
  .validator(z.object({ id: z.string() }))
  .handler(async ({ data, context }) => {
    const a = await need(context.user, true);
    await zite.biometricEnrollments.delete({ id: data.id });
    await audit(a, 'Biometrics', 'Deleted enrollment', data.id);
  });

export const markBiometric = signedInFn({ method: 'POST', description: 'Record attendance for a person recognised by face or fingerprint' })
  .validator(z.object({ method: z.enum(['Face', 'Fingerprint']), enrollmentId: z.string().optional(), credentialId: z.string().optional() }))
  .handler(async ({ data, context }) => {
    const a = await need(context.user, true);
    let e = data.enrollmentId ? await zite.biometricEnrollments.findOne({ id: data.enrollmentId }) : null;
    if (!e && data.credentialId) {
      const { records } = await zite.biometricEnrollments.findAll({ filters: { credentialIds: { contains: data.credentialId } }, limit: 5 });
      e = records.find(r => parseIds(r.credentialIds).includes(data.credentialId!)) ?? null;
    }
    if (!e || !e.personRef) throw new ZiteError('NOT_FOUND', 'Not recognised — please enroll first');
    const date = today();
    const time = eatTime();
    const late = time > LATE_AFTER;
    const name = e.personName ?? '';
    if (e.personType === 'Staff') {
      const key = `${e.personRef}|${date}`;
      const { records } = await zite.staffAttendance.findAll({ filters: { attendanceKey: key }, limit: 1 });
      const row = records[0];
      if (row?.checkIn && !row.checkOut && Date.now() - new Date(row.checkIn).getTime() > 30 * 60_000) {
        await zite.staffAttendance.update({ id: row.id, record: { checkOut: new Date().toISOString() } });
        return { name, type: 'Staff', action: `Checked out at ${time}` };
      }
      if (row) return { name, type: 'Staff', action: row.checkOut ? 'Already checked out today' : `Already checked in at ${row.checkIn ? new Date(row.checkIn).toISOString().slice(11, 16) : ''} UTC` };
      await zite.staffAttendance.create({ record: { attendanceKey: key, staff: e.personRef, staffName: name, date, checkIn: new Date().toISOString(), status: late ? 'Late' : 'Present', method: data.method } });
      await audit(a, 'Staff attendance', `${data.method} check-in`, e.personRef, name);
      return { name, type: 'Staff', action: `Checked in ${late ? 'late ' : ''}at ${time}` };
    }
    const student = await zite.students.findOne({ id: e.personRef });
    const classId = first(student?.class) ?? e.classRef ?? null;
    await zite.attendanceRecords.bulkCreate({
      records: [{ attendanceKey: `${e.personRef}|${date}`, student: e.personRef, class: classId, date, status: late ? 'Late' : 'Present', note: `${data.method} at ${time}` }],
      matchOn: ['attendanceKey'],
    });
    return { name, type: 'Student', action: `Marked ${late ? 'Late' : 'Present'} at ${time}` };
  });

export const staffAttendanceFor = signedInFn({ method: 'GET', description: 'Staff check-ins and check-outs for a date' })
  .validator(z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }))
  .handler(async ({ data, context }) => {
    await need(context.user, false);
    const [att, staff] = await Promise.all([
      zite.staffAttendance.findAll({ filters: { date: data.date }, limit: 1000 }),
      zite.staffMembers.findAll({ limit: 1000 }),
    ]);
    const byStaff = new Map(att.records.map(r => [first(r.staff), r]));
    return staff.records.filter(s => (s.status ?? 'Active') !== 'Inactive').map(s => {
      const r = byStaff.get(s.id);
      return { id: s.id, name: s.fullName ?? '', role: s.role ?? '', recordId: r?.id ?? null, status: r?.status ?? 'Absent', checkIn: r?.checkIn ?? '', checkOut: r?.checkOut ?? '', method: r?.method ?? '' };
    }).sort((x, y) => x.name.localeCompare(y.name));
  });

export const setStaffAttendance = signedInFn({ method: 'POST', description: 'Manually set a staff member’s attendance for a date' })
  .validator(z.object({ staffId: z.string(), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), status: z.enum(['Present', 'Late', 'Absent', 'On Leave']) }))
  .handler(async ({ data, context }) => {
    const a = await need(context.user, true);
    const s = await zite.staffMembers.findOne({ id: data.staffId });
    if (!s) throw new ZiteError('NOT_FOUND', 'Staff not found');
    await zite.staffAttendance.bulkCreate({
      records: [{ attendanceKey: `${s.id}|${data.date}`, staff: s.id, staffName: s.fullName ?? '', date: data.date, status: data.status, method: 'Manual' }],
      matchOn: ['attendanceKey'],
    });
    await audit(a, 'Staff attendance', `Set ${data.status}`, s.id, data.date);
  });
