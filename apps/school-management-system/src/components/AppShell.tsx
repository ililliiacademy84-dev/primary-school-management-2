import { useEffect, useState, type ReactNode } from 'react';
import { recordLogin } from '../lib/control.functions';
import { Link, useLocation, useNavigate } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { logout } from 'zitejs/auth';
import {
  Bell, CalendarRange, ClipboardCheck, FileSpreadsheet, GraduationCap, HeartPulse, IdCard, LayoutDashboard, LogOut, Menu,
  School, Search, ClipboardList, UsersRound, QrCode, BookOpen, Package, Banknote, Bus, UserPlus, Megaphone, Video, Building2, BookMarked, Award, Inbox, Settings, UserRound, Users, Wallet, Trophy, BarChart3, Home, Languages, MessageSquare, FileQuestion, PiggyBank, Fingerprint, Globe, Workflow, ScanFace, BedDouble, ShieldAlert, Handshake, DoorOpen, NotebookPen, Boxes, Landmark, HeartHandshake, Receipt, SlidersHorizontal,
  Eye } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { cn } from '@project/components/lib/utils';
import { Sheet, SheetContent } from '@project/components/ui/sheet';
import { Popover, PopoverContent, PopoverTrigger } from '@project/components/ui/popover';
import { Button } from '@project/components/ui/button';
import { canRead, FAMILY_MODULES, type Module } from '../lib/roles';
import { LANGUAGES, useI18n, type Lang, type TKey } from '../lib/i18n';
import type { getSession } from '../lib/core.functions';
import { notificationsQuery } from '../lib/queries';

type Session = Awaited<ReturnType<typeof getSession>>;

const NAV: { to: string; key: TKey; icon: LucideIcon; module: Module | 'portal' }[] = [
  { to: '/dashboard', key: 'dashboard', icon: LayoutDashboard, module: 'dashboard' },
  { to: '/portal', key: 'portal', icon: Home, module: 'portal' },
  { to: '/admissions', key: 'admissions', icon: UserPlus, module: 'admissions' },
  { to: '/students', key: 'students', icon: Users, module: 'students' },
  { to: '/classes', key: 'classes', icon: School, module: 'classes' },
  { to: '/staff', key: 'staff', icon: GraduationCap, module: 'staff' },
  { to: '/attendance', key: 'attendance', icon: ClipboardCheck, module: 'attendance' },
  { to: '/academics', key: 'academics', icon: Award, module: 'academics' },
  { to: '/classroom', key: 'classroom', icon: BookMarked, module: 'classroom' },
  { to: '/tasks', key: 'tasks', icon: ClipboardList, module: 'classroom' },
  { to: '/groups', key: 'groups', icon: UsersRound, module: 'classroom' },
  { to: '/check-in', key: 'qrAttendance', icon: QrCode, module: 'attendance' },
  { to: '/yearbook', key: 'yearbook', icon: BookOpen, module: 'classroom' },
  { to: '/online-classes', key: 'onlineClasses', icon: Video, module: 'online' },
  { to: '/requests', key: 'requests', icon: Inbox, module: 'leave' },
  { to: '/modules/examtools', key: 'examtools', icon: FileQuestion, module: 'academics' },
  { to: '/modules/support', key: 'support', icon: HeartHandshake, module: 'students' },
  { to: '/modules/supervision', key: 'supervision', icon: Eye, module: 'supervision' },
  { to: '/modules/lessons', key: 'lessons', icon: NotebookPen, module: 'lessons' },
  { to: '/modules/behaviour', key: 'behaviour', icon: ShieldAlert, module: 'behaviour' },
  { to: '/modules/meetings', key: 'meetings', icon: Handshake, module: 'meetings' },
  { to: '/modules/library', key: 'library', icon: BookOpen, module: 'library' },
  { to: '/modules/hostel', key: 'hostel', icon: BedDouble, module: 'hostel' },
  { to: '/modules/frontdesk', key: 'frontdesk', icon: DoorOpen, module: 'frontdesk' },
  { to: '/health', key: 'health', icon: HeartPulse, module: 'health' },
  { to: '/playground', key: 'playground', icon: Trophy, module: 'playground' },
  { to: '/finance', key: 'finance', icon: Wallet, module: 'finance' },
  { to: '/modules/fees', key: 'fees', icon: Receipt, module: 'finance' },
  { to: '/payroll', key: 'payroll', icon: Banknote, module: 'payroll' },
  { to: '/modules/accounts', key: 'accounts', icon: Landmark, module: 'accounts' },
  { to: '/modules/assets', key: 'assets', icon: Boxes, module: 'assets' },
  { to: '/inventory', key: 'inventory', icon: Package, module: 'inventory' },
  { to: '/transport', key: 'transport', icon: Bus, module: 'transport' },
  { to: '/documents', key: 'documents', icon: IdCard, module: 'documents' },
  { to: '/emis', key: 'emis', icon: FileSpreadsheet, module: 'emis' },
  { to: '/reports', key: 'reports', icon: BarChart3, module: 'reports' },
  { to: '/notices', key: 'noticeBoard', icon: Megaphone, module: 'notices' },
  { to: '/notifications', key: 'notifications', icon: Bell, module: 'notifications' },
  { to: '/messages', key: 'messages', icon: MessageSquare, module: 'messages' },
  { to: '/quizzes', key: 'quizzes', icon: FileQuestion, module: 'academics' },
  { to: '/certificates', key: 'certificates', icon: Award, module: 'documents' },
  { to: '/wallet', key: 'wallet', icon: PiggyBank, module: 'finance' },
  { to: '/biometrics', key: 'biometrics', icon: ScanFace, module: 'attendance' },
  { to: '/devices', key: 'devices', icon: Fingerprint, module: 'attendance' },
  { to: '/website', key: 'website', icon: Globe, module: 'admin' },
  { to: '/automations', key: 'automations', icon: Workflow, module: 'admin' },
  { to: '/campuses', key: 'campuses', icon: Building2, module: 'campuses' },
  { to: '/control-center', key: 'controlCenter', icon: SlidersHorizontal, module: 'admin' },
  { to: '/admin', key: 'admin', icon: Settings, module: 'admin' },
];


