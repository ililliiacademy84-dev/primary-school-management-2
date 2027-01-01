import { z } from 'zod';
import { signedInFn, ZiteError } from 'zitejs/start';
import { zite } from 'zitejs/db';
import { audit, first, getActor, today } from './actor.server';
import { canRead, canWrite, TEACHING_ROLES, type Role } from './roles';
import { isFamily } from './family.server';
import { numSetting } from './settings.server';
import { RESOURCES, RESOURCE_KEYS, type FieldDef, type ResourceKey, type Row } from './resources';

type Rec = Record<string, unknown> & { id: string };
type Tbl = {
  findAll: (a: { limit: number }) => Promise<{ records: Rec[] }>;
  findOne: (a: { id: string }) => Promise<Rec | null>;
  create: (a: { record: Record<string, unknown> }) => Promise<Rec>;
  update: (a: { id: string; record: Record<string, unknown> }) => Promise<Rec>;
  delete: (a: { id: string }) => Promise<unknown>;
};
const table = (r: ResourceKey) => (zite as unknown as Record<string, Tbl>)[RESOURCES[r].table];
const FAMILY_READ: ResourceKey[] = ['notices', 'onlineClasses'];

function shape(r: ResourceKey, rec: Rec): Row {
  const out: Row = { id: rec.id };
  for (const f of (RESOURCES[r].fields as FieldDef[])) {
    const v = rec[f.key];
    if (f.kind === 'staff') out[f.key] = first(v as string | string[] | null);
    else if (f.kind === 'date') out[f.key] = v ? String(v).slice(0, 10) : '';
    else if (f.kind === 'number') out[f.key] = typeof v === 'number' ? v : null;
    else if (f.kind === 'checkbox') out[f.key] = !!v;
    else out[f.key] = v == null ? '' : String(v);
  }
  return out;
}

export const listResource = signedInFn({ method: 'GET', description: 'List records of a school operations module' })
  .validator(z.object({ resource: z.enum(RESOURCE_KEYS) }))
  .handler(async ({ data, context }) => {
    const a = await getActor(context.user);
    const def = RESOURCES[data.resource];
    const family = isFamily(a);
    if (!(canRead(a.role, def.module) || (family && FAMILY_READ.includes(data.resource)))) throw new ZiteError('FORBIDDEN', 'No access');
    const { records } = await table(data.resource).findAll({ limit: 2000 });
    let rows = records.map(r => shape(data.resource, r));
    if (data.resource === 'notices' && !canWrite(a.role, 'notices')) {
      const mine = family ? (a.role === 'Parent' ? 'Parents' : 'Students') : 'Staff';
      rows = rows.filter(n => !n.audience || n.audience === 'Everyone' || n.audience === mine);
    }
    return { rows, canEdit: canWrite(a.role, def.module) };
  });

