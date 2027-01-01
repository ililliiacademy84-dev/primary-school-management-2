import { createFileRoute, Link, notFound } from '@tanstack/react-router';
import { queryOptions, useMutation, useQueryClient, useSuspenseQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { toast } from 'sonner';
import { AlertTriangle, ArrowLeft, Archive, ArrowRightLeft, ArrowUpCircle, Pencil, RotateCcw } from 'lucide-react';
import { Button } from '@project/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@project/components/ui/tabs';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@project/components/ui/dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@project/components/ui/alert-dialog';
import { Textarea } from '@project/components/ui/textarea';
import { getStudent, moveStudent } from '../../../lib/students.functions';
import { lookupsQuery, sessionQuery } from '../../../lib/queries';
import { canWrite } from '../../../lib/roles';
import { fmtDate, money } from '../../../lib/format';
import { Empty, Field, Panel, StatusBadge } from '../../../components/kit';
import { Pick } from '../../../components/ScopeFilters';
import { StudentForm } from '../../../components/StudentForm';

const studentQuery = (id: string) => queryOptions({ queryKey: ['students', 'detail', id], queryFn: () => getStudent({ data: { id } }) });

export const Route = createFileRoute('/_app/students/$id')({
  loader: async ({ context, params }) => {
    const [s] = await Promise.all([context.queryClient.query(studentQuery(params.id)), context.queryClient.query(lookupsQuery)]);
    if (!s) throw notFound();
    return { title: s.student.fullName };
  },
  head: ({ loaderData }) => ({ meta: [{ title: loaderData?.title ?? 'Student' }] }),
  notFoundComponent: () => <Empty text="Student not found" />,
  component: Profile,
});

type MoveAction = 'promote' | 'repeat' | 'transferIn' | 'transferOut' | 'archive' | 'restore' | 'graduate' | 'suspend' | 'disable' | 'withdraw' | 'admit' | 'reject';

function Profile() {
  const { id } = Route.useParams();
  const { data } = useSuspenseQuery(studentQuery(id));
  const { data: lk } = useSuspenseQuery(lookupsQuery);
  const { data: session } = useSuspenseQuery(sessionQuery);
  const [editing, setEditing] = useState(false);
  const [moving, setMoving] = useState<MoveAction | null>(null);
  if (!data) return null;
  const s = data.student;
  const cls = lk.classes.find(c => c.id === s.classId);
  const can = canWrite(session.actor.role, 'students');

  return (
    <div className="space-y-6">
      <Link to="/students" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="h-4 w-4 rtl:rotate-180" /> Students</Link>
      <div className="grid lg:grid-cols-[300px_1fr] gap-6">
        <div className="bg-card border border-border rounded-2xl p-6 text-center shadow-sm h-fit">
          {s.photo ? <img src={s.photo} alt="" className="h-28 w-28 rounded-full object-cover mx-auto ring-4 ring-primary/20" /> : <div className="h-28 w-28 rounded-full bg-muted mx-auto grid place-items-center text-2xl font-bold">{s.fullName.slice(0, 2).toUpperCase()}</div>}
          <h1 className="text-xl font-bold mt-4">{s.fullName}</h1>
          <p className="text-sm text-muted-foreground">{s.studentNumber} · {cls?.name ?? 'No class'}</p>
          <div className="mt-2 flex justify-center gap-2"><StatusBadge value={s.status} />{s.allergy && <span className="inline-flex items-center gap-1 text-xs bg-warning/15 text-warning rounded-md px-2 py-0.5"><AlertTriangle className="h-3 w-3" />Allergy</span>}</div>
          {can && (
            <div className="grid grid-cols-2 gap-2 mt-5">
              <Button variant="outline" size="sm" onClick={() => setEditing(true)}><Pencil className="h-3.5 w-3.5 me-1" />Edit</Button>
              <Button variant="outline" size="sm" onClick={() => setMoving('promote')}><ArrowUpCircle className="h-3.5 w-3.5 me-1" />Promote</Button>
              <Button variant="outline" size="sm" onClick={() => setMoving('transferIn')}><ArrowRightLeft className="h-3.5 w-3.5 me-1" />Change class</Button>
              <Button variant="outline" size="sm" onClick={() => setMoving('transferOut')}><ArrowRightLeft className="h-3.5 w-3.5 me-1" />Transfer out</Button>
              {s.status === 'Active' ? <ArchiveButton id={id} /> : <QuickMove id={id} action="restore" label="Restore" icon={<RotateCcw className="h-3.5 w-3.5 me-1" />} />}
              {s.status === 'Active' && <QuickMove id={id} action="graduate" label="Graduate" icon={<ArrowUpCircle className="h-3.5 w-3.5 me-1" />} />}
              {s.status === 'Active' && <QuickMove id={id} action="suspend" label="Suspend" icon={<ArrowUpCircle className="h-3.5 w-3.5 me-1" />} />}
              {s.status === 'Active' && <QuickMove id={id} action="disable" label="Disable" icon={<ArrowUpCircle className="h-3.5 w-3.5 me-1" />} />}
              {s.status === 'Active' && <QuickMove id={id} action="withdraw" label="Withdraw" icon={<ArrowUpCircle className="h-3.5 w-3.5 me-1" />} />}
              {s.status === 'Applicant' && <QuickMove id={id} action="admit" label="Admit" icon={<ArrowUpCircle className="h-3.5 w-3.5 me-1" />} />}
              {s.status === 'Applicant' && <QuickMove id={id} action="reject" label="Reject" icon={<ArrowUpCircle className="h-3.5 w-3.5 me-1" />} />}
            </div>
          )}
        </div>
        <Tabs defaultValue="details">
          <TabsList className="flex-wrap h-auto">
            <TabsTrigger value="details">Details</TabsTrigger>
            <TabsTrigger value="history">Enrollment history</TabsTrigger>
            <TabsTrigger value="attendance">Attendance</TabsTrigger>
            {session.actor.role !== 'Teacher' && <TabsTrigger value="fees">Fees</TabsTrigger>}
            {data.canSeeHealth && <TabsTrigger value="health">Health</TabsTrigger>}
          </TabsList>
          <TabsContent value="details"><Details data={data} /></TabsContent>
          <TabsContent value="history">
            <Panel>{data.enrollments.length ? data.enrollments.map(e => (
              <div key={e.id} className="flex justify-between py-2 border-b border-border last:border-0 text-sm"><div><div className="font-medium">{e.label}</div><div className="text-xs text-muted-foreground">{e.notes}</div></div><div className="text-end"><StatusBadge value={e.type} /><div className="text-xs text-muted-foreground mt-1">{fmtDate(e.date)}</div></div></div>
            )) : <Empty text="No enrollment history" />}</Panel>
          </TabsContent>
          <TabsContent value="attendance">
            <Panel>{data.attendance.length ? (
              <table className="w-full text-sm"><thead><tr className="text-muted-foreground text-xs text-start"><th className="text-start py-2">Month</th><th>Present</th><th>Absent</th><th>Late</th><th>Excused</th><th>Rate</th></tr></thead>
                <tbody>{data.attendance.map(a => {
                  const r = a as Record<string, number | string>; const p = Number(r.Present ?? 0), ab = Number(r.Absent ?? 0), l = Number(r.Late ?? 0), ex = Number(r.Excused ?? 0);
                  const tot = p + ab + l + ex;
                  return <tr key={a.month} className="border-t border-border text-center"><td className="text-start py-2 font-medium">{a.month}</td><td>{p}</td><td>{ab}</td><td>{l}</td><td>{ex}</td><td className="font-semibold">{tot ? Math.round(((p + l) / tot) * 100) : 0}%</td></tr>;
                })}</tbody></table>
            ) : <Empty text="No attendance recorded yet" />}</Panel>
          </TabsContent>
          <TabsContent value="fees">
            <Panel>{data.invoices.length ? data.invoices.map(i => (
              <div key={i.id} className="flex justify-between py-2 border-b border-border last:border-0 text-sm">
                <div><div className="font-medium">{i.number} · {i.period}</div><div className="text-xs text-muted-foreground">Due {fmtDate(i.dueDate)}</div></div>
                <div className="text-end"><div>{money(i.paid, session.school.currency)} / {money(i.amount - i.discount, session.school.currency)}</div><StatusBadge value={i.status} /></div>
              </div>
            )) : <Empty text="No invoices" />}</Panel>
          </TabsContent>
          <TabsContent value="health">
            <Panel>{data.health.length ? data.health.map(h => (
              <div key={h.id} className="flex justify-between py-2 border-b border-border last:border-0 text-sm"><div><div className="font-medium">{h.title}</div><div className="text-xs text-muted-foreground">{h.type} · {h.severity}</div></div><div className="text-end"><StatusBadge value={h.status} /><div className="text-xs text-muted-foreground mt-1">{fmtDate(h.date)}</div></div></div>
            )) : <Empty text="No health records" />}</Panel>
          </TabsContent>
        </Tabs>
      </div>
      <Dialog open={editing} onOpenChange={setEditing}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
          <DialogHeader><DialogTitle>Edit {s.fullName}</DialogTitle></DialogHeader>
          <StudentForm
            id={id} photo={s.photo} onDone={() => setEditing(false)}
            initial={{
              fullName: s.fullName, gender: s.gender === 'Female' ? 'Female' : 'Male', dateOfBirth: s.dateOfBirth, address: s.address,
              classId: s.classId ?? '', enrollmentDate: s.enrollmentDate, email: s.email, busRoute: s.busRoute, emergencyContactName: s.emergencyContactName,
              emergencyContactPhone: s.emergencyContactPhone,
              guardian: data.guardian ? { ...data.guardian } : { fullName: '', relationship: 'Father', phone: '', email: '', address: '', nationalId: '', occupation: '' },
            }}
          />
        </DialogContent>
      </Dialog>
      {moving && <MoveDialog id={id} action={moving} onClose={() => setMoving(null)} currentClass={s.classId} />}
    </div>
  );
}

function Details({ data }: { data: NonNullable<Awaited<ReturnType<typeof getStudent>>> }) {
  const s = data.student, g = data.guardian;
  const items: [string, string][] = [
    ['Date of birth', fmtDate(s.dateOfBirth)], ['Gender', s.gender], ['Enrolled', fmtDate(s.enrollmentDate)], ['Address', s.address || '—'],
    ['Portal email', s.email || '—'], ['Guardian', g ? `${g.fullName} (${g.relationship})` : '—'], ['Guardian phone', g?.phone || '—'],
    ['Guardian email', g?.email || '—'], ['National ID', g?.nationalId || '—'], ['Emergency contact', `${s.emergencyContactName || '—'} · ${s.emergencyContactPhone || ''}`],
  ];
  return (
    <Panel>
      <dl className="grid sm:grid-cols-2 gap-x-8 gap-y-4">
        {items.map(([k, v]) => <div key={k}><dt className="text-xs text-muted-foreground">{k}</dt><dd className="text-sm font-medium">{v}</dd></div>)}
      </dl>
    </Panel>
  );
}

function useMove(id: string, onDone?: () => void) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { action: MoveAction; classId?: string; notes?: string }) => moveStudent({ data: { id, notes: '', ...v } }),
    onSuccess: async () => {
      toast.success('Student updated');
      await qc.invalidateQueries({ queryKey: ['students'] });
      qc.invalidateQueries({ queryKey: ['lookups'] });
      onDone?.();
    },
    onError: e => toast.error(e.message),
  });
}

