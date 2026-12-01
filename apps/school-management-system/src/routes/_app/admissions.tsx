import { createFileRoute } from '@tanstack/react-router';
import { UserPlus } from 'lucide-react';
import { PageHeader } from '../../components/kit';
import { ResourceManager, resourceQuery } from '../../components/ResourceManager';

export const Route = createFileRoute('/_app/admissions')({
  head: () => ({ meta: [{ title: 'Admission inquiries' }] }),
  loader: ({ context }) => context.queryClient.query(resourceQuery('admissionInquiries')),
  component: () => (
    <div>
      <PageHeader title="Admission inquiries" icon={UserPlus} subtitle="Track prospective families from first contact to admission" />
      <ResourceManager resource="admissionInquiries" defaults={{ status: 'New', source: 'Walk-in' }} />
    </div>
  ),
});
