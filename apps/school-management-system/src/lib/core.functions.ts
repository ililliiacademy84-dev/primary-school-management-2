import { z } from 'zod';
import { signedInFn, ZiteError } from 'zitejs/start';
import { zite } from 'zitejs/db';
import { getActor, ids, first, requireWrite, audit } from './actor.server';

export const getSession = signedInFn({ method: 'GET', description: "Signed-in person's role and school details" }).handler(
  async ({ context }) => {
    const [actor, settings, years] = await Promise.all([
      getActor(context.user),
      zite.schoolSettings.findAll({ limit: 1 }),
      zite.academicYears.findAll({ limit: 50 }),
    ]);
    const s = settings.records[0];
    const cur = years.records.find(y => y.isCurrent);
    return {
      actor,
      school: {
        id: s?.id ?? null,
        name: s?.schoolName || 'Green Valley Primary School',
        address: s?.address ?? '',
        phone: s?.phone ?? '',
        email: s?.email ?? '',
        logo: s?.logo?.[0]?.url ?? null,
        currency: s?.currency || 'ETB',
        emisCode: s?.emisSchoolCode ?? '',
      },
      currentYear: cur ? { id: cur.id, name: cur.name ?? '' } : null,
    };
  },
);

export type Lookups = Awaited<ReturnType<typeof getLookups>>;

export const getLookups = signedInFn({ method: 'GET', description: 'Years, levels, grades, classes and teachers for pickers' }).handler(
  async ({ context }) => {
    const actor = await getActor(context.user);
    if (!actor.staffId) throw new ZiteError('FORBIDDEN', 'Staff only');
    const [years, levels, grades, classes, staff] = await Promise.all([
      zite.academicYears.findAll({ sort: [{ field: 'startDate', direction: 'desc' }], limit: 100 }),
      zite.educationalLevels.findAll({ sort: [{ field: 'sortOrder', direction: 'asc' }], limit: 100 }),
      zite.grades.findAll({ sort: [{ field: 'sortOrder', direction: 'asc' }], limit: 500 }),
      zite.classes.findAll({ limit: 1000 }),
      zite.staffMembers.findAll({ limit: 1000 }),
    ]);
    const gradeMap = new Map(grades.records.map(g => [g.id, g]));
    return {
      years: years.records.map(y => ({ id: y.id, name: y.name ?? '', startDate: y.startDate ?? '', endDate: y.endDate ?? '', isCurrent: !!y.isCurrent })),
      levels: levels.records.map(l => ({ id: l.id, code: l.code ?? '', fullName: l.fullName ?? '', sortOrder: l.sortOrder ?? 0, description: l.description ?? '' })),
      grades: grades.records.map(g => ({ id: g.id, name: g.name ?? '', levelId: first(g.educationalLevel), sortOrder: g.sortOrder ?? 0 })),
      classes: classes.records
        .map(c => {
          const g = gradeMap.get(first(c.grade) ?? '');
          return {
            id: c.id, name: c.name ?? '', section: c.section ?? '', room: c.room ?? '', capacity: c.capacity ?? 0,
            gradeId: first(c.grade), gradeOrder: g?.sortOrder ?? 0, levelId: first(g?.educationalLevel), yearId: first(c.academicYear),
            teacherIds: ids(c.teachers), studentCount: ids(c.students).length,
          };
        })
        .sort((a, b) => a.gradeOrder - b.gradeOrder || a.name.localeCompare(b.name)),
      staff: staff.records.map(s => ({ id: s.id, name: s.fullName ?? '', role: s.role ?? '', status: s.status ?? '' })),
    };
  },
);

// ---- Structure management (levels, grades, years, classes) ----

export const saveLevel = signedInFn({ method: 'POST', description: 'Create or update an educational level' })
  .validator(z.object({ id: z.string().optional(), code: z.string().min(1), fullName: z.string().min(1), sortOrder: z.number(), description: z.string() }))
  .handler(async ({ data, context }) => {
    const a = await requireWrite(context.user, 'classes');
    const record = { code: data.code, fullName: data.fullName, sortOrder: data.sortOrder, description: data.description };
    const r = data.id ? await zite.educationalLevels.update({ id: data.id, record }) : await zite.educationalLevels.create({ record });
    await audit(a, 'Classes', data.id ? 'Updated level' : 'Created level', r.id, data.code);
  });

