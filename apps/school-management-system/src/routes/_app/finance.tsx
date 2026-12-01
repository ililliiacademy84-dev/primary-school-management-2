import { createFileRoute } from '@tanstack/react-router';
import { queryOptions, useMutation, useQueryClient, useSuspenseQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Banknote, FileText, Plus, Printer, Receipt, Trash2, Wallet } from 'lucide-react';
import { Button } from '@project/components/ui/button';
import { Input } from '@project/components/ui/input';
import { Checkbox } from '@project/components/ui/checkbox';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@project/components/ui/tabs';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@project/components/ui/dialog';
import { deleteExpense, generateFees, getFinance, recordPayment, saveExpense, saveFeeType, updateInvoice } from '../../lib/finance.functions';
import { lookupsQuery, sessionQuery } from '../../lib/queries';
import { canWrite } from '../../lib/roles';
import { fmtDate, fmtDateTime, money, todayISO } from '../../lib/format';
import { printReceipt, printVoucher } from '../../lib/billing';
import { DataTable, type Column } from '../../components/DataTable';
import { Confirm, DateField, Field, PageHeader, StatTile, StatusBadge } from '../../components/kit';
import { Pick } from '../../components/ScopeFilters';
import { AdjustFeesButton } from '../../components/AdjustFees';

const financeQuery = queryOptions({ queryKey: ['invoices', 'finance'], queryFn: () => getFinance() });

export const Route = createFileRoute('/_app/finance')({
  head: () => ({ meta: [{ title: 'Fees & Expenses' }] }),
  loader: ({ context }) => Promise.all([context.queryClient.query(financeQuery), context.queryClient.query(lookupsQuery)]),
  component: FinancePage,
});

type F = Awaited<ReturnType<typeof getFinance>>;
type Inv = F['invoices'][number];

function useInvalidate() {
  const qc = useQueryClient();
  return async () => { await qc.invalidateQueries({ queryKey: ['invoices'] }); qc.invalidateQueries({ queryKey: ['dashboard'] }); qc.invalidateQueries({ queryKey: ['students'] }); };
}

