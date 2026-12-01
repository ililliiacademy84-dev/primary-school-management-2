import { createFileRoute } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient, useSuspenseQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { ChevronLeft, ChevronRight, Plus, Trash2, Trophy } from 'lucide-react';
import { format, startOfWeek } from 'date-fns';
import { Button } from '@project/components/ui/button';
import { Input } from '@project/components/ui/input';
import { Textarea } from '@project/components/ui/textarea';
import { Checkbox } from '@project/components/ui/checkbox';
import { Skeleton } from '@project/components/ui/skeleton';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@project/components/ui/dialog';
import { cn } from '@project/components/lib/utils';
import { completePlayground, deletePlayground, getParticipation, listPlayground, savePlayground } from '../../lib/playground.functions';
import { lookupsQuery, sessionQuery } from '../../lib/queries';
import { canWrite } from '../../lib/roles';
import { addDays, fromISO, todayISO, toISO } from '../../lib/format';
import { Confirm, DateField, Field, PageHeader, StatusBadge } from '../../components/kit';
import { Pick } from '../../components/ScopeFilters';

export const Route = createFileRoute('/_app/playground')({
  head: () => ({ meta: [{ title: 'Playground' }] }),
  loader: ({ context }) => context.queryClient.query(lookupsQuery),
  component: PlaygroundPage,
});

type Item = Awaited<ReturnType<typeof listPlayground>>[number];

