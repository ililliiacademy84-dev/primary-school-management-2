import { z } from 'zod';
import { signedInFn, ZiteError } from 'zitejs/start';
import { zite } from 'zitejs/db';
import { audit, first, getActor, notify } from './actor.server';

async function familyActor(user: Parameters<typeof getActor>[0]) {
  const a = await getActor(user);
  if (a.role !== 'Parent' && a.role !== 'Student') throw new ZiteError('FORBIDDEN', 'Only parents and students can do this here');
  return a;
}

export const parentUploadReceipt = signedInFn({ method: 'POST', description: "A parent uploads a receipt for a payment made outside school against their child's invoice" })
  .validator(z.object({ invoiceNumber: z.string().min(1), amount: z.number().positive(), paidOn: z.string().min(1), method: z.enum(['Bank Transfer', 'Mobile Money', 'Cash']), reference: z.string().max(120), receiptUrl: z.string().url() }))
  .handler(async ({ data, context }) => {
    const a = await familyActor(context.user);
    const inv = await zite.invoices.findOne({ filters: { invoiceNumber: data.invoiceNumber }, fields: ['student', 'status'] });
    const sid = first(inv?.student);
    if (!inv || !sid || !a.studentIds.includes(sid) || inv.status === 'Cancelled') throw new ZiteError('NOT_FOUND', 'No open invoice with that number for your child');
    const s = await zite.students.findOne({ id: sid, fields: ['fullName'] });
    const r = await zite.paymentUploads.create({ record: {
      reference: data.reference, invoiceNumber: data.invoiceNumber, studentName: s?.fullName ?? '', amount: data.amount,
      paidOn: data.paidOn, method: data.method, receipt: [{ url: data.receiptUrl }], status: 'Pending',
    } });
    await audit(a, 'Finance', 'Parent uploaded receipt', r.id, data.invoiceNumber);
    await notify({ title: 'Payment receipt to review', message: `${s?.fullName ?? 'A student'} · ${data.invoiceNumber} · ${data.amount}`, category: 'Finance', roles: ['Accountant', 'Super Administrator'], link: '/modules/fees' });
  });

export const parentRequestMeeting = signedInFn({ method: 'POST', description: 'A parent requests a meeting with the school about their child' })
  .validator(z.object({ studentId: z.string(), preferredAt: z.string().min(1), mode: z.enum(['In person', 'Phone', 'Online']), teacher: z.string().max(120), agenda: z.string().min(3).max(1000) }))
  .handler(async ({ data, context }) => {
    const a = await familyActor(context.user);
    if (!a.studentIds.includes(data.studentId)) throw new ZiteError('NOT_FOUND', 'No such child');
    const s = await zite.students.findOne({ id: data.studentId, fields: ['fullName'] });
    const r = await zite.parentMeetings.create({ record: {
      studentName: s?.fullName ?? '', parentName: a.name, teacher: data.teacher, meetingAt: data.preferredAt, mode: data.mode, status: 'Requested', agenda: data.agenda,
    } });
    await audit(a, 'Meetings', 'Parent requested meeting', r.id);
    await notify({ title: 'New meeting request', message: `${a.name} about ${s?.fullName ?? ''}`, category: 'Announcement', roles: ['Principal', 'Homeroom Teacher', 'Super Administrator'], link: '/modules/meetings' });
  });
