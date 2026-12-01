import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useUpload } from 'zitejs/upload';
import { ExternalLink, FileText, Library, Paperclip, Pencil, Plus, Trash2, Video, X } from 'lucide-react';
import { Button } from '@project/components/ui/button';
import { Input } from '@project/components/ui/input';
import { Textarea } from '@project/components/ui/textarea';
import { Skeleton } from '@project/components/ui/skeleton';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@project/components/ui/dialog';
import { deleteMaterial, listMaterials, saveMaterial } from '../../lib/classroom.functions';
import { canWrite } from '../../lib/roles';
import { fmtDateTime } from '../../lib/format';
import { Pick } from '../ScopeFilters';
import { Confirm, Empty, Field, Panel } from '../kit';
import { subjectName, subjectsQuery, useClassOptions, useRole } from '../academics/shared';

type Material = Awaited<ReturnType<typeof listMaterials>>[number];
const TYPES = ['Notes', 'Lecture Video', 'Worksheet', 'Online Class', 'Other'] as const;

export function MaterialsTab() {
  const { role, family } = useRole();
  const classes = useClassOptions();
  const { data: subjects } = useQuery(subjectsQuery);
  const [classId, setClassId] = useState<string>();
  const [type, setType] = useState<string>();
  const { data, isLoading } = useQuery({ queryKey: ['studyMaterials', classId], queryFn: () => listMaterials({ data: { classId } }) });
  const [edit, setEdit] = useState<Material | 'new' | null>(null);
  const qc = useQueryClient();
  const can = !family && canWrite(role, 'classroom');
  const del = useMutation({ mutationFn: (id: string) => deleteMaterial({ data: { id } }), onSuccess: () => { toast.success('Deleted'); return qc.invalidateQueries({ queryKey: ['studyMaterials'] }); }, onError: e => toast.error(e.message) });
  const items = (data ?? []).filter(m => !type || m.type === type);
  return (
    <Panel title="Study materials & online classes" actions={
      <div className="flex flex-wrap gap-2">
        <Pick value={classId} onChange={setClassId} placeholder="Class" allLabel="All classes" options={classes} />
        <Pick value={type} onChange={setType} placeholder="Type" allLabel="All types" options={TYPES.map(t => ({ id: t, name: t }))} />
        {can && <Button size="sm" onClick={() => setEdit('new')}><Plus className="h-4 w-4 me-1" />Share</Button>}
      </div>}>
      {isLoading ? <Skeleton className="h-48" /> : !items.length ? <Empty text="Nothing shared yet" icon={Library} /> : (
        <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-3">
          {items.map(m => (
            <div key={m.id} className="border border-border rounded-xl p-4 flex flex-col gap-2 bg-card">
              <div className="flex items-start gap-3">
                <div className="h-10 w-10 shrink-0 rounded-lg bg-primary/10 text-primary grid place-items-center">{m.type === 'Online Class' || m.type === 'Lecture Video' ? <Video className="h-5 w-5" /> : <FileText className="h-5 w-5" />}</div>
                <div className="min-w-0 flex-1">
                  <div className="font-semibold leading-tight">{m.title}</div>
                  <div className="text-xs text-muted-foreground">{m.type} · {classes.find(c => c.id === m.classId)?.name} · {subjectName(subjects, m.subjectId)}</div>
                </div>
              </div>
              {m.scheduledFor && <div className="text-xs font-medium text-primary">Starts {fmtDateTime(m.scheduledFor)}</div>}
              {m.description && <p className="text-sm text-muted-foreground line-clamp-3">{m.description}</p>}
              <div className="flex flex-wrap gap-2 mt-auto">
                {m.link && <a href={m.link} target="_blank" rel="noreferrer"><Button size="sm" variant={m.type === 'Online Class' ? 'default' : 'outline'}><ExternalLink className="h-3.5 w-3.5 me-1" />{m.type === 'Online Class' ? 'Join class' : 'Open link'}</Button></a>}
                {m.files.map(f => <a key={f.url} href={f.url} target="_blank" rel="noreferrer" className="text-xs inline-flex items-center gap-1 border border-border rounded-md px-2 py-1 hover:bg-muted"><Paperclip className="h-3 w-3" />{f.name}</a>)}
                {can && <div className="ms-auto flex"><Button size="icon" variant="ghost" onClick={() => setEdit(m)}><Pencil className="h-4 w-4" /></Button><Confirm title="Delete this material?" onConfirm={() => del.mutate(m.id)}><Button size="icon" variant="ghost" className="text-destructive"><Trash2 className="h-4 w-4" /></Button></Confirm></div>}
              </div>
            </div>
          ))}
        </div>
      )}
      {edit && <MaterialDialog value={edit === 'new' ? null : edit} onClose={() => setEdit(null)} />}
    </Panel>
  );
}

