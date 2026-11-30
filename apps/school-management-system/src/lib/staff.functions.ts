import { z } from 'zod';
import { signedInFn, ZiteError } from 'zitejs/start';
import { zite } from 'zitejs/db';
import { audit, ids, requireRead, requireWrite } from './actor.server';
import { STAFF_ROLES } from './roles';

export const listStaff = signedInFn({ method: 'GET', description: 'All staff members with role and classes' }).handler(async ({ context }) => {
  const a = await requireRead(context.user, 'staff').catch(() => requireRead(context.user, 'admin'));
  void a;
  const { records } = await zite.staffMembers.findAll({ sort: [{ field: 'fullName', direction: 'asc' }], limit: 2000 });
  return records.map(s => ({
    id: s.id, fullName: s.fullName ?? '', staffNumber: s.staffNumber ?? '', role: s.role ?? '', email: s.email ?? '',
    gender: s.gender ?? '', phone: s.phone ?? '', qualification: s.qualification ?? '', specialization: s.specialization ?? '',
    employmentDate: s.employmentDate ?? '', photo: s.photo?.[0]?.url ?? null, status: s.status ?? 'Active',
    accessEnabled: s.accessEnabled !== false, signedIn: ids(s.account).length > 0, classIds: ids(s.classes),
  }));
});

export const saveStaff = signedInFn({ method: 'POST', description: 'Create or update a staff member' })
  .validator(z.object({
    id: z.string().optional(), fullName: z.string().min(2), staffNumber: z.string().min(1), role: z.enum(STAFF_ROLES),
    email: z.string().email().or(z.literal('')), gender: z.enum(['Male', 'Female']), phone: z.string(), qualification: z.string(),
    specialization: z.string(), employmentDate: z.string(), status: z.enum(['Active', 'On Leave', 'Inactive']),
    accessEnabled: z.boolean(), classIds: z.array(z.string()), photoUrl: z.string().nullable(),
  }))
  .handler(async ({ data, context }) => {
    const a = await requireWrite(context.user, 'staff').catch(() => requireWrite(context.user, 'admin'));
    if (data.role === 'Super Administrator' && a.role !== 'Super Administrator') {
      throw new ZiteError('FORBIDDEN', 'Only a Super Administrator can grant that role');
    }
    if (data.id === a.staffId && (!data.accessEnabled || data.role !== a.role) && a.role === 'Super Administrator') {
      throw new ZiteError('BAD_REQUEST', 'You cannot remove your own administrator access');
    }
    const email = data.email.trim().toLowerCase();
    if (email) {
      const { records } = await zite.staffMembers.findAll({ filters: { email }, limit: 5 });
      if (records.some(r => r.id !== data.id)) throw new ZiteError('CONFLICT', 'Another staff member already uses this email');
    }
    const record = {
      fullName: data.fullName, staffNumber: data.staffNumber, role: data.role, email: email || null, gender: data.gender,
      phone: data.phone, qualification: data.qualification, specialization: data.specialization,
      employmentDate: data.employmentDate || null, status: data.status, accessEnabled: data.accessEnabled, classes: data.classIds,
      ...(data.photoUrl !== null ? { photo: data.photoUrl ? [data.photoUrl] : [] } : {}),
    };
    const r = data.id ? await zite.staffMembers.update({ id: data.id, record }) : await zite.staffMembers.create({ record });
    await audit(a, 'Staff', data.id ? 'Updated staff' : 'Added staff', r.id, `${data.fullName} · ${data.role}`);
  });
