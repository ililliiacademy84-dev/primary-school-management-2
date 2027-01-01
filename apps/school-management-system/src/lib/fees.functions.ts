import { z } from 'zod';
import { signedInFn, ZiteError } from 'zitejs/start';
import { zite } from 'zitejs/db';
import { audit, first, requireRead, requireWrite, today } from './actor.server';

const n = (v: unknown) => Number(v ?? 0);
const d = (v: unknown) => (v ? String(v).slice(0, 10) : '');

export const getFamilyBalances = signedInFn({ method: 'GET', description: 'Open invoices grouped by family (guardian) for combined vouchers' }).handler(async ({ context }) => {
  await requireRead(context.user, 'finance');
  const { rows } = await zite.sql({
    query: `SELECT g.id AS gid, g."fullName" AS guardian, g."phone", s."fullName" AS student, s."studentNumber" AS num,
              i."invoiceNumber", i."billingPeriod", i."dueDate",
              COALESCE(i."amount",0) - COALESCE(i."discount",0) + COALESCE(i."lateFee",0) - COALESCE(i."amountPaid",0) AS balance
            FROM "Invoices" i JOIN "InvoicesStudents" l ON l."invoicesId" = i.id JOIN "Students" s ON s.id = l."studentsId"
            JOIN "GuardiansStudents" gs ON gs."studentsId" = s.id JOIN "Guardians" g ON g.id = gs."guardiansId"
            WHERE i."status" IN ('Unpaid','Partial') ORDER BY g."fullName", s."fullName", i."dueDate" LIMIT 5000`,
  });
  const fams = new Map<string, { id: string; guardian: string; phone: string; students: Set<string>; items: { student: string; number: string; period: string; due: string; balance: number }[] }>();
  for (const r of rows) {
    const id = String(r.gid);
    const f = fams.get(id) ?? { id, guardian: String(r.guardian ?? ''), phone: String(r.phone ?? ''), students: new Set(), items: [] };
    f.students.add(String(r.student ?? ''));
    f.items.push({ student: String(r.student ?? ''), number: String(r.invoiceNumber ?? ''), period: String(r.billingPeriod ?? ''), due: d(r.dueDate), balance: n(r.balance) });
    fams.set(id, f);
  }
  return [...fams.values()].map(f => ({ ...f, students: [...f.students], total: f.items.reduce((t, i) => t + i.balance, 0) }));
});

export const applyLateFees = signedInFn({ method: 'POST', description: 'Add late fees to overdue unpaid invoices' })
  .validator(z.object({ mode: z.enum(['flat', 'perDay']), amount: z.number().positive().max(100000), graceDays: z.number().int().min(0).max(90), maxFee: z.number().min(0).optional() }))
  .handler(async ({ data, context }) => {
    const a = await requireWrite(context.user, 'finance');
    const { records } = await zite.invoices.findAll({ fields: ['dueDate', 'lateFee', 'invoiceNumber', 'status'], limit: 2000 });
    const now = Date.parse(today());
    let changed = 0;
    for (const inv of records) {
      if (!inv.dueDate || (inv.status !== 'Unpaid' && inv.status !== 'Partial')) continue;
      const late = Math.floor((now - Date.parse(String(inv.dueDate).slice(0, 10))) / 86400000) - data.graceDays;
      if (late <= 0) continue;
      let fee = data.mode === 'flat' ? data.amount : late * data.amount;
      if (data.maxFee) fee = Math.min(fee, data.maxFee);
      if (fee <= (inv.lateFee ?? 0)) continue; // never lower or double-charge
      await zite.invoices.update({ id: inv.id, record: { lateFee: fee } });
      changed++;
    }
    await audit(a, 'Finance', 'Applied late fees', '', `${changed} invoices (${data.mode} ${data.amount}, grace ${data.graceDays}d)`);
    return { changed };
  });

