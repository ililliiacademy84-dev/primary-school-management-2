import { createFileRoute } from '@tanstack/react-router';
import { Bus } from 'lucide-react';
import { PageHeader } from '../../components/kit';
import { ResourceManager, resourceQuery } from '../../components/ResourceManager';

export const Route = createFileRoute('/_app/transport')({
  head: () => ({ meta: [{ title: 'Transport' }] }),
  loader: ({ context }) => context.queryClient.query(resourceQuery('transportRoutes')),
  component: () => (
    <div>
      <PageHeader title="Transport" icon={Bus} subtitle="Routes, vehicles, drivers and seat usage" />
      <ResourceManager resource="transportRoutes" />
    </div>
  ),
});
