import { createFileRoute } from '@tanstack/react-router';
import { useMutation, useQueryClient, useSuspenseQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { toast } from 'sonner';
import { Minus, Package, Plus, Printer, ShoppingCart } from 'lucide-react';
import { Button } from '@project/components/ui/button';
import { Input } from '@project/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@project/components/ui/tabs';
import { recordSale } from '../../lib/ops.functions';
import { esc, money } from '../../lib/format';
import { PageHeader, Panel, StatTile } from '../../components/kit';
import { Pick } from '../../components/ScopeFilters';
import { ResourceManager, resourceQuery } from '../../components/ResourceManager';

export const Route = createFileRoute('/_app/inventory')({
  head: () => ({ meta: [{ title: 'Stock & inventory' }] }),
  loader: ({ context }) => Promise.all([context.queryClient.query(resourceQuery('products')), context.queryClient.query(resourceQuery('sales'))]),
  component: Inventory,
});

function Inventory() {
  const { data: p } = useSuspenseQuery(resourceQuery('products'));
  const { data: s } = useSuspenseQuery(resourceQuery('sales'));
  const low = p.rows.filter(r => Number(r.stockQuantity ?? 0) <= Number(r.reorderLevel ?? 0)).length;
  const value = p.rows.reduce((t, r) => t + Number(r.stockQuantity ?? 0) * Number(r.cost ?? 0), 0);
  const month = new Date().toISOString().slice(0, 7);
  const sold = s.rows.filter(r => String(r.saleDate).startsWith(month)).reduce((t, r) => t + Number(r.total ?? 0), 0);
  return (
    <div>
      <PageHeader title="Stock & inventory" icon={Package} subtitle="School shop, uniforms, books and supplies" />
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <StatTile value={String(p.rows.length)} label="Products" icon={Package} tone="blue" />
        <StatTile value={String(low)} label="Low stock" icon={Package} tone="red" />
        <StatTile value={money(value)} label="Stock value (cost)" icon={Package} tone="green" />
        <StatTile value={money(sold)} label="Sales this month" icon={ShoppingCart} tone="amber" />
      </div>
      <Tabs defaultValue={p.canEdit ? 'pos' : 'products'}>
        <TabsList>{p.canEdit && <TabsTrigger value="pos">Point of sale</TabsTrigger>}<TabsTrigger value="products">Products & stock</TabsTrigger><TabsTrigger value="sales">Sales report</TabsTrigger></TabsList>
        {p.canEdit && <TabsContent value="pos"><Pos /></TabsContent>}
        <TabsContent value="products"><ResourceManager resource="products" defaults={{ stockQuantity: 0, reorderLevel: 5 }} /></TabsContent>
        <TabsContent value="sales"><ResourceManager resource="sales" /></TabsContent>
      </Tabs>
    </div>
  );
}

function Pos() {
  const { data } = useSuspenseQuery(resourceQuery('products'));
  const qc = useQueryClient();
  const [cart, setCart] = useState<Record<string, number>>({});
  const [q, setQ] = useState('');
  const [pay, setPay] = useState<'Cash' | 'Mobile Money' | 'Bank' | 'Card'>('Cash');
  const [customer, setCustomer] = useState('');
  const byId = new Map(data.rows.map(r => [r.id, r]));
  const lines = Object.entries(cart).filter(([, n]) => n > 0);
  const total = lines.reduce((t, [id, n]) => t + Number(byId.get(id)?.price ?? 0) * n, 0);
  const add = (id: string, d: number) => setCart(c => ({ ...c, [id]: Math.max(0, Math.min(Number(byId.get(id)?.stockQuantity ?? 0), (c[id] ?? 0) + d)) }));
  const sale = useMutation({
    mutationFn: () => recordSale({ data: { items: lines.map(([productId, qty]) => ({ productId, qty })), paymentMethod: pay, customer } }),
    onSuccess: r => { toast.success(`Sale ${r.receiptNo} recorded`); printReceipt(r, customer, pay); setCart({}); setCustomer(''); return qc.invalidateQueries({ queryKey: ['ops'] }); },
    onError: e => toast.error(e.message),
  });
  const shown = data.rows.filter(r => `${r.name} ${r.category} ${r.sku}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <div className="grid lg:grid-cols-[1fr_360px] gap-4">
      <Panel title="Products" actions={<Input placeholder="Search…" value={q} onChange={e => setQ(e.target.value)} className="w-48 h-8" />}>
        <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-3">
          {shown.map(r => {
            const stock = Number(r.stockQuantity ?? 0);
            return (
              <button key={r.id} disabled={stock <= 0} onClick={() => add(r.id, 1)} className="text-start rounded-lg border border-border p-3 hover:border-primary disabled:opacity-40 transition-colors">
                <div className="font-medium">{String(r.name)}</div>
                <div className="text-xs text-muted-foreground">{String(r.category || '—')} · {stock} in stock</div>
                <div className="mt-1 font-semibold text-primary">{money(Number(r.price ?? 0))}</div>
              </button>
            );
          })}
        </div>
      </Panel>
      <Panel title="Cart">
        {!lines.length && <p className="text-sm text-muted-foreground py-6 text-center">Tap a product to add it</p>}
        <div className="space-y-2">
          {lines.map(([id, n]) => (
            <div key={id} className="flex items-center gap-2 text-sm">
              <div className="flex-1 min-w-0 truncate">{String(byId.get(id)?.name)}</div>
              <Button size="icon" variant="outline" className="h-7 w-7" onClick={() => add(id, -1)}><Minus className="h-3 w-3" /></Button>
              <span className="w-6 text-center">{n}</span>
              <Button size="icon" variant="outline" className="h-7 w-7" onClick={() => add(id, 1)}><Plus className="h-3 w-3" /></Button>
              <span className="w-24 text-end">{money(Number(byId.get(id)?.price ?? 0) * n)}</span>
            </div>
          ))}
        </div>
        <div className="border-t border-border mt-4 pt-4 space-y-3">
          <div className="flex justify-between font-bold text-lg"><span>Total</span><span>{money(total)}</span></div>
          <Input placeholder="Customer (optional)" value={customer} onChange={e => setCustomer(e.target.value)} />
          <Pick value={pay} onChange={v => setPay((v ?? 'Cash') as typeof pay)} placeholder="Payment" options={['Cash', 'Mobile Money', 'Bank', 'Card'].map(x => ({ id: x, name: x }))} className="w-full" />
          <Button className="w-full" disabled={!lines.length || sale.isPending} onClick={() => sale.mutate()}><Printer className="h-4 w-4 me-2" />Complete sale & print</Button>
        </div>
      </Panel>
    </div>
  );
}

function printReceipt(r: { receiptNo: string; total: number; lines: string[] }, customer: string, pay: string) {
  const w = window.open('', '_blank', 'width=380,height=600');
  if (!w) return;
  w.document.write(`<html><body style="font-family:monospace;padding:16px"><h3>Receipt ${esc(r.receiptNo)}</h3><div>${new Date().toLocaleString()}</div>
    ${customer ? `<div>Customer: ${esc(customer)}</div>` : ''}<hr/>${r.lines.map(l => `<div>${esc(l)}</div>`).join('')}<hr/>
    <b>Total: ${r.total.toFixed(2)} ETB</b><div>Paid by ${esc(pay)}</div><script>print()</script></body></html>`);
  w.document.close();
}