function PlaygroundPage() {
  const { data: lk } = useSuspenseQuery(lookupsQuery);
  const { data: session } = useSuspenseQuery(sessionQuery);
  const can = canWrite(session.actor.role, 'playground');
  const [week, setWeek] = useState(() => toISO(startOfWeek(fromISO(todayISO())!, { weekStartsOn: 1 })));
  const days = Array.from({ length: 6 }, (_, i) => addDays(week, i));
  const { data, isLoading } = useQuery({ queryKey: ['playground', week], queryFn: () => listPlayground({ data: { from: week, to: addDays(week, 6) } }) });
  const [edit, setEdit] = useState<Item | 'new' | null>(null);
  const [open, setOpen] = useState<Item | null>(null);
  const className = (ids: string[]) => ids.map(i => lk.classes.find(c => c.id === i)?.name).filter(Boolean).join(', ');
  const supName = (id: string) => lk.staff.find(s => s.id === id)?.name ?? '';
  return (
    <div>
      <PageHeader title="Playground" icon={Trophy} subtitle="Schedule activities and record participation"
        actions={<>
          <div className="flex items-center gap-1 bg-card border border-border rounded-lg">
            <Button size="icon" variant="ghost" onClick={() => setWeek(addDays(week, -7))}><ChevronLeft className="h-4 w-4 rtl:rotate-180" /></Button>
            <span className="text-sm px-2">Week of {format(fromISO(week)!, 'd MMM yyyy')}</span>
            <Button size="icon" variant="ghost" onClick={() => setWeek(addDays(week, 7))}><ChevronRight className="h-4 w-4 rtl:rotate-180" /></Button>
          </div>
          {can && <Button onClick={() => setEdit('new')}><Plus className="h-4 w-4 me-2" />Schedule activity</Button>}
        </>} />
      {isLoading ? <Skeleton className="h-80" /> : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3">
          {days.map(d => (
            <div key={d} className={cn('bg-card border border-border rounded-xl p-3 min-h-44', d === todayISO() && 'ring-2 ring-primary')}>
              <div className="text-sm font-semibold mb-2">{format(fromISO(d)!, 'EEE d MMM')}</div>
              <div className="space-y-2">
                {data?.filter(i => i.date === d).map(i => (
                  <button key={i.id} onClick={() => setOpen(i)} className={cn('w-full text-start rounded-lg p-2 border-s-4 bg-muted/60 hover:bg-muted', i.status === 'Completed' ? 'border-success' : i.status === 'Cancelled' ? 'border-zinc-400 opacity-60' : 'border-primary')}>
                    <div className="font-medium text-sm">{i.name}</div>
                    <div className="text-xs text-muted-foreground">{i.start}–{i.end} · {className(i.classIds)}</div>
                    <div className="text-xs text-muted-foreground">{supName(i.supervisorId)}</div>
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
      {edit && <ScheduleDialog value={edit === 'new' ? null : edit} onClose={() => setEdit(null)} />}
      {open && <ActivityDialog item={open} can={can} label={className(open.classIds)} sup={supName(open.supervisorId)} onEdit={() => { setEdit(open); setOpen(null); }} onClose={() => setOpen(null)} />}
    </div>
  );
}

function ScheduleDialog({ value, onClose }: { value: Item | null; onClose: () => void }) {
  const qc = useQueryClient();
  const { data: lk } = useSuspenseQuery(lookupsQuery);
  const [v, setV] = useState({
    name: value?.name ?? '', date: value?.date ?? todayISO(), start: value?.start ?? '10:00', end: value?.end ?? '10:40', classIds: value?.classIds ?? [],
    supervisorId: value?.supervisorId ?? '', description: value?.description ?? '', status: (value?.status ?? 'Scheduled') as 'Scheduled' | 'Completed' | 'Cancelled',
  });
  const m = useMutation({
    mutationFn: () => savePlayground({ data: { ...v, id: value?.id } }),
    onSuccess: async () => { toast.success('Activity saved'); await qc.invalidateQueries({ queryKey: ['playground'] }); onClose(); },
    onError: e => toast.error(e.message),
  });
  return (
    <Dialog open onOpenChange={o => !o && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader><DialogTitle>{value ? 'Edit activity' : 'Schedule activity'}</DialogTitle></DialogHeader>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Activity *" className="col-span-2"><Input value={v.name} onChange={e => setV({ ...v, name: e.target.value })} placeholder="Football, relay races…" /></Field>
          <Field label="Date"><DateField value={v.date} onChange={x => setV({ ...v, date: x })} /></Field>
          <Field label="Status"><Pick value={v.status} onChange={x => x && setV({ ...v, status: x as typeof v.status })} placeholder="Status" className="w-full" options={['Scheduled', 'Completed', 'Cancelled'].map(s => ({ id: s, name: s }))} /></Field>
          <Field label="Start"><Input type="time" value={v.start} onChange={e => setV({ ...v, start: e.target.value })} /></Field>
          <Field label="End"><Input type="time" value={v.end} onChange={e => setV({ ...v, end: e.target.value })} /></Field>
          <Field label="Supervising teacher *" className="col-span-2"><Pick value={v.supervisorId || undefined} onChange={x => setV({ ...v, supervisorId: x ?? '' })} placeholder="Choose" className="w-full" options={lk.staff.filter(s => s.role === 'Teacher' || s.role === 'Homeroom Teacher')} /></Field>
          <Field label="Classes *" className="col-span-2">
            <div className="grid grid-cols-3 gap-1.5 max-h-32 overflow-y-auto border border-border rounded-md p-2">
              {lk.classes.map(c => <label key={c.id} className="flex items-center gap-1.5 text-sm"><Checkbox checked={v.classIds.includes(c.id)} onCheckedChange={x => setV({ ...v, classIds: x ? [...v.classIds, c.id] : v.classIds.filter(i => i !== c.id) })} />{c.name}</label>)}
            </div>
          </Field>
          <Field label="Description" className="col-span-2"><Textarea rows={2} value={v.description} onChange={e => setV({ ...v, description: e.target.value })} /></Field>
        </div>
        <div className="flex justify-end gap-2"><Button variant="outline" onClick={onClose}>Cancel</Button><Button disabled={m.isPending || v.name.length < 2 || !v.classIds.length || !v.supervisorId} onClick={() => m.mutate()}>Save</Button></div>
      </DialogContent>
    </Dialog>
  );
}

type Entry = { studentId: string; name: string; participation: 'Participated' | 'Absent' | 'Excused'; incident: boolean; details: string };

function ActivityDialog({ item, can, label, sup, onEdit, onClose }: { item: Item; can: boolean; label: string; sup: string; onEdit: () => void; onClose: () => void }) {
  const qc = useQueryClient();
  const { data } = useQuery({ queryKey: ['playground', 'participation', item.id], queryFn: () => getParticipation({ data: { id: item.id } }) });
  const [rows, setRows] = useState<Entry[]>([]);
  useEffect(() => { if (data) setRows(data as Entry[]); }, [data]);
  const done = async (msg: string) => { toast.success(msg); await qc.invalidateQueries({ queryKey: ['playground'] }); qc.invalidateQueries({ queryKey: ['health'] }); onClose(); };
  const complete = useMutation({ mutationFn: () => completePlayground({ data: { id: item.id, entries: rows } }), onSuccess: () => done('Activity recorded'), onError: e => toast.error(e.message) });
  const del = useMutation({ mutationFn: () => deletePlayground({ data: { id: item.id } }), onSuccess: () => done('Activity deleted'), onError: e => toast.error(e.message) });
  const set = (i: number, p: Partial<Entry>) => setRows(rows.map((r, k) => (k === i ? { ...r, ...p } : r)));
  return (
    <Dialog open onOpenChange={o => !o && onClose()}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle className="flex items-center gap-2">{item.name}<StatusBadge value={item.status} /></DialogTitle></DialogHeader>
        <p className="text-sm text-muted-foreground">{item.date} · {item.start}–{item.end} · {label} · {sup}</p>
        {item.description && <p className="text-sm">{item.description}</p>}
        <div className="border border-border rounded-lg divide-y divide-border">
          {!data ? <Skeleton className="h-32" /> : rows.map((r, i) => (
            <div key={r.studentId} className="p-2.5 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm font-medium">{r.name}</span>
                <div className="flex items-center gap-1">
                  {(['Participated', 'Absent', 'Excused'] as const).map(p => (
                    <button key={p} disabled={!can} onClick={() => set(i, { participation: p })} className={cn('px-2 py-1 rounded text-xs border', r.participation === p ? 'bg-secondary text-secondary-foreground border-secondary' : 'border-border')}>{p}</button>
                  ))}
                  <label className="flex items-center gap-1 text-xs ms-2"><Checkbox disabled={!can} checked={r.incident} onCheckedChange={c => set(i, { incident: !!c })} />Incident</label>
                </div>
              </div>
              {r.incident && <Input value={r.details} onChange={e => set(i, { details: e.target.value })} placeholder="What happened? (sent to the health officer)" />}
            </div>
          ))}
        </div>
        {can && (
          <div className="flex justify-between">
            <Confirm title="Delete this activity?" description="Participation records are removed too." onConfirm={() => del.mutate()}><Button variant="ghost" className="text-destructive"><Trash2 className="h-4 w-4 me-1" />Delete</Button></Confirm>
            <div className="flex gap-2"><Button variant="outline" onClick={onEdit}>Edit</Button><Button disabled={complete.isPending || !rows.length} onClick={() => complete.mutate()}>Save & mark complete</Button></div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
