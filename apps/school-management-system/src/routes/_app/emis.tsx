import { createFileRoute } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient, useSuspenseQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { toast } from 'sonner';
import { useUpload } from 'zitejs/upload';
import { CheckCircle2, Database, Download, FileSpreadsheet, Loader2, ShieldAlert, TriangleAlert } from 'lucide-react';
import { Button } from '@project/components/ui/button';
import { Skeleton } from '@project/components/ui/skeleton';
import { getEmisData, listEmisLogs, logEmisExport } from '../../lib/emis.functions';
import { lookupsQuery } from '../../lib/queries';
import { buildCsv, buildExcel, type Sheet } from '../../lib/exporters';
import { fmtDateTime } from '../../lib/format';
import { Empty, PageHeader, Panel, StatTile, StatusBadge } from '../../components/kit';
import { Pick } from '../../components/ScopeFilters';

export const Route = createFileRoute('/_app/emis')({
  head: () => ({ meta: [{ title: 'EMIS' }] }),
  loader: ({ context }) => context.queryClient.query(lookupsQuery),
  component: EmisPage,
});

type Emis = Awaited<ReturnType<typeof getEmisData>>;

function sheets(d: Emis): Sheet[] {
  return [
    { name: 'School', columns: [{ key: 'k', label: 'Field' }, { key: 'v', label: 'Value' }], rows: Object.entries(d.school).map(([k, v]) => ({ k, v })) },
    { name: 'Enrollment', columns: [{ key: 'studentId', label: 'Student ID' }, { key: 'name', label: 'Name' }, { key: 'gender', label: 'Gender' }, { key: 'dateOfBirth', label: 'Date of birth' }, { key: 'enrolled', label: 'Enrolled' }, { key: 'level', label: 'Level' }, { key: 'grade', label: 'Grade' }, { key: 'className', label: 'Class' }], rows: d.roster },
    { name: 'Gender by grade', columns: [{ key: 'name', label: 'Grade' }, { key: 'male', label: 'Male' }, { key: 'female', label: 'Female' }, { key: 'total', label: 'Total' }], rows: d.byGrade },
    { name: 'Levels', columns: [{ key: 'name', label: 'Level' }, { key: 'male', label: 'Male' }, { key: 'female', label: 'Female' }, { key: 'total', label: 'Total' }], rows: d.byLevel },
    { name: 'Teachers', columns: [{ key: 'teacherId', label: 'Teacher ID' }, { key: 'name', label: 'Name' }, { key: 'gender', label: 'Gender' }, { key: 'qualification', label: 'Qualification' }, { key: 'specialization', label: 'Specialization' }, { key: 'employed', label: 'Employed' }], rows: d.teachers },
    { name: 'Attendance', columns: [{ key: 'month', label: 'Month' }, { key: 'records', label: 'Records' }, { key: 'present', label: 'Present' }, { key: 'rate', label: 'Rate %' }], rows: d.attendance },
  ];
}

