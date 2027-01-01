import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient, useSuspenseQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Printer, Save, Shuffle } from 'lucide-react';
import { Button } from '@project/components/ui/button';
import { Input } from '@project/components/ui/input';
import { Checkbox } from '@project/components/ui/checkbox';
import { Textarea } from '@project/components/ui/textarea';
import { saveResource } from '../lib/ops.functions';
import { listStudents } from '../lib/students.functions';
import { lookupsQuery } from '../lib/queries';
import { esc, todayISO } from '../lib/format';
import { openPrint } from '../lib/exporters';
import type { Row } from '../lib/resources';
import { resourceQuery } from './ResourceManager';
import { Field, Panel } from './kit';

const s = (v: unknown) => (v == null ? '' : String(v));

export function PaperBuilder() {
  const qc = useQueryClient();
  const { data } = useSuspenseQuery(resourceQuery('questionBank'));
  const [filter, setFilter] = useState('');
  const [picked, setPicked] = useState<string[]>([]);
  const [meta, setMeta] = useState({ paperTitle: '', examName: '', durationMinutes: 60, instructions: 'Answer all questions. Write clearly.' });
  const shown = data.rows.filter(r => `${s(r.subject)} ${s(r.gradeLevel)} ${s(r.chapter)} ${s(r.question)}`.toLowerCase().includes(filter.toLowerCase()));
  const chosen = picked.map(id => data.rows.find(r => r.id === id)).filter((r): r is Row => !!r);
  const total = chosen.reduce((t, r) => t + Number(r.marks ?? 0), 0);
  const save = useMutation({
    mutationFn: () => saveResource({ data: { resource: 'questionPapers', values: {
      ...meta, subject: s(chosen[0]?.subject), gradeLevel: s(chosen[0]?.gradeLevel), totalMarks: total, status: 'Draft',
    } } }),
    onSuccess: () => { toast.success('Paper saved'); return qc.invalidateQueries({ queryKey: ['ops', 'questionPapers'] }); },
    onError: e => toast.error(e.message),
  });
  const print = (key: boolean) => {
    const qs = chosen.map((r, i) => `<div class="q"><b>${i + 1}.</b> ${esc(s(r.question))} <span class="m">[${Number(r.marks ?? 0)}]</span>
      ${r.options ? `<ol type="a">${s(r.options).split('\n').filter(Boolean).map(o => `<li>${esc(o)}</li>`).join('')}</ol>` : ''}
      ${key && r.answer ? `<div class="k">Answer: ${esc(s(r.answer))}</div>` : ''}</div>`).join('');
    try {
      openPrint(meta.paperTitle || 'Question paper', `<div style="padding:32px"><h1 style="text-align:center;margin:0">${esc(meta.paperTitle || 'Question paper')}</h1>
        <p style="text-align:center">${esc(meta.examName)} · ${esc(s(chosen[0]?.subject))} · Time: ${meta.durationMinutes} min · Total: ${total} marks</p>
        <p>Name: ______________________ Class: ________ Roll no: ________</p><p><i>${esc(meta.instructions)}</i></p><hr/>${qs}</div>`,
        '.q{margin:14px 0;font-size:14px;page-break-inside:avoid}.m{float:right;color:#555}.k{color:#0a7a3b;margin-top:4px}');
    } catch (e) { toast.error((e as Error).message); }
  };
  return (
    <div className="grid lg:grid-cols-[1fr_360px] gap-4">
      <Panel title="Pick questions">
        <Input placeholder="Filter by subject, grade, chapter…" value={filter} onChange={e => setFilter(e.target.value)} className="mb-3" />
        <div className="space-y-2 max-h-[520px] overflow-y-auto">
          {shown.length === 0 && <p className="text-sm text-muted-foreground">No questions yet — add them in the Question bank tab.</p>}
          {shown.map(r => (
            <label key={r.id} className="flex gap-3 items-start rounded-lg border p-3 cursor-pointer hover:bg-muted/50">
              <Checkbox checked={picked.includes(r.id)} onCheckedChange={c => setPicked(p => c ? [...p, r.id] : p.filter(x => x !== r.id))} />
              <div className="min-w-0 flex-1">
                <p className="text-sm">{s(r.question)}</p>
                <p className="text-xs text-muted-foreground">{[r.subject, r.gradeLevel, r.chapter, r.questionType, r.difficulty].filter(Boolean).join(' · ')}</p>
              </div>
              <span className="text-sm font-semibold shrink-0">{Number(r.marks ?? 0)}</span>
            </label>
          ))}
        </div>
      </Panel>
      <Panel title={`Paper · ${chosen.length} questions · ${total} marks`}>
        <div className="space-y-3">
          <Field label="Paper title"><Input value={meta.paperTitle} onChange={e => setMeta({ ...meta, paperTitle: e.target.value })} /></Field>
          <Field label="Exam"><Input value={meta.examName} onChange={e => setMeta({ ...meta, examName: e.target.value })} /></Field>
          <Field label="Duration (minutes)"><Input type="number" value={meta.durationMinutes} onChange={e => setMeta({ ...meta, durationMinutes: Number(e.target.value) })} /></Field>
          <Field label="Instructions"><Textarea value={meta.instructions} onChange={e => setMeta({ ...meta, instructions: e.target.value })} /></Field>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" disabled={!chosen.length || !meta.paperTitle || save.isPending} onClick={() => save.mutate()}><Save className="h-4 w-4 me-1" />Save</Button>
            <Button size="sm" variant="outline" disabled={!chosen.length} onClick={() => print(false)}><Printer className="h-4 w-4 me-1" />Print paper</Button>
            <Button size="sm" variant="outline" disabled={!chosen.length} onClick={() => print(true)}>Answer key</Button>
          </div>
        </div>
      </Panel>
    </div>
  );
}