function FinancePage() {
  const { data } = useSuspenseQuery(financeQuery);
  const { data: session } = useSuspenseQuery(sessionQuery);
  const qc = useQueryClient();
  const cur = session.school.currency;
  const can = canWrite(session.actor.role, 'finance');
  const [gen, setGen] = useState(false);
  const [pay, setPay] = useState<Inv | null>(null);
  const [exp, setExp] = useState<F['expenses'][number] | 'new' | null>(null);
  const [fee, setFee] = useState<F['feeTypes'][number] | 'new' | null>(null);
  const [status, setStatus] = useState<string>();
  const open = data.invoices.filter(i => i.status === 'Unpaid' || i.status === 'Partial');
  const dues = open.reduce((s, i) => s + i.amount - i.discount + i.lateFee - i.paid, 0);
  const month = todayISO().slice(0, 7);
  const incomeMonth = data.payments.filter(p => p.paidOn.slice(0, 7) === month).reduce((s, p) => s + p.amount, 0);
  const expenseMonth = data.expenses.filter(e => e.date.slice(0, 7) === month).reduce((s, e) => s + e.amount, 0);

  const invCols = useMemo<Column<Inv>[]>(() => [
    { key: 'no', header: 'Invoice', sort: r => r.number, cell: r => <span className="font-mono text-xs">{r.number}</span> },
    { key: 'student', header: 'Student', sort: r => r.studentName, cell: r => <div><div className="font-medium">{r.studentName}</div><div className="text-xs text-muted-foreground">{r.studentNumber}</div></div> },
    { key: 'fee', header: 'Fee', sort: r => r.period, cell: r => `${r.feeName} · ${r.period}` },
    { key: 'amt', header: 'Amount', sort: r => r.amount - r.discount + r.lateFee, cell: r => money(r.amount - r.discount + r.lateFee, cur) },
    { key: 'paid', header: 'Paid', sort: r => r.paid, cell: r => money(r.paid, cur) },
    { key: 'due', header: 'Due', sort: r => r.dueDate, cell: r => fmtDate(r.dueDate), className: 'hidden lg:table-cell' },
    { key: 'status', header: 'Status', sort: r => r.status, cell: r => <StatusBadge value={r.status} /> },
    {
      key: 'act', header: '', cell: r => (
        <div className="flex gap-1 justify-end" onClick={e => e.stopPropagation()}>
          <Button size="sm" variant="ghost" onClick={() => printVoucher(qc, session.school, r.studentId)}><Printer className="h-3.5 w-3.5 me-1" />Voucher</Button>
          {can && (r.status === 'Unpaid' || r.status === 'Partial') && <Button size="sm" variant="outline" onClick={() => setPay(r)}>Pay</Button>}
        </div>
      ),
    },
  ], [cur, can, qc, session.school]);

  return (
    <div>
      <PageHeader title="Fees & Expenses" icon={Wallet}
        actions={can && <><Button variant="outline" onClick={() => setGen(true)}><FileText className="h-4 w-4 me-2" />Generate monthly fees</Button><Button onClick={() => setExp('new')}><Plus className="h-4 w-4 me-2" />Record expense</Button></>} />
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-5">
        <StatTile value={money(dues, cur)} label="Outstanding dues" tone="red" icon={Receipt} />
        <StatTile value={open.length} label="Unpaid invoices" tone="amber" icon={FileText} />
        <StatTile value={money(incomeMonth, cur)} label="Income this month" tone="green" icon={Banknote} />
        <StatTile value={money(expenseMonth, cur)} label="Expense this month" tone="dark" icon={Wallet} />
      </div>
      <Tabs defaultValue="invoices">
        <TabsList><TabsTrigger value="invoices">Invoices</TabsTrigger><TabsTrigger value="payments">Payments</TabsTrigger><TabsTrigger value="expenses">Expenses</TabsTrigger><TabsTrigger value="types">Fee types</TabsTrigger></TabsList>
        <TabsContent value="invoices">
          <DataTable rows={data.invoices.filter(i => !status || i.status === status)} columns={invCols} searchText={r => `${r.number} ${r.studentName} ${r.studentNumber} ${r.period}`}
            toolbar={<Pick value={status} onChange={setStatus} placeholder="Status" allLabel="All statuses" options={['Unpaid', 'Partial', 'Paid', 'Cancelled'].map(s => ({ id: s, name: s }))} />}
            onRowClick={can ? r => setPay(r) : undefined} />
        </TabsContent>
        <TabsContent value="payments">
          <DataTable rows={data.payments} searchText={r => `${r.number} ${r.studentName} ${r.invoiceNumber}`} columns={[
            { key: 'no', header: 'Receipt', sort: r => r.number, cell: r => <span className="font-mono text-xs">{r.number}</span> },
            { key: 'st', header: 'Student', sort: r => r.studentName, cell: r => r.studentName },
            { key: 'inv', header: 'Invoice', cell: r => r.invoiceNumber },
            { key: 'amt', header: 'Amount', sort: r => r.amount, cell: r => <b>{money(r.amount, cur)}</b> },
            { key: 'm', header: 'Method', cell: r => r.method },
            { key: 'd', header: 'Paid on', sort: r => r.paidOn, cell: r => fmtDateTime(r.paidOn) },
            { key: 'p', header: '', cell: r => <Button size="sm" variant="ghost" onClick={() => printReceipt(qc, session.school, r.studentId, r.id)}><Printer className="h-3.5 w-3.5 me-1" />Receipt</Button> },
          ]} />
        </TabsContent>
        <TabsContent value="expenses">
          <DataTable rows={data.expenses} searchText={r => `${r.title} ${r.category}`} onRowClick={can ? r => setExp(r) : undefined} columns={[
            { key: 'd', header: 'Date', sort: r => r.date, cell: r => fmtDate(r.date) },
            { key: 't', header: 'Title', sort: r => r.title, cell: r => <div><div className="font-medium">{r.title}</div><div className="text-xs text-muted-foreground">{r.notes}</div></div> },
            { key: 'c', header: 'Category', sort: r => r.category, cell: r => r.category },
            { key: 'a', header: 'Amount', sort: r => r.amount, cell: r => <b>{money(r.amount, cur)}</b> },
          ]} />
        </TabsContent>
        <TabsContent value="types">
          <div className="flex justify-end gap-2 mb-3">{can && <AdjustFeesButton feeTypes={data.feeTypes} />}{can && <Button size="sm" onClick={() => setFee('new')}><Plus className="h-3.5 w-3.5 me-1" />Fee type</Button>}</div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {data.feeTypes.map(f => (
              <button key={f.id} disabled={!can} onClick={() => setFee(f)} className="text-start bg-card border border-border rounded-xl p-4 hover:border-primary transition-colors">
                <div className="font-semibold">{f.name}</div><div className="text-2xl font-bold mt-1">{money(f.amount, cur)}</div><div className="text-xs text-muted-foreground">{f.frequency}</div>
              </button>
            ))}
          </div>
        </TabsContent>
      </Tabs>
      {gen && <GenerateDialog feeTypes={data.feeTypes} onClose={() => setGen(false)} />}
      {pay && <PayDialog inv={pay} cur={cur} onClose={() => setPay(null)} />}
      {exp && <ExpenseDialog value={exp === 'new' ? null : exp} onClose={() => setExp(null)} />}
      {fee && <FeeTypeDialog value={fee === 'new' ? null : fee} onClose={() => setFee(null)} />}
    </div>
  );
}