function Sidebar({ session, onNavigate }: { session: Session; onNavigate?: () => void }) {
  const { t } = useI18n();
  const { pathname } = useLocation();
  const role = session.actor.role;
  useEffect(() => {
    // Record one login-history entry per browser session.
    if (sessionStorage.getItem('loginRecorded')) return;
    sessionStorage.setItem('loginRecorded', '1');
    recordLogin({ data: { device: navigator.userAgent.slice(0, 300) } }).catch(() => sessionStorage.removeItem('loginRecorded'));
  }, []);
  const family = role === 'Parent' || role === 'Student';
  const items = NAV.filter(n => (n.module === 'portal' ? family : family ? FAMILY_MODULES.includes(n.module as Module) || n.to === '/check-in' : canRead(role, n.module as Module)));
  return (
    <div className="h-full flex flex-col bg-sidebar text-sidebar-foreground">
      <div className="h-3 bg-[radial-gradient(circle,hsl(var(--primary))_1.5px,transparent_2px)] [background-size:12px_6px] opacity-70" />
      <div className="flex items-center gap-3 px-5 py-5 border-b border-sidebar-border">
        {session.school.logo ? (
          <img src={session.school.logo} alt="" className="h-11 w-11 rounded-full object-cover bg-white" />
        ) : (
          <div className="h-11 w-11 rounded-full bg-primary text-primary-foreground grid place-items-center"><GraduationCap className="h-6 w-6" /></div>
        )}
        <div className="min-w-0">
          <div className="text-sm font-bold text-white truncate">{session.school.name}</div>
          <div className="text-xs flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-success" />{role}</div>
        </div>
      </div>
      <div className="px-5 pt-4 pb-2 text-[10px] uppercase tracking-[0.18em] text-sidebar-foreground/50">{t('mainNav')}</div>
      <nav className="flex-1 overflow-y-auto px-3 pb-4 space-y-0.5">
        {items.map(n => {
          const active = pathname === n.to || pathname.startsWith(`${n.to}/`);
          return (
            <Link
              key={n.to} to={n.to} onClick={onNavigate}
              className={cn('flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors',
                active ? 'bg-sidebar-primary text-white font-semibold shadow-sm' : 'hover:bg-sidebar-accent hover:text-white')}
            >
              <n.icon className="h-4 w-4" />
              {t(n.key)}
            </Link>
          );
        })}
      </nav>
      <div className="border-t border-sidebar-border p-3 space-y-0.5">
        <Link to="/profile" onClick={onNavigate} className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm hover:bg-sidebar-accent hover:text-white">
          <UserRound className="h-4 w-4" /> {session.actor.name}
        </Link>
        <button onClick={() => logout()} className="w-full flex items-center gap-3 rounded-lg px-3 py-2 text-sm hover:bg-sidebar-accent hover:text-white">
          <LogOut className="h-4 w-4 rtl:rotate-180" /> {t('logout')}
        </button>
      </div>
    </div>
  );
}

