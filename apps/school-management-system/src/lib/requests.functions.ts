import { z } from 'zod';
import { signedInFn, ZiteError } from 'zitejs/start';
import { zite } from 'zitejs/db';
import { audit, first, getActor, notify } from './actor.server';
import { canRead, canWrite } from './roles';
import { isFamily } from './family.server';

const d = (v: unknown) => (v ? String(v).slice(0, 10) : '');

// ---------- Leave ----------
export const listLeave = signedInFn({ method: 'GET', description: 'Leave requests the signed-in person may see' }).handler(async ({ context }) => {
  const a = await getActor(context.user);
  if (!a.role) throw new ZiteError('FORBIDDEN', 'No access');
  const reviewer = canWrite(a.role, 'leave');
  const seeAll = reviewer || canRead(a.role, 'leave') && a.role === 'Registrar';
  const { records } = await zite.leaveRequests.findAll({ limit: 1000, ...(seeAll ? {} : { filters: { requestedBy: context.user.id } }) });
  const [students, staff] = await Promise.all([zite.students.findAll({ limit: 2000 }), zite.staffMembers.findAll({ limit: 1000 })]);
  const sName = new Map(students.records.map(s => [s.id, s.fullName ?? '']));
  const tName = new Map(staff.records.map(s => [s.id, s.fullName ?? '']));
  return {
    reviewer,
    items: records
      .filter(r => seeAll || (isFamily(a) ? a.studentIds.includes(first(r.student) ?? '') || [r.requestedBy ?? []].flat().includes(context.user.id) : true))
      .map(r => ({
        id: r.id, reason: r.reason ?? '', applicantType: r.applicantType ?? 'Staff', type: r.leaveType ?? 'Other', from: d(r.fromDate), to: d(r.toDate),
        status: r.status ?? 'Pending', note: r.reviewNote ?? '',
        who: r.applicantType === 'Student' ? sName.get(first(r.student) ?? '') ?? '' : tName.get(first(r.staffMember) ?? '') ?? '',
      }))
      .sort((x, y) => y.from.localeCompare(x.from)),
  };
});

export const requestLeave = signedInFn({ method: 'POST', description: 'Apply for leave for yourself or your child' })
  .validator(z.object({ studentId: z.string().optional(), type: z.enum(['Sick', 'Casual', 'Family', 'Other']), from: z.string().min(1), to: z.string().min(1), reason: z.string().min(3).max(500) }))
  .handler(async ({ data, context }) => {
    const a = await getActor(context.user);
    if (!a.role) throw new ZiteError('FORBIDDEN', 'No access');
    if (data.to < data.from) throw new ZiteError('BAD_REQUEST', 'End date is before start date');
    let record;
    if (isFamily(a)) {
      if (!data.studentId || !a.studentIds.includes(data.studentId)) throw new ZiteError('FORBIDDEN', 'Choose one of your children');
      record = { applicantType: 'Student', student: data.studentId };
    } else {
      if (!a.staffId) throw new ZiteError('FORBIDDEN', 'Staff only');
      record = { applicantType: 'Staff', staffMember: a.staffId };
    }
    const r = await zite.leaveRequests.create({
      record: { ...record, reason: data.reason, leaveType: data.type, fromDate: data.from, toDate: data.to, status: 'Pending', requestedBy: context.user.id },
    });
    await audit(a, 'Leave', 'Requested leave', r.id, `${data.from} → ${data.to}`);
    await notify({ title: 'New leave request', message: `${a.name}: ${data.type} leave ${data.from} → ${data.to}`, category: 'Announcement', roles: ['School Director', 'Super Administrator'], link: '/requests' });
  });

export const reviewLeave = signedInFn({ method: 'POST', description: 'Approve or reject a leave request' })
  .validator(z.object({ id: z.string(), status: z.enum(['Approved', 'Rejected']), note: z.string().max(500) }))
  .handler(async ({ data, context }) => {
    const a = await getActor(context.user);
    if (!canWrite(a.role, 'leave')) throw new ZiteError('FORBIDDEN', 'Only the director or administrator can review leave');
    const r = await zite.leaveRequests.findOne({ id: data.id });
    if (!r) throw new ZiteError('NOT_FOUND', 'Not found');
    await zite.leaveRequests.update({ id: r.id, record: { status: data.status, reviewNote: data.note } });
    const staffId = first(r.staffMember);
    if (data.status === 'Approved' && staffId) {
      const today = new Date(Date.now() + 3 * 3600_000).toISOString().slice(0, 10);
      if (d(r.fromDate) <= today && d(r.toDate) >= today) await zite.staffMembers.update({ id: staffId, record: { status: 'On Leave' } });
    }
    if (data.status === 'Approved' && r.applicantType === 'Student' && first(r.student)) {
      // Mark already-recorded absences inside the approved range as excused.
      const studentId = first(r.student)!;
      const { records } = await zite.attendanceRecords.findAll({ filters: { student: studentId, status: 'Absent' }, limit: 500 });
      await Promise.all(records.filter(x => d(x.date) >= d(r.fromDate) && d(x.date) <= d(r.toDate)).map(x => zite.attendanceRecords.update({ id: x.id, record: { status: 'Excused', note: 'Approved leave' } })));
    }
    await audit(a, 'Leave', `${data.status} leave`, r.id, data.note);
    await notify({ title: `Leave ${data.status.toLowerCase()}`, message: `${r.leaveType} leave ${d(r.fromDate)} → ${d(r.toDate)}${data.note ? ` · ${data.note}` : ''}`, category: 'Announcement', recipients: [r.requestedBy ?? []].flat(), link: '/requests' });
  });

