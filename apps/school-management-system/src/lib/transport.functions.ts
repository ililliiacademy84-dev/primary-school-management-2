import { z } from 'zod';
import { signedInFn, ZiteError } from 'zitejs/start';
import { zite } from 'zitejs/db';
import { audit, getActor, requireRead, today } from './actor.server';
import { canRead } from './roles';

const DRIVER_ROLES = ['Driver', 'Transport Manager', 'Super Administrator', 'Director'];
const FRESH_MS = 10 * 60_000;

const view = (r: { id: string; routeName?: string | null; latitude?: number | null; longitude?: number | null; speedKmh?: number | null; recordedAt?: string | null; driverName?: string | null; tripStatus?: string | null }) => {
  const at = r.recordedAt ? Date.parse(r.recordedAt) : 0;
  return {
    route: r.routeName ?? '', lat: r.latitude ?? null, lng: r.longitude ?? null, speed: r.speedKmh ?? 0, at: r.recordedAt ?? '',
    driver: r.driverName ?? '', live: r.tripStatus === 'On trip' && Date.now() - at < FRESH_MS,
  };
};

export const listBusLocations = signedInFn({ method: 'GET', description: 'Latest position of every school bus' }).handler(async ({ context }) => {
  await requireRead(context.user, 'transport');
  const { records } = await zite.busLocations.findAll({ limit: 200 });
  return records.map(view);
});

export const pushBusLocation = signedInFn({ method: 'POST', description: "Driver's phone reports the bus position during a trip" })
  .validator(z.object({ route: z.string().min(1), lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180), speed: z.number().min(0).max(300).nullable(), ended: z.boolean() }))
  .handler(async ({ data, context }) => {
    const a = await getActor(context.user);
    if (!a.role || !DRIVER_ROLES.includes(a.role)) throw new ZiteError('FORBIDDEN', 'Only drivers and transport staff can share a bus location');
    const route = await zite.transportRoutes.findOne({ filters: { routeName: data.route }, fields: ['routeName'] });
    if (!route) throw new ZiteError('NOT_FOUND', 'No such route');
    await zite.busLocations.bulkCreate({
      records: [{ routeName: data.route, latitude: data.lat, longitude: data.lng, speedKmh: data.speed ?? 0, recordedAt: new Date().toISOString(), driverName: a.name, tripStatus: data.ended ? 'Ended' : 'On trip' }],
      matchOn: ['routeName'],
    });
    if (data.ended) await audit(a, 'Transport', 'Ended trip', route.id, `${data.route} ${today()}`);
  });

/** Parents and students: the buses their children ride. Staff with transport access get all. */
export const myChildrenBuses = signedInFn({ method: 'GET', description: "Live position of the bus each of the signed-in parent's children rides" }).handler(async ({ context }) => {
  const a = await getActor(context.user);
  if (!a.studentIds.length && !canRead(a.role, 'transport')) return [];
  const students = await Promise.all(a.studentIds.slice(0, 10).map(id => zite.students.findOne({ id, fields: ['fullName', 'busRoute'] })));
  const routes = [...new Set(students.map(s => s?.busRoute).filter((r): r is string => !!r))];
  if (!routes.length) return [];
  const { records } = await zite.busLocations.findAll({ limit: 200 });
  return routes.map(route => {
    const loc = records.find(r => r.routeName === route);
    return { ...(loc ? view(loc) : { route, lat: null, lng: null, speed: 0, at: '', driver: '', live: false }), children: students.filter(s => s?.busRoute === route).map(s => s!.fullName ?? '') };
  });
});
