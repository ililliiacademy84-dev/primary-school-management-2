import { z } from 'zod';
import { signedInFn, ZiteError } from 'zitejs/start';
import { zite } from 'zitejs/db';
import { audit, getActor, requireWrite } from './actor.server';
import { RESOURCES, RESOURCE_KEYS, type FieldDef, type ResourceKey } from './resources';
import { canWrite } from './roles';
import { SETTING_DEFAULTS, getSettings, type SettingKey } from './settings.server';

type Tbl = { create: (a: { record: Record<string, unknown> }) => Promise<{ id: string }>; bulkCreate: (a: { records: Record<string, unknown>[] }) => Promise<unknown> };
const table = (r: ResourceKey) => (zite as unknown as Record<string, Tbl>)[RESOURCES[r].table];

// ---------- Settings ----------
export const getControlSettings = signedInFn({ method: 'GET', description: 'School policy settings for the Control Center' }).handler(async ({ context }) => {
  await requireWrite(context.user, 'admin');
  return getSettings();
});

export const saveControlSettings = signedInFn({ method: 'POST', description: 'Save school policy settings' })
  .validator(z.record(z.string(), z.string().max(200)))
  .handler(async ({ data, context }) => {
    const a = await requireWrite(context.user, 'admin');
    const records = Object.entries(data).filter(([k]) => k in SETTING_DEFAULTS).map(([settingKey, value]) => ({ settingKey, value: value.trim() }));
    if (records.length) await zite.controlSettings.bulkCreate({ records, matchOn: ['settingKey'] });
    await audit(a, 'Control Center', 'Updated settings', '', records.map(r => `${r.settingKey}=${r.value}`).join(', '));
  });

// ---------- Recycle bin ----------
export const listRecycleBin = signedInFn({ method: 'GET', description: 'Records deleted from school modules that can still be restored' }).handler(async ({ context }) => {
  await requireWrite(context.user, 'admin');
  const { records } = await zite.recycleBin.findAll({ sort: [{ field: 'deletedAt', direction: 'desc' }], limit: 1000, fields: ['label', 'moduleTitle', 'resource', 'deletedBy', 'deletedAt'] });
  return records.map(r => ({ id: r.id, label: r.label ?? '', module: r.moduleTitle ?? '', resource: r.resource ?? '', by: r.deletedBy ?? '', at: r.deletedAt ?? '' }));
});

export const restoreRecord = signedInFn({ method: 'POST', description: 'Put a deleted record back where it was' })
  .validator(z.object({ id: z.string() }))
  .handler(async ({ data, context }) => {
    const a = await getActor(context.user);
    const bin = await zite.recycleBin.findOne({ id: data.id });
    if (!bin) throw new ZiteError('NOT_FOUND', 'Not in the recycle bin');
    const key = bin.resource as ResourceKey;
    if (!(RESOURCE_KEYS as readonly string[]).includes(key)) throw new ZiteError('BAD_REQUEST', 'This record type cannot be restored');
    if (!canWrite(a.role, 'admin') && !canWrite(a.role, RESOURCES[key].module)) throw new ZiteError('FORBIDDEN', 'Not allowed');
    const record = JSON.parse(bin.data || '{}') as Record<string, unknown>;
    const r = await table(key).create({ record });
    await zite.recycleBin.delete({ id: bin.id });
    await audit(a, RESOURCES[key].title, 'Restored from recycle bin', r.id, bin.label ?? '');
  });

export const purgeRecycleBin = signedInFn({ method: 'POST', description: 'Permanently delete one item, or items older than the retention period' })
  .validator(z.object({ id: z.string().optional() }))
  .handler(async ({ data, context }) => {
    const a = await requireWrite(context.user, 'admin');
    if (data.id) { await zite.recycleBin.delete({ id: data.id }); await audit(a, 'Control Center', 'Permanently deleted', data.id); return { removed: 1 }; }
    const days = Number((await getSettings()).recycleBinDays) || 30;
    const cutoff = new Date(Date.now() - days * 86400000).toISOString();
    const { records } = await zite.recycleBin.findAll({ filters: { deletedAt: { lt: cutoff } }, fields: ['id'], limit: 2000 });
    for (const r of records) await zite.recycleBin.delete({ id: r.id });
    await audit(a, 'Control Center', 'Emptied old recycle bin items', '', `${records.length} older than ${days} days`);
    return { removed: records.length };
  });