function Bell_({ }: object) {
  const { t } = useI18n();
  const { data } = useQuery(notificationsQuery);
  const navigate = useNavigate();
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button className="relative h-9 w-9 grid place-items-center rounded-full hover:bg-white/10" aria-label={t('notifications')}>
          <Bell className="h-5 w-5" />
          {!!data?.unread && (
            <span className="absolute -top-0.5 -end-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-primary text-[10px] font-bold grid place-items-center">{data.unread}</span>
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 p-0">
        <div className="px-4 py-3 border-b border-border font-semibold text-sm">{t('notifications')}</div>
        <div className="max-h-80 overflow-y-auto">
          {(data?.items ?? []).slice(0, 8).map(n => (
            <button key={n.id} onClick={() => navigate({ to: n.link ?? '/notifications' })} className="w-full text-start px-4 py-2.5 border-b border-border hover:bg-muted">
              <div className={cn('text-sm', !n.read && 'font-semibold')}>{n.title}</div>
              <div className="text-xs text-muted-foreground line-clamp-2">{n.message}</div>
            </button>
          ))}
          {!data?.items.length && <div className="p-6 text-center text-sm text-muted-foreground">{t('noData')}</div>}
        </div>
        <Link to="/notifications" className="block text-center text-xs font-medium text-primary py-2">{t('moreInfo')}</Link>
      </PopoverContent>
    </Popover>
  );
}

export function AppShell({ session, children }: { session: Session; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const navigate = useNavigate();
  const { t, lang, setLang } = useI18n();
  const role = session.actor.role;
  const staff = !!session.actor.staffId;
  return (
    <div className="min-h-screen flex bg-background">
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen no-print"><Sidebar session={session} /></aside>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="left" className="p-0 w-72 border-0"><Sidebar session={session} onNavigate={() => setOpen(false)} /></SheetContent>
      </Sheet>
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 bg-secondary text-secondary-foreground no-print">
          <div className="h-14 px-3 md:px-6 flex items-center gap-2 md:gap-4">
            <Button size="icon" variant="ghost" className="lg:hidden text-white hover:bg-white/10 hover:text-white" onClick={() => setOpen(true)}><Menu className="h-5 w-5" /></Button>
            {staff && canRead(role, 'students') && (
              <form
                className="hidden md:flex items-center bg-white/10 rounded-lg overflow-hidden"
                onSubmit={e => { e.preventDefault(); navigate({ to: '/students', search: { q } }); }}
              >
                <input value={q} onChange={e => setQ(e.target.value)} placeholder={t('searchStudent')} className="bg-transparent px-3 py-1.5 text-sm placeholder:text-white/60 outline-none w-56" />
                <button className="bg-primary h-8 w-9 grid place-items-center"><Search className="h-4 w-4" /></button>
              </form>
            )}
            <div className="flex-1" />
            <label className="flex items-center gap-1.5 text-sm bg-primary/90 rounded-lg px-2.5 py-1.5">
              <Languages className="h-4 w-4" />
              <select value={lang} onChange={e => setLang(e.target.value as Lang)} className="bg-transparent outline-none text-white [&>option]:text-foreground">
                {LANGUAGES.map(l => <option key={l.code} value={l.code}>{l.label}</option>)}
              </select>
            </label>
            {session.currentYear && (
              <span className="hidden sm:flex items-center gap-1.5 text-sm bg-white/10 rounded-lg px-2.5 py-1.5"><CalendarRange className="h-4 w-4" />{session.currentYear.name}</span>
            )}
            <Bell_ />
            <span className="hidden md:inline text-sm text-white/80">{session.actor.name}</span>
          </div>
        </header>
        <main className="flex-1 p-4 md:p-6 lg:p-8 max-w-[1600px] w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
