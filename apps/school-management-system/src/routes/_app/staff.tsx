import { createFileRoute } from '@tanstack/react-router';
import { queryOptions, useSuspenseQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { GraduationCap, Plus } from 'lucide-react';
import { Button } from '@project/components/ui/button';
import { listStaff } from '../../lib/staff.functions';
import { lookupsQuery, sessionQuery } from '../../lib/queries';
import { canWrite } from '../../lib/roles';
import { fmtDate } from '../../lib/format';
import { DataTable, type Column } from '../../components/DataTable';
import { PageHeader, StatusBadge } from '../../components/kit';
import { Pick } from '../../components/ScopeFilters';
import { StaffDialog, nextStaffNumber, type StaffRow } from '../../components/StaffDialog';

const staffQuery = queryOptions({ queryKey: ['staff'], queryFn: () => listStaff() });

export const Route = createFileRoute('/_app/staff')({
  head: () => ({ meta: [{ title: 'Teachers & Staff' }] }),
  loader: ({ context }) => Promise.all([context.queryClient.query(staffQuery), context.queryClient.query(lookupsQuery)]),
  component: StaffPage,
});


function StaffPage() {
  const { data: rows } = useSuspenseQuery(staffQuery);
  const { data: lk } = useSuspenseQuery(lookupsQuery);
  const { data: session } = useSuspenseQuery(sessionQuery);
  const [role, setRole] = useState<string | undefined>('Teacher');
  const [status, setStatus] = useState<string>();
  const [edit, setEdit] = useState<StaffRow | 'new' | null>(null);
  const classNames = useMemo(() => new Map(lk.classes.map(c => [c.id, c.name])), [lk]);
  const filtered = rows.filter(r => (!role || r.role === role) && (!status || r.status === status));
  const columns = useMemo<Column<StaffRow>[]>(() => [
    {
      key: 'name', header: 'Name', sort: r => r.fullName,
      cell: r => (
        <div className="flex items-center gap-3">
          {r.photo ? <img src={r.photo} alt="" className="h-9 w-9 rounded-full object-cover" /> : <div className="h-9 w-9 rounded-full bg-secondary text-secondary-foreground grid place-items-center text-xs font-bold">{r.fullName.slice(0, 2).toUpperCase()}</div>}
          <div><div className="font-medium">{r.fullName}</div><div className="text-xs text-muted-foreground">{r.email || 'No email'}</div></div>
        </div>
      ),
    },
    { key: 'id', header: 'Staff ID', sort: r => r.staffNumber, cell: r => r.staffNumber },
    { key: 'role', header: 'Role', sort: r => r.role, cell: r => r.role },
    { key: 'spec', header: 'Specialization', sort: r => r.specialization, cell: r => <div><div>{r.specialization || '—'}</div><div className="text-xs text-muted-foreground">{r.qualification}</div></div>, className: 'hidden md:table-cell' },
    { key: 'classes', header: 'Classes', cell: r => r.classIds.map(i => classNames.get(i)).filter(Boolean).join(', ') || '—', className: 'hidden lg:table-cell' },
    { key: 'phone', header: 'Phone', cell: r => r.phone || '—', className: 'hidden md:table-cell' },
    { key: 'since', header: 'Employed', sort: r => r.employmentDate, cell: r => fmtDate(r.employmentDate), className: 'hidden xl:table-cell' },
    { key: 'status', header: 'Status', sort: r => r.status, cell: r => <StatusBadge value={r.status} /> },
  ], [classNames]);
  const can = canWrite(session.actor.role, 'staff');
  return (
    <div>
      <PageHeader title="Teachers & Staff" icon={GraduationCap} subtitle={`${rows.filter(r => r.role === 'Teacher').length} teachers · ${rows.length} staff`}
        actions={can && <Button onClick={() => setEdit('new')}><Plus className="h-4 w-4 me-2" />Add staff</Button>} />
      <DataTable rows={filtered} columns={columns} searchText={r => `${r.fullName} ${r.staffNumber} ${r.phone} ${r.email}`} placeholder="Search name, ID or phone"
        onRowClick={can ? r => setEdit(r) : undefined}
        toolbar={<>
          <Pick value={role} onChange={setRole} placeholder="Role" allLabel="All roles" options={['Super Administrator', 'School Director', 'Registrar', 'Teacher', 'Health Officer', 'Report Officer', 'EMIS Officer', 'Accountant'].map(r => ({ id: r, name: r }))} className="w-48" />
          <Pick value={status} onChange={setStatus} placeholder="Status" allLabel="All statuses" options={['Active', 'On Leave', 'Inactive'].map(s => ({ id: s, name: s }))} />
        </>} />
      {edit && <StaffDialog value={edit === 'new' ? null : edit} onClose={() => setEdit(null)} nextNumber={nextStaffNumber(rows, 'Teacher')} />}
    </div>
  );
}
