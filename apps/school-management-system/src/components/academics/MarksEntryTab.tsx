import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Lock, PenLine, Save } from 'lucide-react';
import { Button } from '@project/components/ui/button';
import { Input } from '@project/components/ui/input';
import { Checkbox } from '@project/components/ui/checkbox';
import { Skeleton } from '@project/components/ui/skeleton';
import { getMarkSheet, saveMarks } from '../../lib/academics.functions';
import { gradeFor } from '../../lib/grading';
import { Pick } from '../ScopeFilters';
import { Empty, Panel } from '../kit';
import { examsQuery, subjectsQuery, useClassOptions } from './shared';

type Row = { id: string; name: string; number: string; obtained: number | null; absent: boolean };

export function MarksEntryTab() {
  const classes = useClassOptions();
  const { data: exams = [] } = useQuery(examsQuery);
  const { data: subjects = [] } = useQuery(subjectsQuery);
  const [examId, setExamId] = useState<string>();
  const [classId, setClassId] = useState<string>();
  const [subjectId, setSubjectId] = useState<string>();
  const grade = classes.find(c => c.id === classId)?.gradeId;
  const opts = subjects.filter(s => !s.gradeIds.length || !grade || s.gradeIds.includes(grade));
  const ready = !!(examId && classId && subjectId);
  const { data, isFetching } = useQuery({
    queryKey: ['examMarks', examId, classId, subjectId], enabled: ready,
    queryFn: () => getMarkSheet({ data: { examId: examId!, classId: classId!, subjectId: subjectId! } }),
  });
  const [rows, setRows] = useState<Row[]>([]);
  useEffect(() => { if (data) setRows(data.rows); }, [data]);
  const qc = useQueryClient();
  const save = useMutation({
    mutationFn: () => saveMarks({ data: { examId: examId!, classId: classId!, subjectId: subjectId!, entries: rows.map(r => ({ studentId: r.id, obtained: r.obtained, absent: r.absent })) } }),
    onSuccess: r => { toast.success(`Marks saved for ${r.saved} students`); return qc.invalidateQueries({ queryKey: ['examMarks'] }); },
    onError: e => toast.error(e.message),
  });
  const max = data?.maxMarks ?? 100;
  const invalid = rows.some(r => r.obtained != null && (r.obtained < 0 || r.obtained > max));
  const set = (i: number, p: Partial<Row>) => setRows(rows.map((r, k) => (k === i ? { ...r, ...p } : r)));
  return (
    <Panel title="Marks entry" actions={
      <div className="flex flex-wrap gap-2">
        <Pick value={examId} onChange={setExamId} placeholder="Exam / test" options={exams.filter(e => e.status !== 'Upcoming' || true)} className="w-48" />
        <Pick value={classId} onChange={setClassId} placeholder="Class" options={classes} />
        <Pick value={subjectId} onChange={setSubjectId} placeholder="Subject" options={opts} />
      </div>}>
      {!ready ? <Empty text="Choose an exam, class and subject to enter marks" icon={PenLine} /> : isFetching && !rows.length ? <Skeleton className="h-64" /> : !rows.length ? <Empty text="No active students in this class" /> : (
        <>
          {data?.locked && <div className="mb-3 flex items-center gap-2 text-sm bg-warning/10 text-warning rounded-lg px-3 py-2"><Lock className="h-4 w-4" />Marks are locked or results are published — an administrator must unlock them before changes.</div>}
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="text-start text-xs text-muted-foreground border-b border-border"><th className="text-start py-2">#</th><th className="text-start">Student</th><th className="text-start w-36">Marks / {max}</th><th>Absent</th><th>Grade</th></tr></thead>
              <tbody>
                {rows.map((r, i) => {
                  const bad = r.obtained != null && (r.obtained < 0 || r.obtained > max);
                  return (
                    <tr key={r.id} className="border-b border-border last:border-0">
                      <td className="py-1.5 text-muted-foreground">{i + 1}</td>
                      <td><div className="font-medium">{r.name}</div><div className="text-xs text-muted-foreground">{r.number}</div></td>
                      <td>
                        <Input type="number" min={0} max={max} step="0.5" disabled={r.absent} value={r.obtained ?? ''} aria-invalid={bad}
                          className={bad ? 'border-destructive' : ''} onChange={e => set(i, { obtained: e.target.value === '' ? null : Number(e.target.value) })} />
                      </td>
                      <td className="text-center"><Checkbox checked={r.absent} onCheckedChange={c => set(i, { absent: !!c, obtained: c ? null : r.obtained })} /></td>
                      <td className="text-center font-semibold">{r.absent ? 'ABS' : r.obtained != null ? gradeFor((r.obtained / max) * 100) : '—'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {invalid && <p className="text-xs text-destructive mt-2">Marks must be between 0 and {max}.</p>}
          <div className="flex justify-end mt-4"><Button disabled={save.isPending || invalid} onClick={() => save.mutate()}><Save className="h-4 w-4 me-1" />Save marks</Button></div>
        </>
      )}
    </Panel>
  );
}
