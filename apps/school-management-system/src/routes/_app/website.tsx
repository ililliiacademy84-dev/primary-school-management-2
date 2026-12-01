import { createFileRoute } from '@tanstack/react-router';
import { Globe } from 'lucide-react';
import { PageHeader } from '../../components/kit';
import { ResourceManager, resourceQuery } from '../../components/ResourceManager';

export const Route = createFileRoute('/_app/website')({
  head: () => ({ meta: [{ title: 'Website management' }] }),
  loader: ({ context }) => context.queryClient.query(resourceQuery('websiteContent')),
  component: () => (
    <div>
      <PageHeader title="Website management" icon={Globe} subtitle="General info, gallery and which classes show on the school website" />
      <ResourceManager resource="websiteContent" defaults={{ section: 'General', visible: true }} />
    </div>
  ),
});
