import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { CalendarDays, ClipboardList, Lock, LockOpen, Pencil, Plus, Trash2 } from 'lucide-react';
import { Button } from '@project/components/ui/button';
import { Input } from '@project/components/ui/input';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@project/components/ui/dialog';
import { setMarksLock, deleteExam, deleteExamPaper, listExamPapers, saveExam, saveExamPaper } from '../../lib/academics.functions';
import { lookupsQuery } from '../../lib/queries';
import { fmtDate, todayISO } from '../../lib/format';
import { DataTable } from '../DataTable';
import { Pick } from '../ScopeFilters';
import { Confirm, DateField, Field, Panel, StatusBadge } from '../kit';
import { examsQuery, subjectName, subjectsQuery, useRole } from './shared';

type Exam = Awaited<ReturnType<typeof import('../../lib/academics.functions').listExams>>[number];

export function ExamsTab() {
  const { admin, family } = useRole();
  const { data = [] } = useQuery(examsQuery);
  const { data: lk } = useQuery({ ...lookupsQuery, enabled: !family });
  const qc = useQueryClient();
  const [edit, setEdit] = useState<Exam | 'new' | null>(null);
  const [papers, setPapers] = useState<Exam | null>(null);
  const del = useMutation({
    mutationFn: (id: string) => deleteExam({ data: { id } }),
    onSuccess: () => { toast.success('Exam deleted'); return qc.invalidateQueries({ queryKey: ['exams'] }); },
    onError: e => toast.error(e.message),
  });
  const lock = useMutation({
    mutationFn: (v: { id: string; locked: boolean }) => setMarksLock({ data: v }),
    onSuccess: (_, v) => { toast.success(v.locked ? 'Marks locked' : 'Marks unlocked'); return qc.invalidateQueries({ queryKey: ['exams'] }); },
    onError: e => toast.error(e.message),
  });
  const year = (id: string) => lk?.years.find(y => y.id === id)?.name ?? '';
  return (
    <Panel title="Exams, tests & terms" actions={admin && <Button size="sm" onClick={() => setEdit('new')}><Plus className="h-4 w-4 me-1" />New exam / test</Button>}>
      <DataTable
        rows={data} searchText={e => `${e.name} ${e.type}`} placeholder="Search exams…" empty="No exams yet"
        columns={[
          { key: 'name', header: 'Name', cell: e => <span className="font-medium">{e.name}</span>, sort: e => e.name },
          { key: 'type', header: 'Type', cell: e => e.type, sort: e => e.type },
          { key: 'year', header: 'Year', cell: e => year(e.yearId) },
          { key: 'dates', header: 'Dates', cell: e => `${fmtDate(e.start)} – ${fmtDate(e.end)}`, sort: e => e.start },
          { key: 'max', header: 'Max marks', cell: e => e.maxMarks },
          { key: 'status', header: 'Status', cell: e => <div className="flex items-center gap-1.5"><StatusBadge value={e.status} />{e.locked && <Lock className="h-3.5 w-3.5 text-muted-foreground" aria-label="Marks locked" />}</div>, sort: e => e.status },
          {
            key: 'act', header: '', cell: e => (
              <div className="flex justify-end">
                <Button size="sm" variant="ghost" onClick={() => setPapers(e)}><CalendarDays className="h-4 w-4 me-1" />Date sheet</Button>
                {admin && <Button size="sm" variant="ghost" disabled={lock.isPending} onClick={() => lock.mutate({ id: e.id, locked: !e.locked })}>{e.locked ? <><LockOpen className="h-4 w-4 me-1" />Unlock</> : <><Lock className="h-4 w-4 me-1" />Lock marks</>}</Button>}
                {admin && <Button size="icon" variant="ghost" onClick={() => setEdit(e)}><Pencil className="h-4 w-4" /></Button>}
                {admin && <Confirm title={`Delete ${e.name}?`} description="All marks and remarks for it are deleted too." onConfirm={() => del.mutate(e.id)}><Button size="icon" variant="ghost" className="text-destructive"><Trash2 className="h-4 w-4" /></Button></Confirm>}
              </div>
            ),
          },
        ]}
      />
      {edit && <ExamDialog value={edit === 'new' ? null : edit} onClose={() => setEdit(null)} />}
      {papers && <PapersDialog exam={papers} can={admin} onClose={() => setPapers(null)} />}
    </Panel>
  );
}

