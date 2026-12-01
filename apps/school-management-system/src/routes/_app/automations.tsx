import { createFileRoute } from '@tanstack/react-router';
import { Workflow } from 'lucide-react';
import { PageHeader } from '../../components/kit';
import { ResourceManager, resourceQuery } from '../../components/ResourceManager';

export const Route = createFileRoute('/_app/automations')({
  head: () => ({ meta: [{ title: 'Automation settings' }] }),
  loader: ({ context }) => context.queryClient.query(resourceQuery('automationTasks')),
  component: () => (
    <div>
      <PageHeader title="Automation settings" icon={Workflow} subtitle="Auto fee generation, auto salary generation and other scheduled tasks" />
      <ResourceManager resource="automationTasks" defaults={{ frequency: 'Monthly', enabled: true }} />
    </div>
  ),
});
