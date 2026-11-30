import { createFileRoute, Link } from '@tanstack/react-router';
import { useMutation, useQueryClient, useSuspenseQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { toast } from 'sonner';
import { Bell, CalendarClock, Megaphone, Plus, Trash2, TriangleAlert, Trophy, UserPlus } from 'lucide-react';
import { Button } from '@project/components/ui/button';
import { Input } from '@project/components/ui/input';
import { Textarea } from '@project/components/ui/textarea';
import { Checkbox } from '@project/components/ui/checkbox';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@project/components/ui/dialog';
import { cn } from '@project/components/lib/utils';
import { deleteAnnouncement, markRead, postAnnouncement } from '../../lib/notifications.functions';
import { notificationsQuery, sessionQuery } from '../../lib/queries';
import { STAFF_ROLES as ROLES, canWrite } from '../../lib/roles';
import { useI18n } from '../../lib/i18n';
import { fmtDateTime } from '../../lib/format';
import { Confirm, Empty, Field, PageHeader, Panel } from '../../components/kit';

export const Route = createFileRoute('/_app/notifications')({
  head: () => ({ meta: [{ title: 'Notifications' }] }),
  loader: ({ context }) => context.queryClient.query(notificationsQuery),
  component: NotificationsPage,
});

const ICON: Record<string, typeof Bell> = { 'Repeated Absence': TriangleAlert, Attendance: TriangleAlert, Registration: UserPlus, Playground: Trophy, 'Health Follow-up': CalendarClock, Announcement: Megaphone };

function NotificationsPage() {
  const { t } = useI18n();
  const qc = useQueryClient();
  const { data } = useSuspenseQuery(notificationsQuery);
  const { data: session } = useSuspenseQuery(sessionQuery);
  const [posting, setPosting] = useState(false);
  const canPost = canWrite(session.actor.role, 'notifications');
  const read = useMutation({
    mutationFn: (ids: string[]) => markRead({ data: { ids } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['notifications'] }),
    onError: e => toast.error(e.message),
  });
  const del = useMutation({
    mutationFn: (id: string) => deleteAnnouncement({ data: { id } }),
    onSuccess: () => { toast.success('Post removed'); qc.invalidateQueries({ queryKey: ['notifications'] }); },
    onError: e => toast.error(e.message),
  });
  const unreadIds = data.items.filter(i => !i.read && !i.virtual).map(i => i.id);
  return (
    <div>
      <PageHeader title={t('notifications')} icon={Bell} subtitle={`${data.unread} unread`}
        actions={unreadIds.length > 0 && <Button variant="outline" onClick={() => read.mutate(unreadIds)}>{t('markAllRead')}</Button>} />
      <div className="grid xl:grid-cols-[1fr_360px] gap-6">
        <div className="space-y-2">
          {!data.items.length && <Empty text="You're all caught up" icon={Bell} />}
          {data.items.map(n => {
            const Icon = ICON[n.category] ?? Bell;
            const body = (
              <div className={cn('bg-card border rounded-xl p-4 flex gap-3 transition-colors', n.read ? 'border-border' : 'border-primary/40 bg-primary/[0.03]')}>
                <div className={cn('h-9 w-9 rounded-lg grid place-items-center shrink-0', n.read ? 'bg-muted' : 'bg-primary text-primary-foreground')}><Icon className="h-4 w-4" /></div>
                <div className="flex-1 min-w-0"><div className="font-medium text-sm">{n.title}</div><div className="text-sm text-muted-foreground">{n.message}</div><div className="text-xs text-muted-foreground mt-1">{n.virtual ? n.category : fmtDateTime(n.at)}</div></div>
                {!n.read && <span className="h-2 w-2 rounded-full bg-primary mt-2" />}
              </div>
            );
            const onClick = () => !n.read && !n.virtual && read.mutate([n.id]);
            return n.link ? <Link key={n.id} to={n.link} onClick={onClick} className="block">{body}</Link> : <button key={n.id} onClick={onClick} className="block w-full text-start">{body}</button>;
          })}
        </div>
        <Panel title={t('noticeBoard')} className="h-fit" actions={canPost && <Button size="sm" onClick={() => setPosting(true)}><Plus className="h-3.5 w-3.5 me-1" />{t('post')}</Button>}>
          {!data.board.length ? <Empty text="No notices" icon={Megaphone} /> : data.board.map(b => (
            <div key={b.id} className="py-3 border-b border-border last:border-0">
              <div className="flex justify-between gap-2"><div className="font-semibold text-sm">{b.title}</div>
                {canPost && <Confirm title="Remove this notice?" onConfirm={() => del.mutate(b.id)}><Button size="icon" variant="ghost" className="h-7 w-7"><Trash2 className="h-3.5 w-3.5" /></Button></Confirm>}</div>
              <p className="text-sm text-muted-foreground whitespace-pre-line">{b.message}</p>
              <div className="text-xs text-muted-foreground mt-1">To: {b.audience.join(', ')} · {fmtDateTime(b.at)}</div>
            </div>
          ))}
        </Panel>
      </div>
      {posting && <PostDialog onClose={() => setPosting(false)} />}
    </div>
  );
}

function PostDialog({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient();
  const [v, setV] = useState({ title: '', message: '', roles: ['Everyone'] as string[] });
  const m = useMutation({
    mutationFn: () => postAnnouncement({ data: v }),
    onSuccess: () => { toast.success('Announcement posted'); qc.invalidateQueries({ queryKey: ['notifications'] }); onClose(); },
    onError: e => toast.error(e.message),
  });
  return (
    <Dialog open onOpenChange={o => !o && onClose()}>
      <DialogContent>
        <DialogHeader><DialogTitle>New announcement</DialogTitle></DialogHeader>
        <Field label="Title"><Input value={v.title} onChange={e => setV({ ...v, title: e.target.value })} /></Field>
        <Field label="Message"><Textarea rows={4} value={v.message} onChange={e => setV({ ...v, message: e.target.value })} /></Field>
        <Field label="Send to">
          <div className="grid grid-cols-2 gap-1.5">
            {['Everyone', ...ROLES, 'Parent', 'Student'].map(r => (
              <label key={r} className="flex items-center gap-2 text-sm"><Checkbox checked={v.roles.includes(r)} onCheckedChange={c => setV({ ...v, roles: c ? [...v.roles, r] : v.roles.filter(x => x !== r) })} />{r}</label>
            ))}
          </div>
        </Field>
        <div className="flex justify-end"><Button disabled={m.isPending || v.title.length < 3 || v.message.length < 3 || !v.roles.length} onClick={() => m.mutate()}>Post</Button></div>
      </DialogContent>
    </Dialog>
  );
}
