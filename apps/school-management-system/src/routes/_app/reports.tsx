import { createFileRoute } from '@tanstack/react-router';
import { useQuery, useSuspenseQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { BarChart3, FileDown, FileSpreadsheet, Printer } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Button } from '@project/components/ui/button';
import { Skeleton } from '@project/components/ui/skeleton';
import { cn } from '@project/components/lib/utils';
import { getReport } from '../../lib/reports.functions';
import { lookupsQuery, sessionQuery } from '../../lib/queries';
import { canSeeReport, REPORT_TYPES, type ReportType } from '../../lib/roles';
import { useI18n } from '../../lib/i18n';
import { addDays, esc, todayISO } from '../../lib/format';
import { buildExcel, download, exportPdf, openPrint, type Sheet } from '../../lib/exporters';
import { Empty, PageHeader, Panel } from '../../components/kit';
import { ScopeFilters, type Scope } from '../../components/ScopeFilters';

export const Route = createFileRoute('/_app/reports')({
  head: () => ({ meta: [{ title: 'Reports' }] }),
  loader: ({ context }) => context.queryClient.query(lookupsQuery),
  component: Reports,
});

const LABEL: Record<ReportType, string> = {
  enrollment: 'Student enrollment', registration: 'Student registration', teachers: 'Teachers', gender: 'Gender distribution', grades: 'Grade levels',
  attendance: 'Attendance', health: 'Health monitoring', playground: 'Playground activity', finance: 'Fees & expenses', academicYear: 'Academic year', emis: 'EMIS statistics',
};
const COLORS = ['hsl(var(--chart-1))', 'hsl(var(--chart-2))', 'hsl(var(--chart-3))', 'hsl(var(--chart-4))', 'hsl(var(--chart-5))'];
const PAGE = 25;

function Reports() {
  const { t, lang } = useI18n();
  const { data: session } = useSuspenseQuery(sessionQuery);
  const { data: lk } = useSuspenseQuery(lookupsQuery);
  const types = REPORT_TYPES.filter(x => canSeeReport(session.actor.role, x));
  const [type, setType] = useState<ReportType>(types[0] ?? 'enrollment');
  const [scope, setScope] = useState<Scope>({ yearId: lk.years.find(y => y.isCurrent)?.id, from: addDays(todayISO(), -90), to: todayISO() });
  const [page, setPage] = useState(0);
  const { data, isLoading, error } = useQuery({ queryKey: ['reports', type, scope], queryFn: () => getReport({ data: { type, ...scope } }) });
  const sheet: Sheet | null = useMemo(() => (data ? { name: LABEL[type].slice(0, 30), columns: data.columns, rows: data.totals ? [...data.rows, { ...data.totals, [data.columns[0].key]: 'Total' }] : data.rows } : null), [data, type]);
  const title = `${LABEL[type]} report`;
  const sub = `${session.school.name} · ${scope.from} → ${scope.to}`;
  const nonLatin = ['am', 'ti', 'ar'].includes(lang);

  const printIt = () => sheet && openPrint(title, `<h1 style="color:#B20710;margin:0">${esc(title)}</h1><p style="color:#666;margin:4px 0 14px">${esc(sub)}</p>
    <table><thead><tr>${sheet.columns.map(c => `<th>${esc(c.label)}</th>`).join('')}</tr></thead><tbody>${sheet.rows.map(r => `<tr>${sheet.columns.map(c => `<td>${esc(String(r[c.key] ?? ''))}</td>`).join('')}</tr>`).join('')}</tbody></table>`);

  if (!types.length) return <Empty text={t('noAccess')} />;
  const rows = data?.rows ?? [];
  const pages = Math.max(1, Math.ceil(rows.length / PAGE));
  return (
    <div>
      <PageHeader title={t('reports')} icon={BarChart3} subtitle="Live reports from school records" />
      <div className="grid lg:grid-cols-[220px_1fr] gap-5">
        <nav className="bg-card border border-border rounded-xl p-2 h-fit space-y-0.5">
          {types.map(x => (
            <button key={x} onClick={() => { setType(x); setPage(0); }} className={cn('w-full text-start text-sm rounded-lg px-3 py-2', type === x ? 'bg-primary text-primary-foreground font-medium' : 'hover:bg-muted')}>{LABEL[x]}</button>
          ))}
        </nav>
        <div className="space-y-4 min-w-0">
          <ScopeFilters value={scope} onChange={s => { setScope(s); setPage(0); }} />
          <div className="flex flex-wrap gap-2 justify-end">
            <Button variant="outline" disabled={!sheet} onClick={printIt}><Printer className="h-4 w-4 me-2" />{t('print')}</Button>
            <Button variant="outline" disabled={!sheet} onClick={async () => sheet && download(await buildExcel([sheet]), `${type}-report.xlsx`)}><FileSpreadsheet className="h-4 w-4 me-2" />{t('excel')}</Button>
            <Button disabled={!sheet} onClick={() => sheet && (nonLatin ? printIt() : exportPdf(title, sub, sheet))}><FileDown className="h-4 w-4 me-2" />{t('pdf')}</Button>
          </div>
          {error ? <Empty text={(error as Error).message} /> : isLoading || !data ? <Skeleton className="h-96" /> : (
            <>
              {data.chart && rows.length > 0 && (
                <Panel title={LABEL[type]}>
                  <div className="h-64">
                    <ResponsiveContainer>
                      <BarChart data={rows}><CartesianGrid strokeDasharray="3 3" vertical={false} /><XAxis dataKey={data.chart.xKey} tick={{ fontSize: 11 }} /><YAxis tick={{ fontSize: 11 }} /><Tooltip /><Legend />
                        {data.chart.series.map((s, i) => <Bar key={s.key} dataKey={s.key} name={s.label} fill={COLORS[i % COLORS.length]} radius={[4, 4, 0, 0]} />)}
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </Panel>
              )}
              <Panel>
                {!rows.length ? <Empty text="No records match these filters" /> : (
                  <>
                    <div className="overflow-x-auto"><table className="w-full text-sm">
                      <thead><tr className="bg-muted">{data.columns.map(c => <th key={c.key} className={cn('px-3 py-2 font-medium text-xs text-muted-foreground', c.numeric ? 'text-end' : 'text-start')}>{c.label}</th>)}</tr></thead>
                      <tbody>
                        {rows.slice(page * PAGE, page * PAGE + PAGE).map((r, i) => <tr key={i} className="border-t border-border">{data.columns.map(c => <td key={c.key} className={cn('px-3 py-2', c.numeric && 'text-end tabular-nums')}>{r[c.key]}</td>)}</tr>)}
                        {data.totals && <tr className="border-t-2 border-foreground font-bold">{data.columns.map((c, i) => <td key={c.key} className={cn('px-3 py-2', c.numeric && 'text-end')}>{i === 0 ? 'Total' : data.totals![c.key] ?? ''}</td>)}</tr>}
                      </tbody>
                    </table></div>
                    <div className="flex justify-between items-center text-sm text-muted-foreground mt-3">
                      <span>{rows.length} rows</span>
                      <div className="flex gap-1"><Button size="sm" variant="outline" disabled={page === 0} onClick={() => setPage(page - 1)}>‹</Button><span className="px-2 py-1">{page + 1} / {pages}</span><Button size="sm" variant="outline" disabled={page >= pages - 1} onClick={() => setPage(page + 1)}>›</Button></div>
                    </div>
                  </>
                )}
              </Panel>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
