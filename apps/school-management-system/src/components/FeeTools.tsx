import { useEffect, useState } from 'react';
import { queryOptions, useMutation, useQuery, useQueryClient, useSuspenseQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Check, ExternalLink, Printer, Timer, Upload, X } from 'lucide-react';
import { useUpload } from 'zitejs/upload';
import { Button } from '@project/components/ui/button';
import { Input } from '@project/components/ui/input';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@project/components/ui/dialog';
import { applyLateFees, getFamilyBalances, listPaymentUploads, reviewPaymentUpload, submitPaymentUpload } from '../lib/fees.functions';
import { policyQuery, sessionQuery } from '../lib/queries';
import { esc, money, todayISO } from '../lib/format';
import { openPrint } from '../lib/exporters';
import { DataTable } from './DataTable';
import { Pick } from './ScopeFilters';
import { DateField, Field, Panel, StatusBadge } from './kit';

export const familyQuery = queryOptions({ queryKey: ['invoices', 'families'], queryFn: () => getFamilyBalances() });
export const uploadsQuery = queryOptions({ queryKey: ['invoices', 'uploads'], queryFn: () => listPaymentUploads() });

export function FamilyVouchers() {
  const { data } = useSuspenseQuery(familyQuery);
  const { data: session } = useQuery(sessionQuery);
  const cur = session?.school.currency;
  const print = (f: (typeof data)[number]) => {
    const sc = session?.school;
    const rows = f.items.map(i => `<tr><td>${esc(i.student)}</td><td>${esc(i.number)}</td><td>${esc(i.period)}</td><td>${esc(i.due)}</td><td style="text-align:right">${money(i.balance, cur)}</td></tr>`).join('');
    const copy = (label: string) => `<div class="v"><h2>${esc(sc?.name ?? '')}</h2><p>${esc(sc?.address ?? '')} ${esc(sc?.phone ?? '')}</p>
      <h3>Family fee voucher — ${label}</h3><p><b>Family:</b> ${esc(f.guardian)} · ${esc(f.phone)} · <b>Children:</b> ${f.students.map(esc).join(', ')}</p>
      <table><tr><th>Student</th><th>Invoice</th><th>Period</th><th>Due</th><th>Balance</th></tr>${rows}
      <tr><th colspan="4" style="text-align:right">Total payable</th><th style="text-align:right">${money(f.total, cur)}</th></tr></table>
      <p style="margin-top:28px">Received by: ____________ Date: ________</p></div>`;
    try { openPrint(`Family voucher · ${f.guardian}`, `<div class="w">${copy('Parent copy')}${copy('School copy')}</div>`, '@page{size:A4 landscape}.w{display:grid;grid-template-columns:1fr 1fr;gap:16px;padding:16px}.v{border:1px dashed #999;padding:12px}h2{margin:0}h3{margin:6px 0}table{width:100%;border-collapse:collapse}td,th{border:1px solid #ccc;padding:4px;font-size:11px}p{font-size:11px;margin:2px 0}'); }
    catch (e) { toast.error((e as Error).message); }
  };
  return (
    <Panel title="Family vouchers — one voucher for all children of a family">
      <DataTable rows={data} searchText={f => `${f.guardian} ${f.students.join(' ')} ${f.phone}`} placeholder="Search families…" empty="No families with open balances"
        columns={[
          { key: 'g', header: 'Parent / guardian', cell: f => <span className="font-medium">{f.guardian}</span>, sort: f => f.guardian },
          { key: 'p', header: 'Phone', cell: f => f.phone },
          { key: 's', header: 'Children', cell: f => f.students.join(', '), sort: f => f.students.length },
          { key: 'i', header: 'Open invoices', cell: f => f.items.length, sort: f => f.items.length },
          { key: 't', header: 'Total due', cell: f => <span className="font-semibold">{money(f.total, cur)}</span>, sort: f => f.total },
          { key: 'a', header: '', cell: f => <Button size="sm" variant="ghost" onClick={() => print(f)}><Printer className="h-3.5 w-3.5 me-1" />Voucher</Button> },
        ]} />
    </Panel>
  );
}

export function LateFees() {
  const qc = useQueryClient();
  const { data: policy } = useQuery(policyQuery);
  const [v, setV] = useState({ mode: 'flat' as 'flat' | 'perDay', amount: 100, graceDays: 5, maxFee: 0 });
  useEffect(() => { if (policy) setV(x => ({ ...x, amount: policy.lateFeeAmount || x.amount, graceDays: policy.lateFeeGraceDays, maxFee: policy.lateFeeMax })); }, [policy]);
  const m = useMutation({
    mutationFn: () => applyLateFees({ data: { ...v, maxFee: v.maxFee || undefined } }),
    onSuccess: r => { toast.success(`Late fee applied to ${r.changed} invoice(s)`); return qc.invalidateQueries({ queryKey: ['invoices'] }); },
    onError: e => toast.error(e.message),
  });
  return (
    <Panel title="Apply late fees to overdue invoices">
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 max-w-4xl">
        <Field label="Rule"><Pick value={v.mode} onChange={x => x && setV({ ...v, mode: x as typeof v.mode })} placeholder="Rule" className="w-full" options={[{ id: 'flat', name: 'Fixed amount once' }, { id: 'perDay', name: 'Amount per day late' }]} /></Field>
        <Field label={v.mode === 'flat' ? 'Late fee' : 'Fee per day'}><Input type="number" min={1} value={v.amount} onChange={e => setV({ ...v, amount: Number(e.target.value) })} /></Field>
        <Field label="Grace days after due date"><Input type="number" min={0} value={v.graceDays} onChange={e => setV({ ...v, graceDays: Number(e.target.value) })} /></Field>
        <Field label="Maximum fee (0 = no cap)"><Input type="number" min={0} value={v.maxFee} onChange={e => setV({ ...v, maxFee: Number(e.target.value) })} /></Field>
      </div>
      <p className="text-sm text-muted-foreground my-3">Only unpaid or partly paid invoices past the grace period are changed. A late fee is never lowered or charged twice — running this again only raises per-day fees to today's amount.</p>
      <Button disabled={m.isPending || v.amount <= 0} onClick={() => m.mutate()}><Timer className="h-4 w-4 me-1" />{m.isPending ? 'Applying…' : 'Apply late fees now'}</Button>
    </Panel>
  );
}