export const saveResource = signedInFn({ method: 'POST', description: 'Create or update a record in a school operations module' })
  .validator(z.object({ resource: z.enum(RESOURCE_KEYS), id: z.string().optional(), values: z.record(z.string(), z.union([z.string(), z.number(), z.boolean(), z.null()])) }))
  .handler(async ({ data, context }) => {
    const a = await getActor(context.user);
    const def = RESOURCES[data.resource];
    if (!canWrite(a.role, def.module)) throw new ZiteError('FORBIDDEN', 'You are not allowed to make changes here');
    const record: Record<string, unknown> = {};
    for (const f of (def.fields as FieldDef[])) {
      if (!(f.key in data.values)) continue;
      let v = data.values[f.key];
      if (f.kind === 'number') v = v === '' || v == null ? null : Number(v);
      if (f.kind === 'checkbox') v = !!v;
      if (typeof v === 'string' && f.kind !== 'textarea') v = v.trim();
      if (f.required && (v === '' || v == null)) throw new ZiteError('BAD_REQUEST', `${f.label} is required`);
      record[f.key] = v === '' ? null : v;
    }
    if (data.resource === 'salaryPayments') {
      const n = (k: string) => Number(record[k] ?? 0) || 0;
      record.netPay = n('basic') + n('allowances') - n('deductions') - n('loanDeduction');
    }
    if (data.resource === 'installmentPlans' && !record.schedule) {
      const total = Number(record.totalAmount ?? 0), count = Math.max(1, Math.min(52, Number(record.installments ?? 1)));
      const start = record.startDate ? new Date(`${record.startDate}T00:00:00Z`) : new Date();
      const each = Math.round((total / count) * 100) / 100;
      record.schedule = Array.from({ length: count }, (_, i) => {
        const dt = new Date(start);
        if (record.frequency === 'Weekly') dt.setUTCDate(dt.getUTCDate() + 7 * i); else dt.setUTCMonth(dt.getUTCMonth() + i);
        const amt = i === count - 1 ? Math.round((total - each * (count - 1)) * 100) / 100 : each;
        return `${i + 1}. ${dt.toISOString().slice(0, 10)} — ${amt.toFixed(2)}`;
      }).join('\n');
    }
    const t = table(data.resource);
    if (data.resource === 'markReviews') {
      const prev = data.id ? await t.findOne({ id: data.id }) : null;
      const from = String(prev?.status ?? ''), to = String(record.status ?? from ?? 'Draft') || 'Draft';
      const teacher = TEACHING_ROLES.includes(a.role as Role);
      if (teacher && !['Draft', 'Submitted'].includes(to)) throw new ZiteError('FORBIDDEN', 'Teachers can only save or submit marks; a coordinator approves them');
      if (teacher && ['Approved', 'Locked', 'Published'].includes(from)) throw new ZiteError('FORBIDDEN', 'These marks are approved or locked; ask the coordinator to reopen them');
      if (to === 'Approved' && from !== 'Submitted' && from !== 'Approved') throw new ZiteError('BAD_REQUEST', 'Only submitted marks can be approved');
      if (to === 'Locked' && !['Approved', 'Locked'].includes(from)) throw new ZiteError('BAD_REQUEST', 'Approve the marks before locking them');
      if (to === 'Published' && !['Locked', 'Published'].includes(from)) throw new ZiteError('BAD_REQUEST', 'Lock the marks before publishing');
      if (to === 'Returned' && !record.reviewerComments) throw new ZiteError('BAD_REQUEST', 'Add comments explaining what to correct');
      record.status = to;
      const line = from !== to ? `${today()} — ${from || 'New'} → ${to} by ${context.user.name || context.user.email}` : '';
      record.history = [String(prev?.history ?? ''), line].filter(Boolean).join('\n');
    }
    const r = data.id ? await t.update({ id: data.id, record }) : await t.create({ record });
    await audit(a, def.title, data.id ? 'Updated' : 'Created', r.id);
    return { id: r.id };
  });

export const deleteResource = signedInFn({ method: 'POST', description: 'Delete a record from a school operations module' })
  .validator(z.object({ resource: z.enum(RESOURCE_KEYS), id: z.string() }))
  .handler(async ({ data, context }) => {
    const a = await getActor(context.user);
    if (!canWrite(a.role, RESOURCES[data.resource].module)) throw new ZiteError('FORBIDDEN', 'Not allowed');
    const def = RESOURCES[data.resource];
    const rec = await table(data.resource).findOne({ id: data.id });
    if (!rec) throw new ZiteError('NOT_FOUND', 'Record not found');
    const snapshot: Record<string, unknown> = {};
    for (const f of (def.fields as FieldDef[])) if (rec[f.key] !== undefined) snapshot[f.key] = f.kind === 'staff' ? first(rec[f.key] as string | string[] | null) : rec[f.key];
    const labelField = (def.fields as FieldDef[])[0].key;
    await zite.recycleBin.create({ record: {
      label: String(rec[labelField] ?? def.singular), resource: data.resource, moduleTitle: def.title, originalId: rec.id,
      data: JSON.stringify(snapshot), deletedBy: a.name, deletedAt: new Date().toISOString(),
    } });
    await table(data.resource).delete({ id: data.id });
    await audit(a, def.title, 'Deleted (to recycle bin)', data.id);
  });

// ---------- Point of sale ----------
export const recordSale = signedInFn({ method: 'POST', description: 'Sell products at the school shop and reduce stock' })
  .validator(z.object({
    items: z.array(z.object({ productId: z.string(), qty: z.number().int().positive() })).min(1),
    paymentMethod: z.enum(['Cash', 'Mobile Money', 'Bank', 'Card']), customer: z.string().max(120).optional(),
  }))
  .handler(async ({ data, context }) => {
    const a = await getActor(context.user);
    if (!canWrite(a.role, 'inventory')) throw new ZiteError('FORBIDDEN', 'Not allowed');
    const products = await Promise.all(data.items.map(i => zite.products.findOne({ id: i.productId })));
    let total = 0;
    const lines: string[] = [];
    data.items.forEach((i, k) => {
      const p = products[k];
      if (!p) throw new ZiteError('NOT_FOUND', 'Product not found');
      if ((p.stockQuantity ?? 0) < i.qty) throw new ZiteError('CONFLICT', `Only ${p.stockQuantity ?? 0} × ${p.name} left`);
      total += (p.price ?? 0) * i.qty;
      lines.push(`${i.qty} × ${p.name} @ ${p.price ?? 0}`);
    });
    await Promise.all(data.items.map((i, k) => zite.products.update({ id: i.productId, record: { stockQuantity: (products[k]!.stockQuantity ?? 0) - i.qty } })));
    const receiptNo = `RC-${Date.now().toString(36).toUpperCase()}`;
    const s = await zite.sales.create({ record: { receiptNo, saleDate: today(), items: lines.join('\n'), total, paymentMethod: data.paymentMethod, customer: data.customer || null } });
    await audit(a, 'Point of sale', 'Sale', s.id, `${receiptNo} ${total}`);
    return { receiptNo, total, lines };
  });