function ExamDialog({ value, onClose }: { value: Exam | null; onClose: () => void }) {
  const qc = useQueryClient();
  const { data: lk } = useQuery(lookupsQuery);
  const [v, setV] = useState({
    name: value?.name ?? '', type: (value?.type ?? 'Test') as 'Test' | 'Term Exam' | 'Final Exam', yearId: value?.yearId || lk?.years.find(y => y.isCurrent)?.id || '',
    start: value?.start ?? todayISO(), end: value?.end ?? todayISO(), maxMarks: value?.maxMarks ?? 100, weight: value?.weight ?? 1,
    status: (value?.status ?? 'Upcoming') as 'Upcoming' | 'Marks Entry' | 'Published',
  });
  const m = useMutation({
    mutationFn: () => saveExam({ data: { ...v, id: value?.id } }),
    onSuccess: async () => { toast.success('Exam saved'); await qc.invalidateQueries({ queryKey: ['exams'] }); onClose(); },
    onError: e => toast.error(e.message),
  });
  return (
    <Dialog open onOpenChange={o => !o && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader><DialogTitle>{value ? 'Edit exam' : 'New exam / test'}</DialogTitle></DialogHeader>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Name *" className="col-span-2"><Input value={v.name} onChange={e => setV({ ...v, name: e.target.value })} placeholder="First Term Exam 2026" /></Field>
          <Field label="Type"><Pick value={v.type} onChange={x => x && setV({ ...v, type: x as typeof v.type })} placeholder="Type" className="w-full" options={['Test', 'Term Exam', 'Final Exam'].map(s => ({ id: s, name: s }))} /></Field>
          <Field label="Academic year *"><Pick value={v.yearId || undefined} onChange={x => setV({ ...v, yearId: x ?? '' })} placeholder="Year" className="w-full" options={lk?.years ?? []} /></Field>
          <Field label="Start date"><DateField value={v.start} onChange={x => setV({ ...v, start: x })} /></Field>
          <Field label="End date"><DateField value={v.end} onChange={x => setV({ ...v, end: x })} /></Field>
          <Field label="Max marks per subject"><Input type="number" min={1} value={v.maxMarks} onChange={e => setV({ ...v, maxMarks: Number(e.target.value) })} /></Field>
          <Field label="Status"><Pick value={v.status} onChange={x => x && setV({ ...v, status: x as typeof v.status })} placeholder="Status" className="w-full" options={['Upcoming', 'Marks Entry', 'Published'].map(s => ({ id: s, name: s }))} /></Field>
        </div>
        <p className="text-xs text-muted-foreground">Publishing makes results visible to parents and students and locks marks entry for teachers.</p>
        <div className="flex justify-end gap-2"><Button variant="outline" onClick={onClose}>Cancel</Button><Button disabled={m.isPending || v.name.length < 2 || !v.yearId || v.maxMarks < 1} onClick={() => m.mutate()}>Save</Button></div>
      </DialogContent>
    </Dialog>
  );
}

function PapersDialog({ exam, can, onClose }: { exam: Exam; can: boolean; onClose: () => void }) {
  const qc = useQueryClient();
  const { data: subjects } = useQuery(subjectsQuery);
  const { family } = useRole();
  const { data: lk } = useQuery({ ...lookupsQuery, enabled: !family });
  const { data = [] } = useQuery({ queryKey: ['exams', 'papers', exam.id], queryFn: () => listExamPapers({ data: { examId: exam.id } }) });
  const [v, setV] = useState({ gradeId: '', subjectId: '', date: exam.start || todayISO(), start: '09:00', end: '10:30' });
  const refresh = () => qc.invalidateQueries({ queryKey: ['exams', 'papers', exam.id] });
  const add = useMutation({ mutationFn: () => saveExamPaper({ data: { ...v, examId: exam.id } }), onSuccess: () => { toast.success('Paper added'); return refresh(); }, onError: e => toast.error(e.message) });
  const del = useMutation({ mutationFn: (id: string) => deleteExamPaper({ data: { id } }), onSuccess: refresh, onError: e => toast.error(e.message) });
  const grade = (id: string) => lk?.grades.find(g => g.id === id)?.name ?? '';
  return (
    <Dialog open onOpenChange={o => !o && onClose()}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle className="flex items-center gap-2"><ClipboardList className="h-5 w-5" />{exam.name} — date sheet</DialogTitle></DialogHeader>
        {can && (
          <div className="grid grid-cols-2 md:grid-cols-6 gap-2 items-end bg-muted/50 rounded-lg p-3">
            <Field label="Grade" className="md:col-span-1"><Pick value={v.gradeId || undefined} onChange={x => setV({ ...v, gradeId: x ?? '' })} placeholder="Grade" className="w-full" options={lk?.grades ?? []} /></Field>
            <Field label="Subject" className="md:col-span-2"><Pick value={v.subjectId || undefined} onChange={x => setV({ ...v, subjectId: x ?? '' })} placeholder="Subject" className="w-full" options={subjects ?? []} /></Field>
            <Field label="Date" className="md:col-span-1"><DateField value={v.date} onChange={x => setV({ ...v, date: x })} /></Field>
            <Field label="From–to"><div className="flex gap-1"><Input type="time" value={v.start} onChange={e => setV({ ...v, start: e.target.value })} /><Input type="time" value={v.end} onChange={e => setV({ ...v, end: e.target.value })} /></div></Field>
            <Button disabled={add.isPending || !v.gradeId || !v.subjectId} onClick={() => add.mutate()}><Plus className="h-4 w-4" /></Button>
          </div>
        )}
        <div className="divide-y divide-border border border-border rounded-lg">
          {!data.length && <div className="p-6 text-center text-sm text-muted-foreground">No papers scheduled</div>}
          {data.map(p => (
            <div key={p.id} className="flex items-center justify-between px-3 py-2 text-sm">
              <div><span className="font-medium">{fmtDate(p.date)}</span> · {p.start}–{p.end} · {grade(p.gradeId)} · <b>{subjectName(subjects, p.subjectId)}</b></div>
              {can && <Button size="icon" variant="ghost" className="text-destructive" onClick={() => del.mutate(p.id)}><Trash2 className="h-4 w-4" /></Button>}
            </div>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
