import { createFileRoute } from '@tanstack/react-router';
import { Building2 } from 'lucide-react';
import { PageHeader } from '../../components/kit';
import { ResourceManager, resourceQuery } from '../../components/ResourceManager';

export const Route = createFileRoute('/_app/campuses')({
  head: () => ({ meta: [{ title: 'Campuses' }] }),
  loader: ({ context }) => context.queryClient.query(resourceQuery('campuses')),
  component: () => (
    <div>
      <PageHeader title="Campuses" icon={Building2} subtitle="Manage the school's campuses and branches" />
      <ResourceManager resource="campuses" />
    </div>
  ),
});
