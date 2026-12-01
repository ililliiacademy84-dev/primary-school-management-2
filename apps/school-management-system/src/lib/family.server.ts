import { zite } from 'zitejs/db';
import { ZiteError } from 'zitejs/start';
import type { User } from 'zitejs/start';
import { getActor, ids, type Actor } from './actor.server';
import { canRead, canWrite, type Module } from './roles';

export const isFamily = (a: Actor) => a.role === 'Parent' || a.role === 'Student';
export const isTeacher = (a: Actor) => a.role === 'Teacher' || a.role === 'Homeroom Teacher';

/** Staff with read access, or a parent/student (whose data is then scoped to their own children). */
export async function readerOrFamily(user: User, m: Module) {
  const a = await getActor(user);
  if (!isFamily(a) && !canRead(a.role, m)) throw new ZiteError('FORBIDDEN', 'You do not have access to this area');
  return a;
}

export async function familyClassIds(a: Actor) {
  if (!a.studentIds.length) return [];
  const records = await Promise.all(a.studentIds.map(id => zite.students.findOne({ id })));
  return [...new Set(records.flatMap(s => ids(s?.class)))];
}

/** Classes this person may see, or null for "all classes". */
export async function visibleClassIds(a: Actor): Promise<string[] | null> {
  if (isFamily(a)) return familyClassIds(a);
  if (isTeacher(a)) return a.classIds;
  return null;
}

export function assertClassWrite(a: Actor, m: Module, classId: string) {
  if (!canWrite(a.role, m)) throw new ZiteError('FORBIDDEN', 'You are not allowed to make changes here');
  if (isTeacher(a) && !a.classIds.includes(classId)) throw new ZiteError('FORBIDDEN', 'You can only manage your own classes');
}
