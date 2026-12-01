import { createFileRoute } from '@tanstack/react-router';
import { useMutation, useQueryClient, useSuspenseQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { toast } from 'sonner';
import { School, Pencil, Plus, Trash2, Star } from 'lucide-react';
import { Button } from '@project/components/ui/button';
import { Input } from '@project/components/ui/input';
import { Checkbox } from '@project/components/ui/checkbox';
import { Switch } from '@project/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@project/components/ui/tabs';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@project/components/ui/dialog';
import { deleteStructure, saveClass, saveGrade, saveLevel, saveYear, type Lookups } from '../../lib/core.functions';
import { lookupsQuery, sessionQuery } from '../../lib/queries';
import { canWrite } from '../../lib/roles';
import { fmtDate } from '../../lib/format';
import { Confirm, DateField, Empty, Field, PageHeader, Panel } from '../../components/kit';
import { Pick } from '../../components/ScopeFilters';
import { PromotionPanel } from '../../components/PromotionPanel';

export const Route = createFileRoute('/_app/classes')({
  head: () => ({ meta: [{ title: 'Classes & Levels' }] }),
  loader: ({ context }) => context.queryClient.query(lookupsQuery),
  component: ClassesPage,
});

function useSave<T>(fn: (v: T) => Promise<unknown>, done: () => void) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: async () => { toast.success('Saved'); await qc.invalidateQueries({ queryKey: ['lookups'] }); done(); },
    onError: e => toast.error(e.message),
  });
}

function ClassesPage() {
  const { data: lk } = useSuspenseQuery(lookupsQuery);
  const { data: session } = useSuspenseQuery(sessionQuery);
  const can = canWrite(session.actor.role, 'classes');
  const [yearFilter, setYearFilter] = useState<string | undefined>(lk.years.find(y => y.isCurrent)?.id);
  const [editClass, setEditClass] = useState<Lookups['classes'][number] | 'new' | null>(null);
  const classes = lk.classes.filter(c => !yearFilter || c.yearId === yearFilter);
  return (
    <div>
      <PageHeader title="Classes & Levels" icon={School} subtitle={`${lk.levels.length} levels · ${lk.grades.length} grades · ${lk.classes.length} classes`}
        actions={can && <Button onClick={() => setEditClass('new')}><Plus className="h-4 w-4 me-2" />New class</Button>} />
      <Tabs defaultValue="classes">
        <TabsList><TabsTrigger value="classes">Classes</TabsTrigger><TabsTrigger value="levels">Levels & grades</TabsTrigger><TabsTrigger value="years">Academic years</TabsTrigger>{can && <TabsTrigger value="promotion">Promotion</TabsTrigger>}</TabsList>
        <TabsContent value="classes" className="space-y-4">
          <Pick value={yearFilter} onChange={setYearFilter} placeholder="Year" allLabel="All years" options={lk.years} />
          {!classes.length && <Empty text="No classes yet" icon={School} />}
          <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">
            {classes.map(c => {
              const pct = c.capacity ? Math.min(100, Math.round((c.studentCount / c.capacity) * 100)) : 0;
              const level = lk.levels.find(l => l.id === c.levelId);
              const teachers = c.teacherIds.map(id => lk.staff.find(s => s.id === id)?.name).filter(Boolean).join(', ');
              return (
                <div key={c.id} className="bg-card border border-border rounded-xl p-4 shadow-sm space-y-3">
                  <div className="flex items-start justify-between">
                    <div><div className="font-bold text-lg">{c.name}</div><div className="text-xs text-muted-foreground">{level?.code} · {lk.grades.find(g => g.id === c.gradeId)?.name}</div></div>
                    {can && <div className="flex"><Button size="icon" variant="ghost" onClick={() => setEditClass(c)}><Pencil className="h-4 w-4" /></Button><DeleteBtn kind="class" id={c.id} /></div>}
                  </div>
                  <div className="text-sm text-muted-foreground">Room {c.room || '—'} · {teachers || 'No teacher assigned'}</div>
                  <div className="h-2 bg-muted rounded-full overflow-hidden"><div className={`h-full rounded-full ${pct >= 100 ? 'bg-primary' : pct > 80 ? 'bg-warning' : 'bg-success'}`} style={{ width: `${pct}%` }} /></div>
                  <div className="text-xs text-muted-foreground">{c.studentCount} / {c.capacity} seats{pct >= 100 ? ' · Full' : ''}</div>
                </div>
              );
            })}
          </div>
        </TabsContent>
        <TabsContent value="levels"><LevelsTab lk={lk} can={can} /></TabsContent>
        <TabsContent value="years"><YearsTab lk={lk} can={can} /></TabsContent>
        {can && <TabsContent value="promotion"><PromotionPanel /></TabsContent>}
      </Tabs>
      {editClass && <ClassDialog lk={lk} value={editClass === 'new' ? null : editClass} onClose={() => setEditClass(null)} />}
    </div>
  );
}

