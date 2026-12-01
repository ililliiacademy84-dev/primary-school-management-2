import { createFileRoute } from '@tanstack/react-router';
import { queryOptions, useMutation, useQuery, useQueryClient, useSuspenseQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { toast } from 'sonner';
import { Plus, Users } from 'lucide-react';
import { Button } from '@project/components/ui/button';
import { Input } from '@project/components/ui/input';
import { Checkbox } from '@project/components/ui/checkbox';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@project/components/ui/dialog';
import { cn } from '@project/components/lib/utils';
import { classStudents, deleteGroup, listGroups, saveGroup } from '../../lib/learning.functions';
import { Confirm, Empty, Field, PageHeader } from '../../components/kit';
import { Pick } from '../../components/ScopeFilters';
import { useClassOptions } from '../../components/academics/shared';
import { staffOptsQuery } from '../../components/ResourceManager';

const groupsQuery = queryOptions({ queryKey: ['groups'], queryFn: () => listGroups() });
type Group = Awaited<ReturnType<typeof listGroups>>['groups'][number];

export const Route = createFileRoute('/_app/groups')({
  head: () => ({ meta: [{ title: 'Groups' }] }),
  loader: ({ context }) => context.queryClient.query(groupsQuery),
  component: GroupsPage,
});

function GroupsPage() {
  const { data } = useSuspenseQuery(groupsQuery);
  const [edit, setEdit] = useState<Group | 'new' | null>(null);
  return (
    <div>
      <PageHeader title={data.canManage ? 'Student groups' : 'My group'} icon={Users} subtitle="Group members are listed with their student IDs"
        actions={data.canManage && <Button onClick={() => setEdit('new')}><Plus className="h-4 w-4 me-1" />New group</Button>} />
      {!data.groups.length && <div className="border-2 border-dashed border-border rounded-xl"><Empty text={data.canManage ? 'No groups yet' : 'You are not assigned to a group yet'} icon={Users} /></div>}
      <div className="grid lg:grid-cols-2 gap-4">
        {data.groups.map(g => (
          <div key={g.id} className="bg-card border border-border rounded-xl p-5">
            <div className="flex items-start gap-2">
              <div className="flex-1"><div className="font-bold text-lg">{g.name}</div>
                <div className="flex flex-wrap gap-1.5 mt-1 text-xs">{[g.className, g.topic, g.mentor && `Mentor: ${g.mentor}`, `${g.members.length} members`].filter(Boolean).map(x => <span key={x} className="rounded-full border border-border px-2 py-0.5">{x}</span>)}</div>
              </div>
              {data.canManage && <Button size="sm" variant="outline" onClick={() => setEdit(g)}>Edit</Button>}
            </div>
            <div className="mt-4 grid sm:grid-cols-2 gap-2">
              {g.members.map(m => (
                <div key={m.id} className={cn('flex items-center gap-2 rounded-lg p-2 bg-muted/50', m.mine && 'ring-1 ring-primary')}>
                  {m.photo ? <img src={m.photo} alt="" className="h-8 w-8 rounded-full object-cover" /> : <div className="h-8 w-8 rounded-full bg-secondary text-secondary-foreground grid place-items-center text-xs font-bold">{m.name.slice(0, 1)}</div>}
                  <div className="min-w-0"><div className="text-sm font-medium truncate">{m.name}</div><div className="text-xs text-muted-foreground">{m.number}</div></div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
      {edit && <GroupDialog value={edit === 'new' ? null : edit} onClose={() => setEdit(null)} />}
    </div>
  );
}

function GroupDialog({ value, onClose }: { value: Group | null; onClose: () => void }) {
  const classes = useClassOptions();
  const [v, setV] = useState({ name: value?.name ?? '', topic: value?.topic ?? '', classId: value?.classId ?? classes[0]?.id ?? '', memberIds: value?.members.map(m => m.id) ?? [], mentorId: value?.mentorId ?? null });
  const { data: students } = useQuery({ queryKey: ['students', 'class', v.classId], queryFn: () => classStudents({ data: { classId: v.classId } }), enabled: !!v.classId });
  const { data: staff } = useQuery(staffOptsQuery);
  const qc = useQueryClient();
  const done = () => { onClose(); return qc.invalidateQueries({ queryKey: ['groups'] }); };
  const save = useMutation({ mutationFn: () => saveGroup({ data: { ...v, id: value?.id } }), onSuccess: () => { toast.success('Saved'); return done(); }, onError: e => toast.error(e.message) });
  const del = useMutation({ mutationFn: () => deleteGroup({ data: { id: value!.id } }), onSuccess: done, onError: e => toast.error(e.message) });
  return (
    <Dialog open onOpenChange={o => !o && onClose()}>
      <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>{value ? 'Edit group' : 'New group'}</DialogTitle></DialogHeader>
        <div className="grid sm:grid-cols-2 gap-4">
          <Field label="Group name *"><Input value={v.name} onChange={e => setV({ ...v, name: e.target.value })} /></Field>
          <Field label="Topic"><Input value={v.topic} onChange={e => setV({ ...v, topic: e.target.value })} /></Field>
          <Field label="Class *"><Pick value={v.classId || undefined} onChange={x => setV({ ...v, classId: x ?? '', memberIds: [] })} placeholder="Choose" options={classes} className="w-full" /></Field>
          <Field label="Mentor"><Pick value={v.mentorId ?? undefined} onChange={x => setV({ ...v, mentorId: x ?? null })} placeholder="None" allLabel="None" options={staff ?? []} className="w-full" /></Field>
        </div>
        <Field label={`Members (${v.memberIds.length})`}>
          <div className="max-h-60 overflow-y-auto space-y-1.5 border border-border rounded-lg p-2">
            {(students ?? []).map(s => (
              <label key={s.id} className="flex items-center gap-2 text-sm"><Checkbox checked={v.memberIds.includes(s.id)} onCheckedChange={c => setV({ ...v, memberIds: c ? [...v.memberIds, s.id] : v.memberIds.filter(i => i !== s.id) })} />{s.name}</label>
            ))}
            {!students?.length && <p className="text-xs text-muted-foreground">No students in this class</p>}
          </div>
        </Field>
        <div className="flex justify-between">
          {value ? <Confirm title="Delete this group?" onConfirm={() => del.mutate()}><Button variant="ghost" className="text-destructive">Delete</Button></Confirm> : <span />}
          <div className="flex gap-2"><Button variant="outline" onClick={onClose}>Cancel</Button><Button disabled={save.isPending || !v.name.trim() || !v.classId} onClick={() => save.mutate()}>Save</Button></div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
