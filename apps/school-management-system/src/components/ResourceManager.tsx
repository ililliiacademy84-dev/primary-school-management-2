import { useMemo, useState, type ReactNode } from 'react';
import { queryOptions, useMutation, useQuery, useQueryClient, useSuspenseQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ExternalLink, Plus, Trash2 } from 'lucide-react';
import { Button } from '@project/components/ui/button';
import { Input } from '@project/components/ui/input';
import { Textarea } from '@project/components/ui/textarea';
import { Checkbox } from '@project/components/ui/checkbox';
import { DateTimePicker } from '@project/components/ui/date-picker';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@project/components/ui/dialog';
import { deleteResource, listResource, saveResource, staffOptions } from '../lib/ops.functions';
import { RESOURCES, type FieldDef, type ResourceKey, type Row } from '../lib/resources';
import { fmtDate, fmtDateTime, money } from '../lib/format';
import { DataTable, type Column } from './DataTable';
import { Confirm, DateField, Field, StatusBadge } from './kit';
import { Pick } from './ScopeFilters';

export const resourceQuery = (r: ResourceKey) => queryOptions({ queryKey: ['ops', r], queryFn: () => listResource({ data: { resource: r } }) });
export const staffOptsQuery = queryOptions({ queryKey: ['staff', 'options'], queryFn: () => staffOptions(), staleTime: 60_000 });

const MONEY = ['price', 'cost', 'total', 'basic', 'allowances', 'deductions', 'loanDeduction', 'netPay', 'amount', 'monthlyInstallment', 'balance', 'monthlyFee', 'fine', 'value', 'openingBalance', 'debit', 'credit'];

function display(f: FieldDef, v: Row[string], staff: Map<string, string>): ReactNode {
  if (v == null || v === '') return '—';
  if (f.kind === 'staff') return staff.get(String(v)) ?? '—';
  if (f.kind === 'date') return fmtDate(String(v));
  if (f.kind === 'datetime') return fmtDateTime(String(v));
  if (f.kind === 'checkbox') return v ? 'Yes' : '—';
  if (f.kind === 'select') return <StatusBadge value={String(v)} />;
  if (f.kind === 'url') return <a href={String(v)} target="_blank" rel="noreferrer" onClick={e => e.stopPropagation()} className="text-primary inline-flex items-center gap-1">Open <ExternalLink className="h-3 w-3" /></a>;
  if (f.kind === 'number' && MONEY.includes(f.key)) return money(Number(v));
  return <span className="line-clamp-2">{String(v)}</span>;
}

export function ResourceManager({ resource, toolbar, rowActions, filter, defaults }: {
  resource: ResourceKey; toolbar?: ReactNode; rowActions?: (r: Row) => ReactNode; filter?: (r: Row) => boolean; defaults?: Record<string, Row[string]>;
}) {
  const def = RESOURCES[resource];
  const { data } = useSuspenseQuery(resourceQuery(resource));
  const hasStaff = (def.fields as FieldDef[]).some(f => f.kind === 'staff');
  const { data: staffList } = useQuery({ ...staffOptsQuery, enabled: hasStaff });
  const staff = useMemo(() => new Map((staffList ?? []).map(s => [s.id, s.name])), [staffList]);
  const [edit, setEdit] = useState<Row | 'new' | null>(null);
  const columns = useMemo<Column<Row>[]>(() => [
    ...(def.fields as FieldDef[]).filter(f => f.list).map((f, i) => ({
      key: f.key, header: f.label, className: i > 3 ? 'hidden md:table-cell' : undefined,
      sort: (r: Row) => (f.kind === 'staff' ? staff.get(String(r[f.key])) ?? '' : typeof r[f.key] === 'number' ? (r[f.key] as number) : String(r[f.key] ?? '')),
      cell: (r: Row) => display(f, r[f.key], staff),
    })),
    ...(rowActions ? [{ key: '_a', header: '', cell: (r: Row) => <div onClick={e => e.stopPropagation()}>{rowActions(r)}</div> }] : []),
  ], [def, staff, rowActions]);
  const rows = filter ? data.rows.filter(filter) : data.rows;
  return (
    <>
      <DataTable rows={rows} columns={columns} placeholder={`Search ${def.title.toLowerCase()}`}
        searchText={r => (def.fields as FieldDef[]).map(f => (f.kind === 'staff' ? staff.get(String(r[f.key])) : r[f.key]) ?? '').join(' ')}
        onRowClick={data.canEdit ? r => setEdit(r) : undefined}
        toolbar={<>{toolbar}{data.canEdit && <Button onClick={() => setEdit('new')}><Plus className="h-4 w-4 me-1" />Add {def.singular}</Button>}</>} />
      {edit && <ResourceDialog resource={resource} value={edit === 'new' ? null : edit} defaults={defaults} staff={staffList ?? []} onClose={() => setEdit(null)} />}
    </>
  );
}

