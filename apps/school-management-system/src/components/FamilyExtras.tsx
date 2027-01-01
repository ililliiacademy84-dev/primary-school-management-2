import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { CalendarPlus, Upload } from 'lucide-react';
import { useUpload } from 'zitejs/upload';
import { Button } from '@project/components/ui/button';
import { Input } from '@project/components/ui/input';
import { Textarea } from '@project/components/ui/textarea';
import { DateTimePicker } from '@project/components/ui/date-picker';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@project/components/ui/dialog';
import { parentRequestMeeting, parentUploadReceipt } from '../lib/family.functions';
import { todayISO } from '../lib/format';
import { BusCard, childBusesQuery } from './BusTracking';
import { DateField, Field, Panel } from './kit';
import { Pick } from './ScopeFilters';

type Inv = { number: string; period: string; balance: number; status: string };

export function ChildBuses() {
  const { data = [] } = useQuery(childBusesQuery);
  if (!data.length) return null;
  return <div className="grid md:grid-cols-2 gap-4 mt-5">{data.map(b => <BusCard key={b.route} b={b} extra={`Riding: ${b.children.join(', ')}`} />)}</div>;
}

export function FamilyActions({ studentId, invoices }: { studentId: string; invoices: Inv[] }) {
  const [open, setOpen] = useState<'receipt' | 'meeting' | null>(null);
  const openInv = invoices.filter(i => i.status === 'Unpaid' || i.status === 'Partial');
  return (
    <Panel className="mt-5" title="Need something from the school?">
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" disabled={!openInv.length} onClick={() => setOpen('receipt')}><Upload className="h-4 w-4 me-1" />Upload a payment receipt</Button>
        <Button variant="outline" onClick={() => setOpen('meeting')}><CalendarPlus className="h-4 w-4 me-1" />Request a meeting</Button>
      </div>
      {open === 'receipt' && <ReceiptDialog invoices={openInv} onClose={() => setOpen(null)} />}
      {open === 'meeting' && <MeetingDialog studentId={studentId} onClose={() => setOpen(null)} />}
    </Panel>
  );
}

function ReceiptDialog({ invoices, onClose }: { invoices: Inv[]; onClose: () => void }) {
  const qc = useQueryClient();
  const { upload, isUploading } = useUpload();
  const [file, setFile] = useState<File | null>(null);
  const [v, setV] = useState({ invoiceNumber: invoices[0]?.number ?? '', amount: invoices[0]?.balance ?? 0, paidOn: todayISO(), method: 'Mobile Money' as 'Bank Transfer' | 'Mobile Money' | 'Cash', reference: '' });
  const m = useMutation({
    mutationFn: async () => { const { url } = await upload(file!); return parentUploadReceipt({ data: { ...v, receiptUrl: url } }); },
    onSuccess: async () => { toast.success('Receipt sent — the school will confirm it shortly'); await qc.invalidateQueries({ queryKey: ['students', 'portal'] }); onClose(); },
    onError: e => toast.error(e.message),
  });
  return (
    <Dialog open onOpenChange={o => !o && onClose()}>
      <DialogContent>
        <DialogHeader><DialogTitle>Upload payment receipt</DialogTitle></DialogHeader>
        <div className="grid sm:grid-cols-2 gap-3">
          <Field label="Invoice"><Pick value={v.invoiceNumber} onChange={x => { const i = invoices.find(y => y.number === x); setV({ ...v, invoiceNumber: x ?? '', amount: i?.balance ?? v.amount }); }} placeholder="Invoice" className="w-full" options={invoices.map(i => ({ id: i.number, name: `${i.number} · ${i.period}` }))} /></Field>
          <Field label="Amount paid"><Input type="number" min={0} value={v.amount || ''} onChange={e => setV({ ...v, amount: Number(e.target.value) })} /></Field>
          <Field label="Paid on"><DateField value={v.paidOn} onChange={x => setV({ ...v, paidOn: x })} /></Field>
          <Field label="Method"><Pick value={v.method} onChange={x => x && setV({ ...v, method: x as typeof v.method })} placeholder="Method" className="w-full" options={['Mobile Money', 'Bank Transfer', 'Cash'].map(x => ({ id: x, name: x }))} /></Field>
          <Field label="Transaction reference"><Input value={v.reference} onChange={e => setV({ ...v, reference: e.target.value })} /></Field>
          <Field label="Receipt photo / PDF"><Input type="file" accept="image/*,application/pdf" onChange={e => setFile(e.target.files?.[0] ?? null)} /></Field>
        </div>
        <Button className="mt-2" disabled={!file || !v.invoiceNumber || v.amount <= 0 || m.isPending || isUploading} onClick={() => m.mutate()}>{m.isPending ? 'Sending…' : 'Send to school'}</Button>
      </DialogContent>
    </Dialog>
  );
}

function MeetingDialog({ studentId, onClose }: { studentId: string; onClose: () => void }) {
  const [v, setV] = useState({ preferredAt: undefined as Date | undefined, mode: 'In person' as 'In person' | 'Phone' | 'Online', teacher: '', agenda: '' });
  const m = useMutation({
    mutationFn: () => parentRequestMeeting({ data: { studentId, preferredAt: v.preferredAt!.toISOString(), mode: v.mode, teacher: v.teacher, agenda: v.agenda } }),
    onSuccess: () => { toast.success('Request sent — the school will confirm a time'); onClose(); },
    onError: e => toast.error(e.message),
  });
  return (
    <Dialog open onOpenChange={o => !o && onClose()}>
      <DialogContent>
        <DialogHeader><DialogTitle>Request a meeting</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <Field label="Preferred date & time"><DateTimePicker value={v.preferredAt} onChange={d => setV({ ...v, preferredAt: d })} /></Field>
          <Field label="How"><Pick value={v.mode} onChange={x => x && setV({ ...v, mode: x as typeof v.mode })} placeholder="Mode" className="w-full" options={['In person', 'Phone', 'Online'].map(x => ({ id: x, name: x }))} /></Field>
          <Field label="Teacher (optional)"><Input value={v.teacher} onChange={e => setV({ ...v, teacher: e.target.value })} /></Field>
          <Field label="What would you like to discuss?"><Textarea value={v.agenda} onChange={e => setV({ ...v, agenda: e.target.value })} /></Field>
        </div>
        <Button className="mt-2" disabled={!v.preferredAt || v.agenda.trim().length < 3 || m.isPending} onClick={() => m.mutate()}>{m.isPending ? 'Sending…' : 'Send request'}</Button>
      </DialogContent>
    </Dialog>
  );
}