function DeleteBtn({ kind, id }: { kind: 'class' | 'grade' | 'level' | 'year'; id: string }) {
  const m = useSave(() => deleteStructure({ data: { kind, id } }), () => {});
  return (
    <Confirm title={`Delete this ${kind}?`} description="Only empty items can be deleted." onConfirm={() => m.mutate(undefined)}>
      <Button size="icon" variant="ghost" disabled={m.isPending}><Trash2 className="h-4 w-4 text-destructive" /></Button>
    </Confirm>
  );
}

function ClassDialog({ lk, value, onClose }: { lk: Lookups; value: Lookups['classes'][number] | null; onClose: () => void }) {
  const [v, setV] = useState({
    name: value?.name ?? '', gradeId: value?.gradeId ?? '', yearId: value?.yearId ?? lk.years.find(y => y.isCurrent)?.id ?? '',
    section: value?.section ?? 'A', room: value?.room ?? '', capacity: value?.capacity ?? 40, teacherIds: value?.teacherIds ?? [],
  });
  const m = useSave(() => saveClass({ data: { ...v, id: value?.id } }), onClose);
  const teachers = lk.staff.filter(s => s.role === 'Teacher' || s.role === 'Homeroom Teacher');
  return (
    <Dialog open onOpenChange={o => !o && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader><DialogTitle>{value ? 'Edit class' : 'New class'}</DialogTitle></DialogHeader>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Class name *" className="col-span-2"><Input value={v.name} onChange={e => setV({ ...v, name: e.target.value })} placeholder="Grade 3 / A" /></Field>
          <Field label="Grade *"><Pick value={v.gradeId || undefined} onChange={x => setV({ ...v, gradeId: x ?? '' })} placeholder="Grade" className="w-full" options={lk.grades} /></Field>
          <Field label="Academic year *"><Pick value={v.yearId || undefined} onChange={x => setV({ ...v, yearId: x ?? '' })} placeholder="Year" className="w-full" options={lk.years} /></Field>
          <Field label="Section"><Input value={v.section} onChange={e => setV({ ...v, section: e.target.value })} /></Field>
          <Field label="Room"><Input value={v.room} onChange={e => setV({ ...v, room: e.target.value })} /></Field>
          <Field label="Capacity *"><Input type="number" min={1} value={v.capacity} onChange={e => setV({ ...v, capacity: Number(e.target.value) })} /></Field>
          <Field label="Teachers" className="col-span-2">
            <div className="max-h-40 overflow-y-auto border border-border rounded-md p-2 space-y-1">
              {teachers.map(t => (
                <label key={t.id} className="flex items-center gap-2 text-sm"><Checkbox checked={v.teacherIds.includes(t.id)} onCheckedChange={c => setV({ ...v, teacherIds: c ? [...v.teacherIds, t.id] : v.teacherIds.filter(x => x !== t.id) })} />{t.name}</label>
              ))}
              {!teachers.length && <p className="text-xs text-muted-foreground">Add teachers under Teachers & Staff first.</p>}
            </div>
          </Field>
        </div>
        <div className="flex justify-end gap-2"><Button variant="outline" onClick={onClose}>Cancel</Button><Button disabled={m.isPending || !v.name || !v.gradeId || !v.yearId || v.capacity < 1} onClick={() => m.mutate(undefined)}>Save</Button></div>
      </DialogContent>
    </Dialog>
  );
}

function LevelsTab({ lk, can }: { lk: Lookups; can: boolean }) {
  const [lv, setLv] = useState<Partial<Lookups['levels'][number]> | null>(null);
  const [gr, setGr] = useState<Partial<Lookups['grades'][number]> | null>(null);
  const saveL = useSave(() => saveLevel({ data: { id: lv?.id, code: lv?.code ?? '', fullName: lv?.fullName ?? '', sortOrder: Number(lv?.sortOrder ?? 0), description: lv?.description ?? '' } }), () => setLv(null));
  const saveG = useSave(() => saveGrade({ data: { id: gr?.id, name: gr?.name ?? '', levelId: gr?.levelId ?? '', sortOrder: Number(gr?.sortOrder ?? 0) } }), () => setGr(null));
  return (
    <div className="grid lg:grid-cols-2 gap-4">
      {lk.levels.map(l => (
        <Panel key={l.id} title={`${l.code} — ${l.fullName}`} actions={can && <div className="flex"><Button size="icon" variant="ghost" onClick={() => setLv(l)}><Pencil className="h-4 w-4" /></Button><DeleteBtn kind="level" id={l.id} /></div>}>
          {l.description && <p className="text-xs text-muted-foreground mb-2">{l.description}</p>}
          <div className="flex flex-wrap gap-2">
            {lk.grades.filter(g => g.levelId === l.id).map(g => (
              <span key={g.id} className="inline-flex items-center gap-1 bg-muted rounded-md ps-2.5 text-sm">{g.name}
                {can && <><Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => setGr(g)}><Pencil className="h-3 w-3" /></Button><DeleteBtn kind="grade" id={g.id} /></>}
              </span>
            ))}
            {can && <Button size="sm" variant="outline" onClick={() => setGr({ levelId: l.id, sortOrder: lk.grades.length + 1 })}><Plus className="h-3 w-3 me-1" />Grade</Button>}
          </div>
        </Panel>
      ))}
      {can && <Button variant="outline" className="h-auto py-6 border-dashed" onClick={() => setLv({ sortOrder: lk.levels.length + 1 })}><Plus className="h-4 w-4 me-2" />Add level</Button>}
      {lv && (
        <Dialog open onOpenChange={o => !o && setLv(null)}><DialogContent>
          <DialogHeader><DialogTitle>Educational level</DialogTitle></DialogHeader>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Code *"><Input value={lv.code ?? ''} onChange={e => setLv({ ...lv, code: e.target.value })} placeholder="PPS" /></Field>
            <Field label="Order"><Input type="number" value={lv.sortOrder ?? 0} onChange={e => setLv({ ...lv, sortOrder: Number(e.target.value) })} /></Field>
            <Field label="Full name *" className="col-span-2"><Input value={lv.fullName ?? ''} onChange={e => setLv({ ...lv, fullName: e.target.value })} /></Field>
            <Field label="Description" className="col-span-2"><Input value={lv.description ?? ''} onChange={e => setLv({ ...lv, description: e.target.value })} /></Field>
          </div>
          <div className="flex justify-end"><Button disabled={saveL.isPending || !lv.code || !lv.fullName} onClick={() => saveL.mutate(undefined)}>Save</Button></div>
        </DialogContent></Dialog>
      )}
      {gr && (
        <Dialog open onOpenChange={o => !o && setGr(null)}><DialogContent>
          <DialogHeader><DialogTitle>Grade</DialogTitle></DialogHeader>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Name *"><Input value={gr.name ?? ''} onChange={e => setGr({ ...gr, name: e.target.value })} placeholder="Grade 1" /></Field>
            <Field label="Order"><Input type="number" value={gr.sortOrder ?? 0} onChange={e => setGr({ ...gr, sortOrder: Number(e.target.value) })} /></Field>
            <Field label="Level *" className="col-span-2"><Pick value={gr.levelId || undefined} onChange={x => setGr({ ...gr, levelId: x ?? '' })} placeholder="Level" className="w-full" options={lk.levels.map(l => ({ id: l.id, name: l.code }))} /></Field>
          </div>
          <div className="flex justify-end"><Button disabled={saveG.isPending || !gr.name || !gr.levelId} onClick={() => saveG.mutate(undefined)}>Save</Button></div>
        </DialogContent></Dialog>
      )}
    </div>
  );
}

