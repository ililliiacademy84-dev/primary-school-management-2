import { z } from 'zod';
import { signedInFn, ZiteError } from 'zitejs/start';
import { zite } from 'zitejs/db';
import { audit, first, getActor, requireRead, requireWrite, today } from './actor.server';
import { canRead } from './roles';

const d = (v: unknown) => (v ? String(v).slice(0, 10) : '');
const n = (v: unknown) => Number(v ?? 0);

async function nextNumber(table: 'Invoices' | 'Payments', field: string, prefix: string) {
  const { rows } = await zite.sql({
    query: `SELECT MAX(CAST(SUBSTRING("${field}" FROM ${prefix.length + 1}) AS INT)) AS n FROM "${table}" WHERE "${field}" ~ $1`,
    params: [`^${prefix}[0-9]+$`],
  });
  return n(rows[0]?.n) + 1;
}

export const getFinance = signedInFn({ method: 'GET', description: 'Invoices, payments, expenses and fee types' }).handler(async ({ context }) => {
  await requireRead(context.user, 'finance');
  const [inv, pay, exp, types] = await Promise.all([
    zite.sql({
      query: `SELECT i.id, i."invoiceNumber", i."billingPeriod", i."amount", i."discount", i."lateFee", i."amountPaid", i."status", i."issueDate", i."dueDate",
                MAX(s.id::text) AS "studentId", MAX(s."fullName") AS "studentName", MAX(s."studentNumber") AS "studentNumber", MAX(f."name") AS "feeName"
              FROM "Invoices" i LEFT JOIN "InvoicesStudents" l ON l."invoicesId" = i.id LEFT JOIN "Students" s ON s.id = l."studentsId"
              LEFT JOIN "FeeTypesInvoices" fl ON fl."invoicesId" = i.id LEFT JOIN "FeeTypes" f ON f.id = fl."feeTypesId"
              GROUP BY i.id ORDER BY i."issueDate" DESC NULLS LAST, i."invoiceNumber" DESC LIMIT 2000`,
    }),
    zite.sql({
      query: `SELECT p.id, p."receiptNumber", p."amount", p."method", p."paidOn", MAX(s.id::text) AS "studentId", MAX(s."fullName") AS "studentName", MAX(i."invoiceNumber") AS "invoiceNumber"
              FROM "Payments" p LEFT JOIN "PaymentsStudents" l ON l."paymentsId" = p.id LEFT JOIN "Students" s ON s.id = l."studentsId"
              LEFT JOIN "InvoicesPayments" il ON il."paymentsId" = p.id LEFT JOIN "Invoices" i ON i.id = il."invoicesId"
              GROUP BY p.id ORDER BY p."paidOn" DESC NULLS LAST LIMIT 2000`,
    }),
    zite.expenses.findAll({ sort: [{ field: 'expenseDate', direction: 'desc' }], limit: 2000 }),
    zite.feeTypes.findAll({ limit: 200 }),
  ]);
  return {
    invoices: inv.rows.map(r => ({
      id: String(r.id), number: String(r.invoiceNumber ?? ''), period: String(r.billingPeriod ?? ''), amount: n(r.amount), discount: n(r.discount),
      lateFee: n(r.lateFee), paid: n(r.amountPaid), status: String(r.status ?? 'Unpaid'), issueDate: d(r.issueDate), dueDate: d(r.dueDate),
      studentId: String(r.studentId ?? ''), studentName: String(r.studentName ?? ''), studentNumber: String(r.studentNumber ?? ''), feeName: String(r.feeName ?? ''),
    })),
    payments: pay.rows.map(r => ({
      id: String(r.id), number: String(r.receiptNumber ?? ''), amount: n(r.amount), method: String(r.method ?? ''), paidOn: String(r.paidOn ?? ''),
      studentId: String(r.studentId ?? ''), studentName: String(r.studentName ?? ''), invoiceNumber: String(r.invoiceNumber ?? ''),
    })),
    expenses: exp.records.map(e => ({ id: e.id, title: e.title ?? '', category: e.category ?? 'Other', amount: e.amount ?? 0, date: e.expenseDate ?? '', notes: e.notes ?? '' })),
    feeTypes: types.records.map(f => ({ id: f.id, name: f.name ?? '', amount: f.defaultAmount ?? 0, frequency: f.frequency ?? 'Monthly' })),
  };
});

export const saveFeeType = signedInFn({ method: 'POST', description: 'Create or update a fee type' })
  .validator(z.object({ id: z.string().optional(), name: z.string().min(2), amount: z.number().min(0), frequency: z.enum(['Monthly', 'Termly', 'Yearly', 'One-time']) }))
  .handler(async ({ data, context }) => {
    const a = await requireWrite(context.user, 'finance');
    const record = { name: data.name, defaultAmount: data.amount, frequency: data.frequency };
    const r = data.id ? await zite.feeTypes.update({ id: data.id, record }) : await zite.feeTypes.create({ record });
    await audit(a, 'Finance', 'Saved fee type', r.id, data.name);
  });

