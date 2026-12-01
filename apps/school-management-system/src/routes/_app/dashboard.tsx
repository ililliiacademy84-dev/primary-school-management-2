import { createFileRoute, Link } from '@tanstack/react-router';
import { keepPreviousData, useQuery, useSuspenseQuery } from '@tanstack/react-query';
import { useState } from 'react';
import {
  Users, GraduationCap, School, Layers, ClipboardCheck, HeartPulse, Trophy, Receipt, Wallet, TrendingUp, TrendingDown, CalendarRange,
  Banknote, PiggyBank, UserPlus, FileSpreadsheet, IdCard, BarChart3, Bell, Settings, Gauge, ScanFace, MessageSquare, Award, Package, Bus, FileQuestion, BookMarked, Megaphone,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Skeleton } from '@project/components/ui/skeleton';
import { getDashboard } from '../../lib/dashboard.functions';
import { lookupsQuery, sessionQuery } from '../../lib/queries';
import { useI18n } from '../../lib/i18n';
import { canRead, type Module } from '../../lib/roles';
import { money, monthStart, num, todayISO } from '../../lib/format';
import { Panel, StatTile } from '../../components/kit';
import { ScopeFilters, type Scope } from '../../components/ScopeFilters';

export const Route = createFileRoute('/_app/dashboard')({
  head: () => ({ meta: [{ title: 'Dashboard' }] }),
  loader: ({ context }) => context.queryClient.query(lookupsQuery),
  component: Dashboard,
});

const QUICK: { to: string; icon: LucideIcon; module: Module; label: string; tone: string }[] = [
  { to: '/students/new', icon: UserPlus, module: 'students', label: 'Register', tone: 'bg-primary' },
  { to: '/attendance', icon: ClipboardCheck, module: 'attendance', label: 'Attendance', tone: 'bg-success' },
  { to: '/finance', icon: Wallet, module: 'finance', label: 'Fees', tone: 'bg-warning' },
  { to: '/health', icon: HeartPulse, module: 'health', label: 'Health', tone: 'bg-primary' },
  { to: '/playground', icon: Trophy, module: 'playground', label: 'Playground', tone: 'bg-info' },
  { to: '/classes', icon: School, module: 'classes', label: 'Classes', tone: 'bg-zinc-600' },
  { to: '/documents', icon: IdCard, module: 'documents', label: 'ID cards', tone: 'bg-success' },
  { to: '/emis', icon: FileSpreadsheet, module: 'emis', label: 'EMIS', tone: 'bg-info' },
  { to: '/reports', icon: BarChart3, module: 'reports', label: 'Reports', tone: 'bg-warning' },
  { to: '/notifications', icon: Bell, module: 'notifications', label: 'Notices', tone: 'bg-zinc-600' },
  { to: '/biometrics', icon: ScanFace, module: 'attendance', label: 'Face & fingerprint', tone: 'bg-success' },
  { to: '/payroll', icon: Banknote, module: 'payroll', label: 'Payroll', tone: 'bg-primary' },
  { to: '/wallet', icon: PiggyBank, module: 'finance', label: 'Parent wallet', tone: 'bg-info' },
  { to: '/messages', icon: MessageSquare, module: 'messages', label: 'Messages', tone: 'bg-warning' },
  { to: '/certificates', icon: Award, module: 'documents', label: 'Certificates', tone: 'bg-zinc-600' },
  { to: '/inventory', icon: Package, module: 'inventory', label: 'Inventory', tone: 'bg-primary' },
  { to: '/transport', icon: Bus, module: 'transport', label: 'Transport', tone: 'bg-success' },
  { to: '/quizzes', icon: FileQuestion, module: 'academics', label: 'Quizzes', tone: 'bg-info' },
  { to: '/classroom', icon: BookMarked, module: 'classroom', label: 'Diary', tone: 'bg-warning' },
  { to: '/notices', icon: Megaphone, module: 'notices', label: 'Notice board', tone: 'bg-zinc-600' },
  { to: '/admin', icon: Settings, module: 'admin', label: 'Settings', tone: 'bg-primary' },
];

