import { createFileRoute } from '@tanstack/react-router';
import { queryOptions, useMutation, useQuery, useQueryClient, useSuspenseQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { toast } from 'sonner';
import { useUpload } from 'zitejs/upload';
import { CheckCircle2, ClipboardList, Clock, FolderKanban, Paperclip, Plus, Trash2 } from 'lucide-react';
import { Button } from '@project/components/ui/button';
import { Input } from '@project/components/ui/input';
import { Textarea } from '@project/components/ui/textarea';
import { Checkbox } from '@project/components/ui/checkbox';
import { DateTimePicker } from '@project/components/ui/date-picker';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@project/components/ui/dialog';
import { deleteTask, gradeSubmission, listSubmissions, listTasks, saveTask, submitTask } from '../../lib/learning.functions';
import { fmtDateTime } from '../../lib/format';
import { cn } from '@project/components/lib/utils';
import { Confirm, Empty, Field, PageHeader, StatusBadge } from '../../components/kit';
import { Pick } from '../../components/ScopeFilters';
import { useClassOptions } from '../../components/academics/shared';

const tasksQuery = queryOptions({ queryKey: ['tasks'], queryFn: () => listTasks() });
type Task = Awaited<ReturnType<typeof listTasks>>['tasks'][number];

export const Route = createFileRoute('/_app/tasks')({
  head: () => ({ meta: [{ title: 'Tasks & projects' }] }),
  loader: ({ context }) => context.queryClient.query(tasksQuery),
  component: TasksPage,
});

function TasksPage() {
  const { data } = useSuspenseQuery(tasksQuery);
  const [kind, setKind] = useState<'Task' | 'Project'>('Task');
  const [open, setOpen] = useState<Task | null>(null);
  const [edit, setEdit] = useState<Task | 'new' | null>(null);
  const list = data.tasks.filter(t => t.kind === kind);
  const family = !data.canManage && data.children.length > 0;
  return (
    <div>
      <PageHeader title="Tasks & projects" icon={ClipboardList} subtitle={family ? 'Hand in your work and see your teacher’s feedback' : 'Set assignments and projects, then grade what students hand in'}
        actions={data.canManage && <Button onClick={() => setEdit('new')}><Plus className="h-4 w-4 me-1" />New {kind.toLowerCase()}</Button>} />
      <div className="flex gap-2 mb-4">
        {(['Task', 'Project'] as const).map(k => (
          <Button key={k} variant={kind === k ? 'default' : 'outline'} size="sm" onClick={() => setKind(k)}>
            {k === 'Task' ? <ClipboardList className="h-4 w-4 me-1" /> : <FolderKanban className="h-4 w-4 me-1" />}{k === 'Task' ? 'My tasks' : 'Projects'}
          </Button>
        ))}
      </div>
      {!list.length && <Empty text={`No ${kind.toLowerCase()}s yet`} icon={ClipboardList} />}
      <div className="space-y-3">
        {list.map(t => <TaskCard key={t.id} t={t} family={family} onOpen={() => (data.canManage ? setOpen(t) : setOpen(t))} onEdit={data.canManage ? () => setEdit(t) : undefined} />)}
      </div>
      {open && (family ? <SubmitDialog t={open} children_={data.children} onClose={() => setOpen(null)} /> : <GradeDialog t={open} onClose={() => setOpen(null)} />)}
      {edit && <TaskDialog value={edit === 'new' ? null : edit} kind={kind} onClose={() => setEdit(null)} />}
    </div>
  );
}

function TaskCard({ t, family, onOpen, onEdit }: { t: Task; family: boolean; onOpen: () => void; onEdit?: () => void }) {
  const mine = t.mine[0];
  const overdue = t.dueAt && Date.parse(t.dueAt) < Date.now();
  return (
    <button onClick={onOpen} className="w-full text-start bg-card border border-border rounded-xl p-4 hover:border-primary transition-colors flex flex-wrap items-start gap-3">
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="font-semibold">{t.title}</span>
          {family ? <StatusBadge value={mine?.status ?? (t.open ? 'Not submitted' : 'Closed')} /> : <StatusBadge value={t.open ? 'Open' : 'Closed'} />}
        </div>
        <div className="text-xs text-muted-foreground mt-0.5">{t.className}{t.subject && ` · ${t.subject}`}{!family && ` · ${t.submitted} submitted`}</div>
      </div>
      <div className="flex flex-col items-end gap-1 text-xs">
        {family && mine?.score != null && <span className="rounded-md bg-success/15 text-success font-bold px-2 py-0.5">{mine.score} / {t.maxScore}</span>}
        <span className="rounded-md border border-border px-2 py-0.5">Max {t.maxScore}</span>
        {t.dueAt && <span className={cn('flex items-center gap-1', overdue ? 'text-destructive' : 'text-muted-foreground')}><Clock className="h-3 w-3" />{fmtDateTime(t.dueAt)}</span>}
        {onEdit && <span role="button" onClick={e => { e.stopPropagation(); onEdit(); }} className="text-primary font-medium">Edit</span>}
      </div>
    </button>
  );
}

function SubmitDialog({ t, children_, onClose }: { t: Task; children_: { id: string; name: string }[]; onClose: () => void }) {
  const [studentId, setStudentId] = useState(children_[0]?.id ?? '');
  const mine = t.mine.find(m => m.studentId === studentId);
  const [answer, setAnswer] = useState(mine?.answer ?? '');
  const [link, setLink] = useState(mine?.link ?? '');
  const [files, setFiles] = useState<{ url: string; filename: string }[]>(mine?.files.map(f => ({ url: f.url, filename: f.name })) ?? []);
  const { upload, isUploading } = useUpload();
  const qc = useQueryClient();
  const m = useMutation({
    mutationFn: () => submitTask({ data: { assignmentId: t.id, studentId, answer, link, files } }),
    onSuccess: () => { toast.success('Submitted'); onClose(); return qc.invalidateQueries({ queryKey: ['tasks'] }); },
    onError: e => toast.error(e.message),
  });
  const graded = mine?.status === 'Graded';
  const linkBad = link !== '' && !/^https?:\/\/\S+$/.test(link);
  return (
    <Dialog open onOpenChange={o => !o && onClose()}>
      <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>{t.title}</DialogTitle></DialogHeader>
        {t.description && <p className="text-sm whitespace-pre-wrap text-muted-foreground">{t.description}</p>}
        {children_.length > 1 && <Field label="Child"><Pick value={studentId} onChange={v => setStudentId(v ?? '')} placeholder="Choose" options={children_} className="w-full" /></Field>}
        {mine && (mine.feedback || mine.score != null) && (
          <div className="rounded-lg bg-muted p-3 text-sm"><div className="font-medium flex items-center gap-1"><CheckCircle2 className="h-4 w-4 text-success" />Teacher feedback {mine.score != null && `· ${mine.score}/${t.maxScore}`}</div>{mine.feedback}</div>
        )}
        <Field label="Answer / notes"><Textarea rows={5} value={answer} disabled={graded} onChange={e => setAnswer(e.target.value)} /></Field>
        <Field label="Link (GitHub, Google Drive…)" error={linkBad ? 'Enter a full link starting with https://' : undefined}><Input value={link} disabled={graded} placeholder="https://…" onChange={e => setLink(e.target.value)} /></Field>
        <Field label="Files">
          <div className="space-y-1">
            {files.map((f, i) => <div key={f.url} className="flex items-center gap-2 text-sm"><Paperclip className="h-3 w-3" /><a href={f.url} target="_blank" rel="noreferrer" className="text-primary truncate flex-1">{f.filename}</a>{!graded && <button onClick={() => setFiles(x => x.filter((_, j) => j !== i))}><Trash2 className="h-3 w-3" /></button>}</div>)}
            {!graded && <Input type="file" disabled={isUploading} onChange={async e => {
              const f = e.target.files?.[0]; if (!f) return;
              try { const { url } = await upload(f); setFiles(x => [...x, { url, filename: f.name }]); } catch { toast.error('Upload failed'); }
              e.target.value = '';
            }} />}
          </div>
        </Field>
        <div className="flex justify-end gap-2"><Button variant="outline" onClick={onClose}>Close</Button>
          {!graded && t.open && <Button disabled={m.isPending || isUploading || linkBad || !studentId || (!answer.trim() && !link && !files.length)} onClick={() => m.mutate()}>{mine ? 'Resubmit' : 'Submit'}</Button>}</div>
      </DialogContent>
    </Dialog>
  );
}

function GradeDialog({ t, onClose }: { t: Task; onClose: () => void }) {
  const { data, isLoading } = useQuery({ queryKey: ['tasks', 'subs', t.id], queryFn: () => listSubmissions({ data: { assignmentId: t.id } }) });
  return (
    <Dialog open onOpenChange={o => !o && onClose()}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>{t.title} — submissions</DialogTitle></DialogHeader>
        {isLoading && <p className="text-sm text-muted-foreground">Loading…</p>}
        <div className="space-y-3">{data?.map(s => <GradeRow key={s.id} s={s} max={t.maxScore} />)}</div>
      </DialogContent>
    </Dialog>
  );
}

function GradeRow({ s, max }: { s: Awaited<ReturnType<typeof listSubmissions>>[number]; max: number }) {
  const [score, setScore] = useState(s.score == null ? '' : String(s.score));
  const [feedback, setFeedback] = useState(s.feedback);
  const qc = useQueryClient();
  const m = useMutation({
    mutationFn: (status: 'Accepted' | 'Graded' | 'Returned') => gradeSubmission({ data: { id: s.subId!, status, score: score === '' ? null : Number(score), feedback } }),
    onSuccess: () => { toast.success('Saved'); return qc.invalidateQueries({ queryKey: ['tasks'] }); },
    onError: e => toast.error(e.message),
  });
  return (
    <div className="border border-border rounded-lg p-3 text-sm space-y-2">
      <div className="flex items-center gap-2"><span className="font-medium flex-1">{s.name} <span className="text-muted-foreground text-xs">{s.number}</span></span><StatusBadge value={s.status} /></div>
      {s.subId && <>
        {s.answer && <p className="whitespace-pre-wrap text-muted-foreground">{s.answer}</p>}
        <div className="flex flex-wrap gap-3">{s.link && <a href={s.link} target="_blank" rel="noreferrer" className="text-primary">Open link</a>}{s.files.map(f => <a key={f.url} href={f.url} target="_blank" rel="noreferrer" className="text-primary">{f.name}</a>)}</div>
        <div className="flex flex-wrap gap-2 items-center">
          <Input type="number" className="w-24" placeholder={`/ ${max}`} value={score} onChange={e => setScore(e.target.value)} />
          <Input className="flex-1 min-w-40" placeholder="Feedback" value={feedback} onChange={e => setFeedback(e.target.value)} />
          <Button size="sm" variant="outline" disabled={m.isPending} onClick={() => m.mutate('Accepted')}>Accept</Button>
          <Button size="sm" variant="outline" disabled={m.isPending} onClick={() => m.mutate('Returned')}>Return</Button>
          <Button size="sm" disabled={m.isPending || score === '' || Number(score) > max} onClick={() => m.mutate('Graded')}>Grade</Button>
        </div>
      </>}
    </div>
  );
}

function TaskDialog({ value, kind, onClose }: { value: Task | null; kind: 'Task' | 'Project'; onClose: () => void }) {
  const classes = useClassOptions();
  const [v, setV] = useState({ title: value?.title ?? '', description: value?.description ?? '', kind: (value?.kind ?? kind) as 'Task' | 'Project', classId: value?.classId ?? classes[0]?.id ?? '', subject: value?.subject ?? '', dueAt: value?.dueAt ?? '', maxScore: value?.maxScore ?? (kind === 'Project' ? 30 : 15), open: value?.open ?? true });
  const qc = useQueryClient();
  const done = () => { onClose(); return qc.invalidateQueries({ queryKey: ['tasks'] }); };
  const save = useMutation({ mutationFn: () => saveTask({ data: { ...v, id: value?.id } }), onSuccess: () => { toast.success('Saved'); return done(); }, onError: e => toast.error(e.message) });
  const del = useMutation({ mutationFn: () => deleteTask({ data: { id: value!.id } }), onSuccess: done, onError: e => toast.error(e.message) });
  return (
    <Dialog open onOpenChange={o => !o && onClose()}>
      <DialogContent className="max-w-xl">
        <DialogHeader><DialogTitle>{value ? 'Edit' : 'New'} {v.kind.toLowerCase()}</DialogTitle></DialogHeader>
        <div className="grid sm:grid-cols-2 gap-4">
          <Field label="Title *" className="sm:col-span-2" error={v.title && v.title.length < 2 ? 'Too short' : undefined}><Input value={v.title} onChange={e => setV({ ...v, title: e.target.value })} /></Field>
          <Field label="Instructions" className="sm:col-span-2"><Textarea rows={4} value={v.description} onChange={e => setV({ ...v, description: e.target.value })} /></Field>
          <Field label="Type"><Pick value={v.kind} onChange={x => setV({ ...v, kind: (x ?? 'Task') as 'Task' | 'Project' })} placeholder="" options={[{ id: 'Task', name: 'Task' }, { id: 'Project', name: 'Project' }]} className="w-full" /></Field>
          <Field label="Class *"><Pick value={v.classId || undefined} onChange={x => setV({ ...v, classId: x ?? '' })} placeholder="Choose" options={classes} className="w-full" /></Field>
          <Field label="Subject"><Input value={v.subject} onChange={e => setV({ ...v, subject: e.target.value })} /></Field>
          <Field label="Max score"><Input type="number" min={1} value={v.maxScore} onChange={e => setV({ ...v, maxScore: Number(e.target.value) })} /></Field>
          <Field label="Due" className="sm:col-span-2"><DateTimePicker value={v.dueAt ? new Date(v.dueAt) : undefined} onChange={d => setV({ ...v, dueAt: d ? d.toISOString() : '' })} /></Field>
          <label className="flex items-center gap-2 text-sm"><Checkbox checked={v.open} onCheckedChange={c => setV({ ...v, open: !!c })} />Open for submissions</label>
        </div>
        <div className="flex justify-between">
          {value ? <Confirm title="Delete this task and all submissions?" onConfirm={() => del.mutate()}><Button variant="ghost" className="text-destructive">Delete</Button></Confirm> : <span />}
          <div className="flex gap-2"><Button variant="outline" onClick={onClose}>Cancel</Button><Button disabled={save.isPending || v.title.length < 2 || !v.classId || v.maxScore <= 0} onClick={() => save.mutate()}>Save</Button></div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
