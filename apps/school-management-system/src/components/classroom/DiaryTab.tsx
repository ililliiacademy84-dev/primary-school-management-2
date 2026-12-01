import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { BookMarked, ChevronLeft, ChevronRight, Pencil, Plus, Printer, Trash2 } from 'lucide-react';
import { Button } from '@project/components/ui/button';
import { Input } from '@project/components/ui/input';
import { Textarea } from '@project/components/ui/textarea';
import { Skeleton } from '@project/components/ui/skeleton';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@project/components/ui/dialog';
import { deleteDiary, listDiaries, saveDiary } from '../../lib/classroom.functions';
import { canWrite } from '../../lib/roles';
import { addDays, esc, fmtDate, todayISO } from '../../lib/format';
import { openPrint } from '../../lib/exporters';
import { Pick } from '../ScopeFilters';
import { Confirm, DateField, Empty, Field, Panel } from '../kit';
import { subjectName, subjectsQuery, useClassOptions, useRole } from '../academics/shared';

type Diary = Awaited<ReturnType<typeof listDiaries>>[number];

export function DiaryTab() {
  const { role, family, session } = useRole();
  const classes = useClassOptions();
  const { data: subjects } = useQuery(subjectsQuery);
  const [classId, setClassId] = useState<string>();
  const [to, setTo] = useState(todayISO());
  const from = addDays(to, -6);
  const { data, isLoading } = useQuery({ queryKey: ['homework', from, to, classId], queryFn: () => listDiaries({ data: { from, to: addDays(to, 30), classId } }) });
  const [edit, setEdit] = useState<Diary | 'new' | null>(null);
  const qc = useQueryClient();
  const can = !family && canWrite(role, 'classroom');
  const del = useMutation({ mutationFn: (id: string) => deleteDiary({ data: { id } }), onSuccess: () => { toast.success('Deleted'); return qc.invalidateQueries({ queryKey: ['homework'] }); }, onError: e => toast.error(e.message) });
  const cname = (id: string) => classes.find(c => c.id === id)?.name ?? '';
  const items = (data ?? []).filter(d => d.date >= from);
  const print = () => openPrint('Homework diary', `<h2>${esc(session.school.name)} — Homework diary ${fmtDate(from)} – ${fmtDate(to)}</h2>${items.map(d => `<div style="border-bottom:1px solid #ddd;padding:8px 0"><b>${fmtDate(d.date)} · ${esc(cname(d.classId))} · ${esc(subjectName(subjects, d.subjectId))}</b><div>${esc(d.title)}${d.due ? ` (due ${fmtDate(d.due)})` : ''}</div><div style="white-space:pre-wrap;color:#444">${esc(d.details)}</div></div>`).join('')}`);
  return (
    <Panel title="Daily homework diary" actions={
      <div className="flex flex-wrap gap-2">
        <Pick value={classId} onChange={setClassId} placeholder="Class" allLabel="All my classes" options={classes} />
        <div className="flex items-center bg-card border border-border rounded-lg">
          <Button size="icon" variant="ghost" onClick={() => setTo(addDays(to, -7))}><ChevronLeft className="h-4 w-4 rtl:rotate-180" /></Button>
          <span className="text-xs px-1">{fmtDate(from)} – {fmtDate(to)}</span>
          <Button size="icon" variant="ghost" onClick={() => setTo(addDays(to, 7))}><ChevronRight className="h-4 w-4 rtl:rotate-180" /></Button>
        </div>
        <Button size="sm" variant="outline" disabled={!items.length} onClick={print}><Printer className="h-4 w-4" /></Button>
        {can && <Button size="sm" onClick={() => setEdit('new')}><Plus className="h-4 w-4 me-1" />Post homework</Button>}
      </div>}>
      {isLoading ? <Skeleton className="h-48" /> : !items.length ? <Empty text="No homework posted for this week" icon={BookMarked} /> : (
        <div className="space-y-3">
          {items.map(d => (
            <div key={d.id} className="border border-border rounded-xl p-4 flex gap-4">
              <div className="text-center shrink-0 w-14"><div className="text-2xl font-extrabold text-primary leading-none">{d.date.slice(8)}</div><div className="text-xs text-muted-foreground">{fmtDate(d.date).slice(3)}</div></div>
              <div className="flex-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground"><span className="bg-secondary text-secondary-foreground rounded px-1.5 py-0.5">{cname(d.classId)}</span>{subjectName(subjects, d.subjectId)}{d.due && <span className="text-primary font-medium">Due {fmtDate(d.due)}</span>}</div>
                <div className="font-semibold mt-1">{d.title}</div>
                <p className="text-sm text-muted-foreground whitespace-pre-wrap mt-1">{d.details}</p>
              </div>
              {can && (
                <div className="flex flex-col">
                  <Button size="icon" variant="ghost" onClick={() => setEdit(d)}><Pencil className="h-4 w-4" /></Button>
                  <Confirm title="Delete this entry?" onConfirm={() => del.mutate(d.id)}><Button size="icon" variant="ghost" className="text-destructive"><Trash2 className="h-4 w-4" /></Button></Confirm>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
      {edit && <DiaryDialog value={edit === 'new' ? null : edit} onClose={() => setEdit(null)} />}
    </Panel>
  );
}

function DiaryDialog({ value, onClose }: { value: Diary | null; onClose: () => void }) {
  const classes = useClassOptions();
  const { data: subjects = [] } = useQuery(subjectsQuery);
  const qc = useQueryClient();
  const [v, setV] = useState({ classId: value?.classId ?? '', subjectId: value?.subjectId ?? '', title: value?.title ?? '', date: value?.date ?? todayISO(), due: value?.due ?? '', details: value?.details ?? '' });
  const m = useMutation({
    mutationFn: () => saveDiary({ data: { ...v, id: value?.id } }),
    onSuccess: async () => { toast.success('Homework posted'); await qc.invalidateQueries({ queryKey: ['homework'] }); onClose(); },
    onError: e => toast.error(e.message),
  });
  return (
    <Dialog open onOpenChange={o => !o && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader><DialogTitle>{value ? 'Edit homework' : 'Post homework'}</DialogTitle></DialogHeader>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Class *"><Pick value={v.classId || undefined} onChange={x => setV({ ...v, classId: x ?? '' })} placeholder="Class" className="w-full" options={classes} /></Field>
          <Field label="Subject"><Pick value={v.subjectId || undefined} onChange={x => setV({ ...v, subjectId: x ?? '' })} placeholder="Subject" className="w-full" options={subjects} /></Field>
          <Field label="Title *" className="col-span-2"><Input value={v.title} onChange={e => setV({ ...v, title: e.target.value })} placeholder="Exercise 4.2, questions 1–10" /></Field>
          <Field label="Date"><DateField value={v.date} onChange={x => setV({ ...v, date: x })} /></Field>
          <Field label="Due date"><DateField value={v.due} onChange={x => setV({ ...v, due: x })} /></Field>
          <Field label="Details *" className="col-span-2"><Textarea rows={4} value={v.details} onChange={e => setV({ ...v, details: e.target.value })} /></Field>
        </div>
        <div className="flex justify-end gap-2"><Button variant="outline" onClick={onClose}>Cancel</Button><Button disabled={m.isPending || !v.classId || v.title.length < 2 || v.details.length < 2} onClick={() => m.mutate()}>Post</Button></div>
      </DialogContent>
    </Dialog>
  );
}
