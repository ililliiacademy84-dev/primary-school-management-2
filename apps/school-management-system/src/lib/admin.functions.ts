import { z } from 'zod';
import { signedInFn } from 'zitejs/start';
import { zite } from 'zitejs/db';
import { audit, first, getActor, ids, requireRead, requireWrite, today } from './actor.server';

export const saveSettings = signedInFn({ method: 'POST', description: 'Update school details' })
  .validator(z.object({
    name: z.string().min(2), address: z.string(), phone: z.string(), email: z.string(), currency: z.string().min(1),
    emisCode: z.string(), logoUrl: z.string().nullable(),
  }))
  .handler(async ({ data, context }) => {
    const a = await requireWrite(context.user, 'admin');
    const { records } = await zite.schoolSettings.findAll({ limit: 1 });
    const record = {
      schoolName: data.name, address: data.address, phone: data.phone, email: data.email || null, currency: data.currency,
      emisSchoolCode: data.emisCode, ...(data.logoUrl !== null ? { logo: data.logoUrl ? [data.logoUrl] : [] } : {}),
    };
    if (records[0]) await zite.schoolSettings.update({ id: records[0].id, record });
    else await zite.schoolSettings.create({ record });
    await audit(a, 'Settings', 'Updated school settings');
  });

export const listAudit = signedInFn({ method: 'GET', description: 'Audit log entries with filters' })
  .validator(z.object({ module: z.string().optional(), actor: z.string().optional(), from: z.string(), to: z.string() }))
  .handler(async ({ data, context }) => {
    await requireWrite(context.user, 'admin');
    const { rows } = await zite.sql({
      query: `SELECT l.id, l."action", l."module", l."recordId", l."details", l.created_at AS at, u."name" AS who, u."email" AS email
              FROM "AuditLogs" l LEFT JOIN "ziteUsers" u ON u.id = l."actor"->>0
              WHERE l.created_at::date BETWEEN $1::date AND $2::date AND ($3::text IS NULL OR l."module" = $3)
                AND ($4::text IS NULL OR u."name" ILIKE '%' || $4 || '%' OR u."email" ILIKE '%' || $4 || '%')
              ORDER BY l.created_at DESC LIMIT 1000`,
      params: [data.from, data.to, data.module || null, data.actor || null],
    });
    return rows.map(r => ({
      id: String(r.id), action: String(r.action ?? ''), module: String(r.module ?? ''), recordId: String(r.recordId ?? ''),
      details: String(r.details ?? ''), at: String(r.at), who: String(r.who ?? r.email ?? '—'),
    }));
  });

/** Parent / student portal: their own children only. */
export const getPortal = signedInFn({ method: 'GET', description: "A parent's or student's own children, attendance, fees and notices" }).handler(
  async ({ context }) => {
    const a = await getActor(context.user);
    if (a.role !== 'Parent' && a.role !== 'Student') return { children: [] };
    const month = today().slice(0, 7);
    const children = await Promise.all(a.studentIds.map(async id => {
      const s = await zite.students.findOne({ id });
      if (!s || s.status === 'Archived') return null;
      const [cls, att, inv] = await Promise.all([
        first(s.class) ? zite.classes.findOne({ id: first(s.class)! }) : null,
        zite.sql({
          query: `SELECT a."status", to_char(a."date",'YYYY-MM-DD') AS d FROM "AttendanceRecords" a JOIN "AttendanceRecordsStudents" l ON l."attendanceRecordsId" = a.id
                  WHERE l."studentsId"::text = $1 AND to_char(a."date",'YYYY-MM') = $2 ORDER BY a."date" DESC`,
          params: [id, month],
        }),
        zite.sql({
          query: `SELECT i."invoiceNumber", i."billingPeriod", i."status", i."dueDate",
                    COALESCE(i."amount",0) - COALESCE(i."discount",0) + COALESCE(i."lateFee",0) - COALESCE(i."amountPaid",0) AS balance
                  FROM "Invoices" i JOIN "InvoicesStudents" l ON l."invoicesId" = i.id
                  WHERE l."studentsId"::text = $1 AND COALESCE(i."status",'') <> 'Cancelled' ORDER BY i."dueDate" DESC NULLS LAST LIMIT 24`,
          params: [id],
        }),
      ]);
      const days = att.rows.map(r => ({ date: String(r.d), status: String(r.status) }));
      const present = days.filter(d => d.status === 'Present' || d.status === 'Late').length;
      return {
        id: s.id, name: s.fullName ?? '', number: s.studentNumber ?? '', className: cls?.name ?? '', photo: s.photo?.[0]?.url ?? null,
        dateOfBirth: s.dateOfBirth ?? '', gender: s.gender ?? '',
        attendance: { days, present, total: days.length, rate: days.length ? Math.round((present / days.length) * 100) : 0 },
        invoices: inv.rows.map(r => ({ number: String(r.invoiceNumber ?? ''), period: String(r.billingPeriod ?? ''), status: String(r.status ?? ''), dueDate: r.dueDate ? String(r.dueDate).slice(0, 10) : '', balance: Number(r.balance ?? 0) })),
      };
    }));
    return { children: children.filter(c => !!c) };
  },
);

export const listPortalAccounts = signedInFn({ method: 'GET', description: 'Guardians and students with portal sign-in status' }).handler(
  async ({ context }) => {
    await requireRead(context.user, 'admin');
    const [g, s] = await Promise.all([zite.guardians.findAll({ limit: 2000 }), zite.students.findAll({ limit: 2000 })]);
    return {
      guardians: g.records.map(r => ({ id: r.id, name: r.fullName ?? '', email: r.email ?? '', phone: r.phone ?? '', children: ids(r.students).length, signedIn: ids(r.account).length > 0 })),
      students: s.records.filter(r => r.email).map(r => ({ id: r.id, name: r.fullName ?? '', email: r.email ?? '', signedIn: ids(r.account).length > 0 })),
    };
  },
);