function GenerateDialog({ feeTypes, onClose }: { feeTypes: F['feeTypes']; onClose: () => void }) {
  const { data: lk } = useSuspenseQuery(lookupsQuery);
  const inv = useInvalidate();
  const now = new Date();
  const [v, setV] = useState({ feeTypeId: feeTypes[0]?.id ?? '', classIds: lk.classes.map(c => c.id), period: now.toLocaleString('en', { month: 'short', year: 'numeric' }), amount: feeTypes[0]?.amount ?? 0, dueDate: todayISO().slice(0, 8) + '10' });
  const m = useMutation({
    mutationFn: () => generateFees({ data: v }),
    onSuccess: async r => { toast.success(`${r.created} invoices created · ${r.skipped} already billed`); await inv(); onClose(); },
    onError: e => toast.error(e.message),
  });
  return (
    <Dialog open onOpenChange={o => !o && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader><DialogTitle>Generate fees</DialogTitle></DialogHeader>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Fee type" className="col-span-2"><Pick value={v.feeTypeId || undefined} onChange={x => setV({ ...v, feeTypeId: x ?? '', amount: feeTypes.find(f => f.id === x)?.amount ?? v.amount })} placeholder="Choose" className="w-full" options={feeTypes} /></Field>
          <Field label="Billing period"><Input value={v.period} onChange={e => setV({ ...v, period: e.target.value })} /></Field>
          <Field label="Amount"><Input type="number" value={v.amount} onChange={e => setV({ ...v, amount: Number(e.target.value) })} /></Field>
          <Field label="Due date" className="col-span-2"><DateField value={v.dueDate} onChange={x => setV({ ...v, dueDate: x })} /></Field>
          <Field label="Classes" className="col-span-2">
            <div className="grid grid-cols-3 gap-1.5 max-h-36 overflow-y-auto border border-border rounded-md p-2">
              {lk.classes.map(c => <label key={c.id} className="flex items-center gap-1.5 text-sm"><Checkbox checked={v.classIds.includes(c.id)} onCheckedChange={x => setV({ ...v, classIds: x ? [...v.classIds, c.id] : v.classIds.filter(i => i !== c.id) })} />{c.name}</label>)}
            </div>
          </Field>
        </div>
        <p className="text-xs text-muted-foreground">Students already billed for this fee and period are skipped.</p>
        <div className="flex justify-end gap-2"><Button variant="outline" onClick={onClose}>Cancel</Button><Button disabled={m.isPending || !v.feeTypeId || !v.classIds.length || v.amount <= 0} onClick={() => m.mutate()}>Generate</Button></div>
      </DialogContent>
    </Dialog>
  );
}

function PayDialog({ inv: i, cur, onClose }: { inv: Inv; cur: string; onClose: () => void }) {
  const inv = useInvalidate();
  const qc = useQueryClient();
  const { data: session } = useSuspenseQuery(sessionQuery);
  const balance = i.amount - i.discount + i.lateFee - i.paid;
  const [amount, setAmount] = useState(balance);
  const [method, setMethod] = useState<'Cash' | 'Bank Transfer' | 'Mobile Money'>('Cash');
  const [discount, setDiscount] = useState(i.discount);
  const [lateFee, setLateFee] = useState(i.lateFee);
  const m = useMutation({
    mutationFn: () => recordPayment({ data: { invoiceId: i.id, amount, method } }),
    onSuccess: async r => { toast.success('Payment recorded'); await inv(); onClose(); printReceipt(qc, session.school, i.studentId, r.paymentId); },
    onError: e => toast.error(e.message),
  });
  const adj = useMutation({
    mutationFn: (cancel: boolean) => updateInvoice({ data: { id: i.id, discount, lateFee, cancel } }),
    onSuccess: async () => { toast.success('Invoice updated'); await inv(); onClose(); },
    onError: e => toast.error(e.message),
  });
  return (
    <Dialog open onOpenChange={o => !o && onClose()}>
      <DialogContent>
        <DialogHeader><DialogTitle>{i.number} · {i.studentName}</DialogTitle></DialogHeader>
        <div className="text-sm text-muted-foreground">{i.feeName} · {i.period} · Balance <b className="text-foreground">{money(balance, cur)}</b></div>
        {i.status !== 'Paid' && i.status !== 'Cancelled' && (
          <div className="grid grid-cols-2 gap-3 border border-border rounded-lg p-3">
            <Field label="Amount"><Input type="number" value={amount} onChange={e => setAmount(Number(e.target.value))} /></Field>
            <Field label="Method"><Pick value={method} onChange={x => x && setMethod(x as typeof method)} placeholder="Method" className="w-full" options={['Cash', 'Bank Transfer', 'Mobile Money'].map(x => ({ id: x, name: x }))} /></Field>
            <Button className="col-span-2" disabled={m.isPending || amount <= 0 || amount > balance + 0.001} onClick={() => m.mutate()}>Record payment & print receipt</Button>
          </div>
        )}
        <div className="grid grid-cols-2 gap-3">
          <Field label="Discount"><Input type="number" value={discount} onChange={e => setDiscount(Number(e.target.value))} /></Field>
          <Field label="Late fee"><Input type="number" value={lateFee} onChange={e => setLateFee(Number(e.target.value))} /></Field>
        </div>
        <div className="flex justify-between">
          <Confirm title="Cancel this invoice?" description="It will no longer count toward dues." actionLabel="Cancel invoice" onConfirm={() => adj.mutate(true)}><Button variant="ghost" className="text-destructive">Cancel invoice</Button></Confirm>
          <Button variant="outline" disabled={adj.isPending} onClick={() => adj.mutate(false)}>Save adjustments</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function ExpenseDialog({ value, onClose }: { value: F['expenses'][number] | null; onClose: () => void }) {
  const inv = useInvalidate();
  const [v, setV] = useState({ title: value?.title ?? '', category: value?.category ?? 'Supplies', amount: value?.amount ?? 0, date: value?.date || todayISO(), notes: value?.notes ?? '' });
  const save = useMutation({ mutationFn: () => saveExpense({ data: { ...v, id: value?.id } }), onSuccess: async () => { toast.success('Expense saved'); await inv(); onClose(); }, onError: e => toast.error(e.message) });
  const del = useMutation({ mutationFn: () => deleteExpense({ data: { id: value!.id } }), onSuccess: async () => { toast.success('Expense deleted'); await inv(); onClose(); }, onError: e => toast.error(e.message) });
  return (
    <Dialog open onOpenChange={o => !o && onClose()}>
      <DialogContent>
        <DialogHeader><DialogTitle>{value ? 'Edit expense' : 'Record expense'}</DialogTitle></DialogHeader>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Title *" className="col-span-2"><Input value={v.title} onChange={e => setV({ ...v, title: e.target.value })} /></Field>
          <Field label="Category"><Pick value={v.category} onChange={x => x && setV({ ...v, category: x })} placeholder="Category" className="w-full" options={['Salaries', 'Supplies', 'Utilities', 'Maintenance', 'Transport', 'Other'].map(x => ({ id: x, name: x }))} /></Field>
          <Field label="Amount *"><Input type="number" value={v.amount} onChange={e => setV({ ...v, amount: Number(e.target.value) })} /></Field>
          <Field label="Date" className="col-span-2"><DateField value={v.date} onChange={x => setV({ ...v, date: x })} /></Field>
          <Field label="Notes" className="col-span-2"><Input value={v.notes} onChange={e => setV({ ...v, notes: e.target.value })} /></Field>
        </div>
        <div className="flex justify-between">
          {value ? <Confirm title="Delete this expense?" onConfirm={() => del.mutate()}><Button variant="ghost" className="text-destructive"><Trash2 className="h-4 w-4" /></Button></Confirm> : <span />}
          <Button disabled={save.isPending || v.title.length < 2 || v.amount <= 0 || !v.date} onClick={() => save.mutate()}>Save</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function FeeTypeDialog({ value, onClose }: { value: F['feeTypes'][number] | null; onClose: () => void }) {
  const inv = useInvalidate();
  const [v, setV] = useState({ name: value?.name ?? '', amount: value?.amount ?? 0, frequency: (value?.frequency ?? 'Monthly') as 'Monthly' | 'Termly' | 'Yearly' | 'One-time' });
  const m = useMutation({ mutationFn: () => saveFeeType({ data: { ...v, id: value?.id } }), onSuccess: async () => { toast.success('Fee type saved'); await inv(); onClose(); }, onError: e => toast.error(e.message) });
  return (
    <Dialog open onOpenChange={o => !o && onClose()}>
      <DialogContent>
        <DialogHeader><DialogTitle>Fee type</DialogTitle></DialogHeader>
        <Field label="Name"><Input value={v.name} onChange={e => setV({ ...v, name: e.target.value })} placeholder="Tuition" /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Default amount"><Input type="number" value={v.amount} onChange={e => setV({ ...v, amount: Number(e.target.value) })} /></Field>
          <Field label="Frequency"><Pick value={v.frequency} onChange={x => x && setV({ ...v, frequency: x as typeof v.frequency })} placeholder="Frequency" className="w-full" options={['Monthly', 'Termly', 'Yearly', 'One-time'].map(x => ({ id: x, name: x }))} /></Field>
        </div>
        <div className="flex justify-end"><Button disabled={m.isPending || v.name.length < 2} onClick={() => m.mutate()}>Save</Button></div>
      </DialogContent>
    </Dialog>
  );
}
