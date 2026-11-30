import { createFileRoute } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient, useSuspenseQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { AlertTriangle, CheckCheck, ClipboardCheck, Loader2 } from 'lucide-react';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Button } from '@project/components/ui/button';
import { Input } from '@project/components/ui/input';
import { Skeleton } from '@project/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@project/components/ui/tabs';
import { cn } from '@project/components/lib/utils';
import { attendanceHistory, getRoll, saveRoll } from '../../lib/attendance.functions';
import { lookupsQuery, sessionQuery } from '../../lib/queries';
import { useI18n } from '../../lib/i18n';
import { todayISO } from '../../lib/format';
import { DateField, Empty, PageHeader, Panel } from '../../components/kit';
import { Pick } from '../../components/ScopeFilters';

export const Route = createFileRoute('/_app/attendance')({
  head: () => ({ meta: [{ title: 'Attendance' }] }),
  loader: ({ context }) => context.queryClient.query(lookupsQuery),
  component: AttendancePage,
});

const STATUSES = ['Present', 'Absent', 'Late', 'Excused'] as const;
type Status = (typeof STATUSES)[number];
const TONE: Record<Status, string> = { Present: 'bg-success text-white', Absent: 'bg-primary text-white', Late: 'bg-warning text-white', Excused: 'bg-info text-white' };

function AttendancePage() {
  const { t } = useI18n();
  const { data: lk } = useSuspenseQuery(lookupsQuery);
  const { data: session } = useSuspenseQuery(sessionQuery);
  const classes = session.actor.role === 'Teacher' ? lk.classes.filter(c => session.actor.classIds.includes(c.id)) : lk.classes;
  const [classId, setClassId] = useState<string | undefined>(classes[0]?.id);
  return (
    <div>
      <PageHeader title={t('attendance')} icon={ClipboardCheck} actions={<Pick value={classId} onChange={setClassId} placeholder={t('class')} options={classes} className="w-52" />} />
      {!classId ? <Empty text="No classes available to you" /> : (
        <Tabs defaultValue="take">
          <TabsList><TabsTrigger value="take">Daily roll</TabsTrigger><TabsTrigger value="history">History & monthly rates</TabsTrigger></TabsList>
          <TabsContent value="take"><Roll classId={classId} /></TabsContent>
          <TabsContent value="history"><History classId={classId} /></TabsContent>
        </Tabs>
      )}
    </div>
  );
}