export const submitPaymentUpload = signedInFn({ method: 'POST', description: 'Record an outside payment with its uploaded receipt for review' })
  .validator(z.object({ invoiceNumber: z.string().min(1), amount: z.number().positive(), paidOn: z.string().min(1), method: z.enum(['Bank Transfer', 'Mobile Money', 'Cash']), reference: z.string(), receiptUrl: z.string().url() }))
  .handler(async ({ data, context }) => {
    const a = await requireWrite(context.user, 'finance');
    const inv = await zite.invoices.findOne({ filters: { invoiceNumber: data.invoiceNumber }, fields: ['student', 'status'] });
    if (!inv || inv.status === 'Cancelled') throw new ZiteError('NOT_FOUND', 'No open invoice with that number');
    const s = first(inv.student) ? await zite.students.findOne({ id: first(inv.student)!, fields: ['fullName'] }) : null;
    const r = await zite.paymentUploads.create({ record: {
      reference: data.reference, invoiceNumber: data.invoiceNumber, studentName: s?.fullName ?? '', amount: data.amount,
      paidOn: data.paidOn, method: data.method, receipt: [{ url: data.receiptUrl }], status: 'Pending',
    } });
    await audit(a, 'Finance', 'Uploaded receipt', r.id, data.invoiceNumber);
  });

export const reviewPaymentUpload = signedInFn({ method: 'POST', description: 'Approve an uploaded receipt (records the payment) or reject it' })
  .validator(z.object({ id: z.string(), approve: z.boolean(), note: z.string().max(500) }))
  .handler(async ({ data, context }) => {
    const a = await requireWrite(context.user, 'finance');
    const up = await zite.paymentUploads.findOne({ id: data.id });
    if (!up) throw new ZiteError('NOT_FOUND', 'Upload not found');
    if (up.status !== 'Pending') throw new ZiteError('CONFLICT', 'Already reviewed');
    if (data.approve) {
      const inv = await zite.invoices.findOne({ filters: { invoiceNumber: up.invoiceNumber ?? '' } });
      if (!inv || inv.status === 'Cancelled') throw new ZiteError('NOT_FOUND', 'Invoice not found or cancelled');
      const total = (inv.amount ?? 0) - (inv.discount ?? 0) + (inv.lateFee ?? 0);
      const amount = up.amount ?? 0;
      if (amount > total - (inv.amountPaid ?? 0) + 0.001) throw new ZiteError('BAD_REQUEST', 'Amount exceeds the invoice balance');
      const { rows } = await zite.sql({ query: `SELECT MAX(CAST(SUBSTRING("receiptNumber" FROM 5) AS INT)) AS n FROM "Payments" WHERE "receiptNumber" ~ '^RCT-[0-9]+$'` });
      const method = up.method === 'Cash' ? 'Cash' : up.method === 'Mobile Money' ? 'Mobile Money' : 'Bank Transfer';
      await zite.payments.create({ record: {
        receiptNumber: `RCT-${String(n(rows[0]?.n) + 1).padStart(5, '0')}`, invoice: inv.id, student: first(inv.student), amount,
        method, paidOn: new Date(up.paidOn ?? today()).toISOString(), receivedBy: a.userId,
      } });
      const paid = (inv.amountPaid ?? 0) + amount;
      await zite.invoices.update({ id: inv.id, record: { amountPaid: paid, status: paid >= total - 0.001 ? 'Paid' : 'Partial' } });
    }
    await zite.paymentUploads.update({ id: up.id, record: { status: data.approve ? 'Approved' : 'Rejected', reviewNote: data.note } });
    await audit(a, 'Finance', data.approve ? 'Approved receipt' : 'Rejected receipt', up.id, up.invoiceNumber ?? '');
  });

export const listPaymentUploads = signedInFn({ method: 'GET', description: 'Uploaded receipts for outside payments, newest first' }).handler(async ({ context }) => {
  await requireRead(context.user, 'finance');
  const { records } = await zite.paymentUploads.findAll({ sort: [{ field: 'paidOn', direction: 'desc' }], limit: 500 });
  return records.map(r => ({
    id: r.id, reference: r.reference ?? '', studentName: r.studentName ?? '', invoiceNumber: r.invoiceNumber ?? '', amount: r.amount ?? 0,
    paidOn: d(r.paidOn), method: r.method ?? '', receiptUrl: r.receipt?.[0]?.url ?? '', status: r.status ?? 'Pending', note: r.reviewNote ?? '',
  }));
});
