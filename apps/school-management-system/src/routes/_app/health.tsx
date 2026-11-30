import { createFileRoute, Link } from '@tanstack/react-router';
import { queryOptions, useMutation, useQueryClient, useSuspenseQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { CalendarClock, HeartPulse, Lock, Plus, Trash2 } from 'lucide-react';
import { Button } from '@project/components/ui/button';
import { Input } from '@project/components/ui/input';
import { Textarea } from '@project/components/ui/textarea';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@project/components/ui/dialog';
import { cn } from '@project/components/lib/utils';
import { deleteHealthRecord, listHealth, saveFollowUp, saveHealthRecord } from '../../lib/health.functions';
import { listStudents } from '../../lib/students.functions';
import { fmtDate, todayISO } from '../../lib/format';
import { DataTable, type Column } from '../../components/DataTable';
import { Confirm, DateField, Empty, Field, PageHeader, Panel, StatusBadge } from '../../components/kit';
import { Pick } from '../../components/ScopeFilters';

const healthQuery = queryOptions({ queryKey: ['health'], queryFn: () => listHealth() });
const studentsQuery = queryOptions({ queryKey: ['students', 'list'], queryFn: () => listStudents() });

export const Route = createFileRoute('/_app/health')({
  head: () => ({ meta: [{ title: 'Health' }] }),
  loader: ({ context }) => Promise.all([context.queryClient.query(healthQuery), context.queryClient.query(studentsQuery)]),
  component: HealthPage,
});

type Rec = Awaited<ReturnType<typeof listHealth>>['records'][number];
type FU = Awaited<ReturnType<typeof listHealth>>['followUps'][number];
const TYPES = ['Condition', 'Allergy', 'Medical History', 'Examination', 'Incident'] as const;

function HealthPage() {
  const { data } = useSuspenseQuery(healthQuery);
  const [type, setType] = useState<string>();
  const [edit, setEdit] = useState<Rec | 'new' | null>(null);
  const [fu, setFu] = useState<FU | null>(null);
  const rows = data.records.filter(r => !type || r.type === type);
  const due = data.followUps.filter(f => f.status === 'Scheduled');
  const columns = useMemo<Column<Rec>[]>(() => [
    { key: 'date', header: 'Date', sort: r => r.date, cell: r => fmtDate(r.date) },
    { key: 'student', header: 'Student', sort: r => r.studentName, cell: r => r.studentId ? <Link to="/students/$id" params={{ id: r.studentId }} onClick={e => e.stopPropagation()} className="font-medium hover:text-primary">{r.studentName}</Link> : '—' },
    { key: 'type', header: 'Type', sort: r => r.type, cell: r => r.type },
    { key: 'title', header: 'Details', cell: r => <div><div className="font-medium">{r.title}</div><div className="text-xs text-muted-foreground line-clamp-1">{r.actionTaken || r.details}</div></div> },
    { key: 'sev', header: 'Severity', sort: r => r.severity, cell: r => <StatusBadge value={r.severity} /> },
    { key: 'status', header: 'Status', sort: r => r.status, cell: r => <StatusBadge value={r.status} /> },
  ], []);
  return (
    <div>
      <PageHeader title="Health records" icon={HeartPulse} subtitle="Confidential — every view and change is logged"
        actions={<Button onClick={() => setEdit('new')}><Plus className="h-4 w-4 me-2" />New record</Button>} />
      <div className="grid xl:grid-cols-[1fr_320px] gap-6">
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2">
            {[undefined, ...TYPES].map(tp => (
              <button key={tp ?? 'all'} onClick={() => setType(tp)} className={cn('px-3 py-1.5 rounded-md text-sm border', type === tp ? 'bg-secondary text-secondary-foreground border-secondary' : 'border-border hover:bg-muted')}>{tp ?? 'All'}</button>
            ))}
          </div>
          <DataTable rows={rows} columns={columns} searchText={r => `${r.studentName} ${r.title} ${r.details}`} placeholder="Search student or condition" onRowClick={r => setEdit(r)} />
        </div>
        <Panel title={`Follow-ups due (${due.length})`} className="h-fit">
          {!due.length ? <Empty text="No scheduled follow-ups" icon={CalendarClock} /> : due.map(f => {
            const overdue = f.dueDate < todayISO();
            return (
              <button key={f.id} onClick={() => setFu(f)} className="w-full text-start flex justify-between gap-2 py-2.5 border-b border-border last:border-0 hover:bg-muted rounded px-1">
                <div><div className="text-sm font-medium">{f.studentName}</div><div className="text-xs text-muted-foreground">{f.title}</div></div>
                <span className={cn('text-xs whitespace-nowrap', overdue ? 'text-primary font-semibold' : 'text-muted-foreground')}>{fmtDate(f.dueDate)}</span>
              </button>
            );
          })}
        </Panel>
      </div>
      {edit && <RecordDialog value={edit === 'new' ? null : edit} onClose={() => setEdit(null)} />}
      {fu && <FollowUpDialog value={fu} onClose={() => setFu(null)} />}
    </div>
  );
}

function RecordDialog({ value, onClose }: { value: Rec | null; onClose: () => void }) {
  const qc = useQueryClient();
  const { data: students } = useSuspenseQuery(studentsQuery);
  const [v, setV] = useState({
    studentId: value?.studentId ?? '', title: value?.title ?? '', type: (value?.type || 'Examination') as (typeof TYPES)[number],
    severity: (value?.severity || 'Low') as 'Low' | 'Moderate' | 'High', date: value?.date || todayISO(), details: value?.details ?? '',
    actionTaken: value?.actionTaken ?? '', status: (value?.status || 'Ongoing') as 'Ongoing' | 'Resolved' | 'Monitoring', followUpDate: '', followUpTitle: '',
  });
  const done = async (msg: string) => { toast.success(msg); await qc.invalidateQueries({ queryKey: ['health'] }); qc.invalidateQueries({ queryKey: ['students'] }); onClose(); };
  const save = useMutation({ mutationFn: () => saveHealthRecord({ data: { ...v, id: value?.id, followUpDate: v.followUpDate || undefined } }), onSuccess: () => done('Health record saved'), onError: e => toast.error(e.message) });
  const del = useMutation({ mutationFn: () => deleteHealthRecord({ data: { id: value!.id } }), onSuccess: () => done('Record deleted'), onError: e => toast.error(e.message) });
  return (
    <Dialog open onOpenChange={o => !o && onClose()}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle className="flex items-center gap-2"><Lock className="h-4 w-4 text-primary" />{value ? 'Health record' : 'New health record'}</DialogTitle></DialogHeader>
        <div className="grid sm:grid-cols-2 gap-4">
          <Field label="Student *" className="sm:col-span-2"><Pick value={v.studentId || undefined} onChange={x => setV({ ...v, studentId: x ?? '' })} placeholder="Choose student" className="w-full" options={students.filter(s => s.status === 'Active').map(s => ({ id: s.id, name: `${s.fullName} · ${s.studentNumber}` }))} /></Field>
          <Field label="Title *" className="sm:col-span-2"><Input value={v.title} onChange={e => setV({ ...v, title: e.target.value })} placeholder="e.g. Peanut allergy, Annual eye exam" /></Field>
          <Field label="Type"><Pick value={v.type} onChange={x => x && setV({ ...v, type: x as typeof v.type })} placeholder="Type" className="w-full" options={TYPES.map(x => ({ id: x, name: x }))} /></Field>
          <Field label="Severity"><Pick value={v.severity} onChange={x => x && setV({ ...v, severity: x as typeof v.severity })} placeholder="Severity" className="w-full" options={['Low', 'Moderate', 'High'].map(x => ({ id: x, name: x }))} /></Field>
          <Field label="Date"><DateField value={v.date} onChange={x => setV({ ...v, date: x })} /></Field>
          <Field label="Status"><Pick value={v.status} onChange={x => x && setV({ ...v, status: x as typeof v.status })} placeholder="Status" className="w-full" options={['Ongoing', 'Monitoring', 'Resolved'].map(x => ({ id: x, name: x }))} /></Field>
          <Field label="Details / history" className="sm:col-span-2"><Textarea rows={3} value={v.details} onChange={e => setV({ ...v, details: e.target.value })} /></Field>
          <Field label="Treatment / action taken" className="sm:col-span-2"><Textarea rows={2} value={v.actionTaken} onChange={e => setV({ ...v, actionTaken: e.target.value })} /></Field>
          <Field label="Schedule follow-up on"><DateField value={v.followUpDate} onChange={x => setV({ ...v, followUpDate: x })} /></Field>
          <Field label="Follow-up note"><Input value={v.followUpTitle} onChange={e => setV({ ...v, followUpTitle: e.target.value })} placeholder="e.g. Wound check" /></Field>
        </div>
        <div className="flex justify-between">
          {value ? <Confirm title="Delete this health record?" description="Its follow-ups are deleted too." onConfirm={() => del.mutate()}><Button variant="ghost" className="text-destructive"><Trash2 className="h-4 w-4 me-1" />Delete</Button></Confirm> : <span />}
          <div className="flex gap-2"><Button variant="outline" onClick={onClose}>Cancel</Button><Button disabled={save.isPending || !v.studentId || v.title.length < 2} onClick={() => save.mutate()}>Save</Button></div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function FollowUpDialog({ value, onClose }: { value: FU; onClose: () => void }) {
  const qc = useQueryClient();
  const [outcome, setOutcome] = useState(value.outcome);
  const [dueDate, setDueDate] = useState(value.dueDate);
  const m = useMutation({
    mutationFn: (status: 'Scheduled' | 'Done' | 'Missed') => saveFollowUp({ data: { id: value.id, status, outcome, dueDate } }),
    onSuccess: async () => { toast.success('Follow-up updated'); await qc.invalidateQueries({ queryKey: ['health'] }); qc.invalidateQueries({ queryKey: ['notifications'] }); onClose(); },
    onError: e => toast.error(e.message),
  });
  return (
    <Dialog open onOpenChange={o => !o && onClose()}>
      <DialogContent>
        <DialogHeader><DialogTitle>{value.studentName} · {value.title}</DialogTitle></DialogHeader>
        <Field label="Due date"><DateField value={dueDate} onChange={setDueDate} /></Field>
        <Field label="Outcome"><Textarea value={outcome} onChange={e => setOutcome(e.target.value)} /></Field>
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={() => m.mutate('Scheduled')} disabled={m.isPending}>Reschedule</Button>
          <Button variant="outline" onClick={() => m.mutate('Missed')} disabled={m.isPending}>Missed</Button>
          <Button onClick={() => m.mutate('Done')} disabled={m.isPending}>Mark done</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
