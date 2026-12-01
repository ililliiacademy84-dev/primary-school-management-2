import { createFileRoute } from '@tanstack/react-router';
import { queryOptions, useMutation, useQueryClient, useSuspenseQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { toast } from 'sonner';
import { BookOpen, Quote } from 'lucide-react';
import { Button } from '@project/components/ui/button';
import { Textarea } from '@project/components/ui/textarea';
import { Input } from '@project/components/ui/input';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@project/components/ui/dialog';
import { getYearbook, saveYearbookQuote } from '../../lib/learning.functions';
import { Empty, PageHeader } from '../../components/kit';

const yearbookQuery = queryOptions({ queryKey: ['students', 'yearbook'], queryFn: () => getYearbook({ data: {} }) });
type Entry = Awaited<ReturnType<typeof getYearbook>>[number];

export const Route = createFileRoute('/_app/yearbook')({
  head: () => ({ meta: [{ title: 'Yearbook' }] }),
  loader: ({ context }) => context.queryClient.query(yearbookQuery),
  component: Yearbook,
});

function Yearbook() {
  const { data } = useSuspenseQuery(yearbookQuery);
  const [q, setQ] = useState('');
  const [edit, setEdit] = useState<Entry | null>(null);
  const shown = data.filter(s => `${s.name} ${s.className}`.toLowerCase().includes(q.toLowerCase()));
  const classes = [...new Set(shown.map(s => s.className))];
  return (
    <div>
      <PageHeader title="Yearbook" icon={BookOpen} subtitle="Classmates, photos and yearbook quotes" actions={<Input placeholder="Search…" value={q} onChange={e => setQ(e.target.value)} className="w-56" />} />
      {!shown.length && <Empty text="Nobody here yet" icon={BookOpen} />}
      {classes.map(c => (
        <section key={c} className="mb-8">
          <h2 className="font-bold text-lg mb-3">{c || 'Unassigned'}</h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
            {shown.filter(s => s.className === c).map(s => (
              <div key={s.id} className="bg-card border border-border rounded-xl overflow-hidden text-center">
                <div className="aspect-square bg-muted">{s.photo ? <img src={s.photo} alt={s.name} className="h-full w-full object-cover" /> : <div className="h-full grid place-items-center text-4xl font-bold text-muted-foreground">{s.name.slice(0, 1)}</div>}</div>
                <div className="p-3">
                  <div className="font-semibold text-sm">{s.name}</div>
                  {s.quote && <p className="text-xs italic text-muted-foreground mt-1 line-clamp-3">“{s.quote}”</p>}
                  {s.mine && <Button size="sm" variant="outline" className="mt-2 h-7 text-xs" onClick={() => setEdit(s)}><Quote className="h-3 w-3 me-1" />{s.quote ? 'Edit quote' : 'Add quote'}</Button>}
                </div>
              </div>
            ))}
          </div>
        </section>
      ))}
      {edit && <QuoteDialog s={edit} onClose={() => setEdit(null)} />}
    </div>
  );
}

function QuoteDialog({ s, onClose }: { s: Entry; onClose: () => void }) {
  const [quote, setQuote] = useState(s.quote);
  const qc = useQueryClient();
  const m = useMutation({
    mutationFn: () => saveYearbookQuote({ data: { studentId: s.id, quote } }),
    onSuccess: () => { toast.success('Saved'); onClose(); return qc.invalidateQueries({ queryKey: ['students', 'yearbook'] }); },
    onError: e => toast.error(e.message),
  });
  return (
    <Dialog open onOpenChange={o => !o && onClose()}>
      <DialogContent>
        <DialogHeader><DialogTitle>Yearbook quote — {s.name}</DialogTitle></DialogHeader>
        <Textarea rows={3} maxLength={280} value={quote} onChange={e => setQuote(e.target.value)} />
        <div className="text-xs text-muted-foreground text-end">{quote.length}/280</div>
        <div className="flex justify-end gap-2"><Button variant="outline" onClick={onClose}>Cancel</Button><Button disabled={m.isPending} onClick={() => m.mutate()}>Save</Button></div>
      </DialogContent>
    </Dialog>
  );
}
