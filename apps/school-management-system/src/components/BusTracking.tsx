import { useEffect, useRef, useState } from 'react';
import { queryOptions, useMutation, useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Bus, MapPin, Navigation, Square } from 'lucide-react';
import { Button } from '@project/components/ui/button';
import { listBusLocations, myChildrenBuses, pushBusLocation } from '../lib/transport.functions';
import { Empty, Panel } from './kit';
import { Pick } from './ScopeFilters';
import { resourceQuery } from './ResourceManager';

export const busesQuery = queryOptions({ queryKey: ['busLocations'], queryFn: () => listBusLocations(), refetchInterval: 30_000 });
export const childBusesQuery = queryOptions({ queryKey: ['busLocations', 'mine'], queryFn: () => myChildrenBuses(), refetchInterval: 30_000 });

const ago = (at: string) => {
  if (!at) return 'never';
  const m = Math.round((Date.now() - Date.parse(at)) / 60000);
  return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : `${Math.round(m / 60)} h ago`;
};

export function BusMap({ lat, lng }: { lat: number; lng: number }) {
  const d = 0.01;
  const src = `https://www.openstreetmap.org/export/embed.html?bbox=${lng - d},${lat - d},${lng + d},${lat + d}&layer=mapnik&marker=${lat},${lng}`;
  return <iframe title="Bus location" src={src} className="w-full h-64 rounded-lg border" loading="lazy" />;
}

type Loc = { route: string; lat: number | null; lng: number | null; speed: number; at: string; driver: string; live: boolean };

export function BusCard({ b, extra }: { b: Loc; extra?: string }) {
  return (
    <Panel>
      <div className="flex items-center justify-between gap-2 mb-2 flex-wrap">
        <div className="flex items-center gap-2 font-semibold min-w-0"><Bus className="h-4 w-4 shrink-0" /><span className="truncate">{b.route}</span></div>
        <span className={`text-xs px-2 py-0.5 rounded-full ${b.live ? 'bg-success/15 text-success' : 'bg-muted text-muted-foreground'}`}>{b.live ? '● Live' : 'Not on a trip'}</span>
      </div>
      {extra && <p className="text-sm text-muted-foreground mb-2">{extra}</p>}
      {b.lat != null && b.lng != null ? <BusMap lat={b.lat} lng={b.lng} /> : <Empty text="No position shared yet" icon={MapPin} />}
      <p className="text-xs text-muted-foreground mt-2">Updated {ago(b.at)}{b.driver ? ` · ${b.driver}` : ''}{b.live && b.speed ? ` · ${Math.round(b.speed)} km/h` : ''}</p>
    </Panel>
  );
}

export function LiveBuses() {
  const { data = [] } = useQuery(busesQuery);
  if (!data.length) return <Empty text="No bus has shared its location yet. Drivers start a trip from the Driver tab." icon={Bus} />;
  return <div className="grid md:grid-cols-2 gap-4">{data.map(b => <BusCard key={b.route} b={b} />)}</div>;
}

export function DriverTrip() {
  const { data: routes } = useQuery(resourceQuery('transportRoutes'));
  const [route, setRoute] = useState('');
  const [on, setOn] = useState(false);
  const [last, setLast] = useState<{ lat: number; lng: number } | null>(null);
  const watch = useRef<number | null>(null);
  const sentAt = useRef(0);
  const push = useMutation({ mutationFn: (v: Parameters<typeof pushBusLocation>[0]['data']) => pushBusLocation({ data: v }), onError: e => toast.error(e.message) });

  useEffect(() => () => { if (watch.current != null) navigator.geolocation.clearWatch(watch.current); }, []);

  const start = () => {
    if (!('geolocation' in navigator)) return toast.error('This device cannot share its location');
    setOn(true);
    watch.current = navigator.geolocation.watchPosition(p => {
      const v = { lat: p.coords.latitude, lng: p.coords.longitude };
      setLast(v);
      if (Date.now() - sentAt.current < 20_000) return; // send at most every 20 s
      sentAt.current = Date.now();
      push.mutate({ route, ...v, speed: p.coords.speed != null ? p.coords.speed * 3.6 : null, ended: false });
    }, e => { toast.error(`Location error: ${e.message}`); }, { enableHighAccuracy: true, maximumAge: 10_000 });
  };
  const stop = () => {
    if (watch.current != null) navigator.geolocation.clearWatch(watch.current);
    watch.current = null; setOn(false); sentAt.current = 0;
    if (last) push.mutate({ route, ...last, speed: 0, ended: true });
    toast.success('Trip ended');
  };
  return (
    <Panel title="Driver — share bus location">
      <p className="text-sm text-muted-foreground mb-3">Keep this page open on the driver's phone during the trip. The position is sent about every 20 seconds, and parents of children on this route see it in their portal.</p>
      <div className="flex flex-wrap gap-2 items-center mb-3">
        <Pick value={route} onChange={x => setRoute(x ?? '')} placeholder="Choose route" className="w-64" options={(routes?.rows ?? []).map(r => ({ id: String(r.routeName), name: String(r.routeName) }))} />
        {!on ? <Button disabled={!route} onClick={start}><Navigation className="h-4 w-4 me-1" />Start trip</Button>
          : <Button variant="destructive" onClick={stop}><Square className="h-4 w-4 me-1" />End trip</Button>}
      </div>
      {on && <p className="text-sm">{last ? `Sharing: ${last.lat.toFixed(5)}, ${last.lng.toFixed(5)}` : 'Waiting for GPS…'}</p>}
      {last && <div className="mt-3"><BusMap lat={last.lat} lng={last.lng} /></div>}
    </Panel>
  );
}
