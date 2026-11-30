import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { UserPlus } from 'lucide-react';
import { lookupsQuery } from '../../../lib/queries';
import { PageHeader } from '../../../components/kit';
import { StudentForm, emptyStudent } from '../../../components/StudentForm';

export const Route = createFileRoute('/_app/students/new')({
  head: () => ({ meta: [{ title: 'Register student' }] }),
  loader: ({ context }) => context.queryClient.query(lookupsQuery),
  component: NewStudent,
});

function NewStudent() {
  const navigate = useNavigate();
  return (
    <div className="max-w-5xl">
      <PageHeader title="Register student" icon={UserPlus} subtitle="A student ID is assigned automatically when you save" />
      <StudentForm initial={emptyStudent()} onDone={id => navigate({ to: '/students/$id', params: { id } })} />
    </div>
  );
}