function YearsTab({ lk, can }: { lk: Lookups; can: boolean }) {
  const [y, setY] = useState<Partial<Lookups['years'][number]> | null>(null);
  const m = useSave(() => saveYear({ data: { id: y?.id, name: y?.name ?? '', startDate: y?.startDate ?? '', endDate: y?.endDate ?? '', isCurrent: !!y?.isCurrent } }), () => setY(null));
  return (
    <Panel title="Academic years" actions={can && <Button size="sm" onClick={() => setY({ isCurrent: false })}><Plus className="h-3 w-3 me-1" />Add year</Button>}>
      {lk.years.map(yr => (
        <div key={yr.id} className="flex items-center justify-between py-2.5 border-b border-border last:border-0">
          <div className="flex items-center gap-2"><span className="font-semibold">{yr.name}</span>{yr.isCurrent && <span className="text-xs bg-primary text-primary-foreground rounded px-2 py-0.5 inline-flex items-center gap-1"><Star className="h-3 w-3" />Current</span>}</div>
          <div className="flex items-center gap-2 text-sm text-muted-foreground">{fmtDate(yr.startDate)} – {fmtDate(yr.endDate)}
            {can && <><Button size="icon" variant="ghost" onClick={() => setY(yr)}><Pencil className="h-4 w-4" /></Button><DeleteBtn kind="year" id={yr.id} /></>}
          </div>
        </div>
      ))}
      {y && (
        <Dialog open onOpenChange={o => !o && setY(null)}><DialogContent>
          <DialogHeader><DialogTitle>Academic year</DialogTitle></DialogHeader>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Name *" className="col-span-2"><Input value={y.name ?? ''} onChange={e => setY({ ...y, name: e.target.value })} placeholder="2026–2027" /></Field>
            <Field label="Start"><DateField value={y.startDate ?? ''} onChange={v => setY({ ...y, startDate: v })} /></Field>
            <Field label="End"><DateField value={y.endDate ?? ''} onChange={v => setY({ ...y, endDate: v })} /></Field>
            <label className="col-span-2 flex items-center gap-2 text-sm"><Switch checked={!!y.isCurrent} onCheckedChange={c => setY({ ...y, isCurrent: c })} />Current academic year (default everywhere)</label>
          </div>
          <div className="flex justify-end"><Button disabled={m.isPending || !y.name} onClick={() => m.mutate(undefined)}>Save</Button></div>
        </DialogContent></Dialog>
      )}
    </Panel>
  );
}