export function PaymentUploads() {
  const qc = useQueryClient();
  const { data } = useSuspenseQuery(uploadsQuery);
  const { data: session } = useQuery(sessionQuery);
  const [open, setOpen] = useState(false);
  const review = useMutation({
    mutationFn: (x: { id: string; approve: boolean }) => reviewPaymentUpload({ data: { ...x, note: x.approve ? 'Verified' : 'Could not verify payment' } }),
    onSuccess: (_, x) => { toast.success(x.approve ? 'Approved — payment recorded' : 'Rejected'); return qc.invalidateQueries({ queryKey: ['invoices'] }); },
    onError: e => toast.error(e.message),
  });
  return (
    <Panel title="Receipts for outside payments (bank / mobile money)" actions={<Button size="sm" onClick={() => setOpen(true)}><Upload className="h-4 w-4 me-1" />Upload receipt</Button>}>
      <DataTable rows={data} searchText={r => `${r.studentName} ${r.invoiceNumber} ${r.reference}`} placeholder="Search receipts…" empty="No receipts uploaded yet"
        columns={[
          { key: 'd', header: 'Paid on', cell: r => r.paidOn, sort: r => r.paidOn },
          { key: 's', header: 'Student', cell: r => r.studentName, sort: r => r.studentName },
          { key: 'i', header: 'Invoice', cell: r => r.invoiceNumber },
          { key: 'm', header: 'Method / ref', cell: r => `${r.method}${r.reference ? ` · ${r.reference}` : ''}` },
          { key: 'a', header: 'Amount', cell: r => money(r.amount, session?.school.currency), sort: r => r.amount },
          { key: 'st', header: 'Status', cell: r => <StatusBadge value={r.status} />, sort: r => r.status },
          { key: 'x', header: '', cell: r => (
            <div className="flex justify-end gap-1">
              {r.receiptUrl && <Button size="sm" variant="ghost" asChild><a href={r.receiptUrl} target="_blank" rel="noreferrer"><ExternalLink className="h-3.5 w-3.5 me-1" />View</a></Button>}
              {r.status === 'Pending' && <>
                <Button size="sm" variant="ghost" disabled={review.isPending} onClick={() => review.mutate({ id: r.id, approve: true })}><Check className="h-4 w-4 me-1" />Approve</Button>
                <Button size="sm" variant="ghost" className="text-destructive" disabled={review.isPending} onClick={() => review.mutate({ id: r.id, approve: false })}><X className="h-4 w-4" /></Button>
              </>}
            </div>
          ) },
        ]} />
      {open && <UploadDialog onClose={() => setOpen(false)} />}
    </Panel>
  );
}

function UploadDialog({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient();
  const { upload, isUploading } = useUpload();
  const [file, setFile] = useState<File | null>(null);
  const [v, setV] = useState({ invoiceNumber: '', amount: 0, paidOn: todayISO(), method: 'Bank Transfer' as 'Bank Transfer' | 'Mobile Money' | 'Cash', reference: '' });
  const m = useMutation({
    mutationFn: async () => { const { url } = await upload(file!); return submitPaymentUpload({ data: { ...v, receiptUrl: url } }); },
    onSuccess: async () => { toast.success('Receipt submitted for review'); await qc.invalidateQueries({ queryKey: ['invoices', 'uploads'] }); onClose(); },
    onError: e => toast.error(e.message),
  });
  return (
    <Dialog open onOpenChange={o => !o && onClose()}>
      <DialogContent>
        <DialogHeader><DialogTitle>Upload payment receipt</DialogTitle></DialogHeader>
        <div className="grid sm:grid-cols-2 gap-3">
          <Field label="Invoice no."><Input placeholder="INV-00012" value={v.invoiceNumber} onChange={e => setV({ ...v, invoiceNumber: e.target.value.trim() })} /></Field>
          <Field label="Amount"><Input type="number" min={0} value={v.amount || ''} onChange={e => setV({ ...v, amount: Number(e.target.value) })} /></Field>
          <Field label="Paid on"><DateField value={v.paidOn} onChange={x => setV({ ...v, paidOn: x })} /></Field>
          <Field label="Method"><Pick value={v.method} onChange={x => x && setV({ ...v, method: x as typeof v.method })} placeholder="Method" className="w-full" options={['Bank Transfer', 'Mobile Money', 'Cash'].map(x => ({ id: x, name: x }))} /></Field>
          <Field label="Transaction reference"><Input value={v.reference} onChange={e => setV({ ...v, reference: e.target.value })} /></Field>
          <Field label="Receipt photo / PDF"><Input type="file" accept="image/*,application/pdf" onChange={e => setFile(e.target.files?.[0] ?? null)} /></Field>
        </div>
        <Button className="mt-2" disabled={!file || !v.invoiceNumber || v.amount <= 0 || m.isPending || isUploading} onClick={() => m.mutate()}>{m.isPending ? 'Submitting…' : 'Submit for review'}</Button>
      </DialogContent>
    </Dialog>
  );
}
