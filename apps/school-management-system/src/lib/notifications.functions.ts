import { z } from 'zod';
import { signedInFn, ZiteError } from 'zitejs/start';
import { zite } from 'zitejs/db';
import { audit, getActor, ids, notify, requireWrite, today } from './actor.server';
import { HEALTH_ROLES } from './roles';

export const listNotifications = signedInFn({ method: 'GET', description: "The signed-in person's notifications and notice board" }).handler(
  async ({ context }) => {
    const a = await getActor(context.user);
    if (!a.role) return { items: [], board: [], unread: 0 };
    const { rows } = await zite.sql({
      query: `SELECT n.id, n."title", n."message", n."category", n."linkPath", n."isNoticeBoardPost", n."audienceRoles", n.created_at AS at,
                (n."readBy" ? $1) AS read, u."name" AS author
              FROM "Notifications" n LEFT JOIN "ziteUsers" u ON u.id = n.created_by
              WHERE n."recipients" ? $1 OR n."audienceRoles" ? $2 OR n."audienceRoles" ? 'Everyone'
              ORDER BY n.created_at DESC LIMIT 200`,
      params: [a.userId, a.role],
    });
    const items = rows.map(r => ({
      id: String(r.id), title: String(r.title ?? ''), message: String(r.message ?? ''), category: String(r.category ?? ''),
      link: r.linkPath ? String(r.linkPath) : null, board: !!r.isNoticeBoardPost, at: String(r.at), read: !!r.read,
      author: String(r.author ?? ''), audience: (r.audienceRoles as string[] | null) ?? [], virtual: false,
    }));
    // Health follow-ups due within 3 days show as live reminders for health staff.
    if (HEALTH_ROLES.includes(a.role)) {
      const fu = await zite.sql({
        query: `SELECT f.id, f."title", to_char(f."dueDate",'YYYY-MM-DD') AS due, MAX(s."fullName") AS name FROM "HealthFollowUps" f
                LEFT JOIN "HealthFollowUpsStudents" l ON l."healthFollowUpsId" = f.id LEFT JOIN "Students" s ON s.id = l."studentsId"
                WHERE f."status" = 'Scheduled' AND f."dueDate"::date <= $1::date + 3 GROUP BY f.id ORDER BY f."dueDate"`,
        params: [today()],
      });
      items.unshift(...fu.rows.map(r => ({
        id: `fu-${r.id}`, title: `Health follow-up due ${r.due}`, message: `${r.name ?? ''}: ${r.title ?? ''}`, category: 'Health Follow-up',
        link: '/health', board: false, at: String(r.due), read: false, author: '', audience: [], virtual: true,
      })));
    }
    const feed = items.filter(i => !i.board);
    return { items: feed, board: items.filter(i => i.board), unread: feed.filter(i => !i.read).length };
  },
);

export const markRead = signedInFn({ method: 'POST', description: 'Mark notifications as read for the signed-in person' })
  .validator(z.object({ ids: z.array(z.string()) }))
  .handler(async ({ data, context }) => {
    const a = await getActor(context.user);
    const real = data.ids.filter(id => !id.startsWith('fu-')).slice(0, 200);
    await Promise.all(real.map(async id => {
      const n = await zite.notifications.findOne({ id });
      if (!n) return;
      const visible = ids(n.recipients).includes(a.userId) || (n.audienceRoles ?? []).some(r => r === a.role || r === 'Everyone');
      if (!visible || ids(n.readBy).includes(a.userId)) return;
      await zite.notifications.update({ id, record: { readBy: [...ids(n.readBy), a.userId] } });
    }));
  });

export const postAnnouncement = signedInFn({ method: 'POST', description: 'Post an announcement to the notice board' })
  .validator(z.object({ title: z.string().min(3), message: z.string().min(3), roles: z.array(z.string()).min(1) }))
  .handler(async ({ data, context }) => {
    const a = await requireWrite(context.user, 'notifications');
    await notify({ title: data.title, message: data.message, category: 'Announcement', roles: data.roles, board: true });
    await audit(a, 'Settings', 'Posted announcement', undefined, data.title);
  });

export const deleteAnnouncement = signedInFn({ method: 'POST', description: 'Remove a notice board post' })
  .validator(z.object({ id: z.string() }))
  .handler(async ({ data, context }) => {
    const a = await requireWrite(context.user, 'notifications');
    const n = await zite.notifications.findOne({ id: data.id });
    if (!n?.isNoticeBoardPost) throw new ZiteError('NOT_FOUND', 'Not found');
    await zite.notifications.delete({ id: data.id });
    await audit(a, 'Settings', 'Deleted announcement', data.id, n.title);
  });
