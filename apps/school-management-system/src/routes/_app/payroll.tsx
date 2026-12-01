import { createFileRoute } from '@tanstack/react-router';
import { useMutation, useQueryClient, useSuspenseQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { toast } from 'sonner';
import { Banknote, CheckCircle2, HandCoins, Wand2 } from 'lucide-react';
import { Button } from '@project/components/ui/button';
import { Input } from '@project/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@project/components/ui/tabs';
import { generateSalaries, paySalary } from '../../lib/ops.functions';
import { money } from '../../lib/format';
import type { Row } from '../../lib/resources';
import { PageHeader, StatTile } from '../../components/kit';
import { ResourceManager, resourceQuery, staffOptsQuery } from '../../components/ResourceManager';

export const Route = createFileRoute('/_app/payroll')({
  head: () => ({ meta: [{ title: 'Salary & loans' }] }),
  loader: ({ context }) => Promise.all([context.queryClient.query(resourceQuery('salaryPayments')), context.queryClient.query(resourceQuery('staffLoans')), context.queryClient.query(staffOptsQuery)]),
  component: Payroll,
});

function Payroll() {
  const { data: sal } = useSuspenseQuery(resourceQuery('salaryPayments'));
  const { data: loans } = useSuspenseQuery(resourceQuery('staffLoans'));
  const [month, setMonth] = useState(new Date().toISOString().slice(0, 7));
  const qc = useQueryClient();
  const gen = useMutation({
    mutationFn: () => generateSalaries({ data: { month } }),
    onSuccess: r => { toast.success(`${r.created} salary slips created`); return qc.invalidateQueries({ queryKey: ['ops'] }); },
    onError: e => toast.error(e.message),
  });
  const ofMonth = sal.rows.filter(r => r.month === month);
  const sum = (rows: Row[], k: string) => rows.reduce((t, r) => t + Number(r[k] ?? 0), 0);
  return (
    <div>
      <PageHeader title="Salary & loans" icon={Banknote} subtitle="Generate monthly salaries, pay staff and track loans" />
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <StatTile value={money(sum(ofMonth, 'netPay'))} label={`Payroll ${month}`} icon={Banknote} tone="blue" />
        <StatTile value={money(sum(ofMonth.filter(r => r.status === 'Paid'), 'netPay'))} label="Paid" icon={CheckCircle2} tone="green" />
        <StatTile value={String(ofMonth.filter(r => r.status !== 'Paid').length)} label="Pending slips" icon={Banknote} tone="amber" />
        <StatTile value={money(sum(loans.rows.filter(l => l.status !== 'Settled'), 'balance'))} label="Outstanding loans" icon={HandCoins} tone="red" />
      </div>
      <Tabs defaultValue="salaries">
        <TabsList><TabsTrigger value="salaries">Salaries</TabsTrigger><TabsTrigger value="loans">Loans</TabsTrigger></TabsList>
        <TabsContent value="salaries">
          <ResourceManager resource="salaryPayments" filter={r => !month || r.month === month} defaults={{ month, status: 'Pending' }}
            toolbar={<>
              <Input type="month" value={month} onChange={e => setMonth(e.target.value)} className="w-40" />
              {sal.canEdit && <Button variant="outline" disabled={gen.isPending || !month} onClick={() => gen.mutate()}><Wand2 className="h-4 w-4 me-1" />Generate {month}</Button>}
            </>}
            rowActions={r => sal.canEdit && r.status !== 'Paid' ? <PayButton id={r.id} /> : null} />
        </TabsContent>
        <TabsContent value="loans"><ResourceManager resource="staffLoans" defaults={{ status: 'Active', issueDate: new Date().toISOString().slice(0, 10) }} /></TabsContent>
      </Tabs>
    </div>
  );
}

function PayButton({ id }: { id: string }) {
  const qc = useQueryClient();
  const m = useMutation({
    mutationFn: () => paySalary({ data: { id } }),
    onSuccess: () => { toast.success('Marked paid'); return qc.invalidateQueries({ queryKey: ['ops'] }); },
    onError: e => toast.error(e.message),
  });
  return <Button size="sm" disabled={m.isPending} onClick={() => m.mutate()}>Pay</Button>;
}
