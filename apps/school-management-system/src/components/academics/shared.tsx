import { queryOptions, useQuery, useSuspenseQuery } from '@tanstack/react-query';
import { listExams, listSubjects } from '../../lib/academics.functions';
import { getMyFamily } from '../../lib/classroom.functions';
import { getLookups } from '../../lib/core.functions';
import { sessionQuery } from '../../lib/queries';

export const subjectsQuery = queryOptions({ queryKey: ['subjects'], queryFn: () => listSubjects(), staleTime: 60_000 });
export const examsQuery = queryOptions({ queryKey: ['exams'], queryFn: () => listExams() });
export const familyQuery = queryOptions({ queryKey: ['students', 'family'], queryFn: () => getMyFamily(), staleTime: 60_000 });

export function useRole() {
  const { data: session } = useSuspenseQuery(sessionQuery);
  const role = session.actor.role;
  return {
    session, role,
    family: role === 'Parent' || role === 'Student',
    teacher: role === 'Teacher' || role === 'Homeroom Teacher',
    admin: role === 'Super Administrator' || role === 'School Director',
  };
}

/** Classes the person can pick: their own for teachers and families, every class for administrators. */
export function useClassOptions() {
  const { family, teacher, session } = useRole();
  const lk = useQuery({ queryKey: ['lookups'], queryFn: () => getLookups(), enabled: !family, staleTime: 60_000 });
  const fam = useQuery({ ...familyQuery, enabled: family });
  if (family) return (fam.data?.classes ?? []).map(c => ({ id: c.id, name: c.name, gradeId: '' }));
  const all = lk.data?.classes ?? [];
  return (teacher ? all.filter(c => session.actor.classIds.includes(c.id)) : all).map(c => ({ id: c.id, name: c.name, gradeId: c.gradeId ?? '' }));
}

export const subjectName = (list: { id: string; name: string }[] | undefined, id: string) => list?.find(s => s.id === id)?.name ?? '—';