function Dashboard() {
  const { t } = useI18n();
  const { data: session } = useSuspenseQuery(sessionQuery);
  const role = session.actor.role;
  const [scope, setScope] = useState<Scope>({ from: monthStart(todayISO()), to: todayISO() });
  const { data, isLoading } = useQuery({
    queryKey: ['dashboard', scope],
    queryFn: () => getDashboard({ data: scope }),
    placeholderData: keepPreviousData,
  });
  const cur = session.school.currency;

  return (
    <div className="space-y-6">
      <div className="rounded-xl bg-secondary p-3 flex flex-wrap justify-center gap-2">
        {QUICK.filter(q => canRead(role, q.module)).map(q => (
          <Link key={q.to} to={q.to} title={q.label} className={`${q.tone} text-white h-10 w-12 rounded-lg grid place-items-center hover:scale-105 transition-transform shadow`}>
            <q.icon className="h-4 w-4" />
          </Link>
        ))}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold flex items-center gap-2"><Gauge className="h-6 w-6 text-primary" />{t('adminDashboard')}</h1>
      </div>
      <ScopeFilters value={scope} onChange={setScope} />
      {isLoading || !data ? (
        <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-6 gap-4">{Array.from({ length: 12 }, (_, i) => <Skeleton key={i} className="h-28 rounded-xl" />)}</div>
      ) : (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-6 gap-4">
            <StatTile value={num(data.students.total)} label={t('totalStudents')} icon={Users} tone="red" to="/students" moreLabel={t('moreInfo')} />
            <StatTile value={`${num(data.students.male)} / ${num(data.students.female)}`} label={`${t('male')} / ${t('female')}`} icon={Users} tone="dark" to="/reports" moreLabel={t('moreInfo')} />
            <StatTile value={num(data.teachers.total)} label={t('totalTeachers')} icon={GraduationCap} tone="blue" to="/staff" moreLabel={t('moreInfo')} />
            <StatTile value={num(data.classrooms)} label={t('classrooms')} icon={School} tone="amber" to="/classes" moreLabel={t('moreInfo')} />
            <StatTile value={num(data.levels)} label={t('levels')} icon={Layers} tone="slate" to="/classes" moreLabel={t('moreInfo')} />
            <StatTile value={`${data.attendance.rate}%`} label={t('attendanceToday')} icon={ClipboardCheck} tone="green" to="/attendance" moreLabel={t('moreInfo')} />
            <StatTile value={num(data.health.open)} label={t('healthCases')} icon={HeartPulse} tone="red" to={canRead(role, 'health') ? '/health' : undefined} moreLabel={t('moreInfo')} />
            <StatTile value={num(data.playground.total)} label={t('playgroundActivities')} icon={Trophy} tone="blue" to="/playground" moreLabel={t('moreInfo')} />
            <StatTile value={data.session} label={t('currentSession')} icon={CalendarRange} tone="slate" to="/classes" moreLabel={t('moreInfo')} />
            {data.finance && <FinanceTiles f={data.finance as FinanceData} cur={cur} />}
          </div>
          <Charts data={data} />
        </>
      )}
    </div>
  );
}

type FinanceData = Record<string, number> & { monthly: { month: string; income: number; expense: number }[] };

function FinanceTiles({ f, cur }: { f: FinanceData; cur: string }) {
  const { t } = useI18n();
  const m = (v: number) => money(v, cur);
  const tiles: [string, string, LucideIcon, 'red' | 'dark' | 'green' | 'amber' | 'blue' | 'slate'][] = [
    [num(f.unpaidInvoices), t('unpaidInvoices'), Receipt, 'red'], [m(f.dues), t('duesAmount'), Banknote, 'amber'],
    [m(f.incomeToday), t('incomeToday'), TrendingUp, 'blue'], [m(f.expenseToday), t('expenseToday'), TrendingDown, 'slate'],
    [m(f.profitToday), t('profitToday'), PiggyBank, 'green'], [m(f.incomeMonth), t('incomeMonth'), TrendingUp, 'green'],
    [m(f.expenseMonth), t('expenseMonth'), TrendingDown, 'amber'], [m(f.profitMonth), t('profitMonth'), PiggyBank, 'dark'],
    [m(f.incomeYear), t('incomeYear'), TrendingUp, 'blue'], [m(f.expenseYear), t('expenseYear'), TrendingDown, 'red'],
    [m(f.profitYear), t('profitYear'), PiggyBank, 'dark'],
  ];
  return <>{tiles.map(([v, l, i, tone]) => <StatTile key={l} value={<span className="text-xl md:text-2xl">{v}</span>} label={l} icon={i} tone={tone} to="/finance" moreLabel={t('moreInfo')} />)}</>;
}