function QuickMove({ id, action, label, icon }: { id: string; action: MoveAction; label: string; icon: React.ReactNode }) {
  const m = useMove(id);
  return <Button variant="outline" size="sm" disabled={m.isPending} onClick={() => m.mutate({ action })}>{icon}{label}</Button>;
}

function ArchiveButton({ id }: { id: string }) {
  const m = useMove(id);
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild><Button variant="outline" size="sm" className="text-destructive"><Archive className="h-3.5 w-3.5 me-1" />Archive</Button></AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader><AlertDialogTitle>Archive this student?</AlertDialogTitle><AlertDialogDescription>They leave lists and counts, but all history is kept and they can be restored.</AlertDialogDescription></AlertDialogHeader>
        <AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction onClick={() => m.mutate({ action: 'archive' })}>Archive</AlertDialogAction></AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function MoveDialog({ id, action, onClose, currentClass }: { id: string; action: MoveAction; onClose: () => void; currentClass: string | null }) {
  const { data: lk } = useSuspenseQuery(lookupsQuery);
  const [classId, setClassId] = useState<string>();
  const [notes, setNotes] = useState('');
  const m = useMove(id, onClose);
  const needsClass = action !== 'transferOut';
  const title = action === 'promote' ? 'Promote student' : action === 'transferOut' ? 'Transfer out' : 'Change class';
  return (
    <Dialog open onOpenChange={o => !o && onClose()}>
      <DialogContent>
        <DialogHeader><DialogTitle>{title}</DialogTitle></DialogHeader>
        <div className="space-y-4">
          {needsClass && (
            <Field label="New class">
              <Pick value={classId} onChange={setClassId} placeholder="Choose class" className="w-full"
                options={lk.classes.filter(c => c.id !== currentClass).map(c => ({ id: c.id, name: `${c.name} (${c.studentCount}/${c.capacity})` }))} />
            </Field>
          )}
          <Field label={action === 'transferOut' ? 'Destination school / reason' : 'Notes'}><Textarea value={notes} onChange={e => setNotes(e.target.value)} /></Field>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={onClose}>Cancel</Button>
            <Button disabled={m.isPending || (needsClass && !classId)} onClick={() => m.mutate({ action, classId, notes })}>Confirm</Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
