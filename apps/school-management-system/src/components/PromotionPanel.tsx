import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ArrowRight } from 'lucide-react';
import { Button } from '@project/components/ui/button';
import { Checkbox } from '@project/components/ui/checkbox';
import { bulkPromote, listStudents } from '../lib/students.functions';
import { lookupsQuery } from '../lib/queries';
import { Empty, Field, Panel } from './kit';
import { Pick } from './ScopeFilters';

export function PromotionPanel() {
  const qc = useQueryClient();
  const { data: lk } = useQuery(lookupsQuery);
  const { data: students = [] } = useQuery({ queryKey: ['students', 'list'], queryFn: () => listStudents() });
  const [from, setFrom] = useState<string>();
  const [to, setTo] = useState<string>();
  const inClass = students.filter(s => s.classId === from && s.status === 'Active');
  const [picked, setPicked] = useState<Set<string>>(new Set());
  useEffect(() => setPicked(new Set(inClass.map(s => s.id))), [from, students.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const m = useMutation({
    mutationFn: () => bulkPromote({ data: { fromClassId: from!, toClassId: to!, studentIds: [...picked] } }),
    onSuccess: async r => {
      toast.success(`${r.moved} students promoted`);
      await qc.invalidateQueries({ queryKey: ['students'] });
      qc.invalidateQueries({ queryKey: ['lookups'] });
    },
    onError: e => toast.error(e.message),
  });
  if (!lk) return null;
  const toClass = lk.classes.find(c => c.id === to);
  return (
    <Panel title="Bulk promotion">
      <div className="flex flex-wrap items-end gap-3 mb-4">
        <Field label="From class"><Pick value={from} onChange={setFrom} placeholder="Choose" className="w-56" options={lk.classes} /></Field>
        <ArrowRight className="h-5 w-5 mb-2 text-muted-foreground rtl:rotate-180" />
        <Field label="To class (next year)"><Pick value={to} onChange={setTo} placeholder="Choose" className="w-56" options={lk.classes.filter(c => c.id !== from).map(c => ({ id: c.id, name: `${c.name} · ${lk.years.find(y => y.id === c.yearId)?.name ?? ''}` }))} /></Field>
        {toClass && <span className="text-xs text-muted-foreground mb-2">{toClass.capacity - toClass.studentCount} free seats</span>}
      </div>
      {from ? (inClass.length ? (
        <>
          <p className="text-sm text-muted-foreground mb-2">Untick students who will repeat the grade.</p>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {inClass.map(s => (
              <label key={s.id} className="flex items-center gap-2 border border-border rounded-lg px-3 py-2 text-sm">
                <Checkbox checked={picked.has(s.id)} onCheckedChange={c => { const n = new Set(picked); if (c) n.add(s.id); else n.delete(s.id); setPicked(n); }} />
                {s.fullName}<span className="ms-auto text-xs text-muted-foreground">{s.studentNumber}</span>
              </label>
            ))}
          </div>
          <div className="flex justify-end mt-4"><Button disabled={!to || !picked.size || m.isPending} onClick={() => m.mutate()}>Promote {picked.size} students</Button></div>
        </>
      ) : <Empty text="No active students in this class" />) : <Empty text="Choose a class to promote" />}
    </Panel>
  );
}