export const generateFees = signedInFn({ method: 'POST', description: 'Generate invoices for every active student in chosen classes' })
  .validator(z.object({
    feeTypeId: z.string(), classIds: z.array(z.string()).min(1), period: z.string().min(2), amount: z.number().positive(), dueDate: z.string().min(1),
  }))
  .handler(async ({ data, context }) => {
    const a = await requireWrite(context.user, 'finance');
    const fee = await zite.feeTypes.findOne({ id: data.feeTypeId });
    if (!fee) throw new ZiteError('NOT_FOUND', 'Fee type not found');
    const [students, existing] = await Promise.all([
      zite.sql({
        query: `SELECT DISTINCT s.id, s."fullName" FROM "Students" s JOIN "ClassesStudents" cs ON cs."studentsId" = s.id
                WHERE cs."classesId"::text = ANY($1::text[]) AND COALESCE(s."status",'Active') = 'Active'`,
        params: [data.classIds],
      }),
      zite.sql({
        query: `SELECT l."studentsId"::text AS sid FROM "Invoices" i JOIN "InvoicesStudents" l ON l."invoicesId" = i.id
                JOIN "FeeTypesInvoices" f ON f."invoicesId" = i.id
                WHERE f."feeTypesId"::text = $1 AND i."billingPeriod" = $2 AND COALESCE(i."status",'') <> 'Cancelled'`,
        params: [data.feeTypeId, data.period],
      }),
    ]);
    const skip = new Set(existing.rows.map(r => String(r.sid)));
    const todo = students.rows.filter(s => !skip.has(String(s.id)));
    let num = await nextNumber('Invoices', 'invoiceNumber', 'INV-');
    const records = todo.map(s => ({
      invoiceNumber: `INV-${String(num++).padStart(5, '0')}`, student: String(s.id), feeType: fee.id, billingPeriod: data.period,
      amount: data.amount, discount: 0, amountPaid: 0, lateFee: 0, issueDate: today(), dueDate: data.dueDate, status: 'Unpaid',
    }));
    for (let i = 0; i < records.length; i += 100) await zite.invoices.bulkCreate({ records: records.slice(i, i + 100) });
    await audit(a, 'Finance', 'Generated fees', fee.id, `${fee.name} ${data.period}: ${records.length} invoices, ${skip.size} skipped`);
    return { created: records.length, skipped: students.rows.length - records.length };
  });

export const updateInvoice = signedInFn({ method: 'POST', description: 'Change discount, late fee or cancel an invoice' })
  .validator(z.object({ id: z.string(), discount: z.number().min(0), lateFee: z.number().min(0), cancel: z.boolean() }))
  .handler(async ({ data, context }) => {
    const a = await requireWrite(context.user, 'finance');
    const inv = await zite.invoices.findOne({ id: data.id });
    if (!inv) throw new ZiteError('NOT_FOUND', 'No such invoice');
    const total = (inv.amount ?? 0) - data.discount + data.lateFee;
    const paid = inv.amountPaid ?? 0;
    const status = data.cancel ? 'Cancelled' : paid >= total ? 'Paid' : paid > 0 ? 'Partial' : 'Unpaid';
    await zite.invoices.update({ id: inv.id, record: { discount: data.discount, lateFee: data.lateFee, status } });
    await audit(a, 'Finance', data.cancel ? 'Cancelled invoice' : 'Adjusted invoice', inv.id, inv.invoiceNumber);
  });

export const recordPayment = signedInFn({ method: 'POST', description: 'Record a payment against an invoice' })
  .validator(z.object({ invoiceId: z.string(), amount: z.number().positive(), method: z.enum(['Cash', 'Bank Transfer', 'Mobile Money']) }))
  .handler(async ({ data, context }) => {
    const a = await requireWrite(context.user, 'finance');
    const inv = await zite.invoices.findOne({ id: data.invoiceId });
    if (!inv || inv.status === 'Cancelled') throw new ZiteError('NOT_FOUND', 'Invoice not found or cancelled');
    const total = (inv.amount ?? 0) - (inv.discount ?? 0) + (inv.lateFee ?? 0);
    const balance = total - (inv.amountPaid ?? 0);
    if (data.amount > balance + 0.001) throw new ZiteError('BAD_REQUEST', `Amount exceeds the balance of ${balance.toFixed(2)}`);
    const num = await nextNumber('Payments', 'receiptNumber', 'RCT-');
    const p = await zite.payments.create({
      record: {
        receiptNumber: `RCT-${String(num).padStart(5, '0')}`, invoice: inv.id, student: first(inv.student), amount: data.amount,
        method: data.method, paidOn: new Date().toISOString(), receivedBy: a.userId,
      },
    });
    const paid = (inv.amountPaid ?? 0) + data.amount;
    await zite.invoices.update({ id: inv.id, record: { amountPaid: paid, status: paid >= total - 0.001 ? 'Paid' : 'Partial' } });
    await audit(a, 'Finance', 'Recorded payment', p.id, `${inv.invoiceNumber}: ${data.amount}`);
    return { paymentId: p.id };
  });

