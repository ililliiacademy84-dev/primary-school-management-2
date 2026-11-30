import { createFileRoute } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient, useSuspenseQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { toast } from 'sonner';
import { useUpload } from 'zitejs/upload';
import { Check, Plus, Settings, ShieldCheck } from 'lucide-react';
import { Button } from '@project/components/ui/button';
import { Input } from '@project/components/ui/input';
import { Textarea } from '@project/components/ui/textarea';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@project/components/ui/tabs';
import { Skeleton } from '@project/components/ui/skeleton';
import { listAudit, listPortalAccounts, saveSettings } from '../../lib/admin.functions';
import { listStaff } from '../../lib/staff.functions';
import { sessionQuery } from '../../lib/queries';
import { PERMISSIONS, ROLE_MODULES, STAFF_ROLES, canWrite, type Role } from '../../lib/roles';
import { addDays, fmtDateTime, todayISO } from '../../lib/format';
import { DataTable } from '../../components/DataTable';
import { DateField, Empty, Field, PageHeader, Panel, StatusBadge } from '../../components/kit';
import { Pick } from '../../components/ScopeFilters';
import { StaffDialog, nextStaffNumber, type StaffRow } from '../../components/StaffDialog';

export const Route = createFileRoute('/_app/admin')({
  head: () => ({ meta: [{ title: 'Users & Settings' }] }),
  component: AdminPage,
});

function AdminPage() {
  const { data: session } = useSuspenseQuery(sessionQuery);
  const isSA = canWrite(session.actor.role, 'admin');
  return (
    <div>
      <PageHeader title="Users, Roles & Settings" icon={Settings} />
      <Tabs defaultValue="users">
        <TabsList className="flex-wrap h-auto"><TabsTrigger value="users">Users & roles</TabsTrigger><TabsTrigger value="portal">Parent & student access</TabsTrigger><TabsTrigger value="matrix">Permissions</TabsTrigger>{isSA && <TabsTrigger value="school">School settings</TabsTrigger>}{isSA && <TabsTrigger value="audit">Audit log</TabsTrigger>}</TabsList>
        <TabsContent value="users"><Users can={isSA} /></TabsContent>
        <TabsContent value="portal"><PortalAccounts /></TabsContent>
        <TabsContent value="matrix"><Matrix /></TabsContent>
        {isSA && <TabsContent value="school"><SchoolSettings /></TabsContent>}
        {isSA && <TabsContent value="audit"><Audit /></TabsContent>}
      </Tabs>
    </div>
  );
}

function Users({ can }: { can: boolean }) {
  const { data = [], isLoading } = useQuery({ queryKey: ['staff'], queryFn: () => listStaff() });
  const [edit, setEdit] = useState<StaffRow | 'new' | null>(null);
  if (isLoading) return <Skeleton className="h-64" />;
  return (
    <>
      <div className="flex justify-between items-center mb-3">
        <p className="text-sm text-muted-foreground">Each staff member signs in with the email on their record. Their role decides which modules they can open.</p>
        {can && <Button onClick={() => setEdit('new')}><Plus className="h-4 w-4 me-2" />Add user</Button>}
      </div>
      <DataTable rows={data} searchText={r => `${r.fullName} ${r.email} ${r.role}`} onRowClick={can ? r => setEdit(r) : undefined} columns={[
        { key: 'n', header: 'Name', sort: r => r.fullName, cell: r => <span className="font-medium">{r.fullName}</span> },
        { key: 'e', header: 'Email', sort: r => r.email, cell: r => r.email || <span className="text-muted-foreground">No email — cannot sign in</span> },
        { key: 'r', header: 'Role', sort: r => r.role, cell: r => r.role },
        { key: 's', header: 'Sign-in', cell: r => <StatusBadge value={r.signedIn ? 'Active' : 'Never signed in'} /> },
        { key: 'a', header: 'Access', sort: r => String(r.accessEnabled), cell: r => <StatusBadge value={r.accessEnabled ? 'Enabled' : 'Disabled'} /> },
      ]} />
      {edit && <StaffDialog value={edit === 'new' ? null : edit} onClose={() => setEdit(null)} nextNumber={nextStaffNumber(data, 'Staff')} />}
    </>
  );
}

function PortalAccounts() {
  const { data, isLoading } = useQuery({ queryKey: ['students', 'portal-accounts'], queryFn: () => listPortalAccounts() });
  if (isLoading || !data) return <Skeleton className="h-64" />;
  return (
    <div className="grid lg:grid-cols-2 gap-5">
      <Panel title={`Parents (${data.guardians.length})`}>
        <p className="text-xs text-muted-foreground mb-3">Parents sign in with the guardian email saved on the student's record and see only their own children.</p>
        <div className="max-h-[480px] overflow-y-auto divide-y divide-border">
          {data.guardians.map(g => <div key={g.id} className="py-2 flex justify-between text-sm"><div><div className="font-medium">{g.name}</div><div className="text-xs text-muted-foreground">{g.email || 'No email'} · {g.children} child(ren)</div></div><StatusBadge value={g.signedIn ? 'Active' : g.email ? 'Never signed in' : 'No email'} /></div>)}
        </div>
      </Panel>
      <Panel title={`Students with portal email (${data.students.length})`}>
        {!data.students.length ? <Empty text="Add a student email on a student's record to give them portal access" /> : data.students.map(s => (
          <div key={s.id} className="py-2 flex justify-between text-sm border-b border-border last:border-0"><div><div className="font-medium">{s.name}</div><div className="text-xs text-muted-foreground">{s.email}</div></div><StatusBadge value={s.signedIn ? 'Active' : 'Never signed in'} /></div>
        ))}
      </Panel>
    </div>
  );
}