function MaterialDialog({ value, onClose }: { value: Material | null; onClose: () => void }) {
  const classes = useClassOptions();
  const { data: subjects = [] } = useQuery(subjectsQuery);
  const { upload, isUploading } = useUpload();
  const qc = useQueryClient();
  const [v, setV] = useState({
    classId: value?.classId ?? '', subjectId: value?.subjectId ?? '', title: value?.title ?? '', type: (value?.type ?? 'Notes') as (typeof TYPES)[number],
    description: value?.description ?? '', link: value?.link ?? '', files: value?.files ?? [], scheduledFor: value?.scheduledFor?.slice(0, 16) ?? '',
  });
  const m = useMutation({
    mutationFn: () => saveMaterial({ data: { ...v, id: value?.id, scheduledFor: v.scheduledFor ? new Date(v.scheduledFor).toISOString() : '' } }),
    onSuccess: async () => { toast.success('Shared'); await qc.invalidateQueries({ queryKey: ['studyMaterials'] }); onClose(); },
    onError: e => toast.error(e.message),
  });
  const onFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    try { const { url } = await upload(f); setV(s => ({ ...s, files: [...s.files, { url, name: f.name }] })); } catch { toast.error('Upload failed'); }
    e.target.value = '';
  };
  const linkBad = !!v.link && !/^https?:\/\/\S+$/.test(v.link);
  return (
    <Dialog open onOpenChange={o => !o && onClose()}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>{value ? 'Edit material' : 'Share material or online class'}</DialogTitle></DialogHeader>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Title *" className="col-span-2"><Input value={v.title} onChange={e => setV({ ...v, title: e.target.value })} /></Field>
          <Field label="Type"><Pick value={v.type} onChange={x => x && setV({ ...v, type: x as typeof v.type })} placeholder="Type" className="w-full" options={TYPES.map(t => ({ id: t, name: t }))} /></Field>
          <Field label="Class *"><Pick value={v.classId || undefined} onChange={x => setV({ ...v, classId: x ?? '' })} placeholder="Class" className="w-full" options={classes} /></Field>
          <Field label="Subject" className="col-span-2"><Pick value={v.subjectId || undefined} onChange={x => setV({ ...v, subjectId: x ?? '' })} placeholder="Subject" className="w-full" options={subjects} /></Field>
          <Field label={v.type === 'Online Class' ? 'Meeting link (Zoom, Google Meet, Jitsi) *' : 'Link'} className="col-span-2" error={linkBad ? 'Enter a full link starting with https://' : undefined}><Input value={v.link} onChange={e => setV({ ...v, link: e.target.value })} placeholder="https://" /></Field>
          {v.type === 'Online Class' && <Field label="Starts at" className="col-span-2"><Input type="datetime-local" value={v.scheduledFor} onChange={e => setV({ ...v, scheduledFor: e.target.value })} /></Field>}
          <Field label="Description" className="col-span-2"><Textarea rows={3} value={v.description} onChange={e => setV({ ...v, description: e.target.value })} /></Field>
          <Field label="Files" className="col-span-2">
            <div className="space-y-1.5">
              {v.files.map(f => <div key={f.url} className="flex items-center justify-between text-sm border border-border rounded px-2 py-1"><span className="truncate">{f.name}</span><button onClick={() => setV({ ...v, files: v.files.filter(x => x.url !== f.url) })}><X className="h-4 w-4" /></button></div>)}
              <Input type="file" disabled={isUploading} onChange={onFile} />
            </div>
          </Field>
        </div>
        <div className="flex justify-end gap-2"><Button variant="outline" onClick={onClose}>Cancel</Button><Button disabled={m.isPending || isUploading || linkBad || !v.classId || v.title.length < 2 || (v.type === 'Online Class' && !v.link)} onClick={() => m.mutate()}>Save</Button></div>
      </DialogContent>
    </Dialog>
  );
}
