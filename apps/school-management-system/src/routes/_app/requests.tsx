import { createFileRoute } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient, useSuspenseQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { toast } from 'sonner';
import { CalendarOff, Check, Inbox, MessageSquareWarning, Plus, X } from 'lucide-react';
import { Button } from '@project/components/ui/button';
import { Input } from '@project/components/ui/input';
import { Textarea } from '@project/components/ui/textarea';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@project/components/ui/tabs';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@project/components/ui/dialog';
import { cancelLeave, listComplaints, listLeave, requestLeave, respondComplaint, reviewLeave, submitComplaint } from '../../lib/requests.functions';
import { sessionQuery } from '../../lib/queries';
import { canRead } from '../../lib/roles';
import { fmtDate, fmtDateTime, todayISO } from '../../lib/format';
import { DataTable } from '../../components/DataTable';
import { Pick } from '../../components/ScopeFilters';
import { DateField, Empty, Field, PageHeader, Panel, StatusBadge } from '../../components/kit';
import { familyQuery } from '../../components/academics/shared';

export const Route = createFileRoute('/_app/requests')({
  head: () => ({ meta: [{ title: 'Leave & Complaints' }] }),
  loader: ({ context }) => context.queryClient.query(sessionQuery),
  component: Requests,
});

function Requests() {
  const { data: session } = useSuspenseQuery(sessionQuery);
  const role = session.actor.role;
  const family = role === 'Parent' || role === 'Student';
  const complaints = family || canRead(role, 'complaints');
  return (
    <div>
      <PageHeader title="Leave & Complaints" icon={Inbox} subtitle={family ? 'Apply for your child’s leave or send a message to the school' : 'Leave requests and parent complaints'} />
      <Tabs defaultValue="leave">
        <TabsList className="mb-4"><TabsTrigger value="leave">Leave</TabsTrigger>{complaints && <TabsTrigger value="complaints">Complaints</TabsTrigger>}</TabsList>
        <TabsContent value="leave"><LeaveTab family={family} /></TabsContent>
        {complaints && <TabsContent value="complaints"><ComplaintsTab family={family} /></TabsContent>}
      </Tabs>
    </div>
  );
}

function LeaveTab({ family }: { family: boolean }) {
  const qc = useQueryClient();
  const { data } = useQuery({ queryKey: ['leaveRequests'], queryFn: () => listLeave() });
  const [open, setOpen] = useState(false);
  const done = (m: string) => { toast.success(m); return qc.invalidateQueries({ queryKey: ['leaveRequests'] }); };
  const review = useMutation({ mutationFn: (v: { id: string; status: 'Approved' | 'Rejected' }) => reviewLeave({ data: { ...v, note: '' } }), onSuccess: (_, v) => done(`Leave ${v.status.toLowerCase()}`), onError: e => toast.error(e.message) });
  const cancel = useMutation({ mutationFn: (id: string) => cancelLeave({ data: { id } }), onSuccess: () => done('Request withdrawn'), onError: e => toast.error(e.message) });
  const rows = data?.items ?? [];
  return (
    <Panel title="Leave requests" actions={<Button size="sm" onClick={() => setOpen(true)}><Plus className="h-4 w-4 me-1" />Apply for leave</Button>}>
      <DataTable rows={rows} searchText={r => `${r.who} ${r.reason} ${r.status}`} placeholder="Search leave…" empty="No leave requests"
        columns={[
          { key: 'who', header: 'Applicant', cell: r => <div><div className="font-medium">{r.who}</div><div className="text-xs text-muted-foreground">{r.applicantType}</div></div>, sort: r => r.who },
          { key: 'type', header: 'Type', cell: r => r.type },
          { key: 'dates', header: 'Dates', cell: r => `${fmtDate(r.from)} – ${fmtDate(r.to)}`, sort: r => r.from },
          { key: 'reason', header: 'Reason', cell: r => <span className="text-sm">{r.reason}</span> },
          { key: 'status', header: 'Status', cell: r => <StatusBadge value={r.status === 'Approved' ? 'Completed' : r.status === 'Rejected' ? 'Failed' : 'Scheduled'} />, sort: r => r.status },
          {
            key: 'act', header: '', cell: r => r.status !== 'Pending' ? <span className="text-xs text-muted-foreground">{r.status}</span> : (
              <div className="flex justify-end gap-1">
                {data?.reviewer && <><Button size="sm" variant="outline" onClick={() => review.mutate({ id: r.id, status: 'Approved' })}><Check className="h-4 w-4 me-1" />Approve</Button><Button size="sm" variant="ghost" className="text-destructive" onClick={() => review.mutate({ id: r.id, status: 'Rejected' })}><X className="h-4 w-4" /></Button></>}
                {!data?.reviewer && <Button size="sm" variant="ghost" onClick={() => cancel.mutate(r.id)}>Withdraw</Button>}
              </div>
            ),
          },
        ]} />
      {open && <LeaveDialog family={family} onClose={() => setOpen(false)} />}
    </Panel>
  );
}

