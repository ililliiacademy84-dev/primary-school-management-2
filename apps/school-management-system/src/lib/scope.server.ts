import { zite } from 'zitejs/db';
import { first, type Actor } from './actor.server';

export type ScopeFilters = { yearId?: string; levelId?: string; gradeId?: string; classId?: string };

/** Class ids matching the filters, or null when nothing narrows the school. */
export async function classScope(f: ScopeFilters, a: Actor): Promise<string[] | null> {
  if (!f.yearId && !f.levelId && !f.gradeId && !f.classId && (a.role !== 'Teacher' && a.role !== 'Homeroom Teacher')) return null;
  const [c, g] = await Promise.all([zite.classes.findAll({ limit: 2000 }), zite.grades.findAll({ limit: 500 })]);
  const lvl = new Map(g.records.map(x => [x.id, first(x.educationalLevel)]));
  return c.records
    .filter(x => !f.yearId || first(x.academicYear) === f.yearId)
    .filter(x => !f.levelId || lvl.get(first(x.grade) ?? '') === f.levelId)
    .filter(x => !f.gradeId || first(x.grade) === f.gradeId)
    .filter(x => !f.classId || x.id === f.classId)
    .filter(x => (a.role !== 'Teacher' && a.role !== 'Homeroom Teacher') || a.classIds.includes(x.id))
    .map(x => x.id);
}