function ResourceDialog({ resource, value, defaults, staff, onClose }: {
  resource: ResourceKey; value: Row | null; defaults?: Record<string, Row[string]>; staff: { id: string; name: string }[]; onClose: () => void;
}) {
  const def = RESOURCES[resource];
  const qc = useQueryClient();
  const [v, setV] = useState<Record<string, Row[string]>>(() => value ?? { ...defaults });
  const [err, setErr] = useState<Record<string, string>>({});
  const done = () => { qc.invalidateQueries({ queryKey: ['ops'] }); onClose(); };
  const save = useMutation({
    mutationFn: () => saveResource({ data: { resource, id: value?.id, values: Object.fromEntries((def.fields as FieldDef[]).map(f => [f.key, v[f.key] ?? (f.kind === 'checkbox' ? false : null)])) } }),
    onSuccess: () => { toast.success('Saved'); return done(); },
    onError: e => toast.error(e.message),
  });
  const del = useMutation({ mutationFn: () => deleteResource({ data: { resource, id: value!.id } }), onSuccess: () => { toast.success('Deleted'); return done(); }, onError: e => toast.error(e.message) });
  const submit = () => {
    const e: Record<string, string> = {};
    for (const f of (def.fields as FieldDef[])) if (f.required && (v[f.key] == null || v[f.key] === '')) e[f.key] = 'Required';
    setErr(e);
    if (!Object.keys(e).length) save.mutate();
  };
  return (
    <Dialog open onOpenChange={o => !o && onClose()}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>{value ? 'Edit' : 'Add'} {def.singular}</DialogTitle></DialogHeader>
        <div className="grid sm:grid-cols-2 gap-4">
          {(def.fields as FieldDef[]).filter(f => !(resource === 'salaryPayments' && f.key === 'netPay')).map(f => (
            <Field key={f.key} label={f.label + (f.required ? ' *' : '')} error={err[f.key]} className={f.kind === 'textarea' ? 'sm:col-span-2' : undefined}>
              <Control f={f} value={v[f.key]} staff={staff} onChange={x => setV(p => ({ ...p, [f.key]: x }))} />
            </Field>
          ))}
        </div>
        <div className="flex justify-between gap-2 pt-2">
          {value ? <Confirm title={`Delete this ${def.singular}?`} onConfirm={() => del.mutate()}><Button variant="ghost" className="text-destructive"><Trash2 className="h-4 w-4 me-1" />Delete</Button></Confirm> : <span />}
          <div className="flex gap-2"><Button variant="outline" onClick={onClose}>Cancel</Button><Button disabled={save.isPending} onClick={submit}>Save</Button></div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function Control({ f, value, onChange, staff }: { f: FieldDef; value: Row[string] | undefined; onChange: (v: Row[string]) => void; staff: { id: string; name: string }[] }) {
  const s = value == null ? '' : String(value);
  switch (f.kind) {
    case 'textarea': return <Textarea rows={3} value={s} onChange={e => onChange(e.target.value)} />;
    case 'number': return <Input type="number" value={s} onChange={e => onChange(e.target.value === '' ? null : Number(e.target.value))} />;
    case 'date': return <DateField value={s} onChange={onChange} />;
    case 'datetime': return <DateTimePicker value={s ? new Date(s) : undefined} onChange={d => onChange(d ? d.toISOString() : null)} />;
    case 'checkbox': return <div className="h-10 flex items-center"><Checkbox checked={!!value} onCheckedChange={c => onChange(!!c)} /></div>;
    case 'select': return <Pick value={s || undefined} onChange={x => onChange(x ?? null)} placeholder="Choose" options={(f.options ?? []).map(o => ({ id: o, name: o }))} className="w-full" />;
    case 'staff': return <Pick value={s || undefined} onChange={x => onChange(x ?? null)} placeholder="Choose staff" options={staff} className="w-full" />;
    default: return <Input type={f.kind === 'email' ? 'email' : f.kind === 'phone' ? 'tel' : f.kind === 'url' ? 'url' : 'text'} value={s} onChange={e => onChange(e.target.value)} />;
  }
}