export const saveExpense = signedInFn({ method: 'POST', description: 'Create or update an expense' })
  .validator(z.object({ id: z.string().optional(), title: z.string().min(2), category: z.string(), amount: z.number().positive(), date: z.string().min(1), notes: z.string() }))
  .handler(async ({ data, context }) => {
    const a = await requireWrite(context.user, 'finance');
    const record = { title: data.title, category: data.category, amount: data.amount, expenseDate: data.date, notes: data.notes, recordedBy: a.userId };
    const r = data.id ? await zite.expenses.update({ id: data.id, record }) : await zite.expenses.create({ record });
    await audit(a, 'Finance', 'Saved expense', r.id, `${data.title}: ${data.amount}`);
  });

export const deleteExpense = signedInFn({ method: 'POST', description: 'Delete an expense' })
  .validator(z.object({ id: z.string() }))
  .handler(async ({ data, context }) => {
    const a = await requireWrite(context.user, 'finance');
    await zite.expenses.delete({ id: data.id });
    await audit(a, 'Finance', 'Deleted expense', data.id);
  });

/** Everything needed to print a fee voucher (or receipt) for one student. Parents may read their own children's. */
export const getStudentBilling = signedInFn({ method: 'GET', description: 'Fee voucher / receipt data for one student' })
  .validator(z.object({ studentId: z.string(), paymentId: z.string().optional() }))
  .handler(async ({ data, context }) => {
    const a = await getActor(context.user);
    const allowed = canRead(a.role, 'finance') || canRead(a.role, 'documents') || a.studentIds.includes(data.studentId);
    if (!allowed) throw new ZiteError('FORBIDDEN', 'Not allowed');
    const s = await zite.students.findOne({ id: data.studentId });
    if (!s) throw new ZiteError('NOT_FOUND', 'No such student');
    const [inv, pays, cls, g] = await Promise.all([
      zite.sql({
        query: `SELECT i.id, i."invoiceNumber", i."billingPeriod", i."amount", i."discount", i."lateFee", i."amountPaid", i."status", i."dueDate", MAX(f."name") AS fee
                FROM "Invoices" i JOIN "InvoicesStudents" l ON l."invoicesId" = i.id
                LEFT JOIN "FeeTypesInvoices" fl ON fl."invoicesId" = i.id LEFT JOIN "FeeTypes" f ON f.id = fl."feeTypesId"
                WHERE l."studentsId"::text = $1 AND COALESCE(i."status",'') <> 'Cancelled' GROUP BY i.id ORDER BY i."dueDate" NULLS LAST`,
        params: [data.studentId],
      }),
      zite.sql({
        query: `SELECT p.id, p."receiptNumber", p."amount", p."method", p."paidOn", MAX(i."invoiceNumber") AS inv, MAX(i."billingPeriod") AS period,
                  MAX(u."name") AS "receivedBy"
                FROM "Payments" p JOIN "PaymentsStudents" l ON l."paymentsId" = p.id
                LEFT JOIN "InvoicesPayments" il ON il."paymentsId" = p.id LEFT JOIN "Invoices" i ON i.id = il."invoicesId"
                LEFT JOIN "ziteUsers" u ON u.id = p."receivedBy"->>0
                WHERE l."studentsId"::text = $1 GROUP BY p.id ORDER BY p."paidOn" DESC`,
        params: [data.studentId],
      }),
      first(s.class) ? zite.classes.findOne({ id: first(s.class)! }) : null,
      first(s.guardian) ? zite.guardians.findOne({ id: first(s.guardian)! }) : null,
    ]);
    return {
      student: { id: s.id, name: s.fullName ?? '', number: s.studentNumber ?? '', className: cls?.name ?? '', guardian: g?.fullName ?? '', guardianPhone: g?.phone ?? '' },
      invoices: inv.rows.map(r => ({
        id: String(r.id), number: String(r.invoiceNumber ?? ''), period: String(r.billingPeriod ?? ''), fee: String(r.fee ?? ''),
        total: n(r.amount) - n(r.discount) + n(r.lateFee), paid: n(r.amountPaid), status: String(r.status ?? ''), dueDate: d(r.dueDate),
      })),
      payments: pays.rows.map(r => ({
        id: String(r.id), number: String(r.receiptNumber ?? ''), amount: n(r.amount), method: String(r.method ?? ''), paidOn: String(r.paidOn ?? ''),
        invoice: String(r.inv ?? ''), period: String(r.period ?? ''), receivedBy: String(r.receivedBy ?? ''),
      })),
    };
  });
