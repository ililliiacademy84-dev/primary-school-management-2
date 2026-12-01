import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { TrendingUp } from 'lucide-react';
import { Button } from '@project/components/ui/button';
import { Input } from '@project/components/ui/input';
import { Checkbox } from '@project/components/ui/checkbox';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@project/components/ui/dialog';
import { adjustFees } from '../lib/ops.functions';
import { Field } from './kit';
import { Pick } from './ScopeFilters';

export function AdjustFeesButton({ feeTypes }: { feeTypes: { id: string; name: string; amount: number }[] }) {
  const [open, setOpen] = useState(false);
  const [ids, setIds] = useState<string[]>(feeTypes.map(f => f.id));
  const [direction, setDir] = useState<'increase' | 'decrease'>('increase');
  const [mode, setMode] = useState<'percent' | 'amount'>('percent');
  const [value, setValue] = useState(10);
  const qc = useQueryClient();
  const m = useMutation({
    mutationFn: () => adjustFees({ data: { feeTypeIds: ids, direction, mode, value } }),
    onSuccess: () => { toast.success('Fee amounts updated'); setOpen(false); return qc.invalidateQueries(); },
    onError: e => toast.error(e.message),
  });
  return (
    <>
      <Button size="sm" variant="outline" onClick={() => setOpen(true)}><TrendingUp className="h-3.5 w-3.5 me-1" />Increase / decrease</Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Fee increment / decrement</DialogTitle></DialogHeader>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Direction"><Pick value={direction} onChange={v => setDir((v ?? 'increase') as typeof direction)} placeholder="" options={[{ id: 'increase', name: 'Increase' }, { id: 'decrease', name: 'Decrease' }]} className="w-full" /></Field>
            <Field label="By"><Pick value={mode} onChange={v => setMode((v ?? 'percent') as typeof mode)} placeholder="" options={[{ id: 'percent', name: 'Percentage (%)' }, { id: 'amount', name: 'Fixed amount' }]} className="w-full" /></Field>
            <Field label={mode === 'percent' ? 'Percent' : 'Amount'} className="col-span-2"><Input type="number" min={0} value={value} onChange={e => setValue(Number(e.target.value))} /></Field>
          </div>
          <div className="space-y-2 max-h-48 overflow-y-auto">
            {feeTypes.map(f => (
              <label key={f.id} className="flex items-center gap-2 text-sm">
                <Checkbox checked={ids.includes(f.id)} onCheckedChange={c => setIds(x => (c ? [...x, f.id] : x.filter(i => i !== f.id)))} />{f.name} <span className="text-muted-foreground">({f.amount})</span>
              </label>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">Changes default amounts for future invoices; existing invoices are not changed.</p>
          <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button><Button disabled={m.isPending || !ids.length || value <= 0} onClick={() => m.mutate()}>Apply</Button></div>
        </DialogContent>
      </Dialog>
    </>
  );
}
