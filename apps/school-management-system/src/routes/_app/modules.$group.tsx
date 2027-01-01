import { createFileRoute, notFound } from '@tanstack/react-router';
import { useSuspenseQuery } from '@tanstack/react-query';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@project/components/ui/tabs';
import { GROUPS, type GroupKey } from '../../lib/modules';
import { RESOURCES, type Row } from '../../lib/resources';
import { money } from '../../lib/format';
import { PageHeader, StatTile } from '../../components/kit';
import { ResourceManager, resourceQuery } from '../../components/ResourceManager';
import { LibraryDesk, ReturnButton } from '../../components/LibraryDesk';
import { PaperBuilder, SeatingGenerator } from '../../components/ExamTools';
import { FamilyVouchers, LateFees, PaymentUploads, familyQuery, uploadsQuery } from '../../components/FeeTools';

export const Route = createFileRoute('/_app/modules/$group')({
  head: ({ params }) => ({ meta: [{ title: GROUPS[params.group as GroupKey]?.title ?? 'Module' }] }),
  loader: ({ context, params }) => {
    const g = GROUPS[params.group as GroupKey];
    if (!g) throw notFound();
    const extra = params.group === 'fees' ? [context.queryClient.query(familyQuery), context.queryClient.query(uploadsQuery)] : [];
    return Promise.all([...g.tabs.map(t => context.queryClient.query(resourceQuery(t))), ...extra]);
  },
  component: Hub,
});

function Hub() {
  const { group } = Route.useParams();
  const g = GROUPS[group as GroupKey];
  const isLib = group === 'library';
  const isExam = group === 'examtools';
  const isFees = group === 'fees';
  return (
    <div>
      <PageHeader title={g.title} icon={g.icon} subtitle={g.subtitle} />
      <Stats group={group as GroupKey} />
      <Tabs key={group} defaultValue={isLib ? 'desk' : isFees ? 'family' : g.tabs[0]}>
        <TabsList className="flex-wrap h-auto">
          {isLib && <TabsTrigger value="desk">Issue & return desk</TabsTrigger>}
          {isFees && <TabsTrigger value="family">Family vouchers</TabsTrigger>}
          {isFees && <TabsTrigger value="uploads">Uploaded receipts</TabsTrigger>}
          {isFees && <TabsTrigger value="late">Late fees</TabsTrigger>}
          {isExam && <TabsTrigger value="builder">Paper builder</TabsTrigger>}
          {isExam && <TabsTrigger value="seating">Seating generator</TabsTrigger>}
          {g.tabs.map(t => <TabsTrigger key={t} value={t}>{RESOURCES[t].title}</TabsTrigger>)}
        </TabsList>
        {isLib && <TabsContent value="desk"><LibraryDesk /></TabsContent>}
        {isFees && <TabsContent value="family"><FamilyVouchers /></TabsContent>}
        {isFees && <TabsContent value="uploads"><PaymentUploads /></TabsContent>}
        {isFees && <TabsContent value="late"><LateFees /></TabsContent>}
        {isExam && <TabsContent value="builder"><PaperBuilder /></TabsContent>}
        {isExam && <TabsContent value="seating"><SeatingGenerator /></TabsContent>}
        {g.tabs.map(t => (
          <TabsContent key={t} value={t}>
            <ResourceManager resource={t}
              rowActions={t === 'libraryIssues' ? (r: Row) => (r.status === 'Issued' ? <ReturnButton id={r.id} /> : null) : undefined} />
          </TabsContent>
        ))}
      </Tabs>
    </div>
  );
}

