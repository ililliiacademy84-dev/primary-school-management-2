import { createFileRoute } from '@tanstack/react-router';
import { queryOptions, useQuery, useQueryClient, useSuspenseQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { CalendarCheck, Home, Megaphone, Printer, Wallet } from 'lucide-react';
import { Button } from '@project/components/ui/button';
import { cn } from '@project/components/lib/utils';
import { getPortal } from '../../lib/admin.functions';
import { notificationsQuery, sessionQuery } from '../../lib/queries';
import { useI18n } from '../../lib/i18n';
import { fmtDate, fmtDateTime, money } from '../../lib/format';
import { printVoucher } from '../../lib/billing';
import { ChildBuses, FamilyActions } from '../../components/FamilyExtras';
import { Empty, PageHeader, Panel, StatusBadge } from '../../components/kit';

const portalQuery = queryOptions({ queryKey: ['students', 'portal'], queryFn: () => getPortal() });

export const Route = createFileRoute('/_app/portal')({
  head: () => ({ meta: [{ title: 'Family Portal' }] }),
  loader: ({ context }) => context.queryClient.query(portalQuery),
  component: Portal,
});

const DOT: Record<string, string> = { Present: 'bg-success', Late: 'bg-warning', Absent: 'bg-primary', Excused: 'bg-info' };

function Portal() {
  const { t } = useI18n();
  const qc = useQueryClient();
  const { data } = useSuspenseQuery(portalQuery);
  const { data: session } = useSuspenseQuery(sessionQuery);
  const { data: notes } = useQuery(notificationsQuery);
  const [sel, setSel] = useState(0);
  const child = data.children[sel];
  const cur = session.school.currency;
  if (!child) return <Empty text="No student is linked to your account yet. Please contact the school office." icon={Home} />;
  const due = child.invoices.filter(i => i.status === 'Unpaid' || i.status === 'Partial').reduce((s, i) => s + i.balance, 0);
  return (
    <div>
      <PageHeader title={t('portal')} icon={Home} subtitle={session.actor.role === 'Parent' ? 'Your children at a glance' : 'Your school information'} />
      {data.children.length > 1 && (
        <div className="flex flex-wrap gap-2 mb-5">
          {data.children.map((c, i) => <button key={c.id} onClick={() => setSel(i)} className={cn('px-4 py-2 rounded-lg text-sm font-medium border', i === sel ? 'bg-primary text-primary-foreground border-primary' : 'border-border bg-card')}>{c.name.split(' ')[0]} · {c.className}</button>)}
        </div>
      )}
      <div className="bg-sidebar text-sidebar-foreground rounded-2xl p-6 flex items-center gap-5 mb-5 relative overflow-hidden">
        <div className="absolute -end-10 -top-10 h-40 w-40 rounded-full bg-primary/30 blur-2xl" />
        {child.photo ? <img src={child.photo} alt="" className="h-20 w-20 rounded-full object-cover ring-4 ring-primary/60" /> : <div className="h-20 w-20 rounded-full bg-sidebar-accent grid place-items-center text-2xl font-bold">{child.name.slice(0, 2).toUpperCase()}</div>}
        <div><div className="text-2xl font-bold">{child.name}</div><div className="text-sm opacity-80">{child.number} · {child.className} · {fmtDate(child.dateOfBirth)}</div></div>
      </div>
      <div className="grid md:grid-cols-3 gap-4 mb-5">
        <Panel><div className="flex items-center gap-2 text-sm text-muted-foreground"><CalendarCheck className="h-4 w-4" />Attendance this month</div><div className="text-3xl font-bold mt-1">{child.attendance.rate}%</div><div className="text-sm text-muted-foreground">{child.attendance.present} of {child.attendance.total} school days</div></Panel>
        <Panel><div className="flex items-center gap-2 text-sm text-muted-foreground"><Wallet className="h-4 w-4" />Fees due</div><div className="text-3xl font-bold mt-1">{money(due, cur)}</div>
          <Button size="sm" variant="outline" className="mt-2" onClick={() => printVoucher(qc, session.school, child.id)}><Printer className="h-3.5 w-3.5 me-1" />Print fee voucher</Button></Panel>
        <Panel><div className="flex items-center gap-2 text-sm text-muted-foreground"><Megaphone className="h-4 w-4" />Latest notice</div><div className="font-semibold mt-1">{notes?.board[0]?.title ?? 'No notices'}</div><div className="text-sm text-muted-foreground line-clamp-2">{notes?.board[0]?.message}</div></Panel>
      </div>
      <div className="grid lg:grid-cols-2 gap-5">
        <Panel title="This month's attendance">
          {!child.attendance.days.length ? <Empty text="No attendance recorded this month" /> : (
            <div className="flex flex-wrap gap-2">{child.attendance.days.map(d => (
              <div key={d.date} className="text-center w-14 border border-border rounded-lg py-1.5"><div className="text-xs text-muted-foreground">{d.date.slice(8)}</div><span className={cn('inline-block h-2.5 w-2.5 rounded-full', DOT[d.status])} title={d.status} /><div className="text-[10px]">{d.status}</div></div>
            ))}</div>
          )}
        </Panel>
        <Panel title="Fees">
          {!child.invoices.length ? <Empty text="No invoices" /> : child.invoices.map(i => (
            <div key={i.number} className="flex justify-between py-2 border-b border-border last:border-0 text-sm"><div><div className="font-medium">{i.period}</div><div className="text-xs text-muted-foreground">{i.number} · due {fmtDate(i.dueDate)}</div></div><div className="text-end"><div className="font-semibold">{money(i.balance, cur)}</div><StatusBadge value={i.status} /></div></div>
          ))}
        </Panel>
      </div>
      {session.actor.role === 'Parent' && <FamilyActions studentId={child.id} invoices={child.invoices} />}
      <ChildBuses />
      {!!notes?.board.length && (
        <Panel title={t('noticeBoard')} className="mt-5">
          {notes.board.map(b => <div key={b.id} className="py-2 border-b border-border last:border-0"><div className="font-medium text-sm">{b.title}</div><div className="text-sm text-muted-foreground">{b.message}</div><div className="text-xs text-muted-foreground">{fmtDateTime(b.at)}</div></div>)}
        </Panel>
      )}
      <p className="text-xs text-muted-foreground mt-5">For health matters, please contact the school office directly.</p>
    </div>
  );
}
