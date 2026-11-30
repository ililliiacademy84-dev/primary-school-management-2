import { queryOptions } from '@tanstack/react-query';
import { getLookups, getSession } from './core.functions';

export const sessionQuery = queryOptions({ queryKey: ['session'], queryFn: () => getSession(), staleTime: 60_000 });
export const lookupsQuery = queryOptions({ queryKey: ['lookups'], queryFn: () => getLookups(), staleTime: 60_000 });
import { listNotifications } from './notifications.functions';

export const notificationsQuery = queryOptions({ queryKey: ['notifications'], queryFn: () => listNotifications(), refetchInterval: 60_000 });