export function SeatingGenerator() {
  const qc = useQueryClient();
  const { data: lk } = useQuery(lookupsQuery);
  const { data: students = [] } = useQuery({ queryKey: ['students', 'list'], queryFn: () => listStudents() });
  const [v, setV] = useState({ planName: '', examName: '', hall: '', invigilator: '', rows: 5, columns: 6, examDate: todayISO() });
  const [classIds, setClassIds] = useState<string[]>([]);
  const grid = useMemo(() => {
    // Interleave classes so neighbours come from different classes.
    const queues = classIds.map(id => students.filter(st => st.classId === id && st.status === 'Active'));
    const order: string[] = [];
    for (let i = 0; queues.some(q => q.length > i); i++) queues.forEach(q => { if (q[i]) order.push(`${q[i].fullName} (${lk?.classes.find(c => c.id === q[i].classId)?.name ?? ''})`); });
    return order.slice(0, v.rows * v.columns);
  }, [classIds, students, v.rows, v.columns, lk]);
  const pool = classIds.reduce((n, id) => n + students.filter(st => st.classId === id && st.status === 'Active').length, 0);
  const layout = grid.map((n, i) => `R${Math.floor(i / v.columns) + 1}-S${(i % v.columns) + 1}: ${n}`).join('\n');
  const save = useMutation({
    mutationFn: () => saveResource({ data: { resource: 'seatingPlans', values: { ...v, classes: classIds.map(id => lk?.classes.find(c => c.id === id)?.name).join(', '), layout } } }),
    onSuccess: () => { toast.success('Seating plan saved'); return qc.invalidateQueries({ queryKey: ['ops', 'seatingPlans'] }); },
    onError: e => toast.error(e.message),
  });
  const print = () => {
    const cells = Array.from({ length: v.rows }, (_, r) => `<tr>${Array.from({ length: v.columns }, (_, c) => `<td><small>R${r + 1}-S${c + 1}</small><br/>${esc(grid[r * v.columns + c] ?? '')}</td>`).join('')}</tr>`).join('');
    try { openPrint(v.planName || 'Seating plan', `<div style="padding:24px"><h2>${esc(v.planName)} — ${esc(v.hall)}</h2><p>${esc(v.examName)} · ${esc(v.examDate)} · Invigilator: ${esc(v.invigilator)}</p><table style="width:100%;border-collapse:collapse">${cells}</table></div>`, 'td{border:1px solid #999;padding:8px;font-size:12px;height:56px;vertical-align:top}'); }
    catch (e) { toast.error((e as Error).message); }
  };
  return (
    <Panel title="Generate a seating plan">
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 mb-3">
        <Field label="Plan name"><Input value={v.planName} onChange={e => setV({ ...v, planName: e.target.value })} /></Field>
        <Field label="Exam"><Input value={v.examName} onChange={e => setV({ ...v, examName: e.target.value })} /></Field>
        <Field label="Hall / room"><Input value={v.hall} onChange={e => setV({ ...v, hall: e.target.value })} /></Field>
        <Field label="Invigilator"><Input value={v.invigilator} onChange={e => setV({ ...v, invigilator: e.target.value })} /></Field>
        <Field label="Rows"><Input type="number" min={1} max={30} value={v.rows} onChange={e => setV({ ...v, rows: Math.max(1, Number(e.target.value)) })} /></Field>
        <Field label="Seats per row"><Input type="number" min={1} max={20} value={v.columns} onChange={e => setV({ ...v, columns: Math.max(1, Number(e.target.value)) })} /></Field>
      </div>
      <p className="text-sm font-medium mb-2">Classes sitting in this hall</p>
      <div className="flex flex-wrap gap-2 mb-3">
        {lk?.classes.map(c => (
          <label key={c.id} className="flex items-center gap-2 rounded-md border px-2 py-1 text-sm cursor-pointer">
            <Checkbox checked={classIds.includes(c.id)} onCheckedChange={x => setClassIds(p => x ? [...p, c.id] : p.filter(i => i !== c.id))} />{c.name}
          </label>
        ))}
      </div>
      {pool > v.rows * v.columns && <p className="text-sm text-destructive mb-2">{pool} students but only {v.rows * v.columns} seats — add rows or use another hall.</p>}
      <div className="overflow-x-auto mb-3">
        <div className="grid gap-1 min-w-max" style={{ gridTemplateColumns: `repeat(${v.columns}, minmax(110px, 1fr))` }}>
          {Array.from({ length: v.rows * v.columns }, (_, i) => (
            <div key={i} className="rounded border bg-muted/30 p-1.5 text-xs min-h-12"><span className="text-muted-foreground">R{Math.floor(i / v.columns) + 1}-S{(i % v.columns) + 1}</span><br />{grid[i] ?? ''}</div>
          ))}
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" disabled={!grid.length || !v.planName || save.isPending} onClick={() => save.mutate()}><Save className="h-4 w-4 me-1" />Save plan</Button>
        <Button size="sm" variant="outline" disabled={!grid.length} onClick={print}><Printer className="h-4 w-4 me-1" />Print</Button>
        <span className="text-xs text-muted-foreground flex items-center gap-1"><Shuffle className="h-3.5 w-3.5" />Classes are alternated so neighbours are from different classes.</span>
      </div>
    </Panel>
  );
}
