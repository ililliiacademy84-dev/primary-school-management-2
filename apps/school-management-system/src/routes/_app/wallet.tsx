import { createFileRoute } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { PiggyBank } from 'lucide-react';
import { Card } from '@project/components/ui/card';
import { PageHeader } from '../../components/kit';
import { ResourceManager, resourceQuery } from '../../components/ResourceManager';

export const Route = createFileRoute('/_app/wallet')({
  head: () => ({ meta: [{ title: 'Parent wallet' }] }),
  loader: ({ context }) => context.queryClient.query(resourceQuery('walletTransactions')),
  component: () => (
    <div>
      <PageHeader title="Parent wallet & family credit" icon={PiggyBank} subtitle="Advance payments and credit held for each family" />
      <Balances />
      <ResourceManager resource="walletTransactions" defaults={{ type: 'Credit', method: 'Cash', transactionDate: new Date().toISOString().slice(0, 10) }} />
    </div>
  ),
});

function Balances() {
  const { data } = useQuery(resourceQuery('walletTransactions'));
  const map = new Map<string, number>();
  for (const r of data?.rows ?? []) {
    const k = String(r.family || '—');
    map.set(k, (map.get(k) ?? 0) + (r.type === 'Debit' ? -1 : 1) * (Number(r.amount) || 0));
  }
  const list = [...map].sort((a, b) => b[1] - a[1]);
  if (!list.length) return null;
  return (
    <div className="grid gap-3 grid-cols-2 md:grid-cols-4 mb-6">
      {list.slice(0, 8).map(([f, b]) => (
        <Card key={f} className="p-4"><p className="text-sm text-muted-foreground truncate">{f}</p>
          <p className={`text-xl font-semibold ${b < 0 ? 'text-destructive' : ''}`}>{b.toLocaleString(undefined, { minimumFractionDigits: 2 })}</p></Card>
      ))}
    </div>
  );
}
