import { createFileRoute, Navigate, Outlet, redirect, useLocation } from '@tanstack/react-router';
import { useSuspenseQuery } from '@tanstack/react-query';
import { loginHref } from 'zitejs/start';
import { logout } from 'zitejs/auth';
import { ShieldAlert, UserX } from 'lucide-react';
import { Button } from '@project/components/ui/button';
import { Skeleton } from '@project/components/ui/skeleton';
import { sessionQuery } from '../lib/queries';
import { canRead, type Module } from '../lib/roles';
import { useI18n } from '../lib/i18n';
import { AppShell } from '../components/AppShell';

export const Route = createFileRoute('/_app')({
  ssr: 'data-only',
  beforeLoad: ({ context, location }) => {
    if (!context.user) throw redirect({ href: loginHref(location.href), reloadDocument: true });
    return { user: context.user };
  },
  loader: ({ context }) => context.queryClient.query(sessionQuery),
  pendingComponent: () => (
    <div className="min-h-screen flex">
      <div className="w-64 bg-sidebar hidden md:block" />
      <div className="flex-1 p-8 space-y-4"><Skeleton className="h-10 w-64" /><Skeleton className="h-32 w-full" /><Skeleton className="h-64 w-full" /></div>
    </div>
  ),
  component: Layout,
});

const MODULE_OF: Record<string, Module | 'portal'> = {
  dashboard: 'dashboard', students: 'students', classes: 'classes', staff: 'staff', attendance: 'attendance', health: 'health',
  playground: 'playground', finance: 'finance', documents: 'documents', emis: 'emis', reports: 'reports', notifications: 'notifications',
  admin: 'admin', portal: 'portal', profile: 'portal',
};

function Layout() {
  const { data } = useSuspenseQuery(sessionQuery);
  const { pathname } = useLocation();
  const { t } = useI18n();
  const role = data.actor.role;

  if (!role) {
    return (
      <div className="min-h-screen grid place-items-center p-6 bg-background">
        <div className="max-w-md text-center bg-card border border-border rounded-2xl p-8 shadow-sm">
          <UserX className="h-10 w-10 mx-auto text-primary" />
          <h1 className="text-xl font-bold mt-4">{t('pendingTitle')}</h1>
          <p className="text-sm text-muted-foreground mt-2">{t('pendingBody')}</p>
          <p className="text-xs text-muted-foreground mt-4">{data.actor.email}</p>
          <Button variant="outline" className="mt-6" onClick={() => logout()}>{t('logout')}</Button>
        </div>
      </div>
    );
  }

  const seg = pathname.split('/')[1] ?? '';
  const mod = MODULE_OF[seg];
  const isFamily = role === 'Parent' || role === 'Student';
  const allowed =
    seg === 'profile' || seg === 'notifications'
      ? true
      : mod === 'portal'
        ? isFamily
        : !isFamily && (!mod || canRead(role, mod));

  if (isFamily && seg === 'dashboard') return <Navigate to="/portal" />;

  return (
    <AppShell session={data}>
      {allowed ? (
        <Outlet />
      ) : (
        <div className="py-24 text-center">
          <ShieldAlert className="h-10 w-10 mx-auto text-primary" />
          <h1 className="text-xl font-bold mt-3">Access restricted</h1>
          <p className="text-sm text-muted-foreground">Your role ({role}) cannot open this area.</p>
        </div>
      )}
    </AppShell>
  );
}