export const cancelLeave = signedInFn({ method: 'POST', description: 'Withdraw your own pending leave request' })
  .validator(z.object({ id: z.string() }))
  .handler(async ({ data, context }) => {
    const r = await zite.leaveRequests.findOne({ id: data.id });
    if (!r || ![r.requestedBy ?? []].flat().includes(context.user.id)) throw new ZiteError('NOT_FOUND', 'Not found');
    if (r.status !== 'Pending') throw new ZiteError('CONFLICT', 'Only pending requests can be withdrawn');
    await zite.leaveRequests.delete({ id: r.id });
  });

// ---------- Complaints ----------
export const listComplaints = signedInFn({ method: 'GET', description: 'Parent complaints (all for staff reviewers, own for families)' }).handler(async ({ context }) => {
  const a = await getActor(context.user);
  const staffView = canRead(a.role, 'complaints');
  if (!staffView && !isFamily(a)) throw new ZiteError('FORBIDDEN', 'No access');
  const { records } = await zite.complaints.findAll({ limit: 1000, ...(staffView ? {} : { filters: { submittedBy: context.user.id } }) });
  const students = await zite.students.findAll({ limit: 2000 });
  const sName = new Map(students.records.map(s => [s.id, s.fullName ?? '']));
  const users = staffView ? (await zite.auth.findAllUsers({ limit: 500 })).records : [];
  const uName = new Map<string, string>(users.map(u => [u.id, u.name || u.email] as [string, string]));
  return {
    canRespond: canWrite(a.role, 'complaints'), staffView,
    items: records.map(c => ({
      id: c.id, subject: c.subjectLine ?? '', message: c.message ?? '', status: c.status ?? 'Open', response: c.response ?? '',
      student: sName.get(first(c.student) ?? '') ?? '', from: uName.get(first(c.submittedBy) ?? '') ?? '', at: c.submittedAt ?? '',
    })).sort((x, y) => String(y.at).localeCompare(String(x.at))),
  };
});

export const submitComplaint = signedInFn({ method: 'POST', description: 'Submit a complaint or message to the school' })
  .validator(z.object({ studentId: z.string().optional(), subject: z.string().min(3).max(150), message: z.string().min(5).max(2000) }))
  .handler(async ({ data, context }) => {
    const a = await getActor(context.user);
    if (!isFamily(a)) throw new ZiteError('FORBIDDEN', 'Complaints are submitted by parents and students');
    if (data.studentId && !a.studentIds.includes(data.studentId)) throw new ZiteError('FORBIDDEN', 'Choose one of your children');
    const r = await zite.complaints.create({ record: { subjectLine: data.subject, message: data.message, student: data.studentId || null, status: 'Open', submittedBy: context.user.id } });
    await notify({ title: 'New parent complaint', message: `${a.name}: ${data.subject}`, category: 'Announcement', roles: ['School Director', 'Super Administrator'], link: '/requests' });
    await audit(a, 'Complaints', 'Submitted complaint', r.id, data.subject);
  });

export const respondComplaint = signedInFn({ method: 'POST', description: 'Respond to a complaint and update its status' })
  .validator(z.object({ id: z.string(), status: z.enum(['Open', 'In Progress', 'Resolved']), response: z.string().max(2000) }))
  .handler(async ({ data, context }) => {
    const a = await getActor(context.user);
    if (!canWrite(a.role, 'complaints')) throw new ZiteError('FORBIDDEN', 'Not allowed');
    const c = await zite.complaints.findOne({ id: data.id });
    if (!c) throw new ZiteError('NOT_FOUND', 'Not found');
    await zite.complaints.update({ id: c.id, record: { status: data.status, response: data.response } });
    await audit(a, 'Complaints', `Complaint ${data.status}`, c.id);
    await notify({ title: `Your complaint: ${data.status}`, message: data.response.slice(0, 200) || c.subjectLine || '', category: 'Announcement', recipients: [c.submittedBy ?? []].flat(), link: '/requests' });
  });