function LeaveDialog({ family, onClose }: { family: boolean; onClose: () => void }) {
  const qc = useQueryClient();
  const { data: fam } = useQuery({ ...familyQuery, enabled: family });
  const [v, setV] = useState({ studentId: '', type: 'Sick' as 'Sick' | 'Casual' | 'Family' | 'Other', from: todayISO(), to: todayISO(), reason: '' });
  const m = useMutation({
    mutationFn: () => requestLeave({ data: { ...v, studentId: v.studentId || undefined } }),
    onSuccess: async () => { toast.success('Leave request sent'); await qc.invalidateQueries({ queryKey: ['leaveRequests'] }); onClose(); },
    onError: e => toast.error(e.message),
  });
  const badDates = v.to < v.from;
  return (
    <Dialog open onOpenChange={o => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader><DialogTitle className="flex items-center gap-2"><CalendarOff className="h-5 w-5" />Apply for leave</DialogTitle></DialogHeader>
        <div className="grid grid-cols-2 gap-3">
          {family && <Field label="Child *" className="col-span-2"><Pick value={v.studentId || undefined} onChange={x => setV({ ...v, studentId: x ?? '' })} placeholder="Choose" className="w-full" options={fam?.children ?? []} /></Field>}
          <Field label="Leave type" className="col-span-2"><Pick value={v.type} onChange={x => x && setV({ ...v, type: x as typeof v.type })} placeholder="Type" className="w-full" options={['Sick', 'Casual', 'Family', 'Other'].map(s => ({ id: s, name: s }))} /></Field>
          <Field label="From"><DateField value={v.from} onChange={x => setV({ ...v, from: x })} /></Field>
          <Field label="To" error={badDates ? 'Must be on or after the start date' : undefined}><DateField value={v.to} onChange={x => setV({ ...v, to: x })} /></Field>
          <Field label="Reason *" className="col-span-2"><Textarea rows={3} value={v.reason} onChange={e => setV({ ...v, reason: e.target.value })} /></Field>
        </div>
        <div className="flex justify-end gap-2"><Button variant="outline" onClick={onClose}>Cancel</Button><Button disabled={m.isPending || badDates || v.reason.length < 3 || (family && !v.studentId)} onClick={() => m.mutate()}>Send request</Button></div>
      </DialogContent>
    </Dialog>
  );
}

function ComplaintsTab({ family }: { family: boolean }) {
  const { data } = useQuery({ queryKey: ['complaints'], queryFn: () => listComplaints() });
  const [open, setOpen] = useState(false);
  const [respond, setRespond] = useState<NonNullable<typeof data>['items'][number] | null>(null);
  const items = data?.items ?? [];
  return (
    <Panel title={family ? 'My messages to the school' : 'Parent complaints'} actions={family && <Button size="sm" onClick={() => setOpen(true)}><Plus className="h-4 w-4 me-1" />New complaint</Button>}>
      {!items.length ? <Empty text="No complaints" icon={MessageSquareWarning} /> : (
        <div className="space-y-3">
          {items.map(c => (
            <div key={c.id} className="border border-border rounded-xl p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-semibold">{c.subject}</div>
                <div className="flex items-center gap-2"><StatusBadge value={c.status === 'Resolved' ? 'Resolved' : c.status === 'Open' ? 'Ongoing' : 'Monitoring'} /><span className="text-xs text-muted-foreground">{c.status}</span></div>
              </div>
              <div className="text-xs text-muted-foreground">{[c.from, c.student].filter(Boolean).join(' · ')} · {fmtDateTime(c.at)}</div>
              <p className="text-sm mt-2 whitespace-pre-wrap">{c.message}</p>
              {c.response && <div className="mt-2 bg-muted rounded-lg p-2.5 text-sm"><span className="font-medium">School response: </span>{c.response}</div>}
              {data?.canRespond && <Button size="sm" variant="outline" className="mt-2" onClick={() => setRespond(c)}>Respond</Button>}
            </div>
          ))}
        </div>
      )}
      {open && <ComplaintDialog onClose={() => setOpen(false)} />}
      {respond && <RespondDialog item={respond} onClose={() => setRespond(null)} />}
    </Panel>
  );
}

function ComplaintDialog({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient();
  const { data: fam } = useQuery(familyQuery);
  const [v, setV] = useState({ studentId: '', subject: '', message: '' });
  const m = useMutation({
    mutationFn: () => submitComplaint({ data: { ...v, studentId: v.studentId || undefined } }),
    onSuccess: async () => { toast.success('Sent to the school'); await qc.invalidateQueries({ queryKey: ['complaints'] }); onClose(); },
    onError: e => toast.error(e.message),
  });
  return (
    <Dialog open onOpenChange={o => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader><DialogTitle>New complaint</DialogTitle></DialogHeader>
        <Field label="About (optional)"><Pick value={v.studentId || undefined} onChange={x => setV({ ...v, studentId: x ?? '' })} placeholder="Choose child" className="w-full" options={fam?.children ?? []} /></Field>
        <Field label="Subject *"><Input value={v.subject} onChange={e => setV({ ...v, subject: e.target.value })} /></Field>
        <Field label="Message *"><Textarea rows={5} value={v.message} onChange={e => setV({ ...v, message: e.target.value })} /></Field>
        <div className="flex justify-end gap-2"><Button variant="outline" onClick={onClose}>Cancel</Button><Button disabled={m.isPending || v.subject.length < 3 || v.message.length < 5} onClick={() => m.mutate()}>Send</Button></div>
      </DialogContent>
    </Dialog>
  );
}

function RespondDialog({ item, onClose }: { item: { id: string; subject: string; status: string; response: string }; onClose: () => void }) {
  const qc = useQueryClient();
  const [v, setV] = useState({ status: item.status as 'Open' | 'In Progress' | 'Resolved', response: item.response });
  const m = useMutation({
    mutationFn: () => respondComplaint({ data: { id: item.id, ...v } }),
    onSuccess: async () => { toast.success('Response saved'); await qc.invalidateQueries({ queryKey: ['complaints'] }); onClose(); },
    onError: e => toast.error(e.message),
  });
  return (
    <Dialog open onOpenChange={o => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader><DialogTitle>{item.subject}</DialogTitle></DialogHeader>
        <Field label="Status"><Pick value={v.status} onChange={x => x && setV({ ...v, status: x as typeof v.status })} placeholder="Status" className="w-full" options={['Open', 'In Progress', 'Resolved'].map(s => ({ id: s, name: s }))} /></Field>
        <Field label="Response to the parent"><Textarea rows={5} value={v.response} onChange={e => setV({ ...v, response: e.target.value })} /></Field>
        <div className="flex justify-end gap-2"><Button variant="outline" onClick={onClose}>Cancel</Button><Button disabled={m.isPending} onClick={() => m.mutate()}>Save</Button></div>
      </DialogContent>
    </Dialog>
  );
}