function EmisPage() {
  const { data: lk } = useSuspenseQuery(lookupsQuery);
  const qc = useQueryClient();
  const { upload } = useUpload();
  const [yearId, setYearId] = useState<string | undefined>(lk.years.find(y => y.isCurrent)?.id ?? lk.years[0]?.id);
  const { data, isLoading } = useQuery({ queryKey: ['emis', yearId], queryFn: () => getEmisData({ data: { yearId: yearId! } }), enabled: !!yearId });
  const { data: logs = [] } = useQuery({ queryKey: ['emis', 'logs'], queryFn: () => listEmisLogs() });

  const exp = useMutation({
    mutationFn: async (mode: 'Excel Export' | 'CSV Export') => {
      const sh = sheets(data!);
      const year = lk.years.find(y => y.id === yearId)?.name ?? 'year';
      const fileName = `EMIS_${year.replace(/\W+/g, '-')}_${new Date().toISOString().slice(0, 10)}.${mode === 'Excel Export' ? 'xlsx' : 'csv'}`;
      const blob = mode === 'Excel Export' ? await buildExcel(sh) : buildCsv(sh[1]);
      let fileUrl: string | null = null;
      try { fileUrl = (await upload(new File([blob], fileName))).url; } catch { /* keep the local download even if archiving fails */ }
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = fileName; a.click();
      await logEmisExport({ data: { yearId: yearId!, mode, recordCount: data!.roster.length + data!.teachers.length, errorCount: data!.errorCount, errors: data!.issues.join('\n'), fileUrl, fileName } });
    },
    onSuccess: () => { toast.success('Export created and logged'); qc.invalidateQueries({ queryKey: ['emis', 'logs'] }); },
    onError: e => toast.error(e.message),
  });

  return (
    <div>
      <PageHeader title="EMIS data" icon={Database} subtitle="Prepare, validate and export data for the Education Management Information System"
        actions={<Pick value={yearId} onChange={setYearId} placeholder="Year" options={lk.years} />} />
      <div className="flex items-start gap-3 bg-muted border border-border rounded-xl p-4 mb-5 text-sm">
        <ShieldAlert className="h-5 w-5 text-primary shrink-0" />
        <div><b>Mode: File export.</b> This system is <b>not connected</b> to the official EMIS. Files produced here (Excel/CSV) can be submitted through your authorized EMIS channel. A live API link can be added once official credentials and documentation are provided.</div>
      </div>
      {isLoading || !data ? <Skeleton className="h-64" /> : (
        <div className="space-y-5">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <StatTile value={data.roster.length} label="Students ready" tone="red" icon={FileSpreadsheet} />
            <StatTile value={data.teachers.length} label="Teachers ready" tone="dark" icon={FileSpreadsheet} />
            <StatTile value={data.errorCount} label="Validation errors" tone={data.errorCount ? 'amber' : 'green'} icon={TriangleAlert} />
            <StatTile value={`${data.avgAttendance}%`} label="Average attendance" tone="green" icon={CheckCircle2} />
          </div>
          <div className="grid lg:grid-cols-2 gap-5">
            <Panel title="Validation">
              {data.issues.length ? <ul className="space-y-2 text-sm">{data.issues.map(i => <li key={i} className="flex gap-2"><TriangleAlert className="h-4 w-4 text-warning shrink-0" />{i}</li>)}</ul>
                : <div className="flex gap-2 text-sm text-success"><CheckCircle2 className="h-4 w-4" />All checks passed</div>}
              <div className="flex gap-2 mt-4">
                <Button disabled={exp.isPending} onClick={() => exp.mutate('Excel Export')}>{exp.isPending ? <Loader2 className="h-4 w-4 me-2 animate-spin" /> : <Download className="h-4 w-4 me-2" />}Export Excel</Button>
                <Button variant="outline" disabled={exp.isPending} onClick={() => exp.mutate('CSV Export')}>Export CSV (enrollment)</Button>
              </div>
            </Panel>
            <Panel title="Enrollment by level">
              <table className="w-full text-sm"><thead><tr className="text-xs text-muted-foreground"><th className="text-start py-1">Level</th><th>Male</th><th>Female</th><th>Total</th></tr></thead>
                <tbody>{data.byLevel.map(l => <tr key={l.name} className="border-t border-border text-center"><td className="text-start py-1.5 font-medium">{l.name}</td><td>{l.male}</td><td>{l.female}</td><td className="font-bold">{l.total}</td></tr>)}</tbody></table>
            </Panel>
          </div>
        </div>
      )}
      <Panel title="Sync history" className="mt-5">
        {!logs.length ? <Empty text="No exports yet" /> : (
          <div className="overflow-x-auto"><table className="w-full text-sm">
            <thead><tr className="text-xs text-muted-foreground text-start"><th className="text-start py-2">Date</th><th className="text-start">Year</th><th className="text-start">Type</th><th>Records</th><th>Errors</th><th className="text-start">Status</th><th className="text-start">By</th><th /></tr></thead>
            <tbody>{logs.map(l => (
              <tr key={l.id} className="border-t border-border"><td className="py-2">{fmtDateTime(l.at)}</td><td>{l.year}</td><td>{l.mode}</td><td className="text-center">{l.records}</td><td className="text-center">{l.errors}</td><td><StatusBadge value={l.status} /></td><td>{l.who}</td>
                <td>{l.file && <a href={l.file} className="text-primary text-xs hover:underline" target="_blank" rel="noreferrer">File</a>}</td></tr>
            ))}</tbody>
          </table></div>
        )}
      </Panel>
    </div>
  );
}
