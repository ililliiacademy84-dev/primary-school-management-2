import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { queryOptions, useSuspenseQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { z } from 'zod';
import { AlertTriangle, Download, UserPlus, Users } from 'lucide-react';
import { Button } from '@project/components/ui/button';
import { listStudents } from '../../../lib/students.functions';
import { lookupsQuery, sessionQuery } from '../../../lib/queries';
import { canWrite } from '../../../lib/roles';
import { useI18n } from '../../../lib/i18n';
import { fmtDate } from '../../../lib/format';
import { buildExcel, download } from '../../../lib/exporters';
import { DataTable, type Column } from '../../../components/DataTable';
import { PageHeader, StatusBadge } from '../../../components/kit';
import { Pick } from '../../../components/ScopeFilters';

const studentsQuery = queryOptions({ queryKey: ['students', 'list'], queryFn: () => listStudents() });

export const Route = createFileRoute('/_app/students/')({
  validateSearch: z.object({ q: z.string().optional() }),
  head: () => ({ meta: [{ title: 'Students' }] }),
  loader: ({ context }) => Promise.all([context.queryClient.query(studentsQuery), context.queryClient.query(lookupsQuery)]),
  component: Students,
});

type Row = Awaited<ReturnType<typeof listStudents>>[number];

function Students() {
  const { t } = useI18n();
  const { q } = Route.useSearch();
  const navigate = useNavigate();
  const { data: rows } = useSuspenseQuery(studentsQuery);
  const { data: lk } = useSuspenseQuery(lookupsQuery);
  const { data: session } = useSuspenseQuery(sessionQuery);
  const [level, setLevel] = useState<string>();
  const [classId, setClassId] = useState<string>();
  const [status, setStatus] = useState<string | undefined>('Active');
  const classMap = useMemo(() => new Map(lk.classes.map(c => [c.id, c])), [lk]);

  const filtered = rows.filter(r => {
    const c = r.classId ? classMap.get(r.classId) : undefined;
    return (!status || r.status === status) && (!classId || r.classId === classId) && (!level || c?.levelId === level);
  });

  const columns = useMemo<Column<Row>[]>(() => [
    {
      key: 'name', header: t('name'), sort: r => r.fullName,
      cell: r => (
        <div className="flex items-center gap-3">
          {r.photo ? <img src={r.photo} alt="" className="h-9 w-9 rounded-full object-cover" /> : <div className="h-9 w-9 rounded-full bg-muted grid place-items-center text-xs font-bold">{r.fullName.slice(0, 2).toUpperCase()}</div>}
          <div>
            <div className="font-medium flex items-center gap-1">{r.fullName}{r.allergy && <AlertTriangle className="h-3.5 w-3.5 text-warning" aria-label="Allergy alert" />}</div>
            <div className="text-xs text-muted-foreground">{r.studentNumber}</div>
          </div>
        </div>
      ),
    },
    { key: 'class', header: t('class'), sort: r => classMap.get(r.classId ?? '')?.name ?? '', cell: r => classMap.get(r.classId ?? '')?.name ?? '—' },
    { key: 'gender', header: t('gender'), sort: r => r.gender, cell: r => r.gender },
    { key: 'dob', header: 'Date of birth', sort: r => r.dateOfBirth, cell: r => fmtDate(r.dateOfBirth), className: 'hidden md:table-cell' },
    { key: 'guardian', header: 'Guardian', sort: r => r.guardianName, cell: r => <div><div>{r.guardianName || '—'}</div><div className="text-xs text-muted-foreground">{r.guardianPhone}</div></div>, className: 'hidden lg:table-cell' },
    { key: 'status', header: t('status'), sort: r => r.status, cell: r => <StatusBadge value={r.status} /> },
  ], [t, classMap]);

  const exportXlsx = async () => {
    const blob = await buildExcel([{
      name: 'Students',
      columns: [{ key: 'studentNumber', label: 'Student ID' }, { key: 'fullName', label: 'Name' }, { key: 'gender', label: 'Gender' }, { key: 'dateOfBirth', label: 'Date of birth' }, { key: 'cls', label: 'Class' }, { key: 'guardianName', label: 'Guardian' }, { key: 'guardianPhone', label: 'Phone' }, { key: 'status', label: 'Status' }],
      rows: filtered.map(r => ({ ...r, cls: classMap.get(r.classId ?? '')?.name ?? '' })),
    }]);
    download(blob, 'students.xlsx');
  };

  return (
    <div>
      <PageHeader
        title={t('students')} icon={Users} subtitle={`${filtered.length} ${t('students').toLowerCase()}`}
        actions={<>
          <Button variant="outline" onClick={exportXlsx}><Download className="h-4 w-4 me-2" />{t('export')}</Button>
          {canWrite(session.actor.role, 'students') && <Button asChild><Link to="/students/new"><UserPlus className="h-4 w-4 me-2" />{t('registerStudent')}</Link></Button>}
        </>}
      />
      <DataTable
        key={q}
        rows={filtered} columns={columns} initialQuery={q}
        searchText={r => `${r.fullName} ${r.studentNumber} ${r.guardianPhone} ${r.guardianName}`}
        placeholder="Search by name, ID or parent phone"
        onRowClick={r => navigate({ to: '/students/$id', params: { id: r.id } })}
        toolbar={<>
          <Pick value={level} onChange={setLevel} placeholder={t('level')} allLabel={`${t('level')}: ${t('all')}`} options={lk.levels.map(l => ({ id: l.id, name: l.code }))} />
          <Pick value={classId} onChange={setClassId} placeholder={t('class')} allLabel={`${t('class')}: ${t('all')}`} options={lk.classes.filter(c => !level || c.levelId === level)} />
          <Pick value={status} onChange={setStatus} placeholder={t('status')} allLabel={`${t('status')}: ${t('all')}`} options={['Applicant', 'Admitted', 'Active', 'Suspended', 'Disabled', 'Transferred', 'Withdrawn', 'Graduated', 'Rejected', 'Archived'].map(s => ({ id: s, name: s }))} />
        </>}
      />
    </div>
  );
}
