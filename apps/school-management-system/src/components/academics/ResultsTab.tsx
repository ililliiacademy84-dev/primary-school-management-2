import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Award, FileDown, FileSpreadsheet, IdCard, Medal, Printer, Save } from 'lucide-react';
import { Button } from '@project/components/ui/button';
import { Input } from '@project/components/ui/input';
import { Checkbox } from '@project/components/ui/checkbox';
import { Skeleton } from '@project/components/ui/skeleton';
import { Popover, PopoverContent, PopoverTrigger } from '@project/components/ui/popover';
import { cn } from '@project/components/lib/utils';
import { getResults, saveRemarks } from '../../lib/academics.functions';
import { canWrite } from '../../lib/roles';
import { buildExcel, download, exportPdf, type Sheet } from '../../lib/exporters';
import { Pick } from '../ScopeFilters';
import { Empty, Panel } from '../kit';
import { examsQuery, subjectName, subjectsQuery, useClassOptions, useRole } from './shared';
import { printAdmitCards, printMarkSheets } from './print';

export function ResultsTab() {
  const { role, family, session } = useRole();
  const classes = useClassOptions();
  const { data: exams = [] } = useQuery(examsQuery);
  const { data: subjects } = useQuery(subjectsQuery);
  const [examIds, setExamIds] = useState<string[]>([]);
  const [classId, setClassId] = useState<string>();
  const cid = classId ?? (family ? classes[0]?.id : undefined);
  const ready = !!(examIds.length && cid);
  const { data, isFetching } = useQuery({ queryKey: ['examMarks', 'results', examIds, cid], enabled: ready, queryFn: () => getResults({ data: { examIds, classId: cid! } }) });
  const [remarks, setRemarks] = useState<Record<string, string>>({});
  useEffect(() => { if (data) setRemarks(Object.fromEntries(data.rows.map(r => [r.studentId, r.remark]))); }, [data]);
  const can = !family && canWrite(role, 'academics');
  const qc = useQueryClient();
  const save = useMutation({
    mutationFn: () => saveRemarks({ data: { examIds, classId: cid!, remarks: Object.entries(remarks).map(([studentId, remark]) => ({ studentId, remark })) } }),
    onSuccess: () => { toast.success('Remarks saved'); return qc.invalidateQueries({ queryKey: ['examMarks'] }); },
    onError: e => toast.error(e.message),
  });
  const examLabel = examIds.map(id => exams.find(e => e.id === id)?.name).filter(Boolean).join(' + ') || 'Choose exams';
  const cname = classes.find(c => c.id === cid)?.name ?? '';
  const sheet: Sheet | null = useMemo(() => data ? {
    name: 'Tabulation',
    columns: [{ key: 'pos', label: 'Pos' }, { key: 'name', label: 'Student' }, ...data.subjectIds.map(s => ({ key: s, label: subjectName(subjects, s) })), { key: 'total', label: 'Total' }, { key: 'pct', label: '%' }, { key: 'grade', label: 'Grade' }],
    rows: data.rows.map(r => ({ pos: r.position || '', name: r.name, ...Object.fromEntries(data.subjectIds.map(s => [s, r.subjects[s] ? (r.subjects[s].absent ? 'ABS' : `${r.subjects[s].obtained}`) : ''])), total: `${r.total}/${r.max}`, pct: r.pct, grade: r.grade })),
  } : null, [data, subjects]);
  const ctx = { school: session.school, examLabel, className: cname, subjects: subjects ?? [] };
  return (
    <Panel title={family ? 'Results & mark sheets' : 'Results, tabulation & positions'} actions={
      <div className="flex flex-wrap gap-2">
        <Popover>
          <PopoverTrigger asChild><Button variant="outline" size="sm" className="max-w-64 truncate">{examLabel}</Button></PopoverTrigger>
          <PopoverContent className="w-72 max-h-80 overflow-y-auto">
            <p className="text-xs text-muted-foreground mb-2">Pick one exam, or several for a combined / final result.</p>
            {exams.map(e => (
              <label key={e.id} className="flex items-center gap-2 py-1 text-sm">
                <Checkbox checked={examIds.includes(e.id)} onCheckedChange={c => setExamIds(c ? [...examIds, e.id] : examIds.filter(i => i !== e.id))} />
                <span className="flex-1">{e.name}</span><span className="text-xs text-muted-foreground">{e.type}</span>
              </label>
            ))}
            {!exams.length && <p className="text-sm text-muted-foreground">No exams available</p>}
          </PopoverContent>
        </Popover>
        <Pick value={cid} onChange={setClassId} placeholder="Class" options={classes} />
      </div>}>
      {!ready ? <Empty text="Choose exam(s) and a class" icon={Award} /> : isFetching && !data ? <Skeleton className="h-64" /> : !data?.rows.length ? <Empty text="No results yet" /> : (
        <>
          <div className="flex flex-wrap gap-2 mb-3">
            <Button size="sm" variant="outline" onClick={() => printMarkSheets(ctx, data)}><Printer className="h-4 w-4 me-1" />Print mark sheets</Button>
            {!family && examIds.length === 1 && <Button size="sm" variant="outline" onClick={() => printAdmitCards(ctx, data.rows)}><IdCard className="h-4 w-4 me-1" />Admit cards</Button>}
            {!family && sheet && <Button size="sm" variant="outline" onClick={async () => download(await buildExcel([sheet]), `tabulation-${cname}.xlsx`)}><FileSpreadsheet className="h-4 w-4 me-1" />Excel</Button>}
            {!family && sheet && <Button size="sm" variant="outline" onClick={() => exportPdf(`Tabulation ${cname}`, `${session.school.name} · ${examLabel}`, sheet)}><FileDown className="h-4 w-4 me-1" />PDF</Button>}
            {can && <Button size="sm" className="ms-auto" disabled={save.isPending} onClick={() => save.mutate()}><Save className="h-4 w-4 me-1" />Save remarks</Button>}
          </div>
          {!family && <PositionHolders rows={data.rows} />}
          <div className="overflow-x-auto border border-border rounded-lg">
            <table className="w-full text-sm">
              <thead className="bg-secondary text-secondary-foreground text-xs">
                <tr><th className="p-2 text-start">Pos</th><th className="p-2 text-start">Student</th>{data.subjectIds.map(s => <th key={s} className="p-2">{subjectName(subjects, s)}</th>)}<th className="p-2">Total</th><th className="p-2">%</th><th className="p-2">Grade</th><th className="p-2 text-start min-w-56">Teacher remark</th></tr>
              </thead>
              <tbody>
                {data.rows.map(r => (
                  <tr key={r.studentId} className={cn('border-t border-border', r.position > 0 && r.position <= 3 && 'bg-warning/5')}>
                    <td className="p-2 font-bold">{r.position || '—'}</td>
                    <td className="p-2"><div className="font-medium">{r.name}</div><div className="text-xs text-muted-foreground">{r.number}</div></td>
                    {data.subjectIds.map(s => { const m = r.subjects[s]; return <td key={s} className="p-2 text-center tabular-nums">{m ? (m.absent ? 'ABS' : <>{m.obtained}<span className="text-[10px] text-muted-foreground ms-1">{m.grade}</span></>) : '—'}</td>; })}
                    <td className="p-2 text-center tabular-nums">{r.total}/{r.max}</td>
                    <td className="p-2 text-center tabular-nums font-semibold">{r.pct}</td>
                    <td className="p-2 text-center font-bold text-primary">{r.grade}</td>
                    <td className="p-2">{can ? <Input value={remarks[r.studentId] ?? ''} onChange={e => setRemarks({ ...remarks, [r.studentId]: e.target.value })} placeholder="Remark…" /> : <span className="text-muted-foreground">{r.remark || '—'}</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {family && <p className="text-xs text-muted-foreground mt-2">Position is out of {data.classSize} students in the class.</p>}
        </>
      )}
    </Panel>
  );
}

function PositionHolders({ rows }: { rows: { studentId: string; name: string; position: number; pct: number }[] }) {
  const top = rows.filter(r => r.position > 0 && r.position <= 3);
  if (!top.length) return null;
  const tone = ['bg-warning text-white', 'bg-zinc-400 text-white', 'bg-amber-700 text-white'];
  return (
    <div className="grid sm:grid-cols-3 gap-3 mb-4">
      {top.map(r => (
        <div key={r.studentId} className="flex items-center gap-3 border border-border rounded-xl p-3 bg-card">
          <div className={cn('h-10 w-10 rounded-full grid place-items-center', tone[r.position - 1])}><Medal className="h-5 w-5" /></div>
          <div><div className="text-xs text-muted-foreground">Position {r.position}</div><div className="font-semibold">{r.name}</div><div className="text-sm tabular-nums">{r.pct}%</div></div>
        </div>
      ))}
    </div>
  );
}
