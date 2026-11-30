import { zite } from 'zitejs/db';
import { ZiteError } from 'zitejs/start';
import type { User } from 'zitejs/start';
import { canRead, canWrite, type Module, type Role, type StaffRole } from './roles';

export const ids = (v: string | string[] | null | undefined): string[] => (v == null ? [] : [v].flat().filter(Boolean));
export const first = (v: string | string[] | null | undefined) => ids(v)[0] ?? null;

export type Actor = {
  userId: string;
  email: string;
  name: string;
  role: Role | null;
  staffId: string | null;
  classIds: string[];
  studentIds: string[];
};

const lower = (s?: string | null) => (s ?? '').trim().toLowerCase();

export async function getActor(user: User): Promise<Actor> {
  const email = lower(user.email);
  const base = { userId: user.id, email, name: user.name || email, classIds: [], studentIds: [], staffId: null };

  const [staffRes, guardians, students] = await Promise.all([
    zite.staffMembers.findAll({ limit: 2000 }),
    zite.guardians.findAll({ filters: { email: { contains: email } }, limit: 20 }),
    zite.students.findAll({ filters: { email: { contains: email } }, limit: 5 }),
  ]);
  const staffAll = staffRes.records;
  let staff = staffAll.find(s => ids(s.account).includes(user.id) || lower(s.email) === email);

  // First person to sign in claims the Super Administrator seat when nobody holds it.
  if (!staff && !staffAll.some(s => s.role === 'Super Administrator')) {
    staff = await zite.staffMembers.create({
      record: {
        fullName: user.name || email, email, role: 'Super Administrator', account: user.id,
        status: 'Active', accessEnabled: true, staffNumber: 'ADM-0001',
      } as never,
    });
  }

  if (staff) {
    if (staff.accessEnabled === false || staff.status === 'Inactive') return { ...base, role: null };
    if (!ids(staff.account).includes(user.id)) {
      await zite.staffMembers.update({ id: staff.id, record: { account: user.id } });
    }
    return { ...base, role: staff.role as StaffRole, staffId: staff.id, name: staff.fullName || base.name, classIds: ids(staff.classes) };
  }

  const g = guardians.records.filter(r => lower(r.email) === email);
  if (g.length) {
    for (const r of g) if (!ids(r.account).includes(user.id)) await zite.guardians.update({ id: r.id, record: { account: user.id } });
    return { ...base, role: 'Parent', name: g[0].fullName || base.name, studentIds: g.flatMap(r => ids(r.students)) };
  }
  const st = students.records.find(r => lower(r.email) === email);
  if (st) {
    if (!ids(st.account).includes(user.id)) await zite.students.update({ id: st.id, record: { account: user.id } });
    return { ...base, role: 'Student', name: st.fullName || base.name, studentIds: [st.id] };
  }
  return { ...base, role: null };
}

export async function requireRead(user: User, m: Module) {
  const a = await getActor(user);
  if (!canRead(a.role, m)) throw new ZiteError('FORBIDDEN', 'You do not have access to this area');
  return a;
}
export async function requireWrite(user: User, m: Module) {
  const a = await getActor(user);
  if (!canWrite(a.role, m)) throw new ZiteError('FORBIDDEN', 'You are not allowed to make changes here');
  return a;
}

export async function audit(a: Actor, module: string, action: string, recordId?: string, details?: string) {
  try {
    await zite.auditLogs.create({ record: { action, module, recordId: recordId ?? null, actor: a.userId, details: details ?? null } });
  } catch (e) {
    console.error('audit failed', e);
  }
}

export async function notify(n: {
  title: string; message: string; category: string; roles?: string[]; recipients?: string[]; link?: string; board?: boolean;
}) {
  try {
    await zite.notifications.create({
      record: {
        title: n.title, message: n.message, category: n.category, audienceRoles: n.roles ?? [],
        recipients: n.recipients ?? [], readBy: [], linkPath: n.link ?? null, isNoticeBoardPost: !!n.board,
      },
    });
  } catch (e) {
    console.error('notify failed', e);
  }
}

export async function currentYear() {
  const { records } = await zite.academicYears.findAll({ filters: { isCurrent: true }, limit: 1 });
  return records[0] ?? null;
}

export const today = () => new Date(Date.now() + 3 * 3600_000).toISOString().slice(0, 10);
