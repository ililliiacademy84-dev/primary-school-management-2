import { createFileRoute } from '@tanstack/react-router';
import { Megaphone } from 'lucide-react';
import { PageHeader } from '../../components/kit';
import { ResourceManager, resourceQuery } from '../../components/ResourceManager';

export const Route = createFileRoute('/_app/notices')({
  head: () => ({ meta: [{ title: 'School notice board' }] }),
  loader: ({ context }) => context.queryClient.query(resourceQuery('notices')),
  component: () => (
    <div>
      <PageHeader title="School notice board" icon={Megaphone} subtitle="Announcements for staff, parents and students" />
      <ResourceManager resource="notices" defaults={{ audience: 'Everyone' }} />
    </div>
  ),
});