// ---------- Payroll ----------
export const generateSalaries = signedInFn({ method: 'POST', description: 'Create pending salary slips for all active staff for a month' })
  .validator(z.object({ month: z.string().regex(/^\d{4}-\d{2}$/) }))
  .handler(async ({ data, context }) => {
    const a = await getActor(context.user);
    if (!canWrite(a.role, 'payroll')) throw new ZiteError('FORBIDDEN', 'Not allowed');
    const [staff, slips, loans] = await Promise.all([
      zite.staffMembers.findAll({ limit: 1000 }), zite.salaryPayments.findAll({ limit: 2000 }), zite.staffLoans.findAll({ limit: 1000 }),
    ]);
    const done = new Set(slips.records.filter(s => s.month === data.month).map(s => first(s.staff)));
    const last = new Map<string, { basic: number; allowances: number }>();
    for (const s of [...slips.records].sort((x, y) => (x.month ?? '').localeCompare(y.month ?? ''))) {
      const id = first(s.staff);
      if (id) last.set(id, { basic: s.basic ?? 0, allowances: s.allowances ?? 0 });
    }
    const records = staff.records
      .filter(s => (s.status ?? 'Active') === 'Active' && !done.has(s.id))
      .map(s => {
        const prev = last.get(s.id) ?? { basic: 0, allowances: 0 };
        const loan = loans.records.filter(l => first(l.staff) === s.id && l.status !== 'Settled')
          .reduce((t, l) => t + Math.min(l.monthlyInstallment ?? 0, l.balance ?? 0), 0);
        return { reference: `SAL-${data.month}-${s.staffNumber ?? s.id.slice(0, 4)}`, staff: s.id, month: data.month, basic: prev.basic, allowances: prev.allowances,
          deductions: 0, loanDeduction: loan, netPay: prev.basic + prev.allowances - loan, status: 'Pending' };
      });
    for (let i = 0; i < records.length; i += 100) await zite.salaryPayments.bulkCreate({ records: records.slice(i, i + 100) });
    await audit(a, 'Payroll', 'Generated salaries', undefined, `${data.month}: ${records.length}`);
    return { created: records.length };
  });

export const paySalary = signedInFn({ method: 'POST', description: 'Mark a salary slip paid and reduce the staff member’s loan balance' })
  .validator(z.object({ id: z.string() }))
  .handler(async ({ data, context }) => {
    const a = await getActor(context.user);
    if (!canWrite(a.role, 'payroll')) throw new ZiteError('FORBIDDEN', 'Not allowed');
    const slip = await zite.salaryPayments.findOne({ id: data.id });
    if (!slip) throw new ZiteError('NOT_FOUND', 'Salary not found');
    if (slip.status === 'Paid') throw new ZiteError('CONFLICT', 'Already paid');
    let left = slip.loanDeduction ?? 0;
    if (left > 0) {
      const { records } = await zite.staffLoans.findAll({ limit: 1000 });
      for (const l of records.filter(l => first(l.staff) === first(slip.staff) && l.status !== 'Settled')) {
        if (left <= 0) break;
        const take = Math.min(left, l.balance ?? 0);
        left -= take;
        const balance = (l.balance ?? 0) - take;
        await zite.staffLoans.update({ id: l.id, record: { balance, status: balance <= 0 ? 'Settled' : 'Active' } });
      }
    }
    await zite.salaryPayments.update({ id: data.id, record: { status: 'Paid', paidDate: today() } });
    await audit(a, 'Payroll', 'Paid salary', data.id);
  });