// ---------- Login history ----------
export const recordLogin = signedInFn({ method: 'POST', description: 'Note that the signed-in person opened the app (login history)' })
  .validator(z.object({ device: z.string().max(300) }))
  .handler(async ({ data, context }) => {
    if ((await getSettings()).loginHistoryEnabled === 'false') return;
    const a = await getActor(context.user);
    await zite.loginHistory.create({ record: { userEmail: a.email, userName: a.name, role: a.role ?? 'No access', signedInAt: new Date().toISOString(), device: data.device } });
  });

export const listLoginHistory = signedInFn({ method: 'GET', description: 'Recent sign-ins to the app' }).handler(async ({ context }) => {
  await requireWrite(context.user, 'admin');
  const { records } = await zite.loginHistory.findAll({ sort: [{ field: 'signedInAt', direction: 'desc' }], limit: 1000 });
  return records.map(r => ({ id: r.id, email: r.userEmail ?? '', name: r.userName ?? '', role: r.role ?? '', at: r.signedInAt ?? '', device: r.device ?? '' }));
});

// ---------- Excel import ----------
export const importResourceRows = signedInFn({ method: 'POST', description: 'Import rows from a spreadsheet into a school module' })
  .validator(z.object({ resource: z.enum(RESOURCE_KEYS), rows: z.array(z.record(z.string(), z.union([z.string(), z.number(), z.boolean(), z.null()]))).min(1).max(2000) }))
  .handler(async ({ data, context }) => {
    const a = await getActor(context.user);
    const def = RESOURCES[data.resource];
    if (!canWrite(a.role, def.module)) throw new ZiteError('FORBIDDEN', 'You are not allowed to add records here');
    const fields = (def.fields as FieldDef[]).filter(f => f.kind !== 'staff');
    const good: Record<string, unknown>[] = [];
    const errors: string[] = [];
    data.rows.forEach((row, i) => {
      const rec: Record<string, unknown> = {};
      for (const f of fields) {
        let v: unknown = row[f.key];
        if (v === undefined || v === null || v === '') { if (f.required) { errors.push(`Row ${i + 2}: ${f.label} is empty`); return; } continue; }
        if (f.kind === 'number') { const n = Number(String(v).replace(/,/g, '')); if (!Number.isFinite(n)) { errors.push(`Row ${i + 2}: ${f.label} is not a number`); return; } v = n; }
        else if (f.kind === 'checkbox') v = ['true', 'yes', '1', 'y'].includes(String(v).toLowerCase());
        else if (f.kind === 'date') { const s = String(v).slice(0, 10); if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) { errors.push(`Row ${i + 2}: ${f.label} must be a date (YYYY-MM-DD)`); return; } v = s; }
        else if (f.kind === 'select' && f.options && !f.options.includes(String(v))) { errors.push(`Row ${i + 2}: "${v}" is not a valid ${f.label}`); return; }
        else v = String(v).trim();
        rec[f.key] = v;
      }
      good.push(rec);
    });
    for (let i = 0; i < good.length; i += 100) await table(data.resource).bulkCreate({ records: good.slice(i, i + 100) });
    await audit(a, def.title, 'Imported from spreadsheet', '', `${good.length} rows, ${errors.length} skipped`);
    return { imported: good.length, errors: errors.slice(0, 50), skipped: errors.length };
  });


export const getPolicyDefaults = signedInFn({ method: 'GET', description: 'Default values staff tools start from (loan days, late fee rules)' }).handler(async () => {
  const s = await getSettings();
  const n = (k: keyof typeof s) => Number(s[k]) || 0;
  return { libraryLoanDays: n('libraryLoanDays') || 14, libraryFinePerDay: n('libraryFinePerDay'), lateFeeAmount: n('lateFeeAmount'), lateFeeGraceDays: n('lateFeeGraceDays'), lateFeeMax: n('lateFeeMax') };
});
