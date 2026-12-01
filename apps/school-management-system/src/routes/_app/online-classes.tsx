import { createFileRoute } from '@tanstack/react-router';
import { Video } from 'lucide-react';
import { PageHeader } from '../../components/kit';
import { ResourceManager, resourceQuery } from '../../components/ResourceManager';

export const Route = createFileRoute('/_app/online-classes')({
  head: () => ({ meta: [{ title: 'Online classes' }] }),
  loader: ({ context }) => context.queryClient.query(resourceQuery('onlineClasses')),
  component: () => (
    <div>
      <PageHeader title="Online classes" icon={Video} subtitle="Live lessons on Zoom, Google Meet, Jitsi or Teams" />
      <ResourceManager resource="onlineClasses" defaults={{ platform: 'Google Meet', durationMinutes: 40 }} />
    </div>
  ),
});
