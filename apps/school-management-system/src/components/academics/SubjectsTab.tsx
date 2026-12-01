import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { BookOpen, Pencil, Plus, Trash2 } from 'lucide-react';
import { Button } from '@project/components/ui/button';
import { Input } from '@project/components/ui/input';
import { Checkbox } from '@project/components/ui/checkbox';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@project/components/ui/dialog';
import { deleteSubject, saveSubject } from '../../lib/academics.functions';
import { lookupsQuery } from '../../lib/queries';
import { Confirm, Empty, Field, Panel } from '../kit';
import { subjectsQuery, useRole } from './shared';

type Subject = { id: string; name: string; code: string; gradeIds: string[] };

export function SubjectsTab() {
  const { admin, role } = useRole();
  const can = admin || role === 'Super Administrator';
  const { data } = useQuery(subjectsQuery);
  const { data: lk } = useQuery(lookupsQuery);
  const qc = useQueryClient();
  const [edit, setEdit] = useState<Subject | 'new' | null>(null);
  const del = useMutation({
    mutationFn: (id: string) => deleteSubject({ data: { id } }),
    onSuccess: () => { toast.success('Subject deleted'); return qc.invalidateQueries({ queryKey: ['subjects'] }); },
    onError: e => toast.error(e.message),
  });
  const gradeNames = (ids: string[]) => ids.map(i => lk?.grades.find(g => g.id === i)?.name).filter(Boolean).join(', ');
  return (
    <Panel title="Subjects" actions={can && <Button size="sm" onClick={() => setEdit('new')}><Plus className="h-4 w-4 me-1" />Add subject</Button>}>
      {!data?.length ? <Empty text="No subjects yet. Add the subjects your school teaches." icon={BookOpen} /> : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {data.map(s => (
            <div key={s.id} className="border border-border rounded-lg p-3 flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="font-semibold">{s.name} {s.code && <span className="text-xs text-muted-foreground font-mono">· {s.code}</span>}</div>
                <div className="text-xs text-muted-foreground mt-0.5">{gradeNames(s.gradeIds) || 'All grades'}</div>
              </div>
              {can && (
                <div className="flex">
                  <Button size="icon" variant="ghost" onClick={() => setEdit(s)}><Pencil className="h-4 w-4" /></Button>
                  <Confirm title={`Delete ${s.name}?`} description="Its timetable periods are removed too." onConfirm={() => del.mutate(s.id)}>
                    <Button size="icon" variant="ghost" className="text-destructive"><Trash2 className="h-4 w-4" /></Button>
                  </Confirm>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
      {edit && <SubjectDialog value={edit === 'new' ? null : edit} onClose={() => setEdit(null)} />}
    </Panel>
  );
}

function SubjectDialog({ value, onClose }: { value: Subject | null; onClose: () => void }) {
  const qc = useQueryClient();
  const { data: lk } = useQuery(lookupsQuery);
  const [v, setV] = useState({ name: value?.name ?? '', code: value?.code ?? '', gradeIds: value?.gradeIds ?? [] });
  const m = useMutation({
    mutationFn: () => saveSubject({ data: { ...v, id: value?.id } }),
    onSuccess: async () => { toast.success('Subject saved'); await qc.invalidateQueries({ queryKey: ['subjects'] }); onClose(); },
    onError: e => toast.error(e.message),
  });
  return (
    <Dialog open onOpenChange={o => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader><DialogTitle>{value ? 'Edit subject' : 'Add subject'}</DialogTitle></DialogHeader>
        <div className="grid grid-cols-3 gap-3">
          <Field label="Name *" className="col-span-2" error={v.name && v.name.length < 2 ? 'Too short' : undefined}><Input value={v.name} onChange={e => setV({ ...v, name: e.target.value })} placeholder="Mathematics" /></Field>
          <Field label="Code"><Input value={v.code} onChange={e => setV({ ...v, code: e.target.value })} placeholder="MATH" /></Field>
          <Field label="Taught in grades (none = all)" className="col-span-3">
            <div className="grid grid-cols-3 gap-1.5 max-h-40 overflow-y-auto border border-border rounded-md p-2">
              {lk?.grades.map(g => (
                <label key={g.id} className="flex items-center gap-1.5 text-sm">
                  <Checkbox checked={v.gradeIds.includes(g.id)} onCheckedChange={x => setV({ ...v, gradeIds: x ? [...v.gradeIds, g.id] : v.gradeIds.filter(i => i !== g.id) })} />{g.name}
                </label>
              ))}
            </div>
          </Field>
        </div>
        <div className="flex justify-end gap-2"><Button variant="outline" onClick={onClose}>Cancel</Button><Button disabled={m.isPending || v.name.length < 2} onClick={() => m.mutate()}>Save</Button></div>
      </DialogContent>
    </Dialog>
  );
}