function Matrix() {
  const roles = [...STAFF_ROLES, 'Parent', 'Student'] as Role[];
  return (
    <Panel>
      <div className="overflow-x-auto"><table className="w-full text-xs">
        <thead><tr><th className="text-start p-2">Module</th>{roles.map(r => <th key={r} className="p-2 font-medium">{r}</th>)}</tr></thead>
        <tbody>{ROLE_MODULES.map(m => (
          <tr key={m} className="border-t border-border"><td className="p-2 font-medium capitalize">{m}</td>
            {roles.map(r => { const p = PERMISSIONS[r][m]; return <td key={r} className="p-2 text-center">{p === 'w' ? <span className="text-success font-bold">Edit</span> : p === 'r' ? <span className="text-muted-foreground">View</span> : '—'}</td>; })}</tr>
        ))}</tbody>
      </table></div>
      <p className="text-xs text-muted-foreground mt-3 flex items-center gap-1"><ShieldCheck className="h-3.5 w-3.5" />These rules are checked on the server for every request. Parents and students only see their own portal.</p>
    </Panel>
  );
}

function SchoolSettings() {
  const qc = useQueryClient();
  const { data: session } = useSuspenseQuery(sessionQuery);
  const { upload, isUploading } = useUpload();
  const s = session.school;
  const [v, setV] = useState({ name: s.name, address: s.address, phone: s.phone, email: s.email, currency: s.currency, emisCode: s.emisCode, logoUrl: null as string | null });
  const m = useMutation({
    mutationFn: () => saveSettings({ data: v }),
    onSuccess: () => { toast.success('Settings saved'); qc.invalidateQueries({ queryKey: ['session'] }); },
    onError: e => toast.error(e.message),
  });
  return (
    <Panel title="School details" className="max-w-3xl">
      <div className="grid sm:grid-cols-2 gap-4">
        <Field label="School name" className="sm:col-span-2"><Input value={v.name} onChange={e => setV({ ...v, name: e.target.value })} /></Field>
        <Field label="Address" className="sm:col-span-2"><Textarea rows={2} value={v.address} onChange={e => setV({ ...v, address: e.target.value })} /></Field>
        <Field label="Phone"><Input value={v.phone} onChange={e => setV({ ...v, phone: e.target.value })} /></Field>
        <Field label="Email"><Input value={v.email} onChange={e => setV({ ...v, email: e.target.value })} /></Field>
        <Field label="Currency label"><Input value={v.currency} onChange={e => setV({ ...v, currency: e.target.value })} /></Field>
        <Field label="EMIS school code"><Input value={v.emisCode} onChange={e => setV({ ...v, emisCode: e.target.value })} /></Field>
        <Field label="Logo" className="sm:col-span-2">
          <div className="flex items-center gap-3">
            {(v.logoUrl ?? s.logo) && <img src={v.logoUrl ?? s.logo!} alt="" className="h-14 w-14 rounded-full object-cover border border-border" />}
            <Input type="file" accept="image/png,image/jpeg" disabled={isUploading} onChange={async e => {
              const f = e.target.files?.[0];
              if (!f) return;
              if (f.size > 5 * 1024 * 1024) return toast.error('Logo must be 5 MB or smaller');
              try { setV({ ...v, logoUrl: (await upload(f)).url }); } catch { toast.error('Upload failed'); }
            }} />
          </div>
        </Field>
      </div>
      <p className="text-xs text-muted-foreground mt-3">The PPS full name and other level names are edited under Classes & Levels → Levels & grades.</p>
      <div className="flex justify-end mt-4"><Button disabled={m.isPending || isUploading || v.name.length < 2} onClick={() => m.mutate()}><Check className="h-4 w-4 me-2" />Save settings</Button></div>
    </Panel>
  );
}

function Audit() {
  const [f, setF] = useState({ module: undefined as string | undefined, actor: '', from: addDays(todayISO(), -30), to: todayISO() });
  const { data = [], isLoading } = useQuery({ queryKey: ['audit', f], queryFn: () => listAudit({ data: f }) });
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2 items-center">
        <Pick value={f.module} onChange={x => setF({ ...f, module: x })} placeholder="Module" allLabel="All modules" options={['Students', 'Staff', 'Classes', 'Attendance', 'Health', 'Playground', 'Finance', 'EMIS', 'Users', 'Settings'].map(x => ({ id: x, name: x }))} />
        <Input className="w-52" placeholder="Person name or email" value={f.actor} onChange={e => setF({ ...f, actor: e.target.value })} />
        <div className="w-40"><DateField value={f.from} onChange={x => x && setF({ ...f, from: x })} /></div>
        <div className="w-40"><DateField value={f.to} onChange={x => x && setF({ ...f, to: x })} /></div>
      </div>
      {isLoading ? <Skeleton className="h-64" /> : (
        <DataTable rows={data} searchText={r => `${r.action} ${r.details}`} columns={[
          { key: 'at', header: 'When', sort: r => r.at, cell: r => fmtDateTime(r.at) },
          { key: 'who', header: 'Person', sort: r => r.who, cell: r => r.who },
          { key: 'm', header: 'Module', sort: r => r.module, cell: r => r.module },
          { key: 'a', header: 'Action', cell: r => <div><div className="font-medium">{r.action}</div><div className="text-xs text-muted-foreground">{r.details}</div></div> },
        ]} />
      )}
    </div>
  );
}