// ---------- Fee increment / decrement ----------
export const adjustFees = signedInFn({ method: 'POST', description: 'Raise or lower fee type amounts by a percentage or a fixed amount' })
  .validator(z.object({ feeTypeIds: z.array(z.string()).min(1), direction: z.enum(['increase', 'decrease']), mode: z.enum(['percent', 'amount']), value: z.number().positive() }))
  .handler(async ({ data, context }) => {
    const a = await getActor(context.user);
    if (!canWrite(a.role, 'finance')) throw new ZiteError('FORBIDDEN', 'Not allowed');
    const sign = data.direction === 'increase' ? 1 : -1;
    for (const id of data.feeTypeIds) {
      const f = await zite.feeTypes.findOne({ id });
      if (!f) continue;
      const cur = f.defaultAmount ?? 0;
      const next = Math.max(0, Math.round((cur + sign * (data.mode === 'percent' ? (cur * data.value) / 100 : data.value)) * 100) / 100);
      await zite.feeTypes.update({ id, record: { defaultAmount: next } });
    }
    await audit(a, 'Finance', `Fee ${data.direction}`, undefined, `${data.value}${data.mode === 'percent' ? '%' : ''} on ${data.feeTypeIds.length} types`);
  });

// ---------- Staff options for pickers ----------
export const staffOptions = signedInFn({ method: 'GET', description: 'Staff names for payroll pickers' }).handler(async ({ context }) => {
  const a = await getActor(context.user);
  if (!a.staffId) throw new ZiteError('FORBIDDEN', 'Staff only');
  const { records } = await zite.staffMembers.findAll({ limit: 1000 });
  return records.map(s => ({ id: s.id, name: `${s.fullName ?? ''}${s.staffNumber ? ` (${s.staffNumber})` : ''}` })).sort((x, y) => x.name.localeCompare(y.name));
});

// ---------- Library desk ----------
export const issueBook = signedInFn({ method: 'POST', description: 'Lend a library book to a student or staff member' })
  .validator(z.object({ bookId: z.string(), borrower: z.string().min(2).max(120), borrowerType: z.enum(['Student', 'Staff']), days: z.number().int().min(1).max(90) }))
  .handler(async ({ data, context }) => {
    const a = await getActor(context.user);
    if (!canWrite(a.role, 'library')) throw new ZiteError('FORBIDDEN', 'Not allowed');
    const book = await zite.libraryBooks.findOne({ id: data.bookId });
    if (!book) throw new ZiteError('NOT_FOUND', 'Book not found');
    if ((book.availableCopies ?? 0) <= 0) throw new ZiteError('CONFLICT', 'No copies available');
    const due = new Date(Date.now() + data.days * 86400000).toISOString().slice(0, 10);
    await zite.libraryBooks.update({ id: book.id, record: { availableCopies: (book.availableCopies ?? 0) - 1 } });
    const r = await zite.libraryIssues.create({ record: { bookTitle: book.title, bookId: book.id, borrower: data.borrower.trim(), borrowerType: data.borrowerType, issueDate: today(), dueDate: due, status: 'Issued', fine: 0 } });
    await audit(a, 'Library', 'Issued book', r.id, `${book.title} → ${data.borrower}`);
    return { dueDate: due };
  });

export const returnBook = signedInFn({ method: 'POST', description: 'Take back a library book and work out any late fine' })
  .validator(z.object({ issueId: z.string(), lost: z.boolean().optional() }))
  .handler(async ({ data, context }) => {
    const a = await getActor(context.user);
    if (!canWrite(a.role, 'library')) throw new ZiteError('FORBIDDEN', 'Not allowed');
    const issue = await zite.libraryIssues.findOne({ id: data.issueId });
    if (!issue) throw new ZiteError('NOT_FOUND', 'Issue not found');
    if (issue.status !== 'Issued') throw new ZiteError('CONFLICT', 'Already closed');
    const late = issue.dueDate ? Math.max(0, Math.floor((Date.parse(today()) - Date.parse(issue.dueDate)) / 86400000)) : 0;
    const fine = late * (await numSetting('libraryFinePerDay'));
    await zite.libraryIssues.update({ id: issue.id, record: { status: data.lost ? 'Lost' : 'Returned', returnDate: today(), fine } });
    if (!data.lost && issue.bookId) {
      const book = await zite.libraryBooks.findOne({ id: issue.bookId });
      if (book) await zite.libraryBooks.update({ id: book.id, record: { availableCopies: Math.min(book.totalCopies ?? 999, (book.availableCopies ?? 0) + 1) } });
    }
    await audit(a, 'Library', data.lost ? 'Marked lost' : 'Returned book', issue.id, `fine ${fine}`);
    return { fine, late };
  });
