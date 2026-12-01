import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { CalendarClock, Plus, Printer, Trash2 } from 'lucide-react';
import { Button } from '@project/components/ui/button';
import { Input } from '@project/components/ui/input';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@project/components/ui/dialog';
import { deleteTimetableEntry, listTimetable, saveTimetableEntry } from '../../lib/academics.functions';
import { lookupsQuery } from '../../lib/queries';
import { canWrite } from '../../lib/roles';
import { esc } from '../../lib/format';
import { openPrint } from '../../lib/exporters';
import { Pick } from '../ScopeFilters';
import { Empty, Field, Panel } from '../kit';
import { subjectName, subjectsQuery, useClassOptions, useRole } from './shared';

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const;
type Day = (typeof DAYS)[number];
type Entry = Awaited<ReturnType<typeof listTimetable>>[number];

export function TimetableTab() {
  const classes = useClassOptions();
  const { role, family, session } = useRole();
  const [classId, setClassId] = useState<string>();
  const cid = classId ?? classes[0]?.id;
  const { data: subjects } = useQuery(subjectsQuery);
  const { data: lk } = useQuery({ ...lookupsQuery, enabled: !family });
  const { data } = useQuery({ queryKey: ['timetable', cid], queryFn: () => listTimetable({ data: { classId: cid! } }), enabled: !!cid });
  const [edit, setEdit] = useState<Entry | { day: Day } | null>(null);
  const can = !family && canWrite(role, 'academics');
  const teacher = (id: string) => lk?.staff.find(s => s.id === id)?.name ?? '';
  const cname = classes.find(c => c.id === cid)?.name ?? '';
  const print = () => {
    const rows = DAYS.map(d => `<tr><th>${d}</th><td>${(data ?? []).filter(e => e.day === d).map(e => `<div><b>${e.start}–${e.end}</b> ${esc(subjectName(subjects, e.subjectId))} <small>${esc(teacher(e.teacherId))}</small></div>`).join('')}</td></tr>`).join('');
    openPrint(`Timetable ${cname}`, `<h2>${esc(session.school.name)} — Class timetable: ${esc(cname)}</h2><table border="1" cellpadding="6">${rows}</table>`, 'th{width:120px;text-align:left;background:#f3f3f3}td div{margin:2px 0}');
  };
  return (
    <Panel title="Class timetable" actions={
      <div className="flex gap-2">
        <Pick value={cid} onChange={setClassId} placeholder="Class" options={classes} />
        <Button size="sm" variant="outline" disabled={!data?.length} onClick={print}><Printer className="h-4 w-4 me-1" />Print</Button>
      </div>}>
      {!cid ? <Empty text="No class available" icon={CalendarClock} /> : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3">
          {DAYS.map(d => (
            <div key={d} className="bg-muted/40 border border-border rounded-xl p-2.5 min-h-40">
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm font-semibold">{d}</span>
                {can && <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => setEdit({ day: d })}><Plus className="h-4 w-4" /></Button>}
              </div>
              <div className="space-y-1.5">
                {(data ?? []).filter(e => e.day === d).map(e => (
                  <button key={e.id} disabled={!can} onClick={() => setEdit(e)} className="w-full text-start bg-card border-s-4 border-primary rounded-md px-2 py-1.5 shadow-sm">
                    <div className="text-xs text-muted-foreground tabular-nums">{e.start}–{e.end}{e.room && ` · ${e.room}`}</div>
                    <div className="text-sm font-medium">{subjectName(subjects, e.subjectId)}</div>
                    <div className="text-xs text-muted-foreground">{teacher(e.teacherId)}</div>
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
      {edit && cid && <PeriodDialog classId={cid} value={edit} onClose={() => setEdit(null)} />}
    </Panel>
  );
}

function PeriodDialog({ classId, value, onClose }: { classId: string; value: Entry | { day: Day }; onClose: () => void }) {
  const qc = useQueryClient();
  const { data: subjects } = useQuery(subjectsQuery);
  const { data: lk } = useQuery(lookupsQuery);
  const existing = 'id' in value ? value : null;
  const [v, setV] = useState({
    day: (existing?.day ?? value.day) as Day, start: existing?.start ?? '08:00', end: existing?.end ?? '08:40',
    subjectId: existing?.subjectId ?? '', teacherId: existing?.teacherId ?? '', room: existing?.room ?? '',
  });
  const done = async (msg: string) => { toast.success(msg); await qc.invalidateQueries({ queryKey: ['timetable'] }); onClose(); };
  const save = useMutation({ mutationFn: () => saveTimetableEntry({ data: { ...v, classId, id: existing?.id } }), onSuccess: () => done('Period saved'), onError: e => toast.error(e.message) });
  const del = useMutation({ mutationFn: () => deleteTimetableEntry({ data: { id: existing!.id } }), onSuccess: () => done('Period removed'), onError: e => toast.error(e.message) });
  const teachers = (lk?.staff ?? []).filter(s => s.role === 'Teacher' || s.role === 'Homeroom Teacher');
  return (
    <Dialog open onOpenChange={o => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader><DialogTitle>{existing ? 'Edit period' : 'Add period'}</DialogTitle></DialogHeader>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Day"><Pick value={v.day} onChange={x => x && setV({ ...v, day: x as Day })} placeholder="Day" className="w-full" options={DAYS.map(d => ({ id: d, name: d }))} /></Field>
          <Field label="Room"><Input value={v.room} onChange={e => setV({ ...v, room: e.target.value })} /></Field>
          <Field label="Start"><Input type="time" value={v.start} onChange={e => setV({ ...v, start: e.target.value })} /></Field>
          <Field label="End"><Input type="time" value={v.end} onChange={e => setV({ ...v, end: e.target.value })} /></Field>
          <Field label="Subject *" className="col-span-2"><Pick value={v.subjectId || undefined} onChange={x => setV({ ...v, subjectId: x ?? '' })} placeholder="Choose subject" className="w-full" options={subjects ?? []} /></Field>
          <Field label="Teacher" className="col-span-2"><Pick value={v.teacherId || undefined} onChange={x => setV({ ...v, teacherId: x ?? '' })} placeholder="Choose teacher" className="w-full" options={teachers} /></Field>
        </div>
        <div className="flex justify-between">
          {existing ? <Button variant="ghost" className="text-destructive" onClick={() => del.mutate()} disabled={del.isPending}><Trash2 className="h-4 w-4 me-1" />Remove</Button> : <span />}
          <div className="flex gap-2"><Button variant="outline" onClick={onClose}>Cancel</Button><Button disabled={save.isPending || !v.subjectId} onClick={() => save.mutate()}>Save</Button></div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
