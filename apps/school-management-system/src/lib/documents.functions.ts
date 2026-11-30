import { z } from 'zod';
import { signedInFn, ZiteError } from 'zitejs/start';
import { zite } from 'zitejs/db';
import { audit, requireWrite } from './actor.server';

const PREFIX = { leaving: 'SL', character: 'CC', dob: 'DB' } as const;

export const issueCertificate = signedInFn({ method: 'POST', description: 'Issue a numbered certificate for a student' })
  .validator(z.object({ studentId: z.string(), kind: z.enum(['leaving', 'character', 'dob']) }))
  .handler(async ({ data, context }) => {
    const a = await requireWrite(context.user, 'documents');
    const s = await zite.students.findOne({ id: data.studentId });
    if (!s) throw new ZiteError('NOT_FOUND', 'No such student');
    const year = new Date().getFullYear();
    const action = `Issued ${data.kind} certificate`;
    const { rows } = await zite.sql({
      query: `SELECT COUNT(*) AS n FROM "AuditLogs" WHERE "action" = $1 AND to_char(created_at,'YYYY') = $2`,
      params: [action, String(year)],
    });
    const certNo = `${PREFIX[data.kind]}-${year}-${String(Number(rows[0]?.n ?? 0) + 1).padStart(4, '0')}`;
    await audit(a, 'Students', action, s.id, `${certNo} · ${s.fullName}`);
    return { certNo };
  });
