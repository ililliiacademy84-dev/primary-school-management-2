import { createFileRoute } from '@tanstack/react-router';
import { useSuspenseQuery } from '@tanstack/react-query';
import { Bus } from 'lucide-react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@project/components/ui/tabs';
import { PageHeader } from '../../components/kit';
import { ResourceManager, resourceQuery } from '../../components/ResourceManager';
import { DriverTrip, LiveBuses } from '../../components/BusTracking';
import { sessionQuery } from '../../lib/queries';

export const Route = createFileRoute('/_app/transport')({
  head: () => ({ meta: [{ title: 'Transport' }] }),
  loader: ({ context }) => context.queryClient.query(resourceQuery('transportRoutes')),
  component: Transport,
});

function Transport() {
  const { data: session } = useSuspenseQuery(sessionQuery);
  const driver = ['Driver', 'Transport Manager', 'Super Administrator', 'Director'].includes(String(session.actor.role));
  return (
    <div>
      <PageHeader title="Transport" icon={Bus} subtitle="Routes, vehicles, drivers, seat usage and live bus tracking" />
      <Tabs defaultValue={session.actor.role === 'Driver' ? 'driver' : 'live'}>
        <TabsList className="flex-wrap h-auto">
          <TabsTrigger value="live">Live buses</TabsTrigger>
          {driver && <TabsTrigger value="driver">Driver</TabsTrigger>}
          <TabsTrigger value="routes">Routes</TabsTrigger>
        </TabsList>
        <TabsContent value="live"><LiveBuses /></TabsContent>
        {driver && <TabsContent value="driver"><DriverTrip /></TabsContent>}
        <TabsContent value="routes"><ResourceManager resource="transportRoutes" /></TabsContent>
      </Tabs>
    </div>
  );
}