const COLORS = ['hsl(var(--chart-1))', 'hsl(var(--chart-2))', 'hsl(var(--chart-3))', 'hsl(var(--chart-4))', 'hsl(var(--chart-5))'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function Charts({ data }: { data: Awaited<ReturnType<typeof getDashboard>> }) {
  const { t } = useI18n();
  const gender = [{ name: t('male'), value: data.students.male }, { name: t('female'), value: data.students.female }];
  const health = [
    { name: 'Incidents', value: data.health.incidents }, { name: 'Allergies', value: data.health.allergies },
    { name: 'Exams', value: data.health.exams }, { name: 'Conditions', value: data.health.conditions },
  ];
  const fin = data.finance as FinanceData | null;
  return (
    <div className="grid lg:grid-cols-3 gap-4">
      <Panel title={t('byGrade')} className="lg:col-span-2">
        <div className="h-64">
          <ResponsiveContainer>
            <BarChart data={data.byGrade}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="grade" tick={{ fontSize: 11 }} /><YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
              <Tooltip /><Legend />
              <Bar dataKey="male" name={t('male')} fill={COLORS[1]} radius={[4, 4, 0, 0]} />
              <Bar dataKey="female" name={t('female')} fill={COLORS[0]} radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Panel>
      <Panel title={t('genderSplit')}>
        <div className="h-64">
          <ResponsiveContainer>
            <PieChart>
              <Pie data={gender} dataKey="value" nameKey="name" innerRadius={55} outerRadius={85} paddingAngle={3}>
                {gender.map((_, i) => <Cell key={i} fill={COLORS[(i + 1) % 2]} />)}
              </Pie>
              <Tooltip /><Legend />
            </PieChart>
          </ResponsiveContainer>
        </div>
      </Panel>
      <Panel title={t('attendanceTrend')} className="lg:col-span-2">
        <div className="h-60">
          <ResponsiveContainer>
            <AreaChart data={data.attendanceTrend}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="date" tick={{ fontSize: 10 }} tickFormatter={d => String(d).slice(5)} /><YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
              <Tooltip />
              <Area dataKey="rate" name="%" stroke={COLORS[2]} fill={COLORS[2]} fillOpacity={0.2} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </Panel>
      <Panel title={t('healthOverview')}>
        <div className="h-60">
          <ResponsiveContainer>
            <BarChart data={health} layout="vertical">
              <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} /><YAxis type="category" dataKey="name" width={80} tick={{ fontSize: 11 }} />
              <Tooltip /><Bar dataKey="value" fill={COLORS[0]} radius={[0, 4, 4, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Panel>
      <Panel title={t('enrollmentTrend')} className={fin ? '' : 'lg:col-span-3'}>
        <div className="h-60">
          <ResponsiveContainer>
            <BarChart data={data.enrollmentTrend}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="month" tick={{ fontSize: 10 }} /><YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
              <Tooltip /><Bar dataKey="count" fill={COLORS[1]} radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Panel>
      {fin && (
        <Panel title={t('incomeVsExpense')} className="lg:col-span-2">
          <div className="h-60">
            <ResponsiveContainer>
              <BarChart data={fin.monthly.map(m => ({ ...m, month: MONTHS[Number(m.month) - 1] }))}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="month" tick={{ fontSize: 11 }} /><YAxis tick={{ fontSize: 11 }} />
                <Tooltip /><Legend />
                <Bar dataKey="income" name="Income" fill={COLORS[2]} radius={[4, 4, 0, 0]} />
                <Bar dataKey="expense" name="Expense" fill={COLORS[0]} radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>
      )}
    </div>
  );
}
