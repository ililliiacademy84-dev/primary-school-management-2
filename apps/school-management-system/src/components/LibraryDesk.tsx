import { policyQuery } from '../lib/queries';
import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useMutation, useQueryClient, useSuspenseQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Button } from '@project/components/ui/button';
import { Input } from '@project/components/ui/input';
import { issueBook, returnBook } from '../lib/ops.functions';
import { fmtDate } from '../lib/format';
import { resourceQuery } from './ResourceManager';
import { Field, Panel } from './kit';
import { Pick } from './ScopeFilters';

export function LibraryDesk() {
  const { data: books } = useSuspenseQuery(resourceQuery('libraryBooks'));
  const qc = useQueryClient();
  const [bookId, setBookId] = useState<string>();
  const [scan, setScan] = useState('');
  const [borrower, setBorrower] = useState('');
  const [type, setType] = useState<'Student' | 'Staff'>('Student');
  const { data: policy } = useQuery(policyQuery);
  const [days, setDays] = useState(14);
  useEffect(() => { if (policy) setDays(policy.libraryLoanDays); }, [policy]);
  const issue = useMutation({
    mutationFn: () => issueBook({ data: { bookId: bookId!, borrower, borrowerType: type, days } }),
    onSuccess: r => { toast.success(`Issued — due ${fmtDate(r.dueDate)}`); setBorrower(''); setBookId(undefined); return qc.invalidateQueries({ queryKey: ['ops'] }); },
    onError: e => toast.error(e.message),
  });
  const onScan = (v: string) => {
    setScan(v);
    const hit = books.rows.find(b => b.barcode && String(b.barcode) === v.trim());
    if (hit) { setBookId(hit.id); toast.success(`Found: ${hit.title}`); setScan(''); }
  };
  const opts = books.rows.filter(b => Number(b.availableCopies ?? 0) > 0).map(b => ({ id: b.id, name: `${b.title} (${b.availableCopies} left)` }));
  if (!books.canEdit) return <p className="text-sm text-muted-foreground py-6">Only the librarian can issue books.</p>;
  return (
    <Panel title="Issue a book">
      <div className="grid sm:grid-cols-2 gap-4">
        <Field label="Scan barcode (USB scanner or type)"><Input value={scan} onChange={e => onScan(e.target.value)} placeholder="Scan book barcode" /></Field>
        <Field label="Book *"><Pick value={bookId} onChange={setBookId} placeholder="Choose book" options={opts} className="w-full" /></Field>
        <Field label="Borrower name or ID *"><Input value={borrower} onChange={e => setBorrower(e.target.value)} /></Field>
        <Field label="Borrower type"><Pick value={type} onChange={v => setType((v ?? 'Student') as 'Student' | 'Staff')} placeholder="Type" options={[{ id: 'Student', name: 'Student' }, { id: 'Staff', name: 'Staff' }]} className="w-full" /></Field>
        <Field label="Loan days"><Input type="number" min={1} max={90} value={days} onChange={e => setDays(Number(e.target.value) || 14)} /></Field>
      </div>
      <Button className="mt-4" disabled={!bookId || borrower.trim().length < 2 || issue.isPending} onClick={() => issue.mutate()}>Issue book</Button>
      <p className="text-xs text-muted-foreground mt-3">Returns are on the “Issued books” tab. Late returns are fined 5 ETB per day.</p>
    </Panel>
  );
}

export function ReturnButton({ id }: { id: string }) {
  const qc = useQueryClient();
  const m = useMutation({
    mutationFn: (lost: boolean) => returnBook({ data: { issueId: id, lost } }),
    onSuccess: r => { toast.success(r.fine ? `Returned ${r.late} days late — fine ${r.fine}` : 'Returned on time'); return qc.invalidateQueries({ queryKey: ['ops'] }); },
    onError: e => toast.error(e.message),
  });
  return (
    <div className="flex gap-1">
      <Button size="sm" variant="outline" disabled={m.isPending} onClick={() => m.mutate(false)}>Return</Button>
      <Button size="sm" variant="ghost" className="text-destructive" disabled={m.isPending} onClick={() => m.mutate(true)}>Lost</Button>
    </div>
  );
}