function Roll({ classId }: { classId: string }) {
  const { t } = useI18n();
  const qc = useQueryClient();
  const [date, setDate] = useState(todayISO());
  const { data, isLoading } = useQuery({ queryKey: ['attendance', 'roll', classId, date], queryFn: () => getRoll({ data: { classId, date } }) });
  const [marks, setMarks] = useState<Record<string, Status>>({});
  useEffect(() => {
    if (data) setMarks(Object.fromEntries(data.students.map(s => [s.id, s.status as Status])));
  }, [data]);
  const save = useMutation({
    mutationFn: () => saveRoll({ data: { classId, date, entries: Object.entries(marks).map(([studentId, status]) => ({ studentId, status, note: '' })) } }),
    onSuccess: async r => {
      toast.success(`${t('saved')} · ${r.saved}`);
      await qc.invalidateQueries({ queryKey: ['attendance'] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
      qc.invalidateQueries({ queryKey: ['notifications'] });
    },
    onError: e => toast.error(e.message),
  });
  const counts = STATUSES.map(s => ({ s, n: Object.values(marks).filter(m => m === s).length }));
  const editable = data?.canEdit && date <= todayISO();
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="w-48"><DateField value={date} onChange={v => v && setDate(v)} /></div>
        {data?.alreadySaved && <span className="text-xs bg-success/15 text-success rounded-md px-2 py-1">Already recorded — saving updates it</span>}
        {editable && <Button variant="outline" size="sm" onClick={() => setMarks(Object.fromEntries(Object.keys(marks).map(k => [k, 'Present'])))}><CheckCheck className="h-4 w-4 me-1" />All present</Button>}
      </div>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {counts.map(c => <div key={c.s} className={cn('rounded-xl p-4', TONE[c.s])}><div className="text-2xl font-bold">{c.n}</div><div className="text-sm opacity-90">{t(c.s.toLowerCase() as 'present')}</div></div>)}
      </div>
      <Panel>
        {isLoading ? <div className="space-y-2">{[1, 2, 3, 4].map(i => <Skeleton key={i} className="h-12" />)}</div> : !data?.students.length ? <Empty text="No active students in this class" /> : (
          <div className="divide-y divide-border">
            {data.students.map((s, i) => (
              <div key={s.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-3"><span className="text-xs text-muted-foreground w-6">{i + 1}</span>
                  <div><div className="font-medium text-sm">{s.fullName}</div><div className="text-xs text-muted-foreground">{s.studentNumber}</div></div>
                  {s.recentAbsences >= 2 && <span className="inline-flex items-center gap-1 text-xs bg-primary/10 text-primary rounded px-1.5 py-0.5"><AlertTriangle className="h-3 w-3" />{s.recentAbsences} absences / 7 days</span>}
                </div>
                <div className="flex gap-1">
                  {STATUSES.map(st => (
                    <button key={st} disabled={!editable} onClick={() => setMarks({ ...marks, [s.id]: st })}
                      className={cn('px-3 py-1.5 rounded-md text-xs font-medium border transition-colors disabled:opacity-60', marks[s.id] === st ? `${TONE[st]} border-transparent` : 'border-border hover:bg-muted')}>
                      {t(st.toLowerCase() as 'present')}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </Panel>
      {editable && !!data?.students.length && (
        <div className="flex justify-end"><Button size="lg" onClick={() => save.mutate()} disabled={save.isPending}>{save.isPending && <Loader2 className="h-4 w-4 me-2 animate-spin" />}{t('saveAttendance')}</Button></div>
      )}
    </div>
  );
}

function History({ classId }: { classId: string }) {
  const [month, setMonth] = useState(todayISO().slice(0, 7));
  const { data, isLoading } = useQuery({ queryKey: ['attendance', 'history', classId, month], queryFn: () => attendanceHistory({ data: { classId, month } }) });
  return (
    <div className="space-y-4">
      <Input type="month" value={month} onChange={e => e.target.value && setMonth(e.target.value)} className="w-48" />
      {isLoading || !data ? <Skeleton className="h-64" /> : (
        <>
          <Panel title="Daily attendance rate">
            <div className="h-52">
              <ResponsiveContainer>
                <AreaChart data={data.trend}><CartesianGrid strokeDasharray="3 3" vertical={false} /><XAxis dataKey="date" tickFormatter={d => String(d).slice(8)} tick={{ fontSize: 11 }} /><YAxis domain={[0, 100]} tick={{ fontSize: 11 }} /><Tooltip />
                  <Area dataKey="rate" name="%" stroke="hsl(var(--chart-1))" fill="hsl(var(--chart-1))" fillOpacity={0.15} /></AreaChart>
              </ResponsiveContainer>
            </div>
          </Panel>
          <Panel title="Per student">
            {!data.students.length ? <Empty text="No records this month" /> : (
              <div className="overflow-x-auto"><table className="w-full text-sm">
                <thead><tr className="text-xs text-muted-foreground"><th className="text-start py-2">Student</th><th>Present</th><th>Absent</th><th>Late</th><th>Excused</th><th>Rate</th></tr></thead>
                <tbody>{data.students.map(s => (
                  <tr key={s.id} className="border-t border-border text-center"><td className="text-start py-2 font-medium">{s.name}</td><td>{s.present}</td><td className={s.absent >= 3 ? 'text-primary font-bold' : ''}>{s.absent}</td><td>{s.late}</td><td>{s.excused}</td>
                    <td><span className={cn('font-semibold', s.rate < 80 ? 'text-primary' : 'text-success')}>{s.rate}%</span></td></tr>
                ))}</tbody>
              </table></div>
            )}
          </Panel>
        </>
      )}
    </div>
  );
}