function Stats({ group }: { group: GroupKey }) {
  const g = GROUPS[group];
  const { data: a } = useSuspenseQuery(resourceQuery(g.tabs[0]));
  const { data: b } = useSuspenseQuery(resourceQuery(g.tabs[1] ?? g.tabs[0]));
  const sum = (rows: Row[], k: string) => rows.reduce((t, r) => t + Number(r[k] ?? 0), 0);
  const today = new Date().toISOString().slice(0, 10);
  const tiles: [string, string][] = ({
    library: [[String(sum(a.rows, 'totalCopies')), 'Total copies'], [String(sum(a.rows, 'availableCopies')), 'Available'],
      [String(b.rows.filter(r => r.status === 'Issued').length), 'Currently issued'], [String(b.rows.filter(r => r.status === 'Issued' && String(r.dueDate) < today && r.dueDate).length), 'Overdue']],
    hostel: [[String(a.rows.length), 'Rooms'], [String(sum(a.rows, 'beds')), 'Beds'], [String(b.rows.filter(r => r.status === 'Resident').length), 'Residents'], [String(b.rows.filter(r => r.status === 'On out-pass').length), 'On out-pass']],
    behaviour: [[String(a.rows.length), 'Incidents'], [String(a.rows.filter(r => r.type === 'Positive').length), 'Positive'], [String(a.rows.filter(r => r.type === 'Negative').length), 'Negative'], [String(sum(a.rows, 'points')), 'Net points']],
    meetings: [[String(a.rows.length), 'Meetings'], [String(a.rows.filter(r => r.status === 'Requested').length), 'Requests'], [String(a.rows.filter(r => r.status === 'Scheduled').length), 'Scheduled'], [String(a.rows.filter(r => r.status === 'Completed').length), 'Completed']],
    frontdesk: [[String(a.rows.filter(r => String(r.checkIn).startsWith(today)).length), 'Visitors today'], [String(a.rows.filter(r => r.checkIn && !r.checkOut).length), 'Still inside'], [String(b.rows.length), 'Postal records'], [String(a.rows.length), 'All visitors']],
    lessons: [[String(a.rows.length), 'Lesson plans'], [String(a.rows.filter(r => r.status === 'Submitted').length), 'Awaiting approval'], [String(b.rows.length), 'Syllabus topics'],
      [`${b.rows.length ? Math.round((sum(b.rows, 'completion') / b.rows.length) * 100) : 0}%`, 'Avg. coverage']],
    assets: [[String(a.rows.length), 'Assets'], [money(sum(a.rows, 'value')), 'Total value'], [String(a.rows.filter(r => r.condition === 'Needs repair').length), 'Need repair'], [String(a.rows.filter(r => r.condition === 'Under maintenance').length), 'In maintenance']],
    accounts: [[money(sum(a.rows, 'openingBalance')), 'Opening balances'], [money(sum(b.rows, 'debit')), 'Total debit'], [money(sum(b.rows, 'credit')), 'Total credit'],
      [money(sum(a.rows, 'openingBalance') + sum(b.rows, 'credit') - sum(b.rows, 'debit')), 'Trial balance']],
    examtools: [[String(a.rows.length), 'Questions in bank'], [String(b.rows.length), 'Papers'], [String(b.rows.filter(r => r.status === 'Final').length), 'Final papers'], [String(new Set(a.rows.map(r => r.subject)).size), 'Subjects covered']],
    support: [[String(a.rows.length), 'Support plans'], [String(a.rows.filter(r => r.status === 'Active').length), 'Active'], [String(a.rows.filter(r => r.reviewDate && String(r.reviewDate) <= today && r.status !== 'Closed').length), 'Reviews due'], [String(b.rows.length), 'Learning profiles']],
    fees: [[String(a.rows.filter(r => r.status === 'Pending').length), 'Pending promises'], [String(a.rows.filter(r => r.status === 'Pending' && r.promiseDate && String(r.promiseDate) < today).length), 'Promises overdue'],
      [String(b.rows.filter(r => r.status === 'Active').length), 'Active instalment plans'], [String(b.rows.filter(r => r.status === 'Defaulted').length), 'Defaulted plans']],
    supervision: [[String(a.rows.length), 'Observations'], [`${a.rows.filter(r => r.rating).length ? (sum(a.rows, 'rating') / a.rows.filter(r => r.rating).length).toFixed(1) : '–'}`, 'Avg. rating'],
      [String(b.rows.filter(r => r.status === 'Open' || r.status === 'In progress').length), 'Open coaching goals'], [String(b.rows.filter(r => r.status === 'Achieved').length), 'Goals achieved']],
  } as Record<GroupKey, [string, string][]>)[group];
  const tones = ['blue', 'green', 'amber', 'red'] as const;
  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
      {tiles.map(([v, l], i) => <StatTile key={l} value={v} label={l} icon={g.icon} tone={tones[i]} />)}
    </div>
  );
}
