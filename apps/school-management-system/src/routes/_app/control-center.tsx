import { createFileRoute } from '@tanstack/react-router';
import { queryOptions, useMutation, useQuery, useQueryClient, useSuspenseQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { toast } from 'sonner';
import { History, RotateCcw, Save, SlidersHorizontal, Trash2 } from 'lucide-react';
import { Button } from '@project/components/ui/button';
import { Input } from '@project/components/ui/input';
import { Switch } from '@project/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@project/components/ui/tabs';
import { getControlSettings, listLoginHistory, listRecycleBin, purgeRecycleBin, restoreRecord, saveControlSettings } from '../../lib/control.functions';
import { fmtDateTime } from '../../lib/format';
import { Confirm, Field, PageHeader, Panel } from '../../components/kit';
import { DataTable } from '../../components/DataTable';
import { ExcelImport } from '../../components/ExcelImport';

const settingsQuery = queryOptions({ queryKey: ['controlSettings'], queryFn: () => getControlSettings() });
const binQuery = queryOptions({ queryKey: ['recycleBin'], queryFn: () => listRecycleBin() });
const loginsQuery = queryOptions({ queryKey: ['loginHistory'], queryFn: () => listLoginHistory() });

export const Route = createFileRoute('/_app/control-center')({
  head: () => ({ meta: [{ title: 'Control Center' }] }),
  loader: ({ context }) => context.queryClient.query(settingsQuery),
  component: ControlCenter,
});

function ControlCenter() {
  return (
    <div>
      <PageHeader title="Control Center" icon={SlidersHorizontal} subtitle="School policies, recycle bin, login history and spreadsheet import" />
      <Tabs defaultValue="settings">
        <TabsList className="flex-wrap h-auto">
          <TabsTrigger value="settings">Settings</TabsTrigger><TabsTrigger value="bin">Recycle bin</TabsTrigger>
          <TabsTrigger value="logins">Login history</TabsTrigger><TabsTrigger value="import">Excel import</TabsTrigger>
        </TabsList>
        <TabsContent value="settings"><Settings /></TabsContent>
        <TabsContent value="bin"><RecycleBin /></TabsContent>
        <TabsContent value="logins"><Logins /></TabsContent>
        <TabsContent value="import"><ExcelImport /></TabsContent>
      </Tabs>
    </div>
  );
}

const NUMS: [string, string, string][] = [
  ['libraryFinePerDay', 'Library fine per day late', 'Used when a book is returned late'],
  ['libraryLoanDays', 'Default library loan (days)', 'Suggested due date when issuing'],
  ['lateFeeAmount', 'Default late fee', 'Pre-filled on the Late fees tool'],
  ['lateFeeGraceDays', 'Late fee grace days', 'Days after the due date before a late fee'],
  ['lateFeeMax', 'Maximum late fee (0 = none)', 'Cap for per-day late fees'],
  ['recycleBinDays', 'Keep deleted records (days)', 'Older items can be emptied from the bin'],
];

function Settings() {
  const qc = useQueryClient();
  const { data } = useSuspenseQuery(settingsQuery);
  const [v, setV] = useState<Record<string, string>>(data);
  const m = useMutation({
    mutationFn: () => saveControlSettings({ data: v }),
    onSuccess: () => { toast.success('Settings saved'); return qc.invalidateQueries({ queryKey: ['controlSettings'] }); },
    onError: e => toast.error(e.message),
  });
  return (
    <Panel title="School policies">
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4 max-w-5xl">
        {NUMS.map(([k, label, help]) => (
          <Field key={k} label={label}><Input type="number" min={0} value={v[k] ?? ''} onChange={e => setV({ ...v, [k]: e.target.value })} /><p className="text-xs text-muted-foreground mt-1">{help}</p></Field>
        ))}
        <label className="flex items-center gap-3 text-sm"><Switch checked={v.loginHistoryEnabled !== 'false'} onCheckedChange={c => setV({ ...v, loginHistoryEnabled: String(c) })} />Record login history</label>
      </div>
      <Button className="mt-4" disabled={m.isPending} onClick={() => m.mutate()}><Save className="h-4 w-4 me-1" />Save settings</Button>
    </Panel>
  );
}

function RecycleBin() {
  const qc = useQueryClient();
  const { data = [] } = useQuery(binQuery);
  const done = (msg: string) => () => { toast.success(msg); return qc.invalidateQueries(); };
  const restore = useMutation({ mutationFn: (id: string) => restoreRecord({ data: { id } }), onSuccess: done('Restored'), onError: e => toast.error(e.message) });
  const purge = useMutation({ mutationFn: (id?: string) => purgeRecycleBin({ data: { id } }), onSuccess: done('Permanently deleted'), onError: e => toast.error(e.message) });
  return (
    <Panel title="Recycle bin" actions={<Confirm title="Empty old items?" description="Items older than the retention period are deleted for good." onConfirm={() => purge.mutate(undefined)}><Button size="sm" variant="outline"><Trash2 className="h-4 w-4 me-1" />Empty old items</Button></Confirm>}>
      <p className="text-sm text-muted-foreground mb-3">Records deleted from modules like Library, Hostel, Front desk, Accounts, Exam tools and others land here and can be put back.</p>
      <DataTable rows={data} searchText={r => `${r.label} ${r.module} ${r.by}`} placeholder="Search deleted records…" empty="The recycle bin is empty"
        columns={[
          { key: 'l', header: 'Record', cell: r => <span className="font-medium">{r.label}</span>, sort: r => r.label },
          { key: 'm', header: 'From', cell: r => r.module, sort: r => r.module },
          { key: 'b', header: 'Deleted by', cell: r => r.by },
          { key: 'a', header: 'When', cell: r => fmtDateTime(r.at), sort: r => r.at },
          { key: 'x', header: '', cell: r => (
            <div className="flex justify-end gap-1">
              <Button size="sm" variant="ghost" disabled={restore.isPending} onClick={() => restore.mutate(r.id)}><RotateCcw className="h-4 w-4 me-1" />Restore</Button>
              <Confirm title="Delete permanently?" description="This cannot be undone." onConfirm={() => purge.mutate(r.id)}><Button size="icon" variant="ghost" className="text-destructive"><Trash2 className="h-4 w-4" /></Button></Confirm>
            </div>
          ) },
        ]} />
    </Panel>
  );
}

function Logins() {
  const { data = [] } = useQuery(loginsQuery);
  return (
    <Panel title="Login history">
      <DataTable rows={data} searchText={r => `${r.name} ${r.email} ${r.role}`} placeholder="Search by name, email or role…" empty="No sign-ins recorded yet"
        columns={[
          { key: 'a', header: 'When', cell: r => fmtDateTime(r.at), sort: r => r.at },
          { key: 'n', header: 'Name', cell: r => <span className="font-medium">{r.name}</span>, sort: r => r.name },
          { key: 'e', header: 'Email', cell: r => r.email, sort: r => r.email },
          { key: 'r', header: 'Role', cell: r => r.role, sort: r => r.role },
          { key: 'd', header: 'Device', cell: r => <span className="text-xs text-muted-foreground line-clamp-1 max-w-xs inline-block"><History className="h-3 w-3 inline me-1" />{r.device}</span> },
        ]} />
    </Panel>
  );
}