export const saveGrade = signedInFn({ method: 'POST', description: 'Create or update a grade' })
  .validator(z.object({ id: z.string().optional(), name: z.string().min(1), levelId: z.string().min(1), sortOrder: z.number() }))
  .handler(async ({ data, context }) => {
    const a = await requireWrite(context.user, 'classes');
    const record = { name: data.name, educationalLevel: data.levelId, sortOrder: data.sortOrder };
    const r = data.id ? await zite.grades.update({ id: data.id, record }) : await zite.grades.create({ record });
    await audit(a, 'Classes', data.id ? 'Updated grade' : 'Created grade', r.id, data.name);
  });

export const saveYear = signedInFn({ method: 'POST', description: 'Create or update an academic year' })
  .validator(z.object({ id: z.string().optional(), name: z.string().min(1), startDate: z.string(), endDate: z.string(), isCurrent: z.boolean() }))
  .handler(async ({ data, context }) => {
    const a = await requireWrite(context.user, 'classes');
    if (data.isCurrent) {
      const { records } = await zite.academicYears.findAll({ filters: { isCurrent: true }, limit: 50 });
      await Promise.all(records.filter(r => r.id !== data.id).map(r => zite.academicYears.update({ id: r.id, record: { isCurrent: false } })));
    }
    const record = { name: data.name, startDate: data.startDate || null, endDate: data.endDate || null, isCurrent: data.isCurrent };
    const r = data.id ? await zite.academicYears.update({ id: data.id, record }) : await zite.academicYears.create({ record });
    await audit(a, 'Classes', 'Saved academic year', r.id, data.name);
  });

export const saveClass = signedInFn({ method: 'POST', description: 'Create or update a class' })
  .validator(z.object({
    id: z.string().optional(), name: z.string().min(1), gradeId: z.string().min(1), yearId: z.string().min(1),
    section: z.string(), room: z.string(), capacity: z.number().int().min(1), teacherIds: z.array(z.string()),
  }))
  .handler(async ({ data, context }) => {
    const a = await requireWrite(context.user, 'classes');
    const record = {
      name: data.name, grade: data.gradeId, academicYear: data.yearId, section: data.section, room: data.room,
      capacity: data.capacity, teachers: data.teacherIds,
    };
    const r = data.id ? await zite.classes.update({ id: data.id, record }) : await zite.classes.create({ record });
    await audit(a, 'Classes', data.id ? 'Updated class' : 'Created class', r.id, data.name);
  });

export const deleteStructure = signedInFn({ method: 'POST', description: 'Delete an empty class, grade, level or year' })
  .validator(z.object({ kind: z.enum(['class', 'grade', 'level', 'year']), id: z.string() }))
  .handler(async ({ data, context }) => {
    const a = await requireWrite(context.user, 'classes');
    if (data.kind === 'class') {
      const c = await zite.classes.findOne({ id: data.id });
      if (ids(c?.students).length) throw new ZiteError('CONFLICT', 'Move the students out of this class first');
      await zite.classes.delete({ id: data.id });
    } else if (data.kind === 'grade') {
      const g = await zite.grades.findOne({ id: data.id });
      if (ids(g?.classes).length) throw new ZiteError('CONFLICT', 'This grade still has classes');
      await zite.grades.delete({ id: data.id });
    } else if (data.kind === 'level') {
      const l = await zite.educationalLevels.findOne({ id: data.id });
      if (ids(l?.grades).length) throw new ZiteError('CONFLICT', 'This level still has grades');
      await zite.educationalLevels.delete({ id: data.id });
    } else {
      const y = await zite.academicYears.findOne({ id: data.id });
      if (ids(y?.classes).length) throw new ZiteError('CONFLICT', 'This year still has classes');
      await zite.academicYears.delete({ id: data.id });
    }
    await audit(a, 'Classes', `Deleted ${data.kind}`, data.id);
  });
