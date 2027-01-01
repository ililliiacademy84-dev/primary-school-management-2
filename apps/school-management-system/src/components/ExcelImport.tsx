import { useMemo, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { FileSpreadsheet, Upload } from 'lucide-react';
import { Button } from '@project/components/ui/button';
import { Input } from '@project/components/ui/input';
import { importResourceRows } from '../lib/control.functions';
import { RESOURCES, RESOURCE_KEYS, type FieldDef, type ResourceKey } from '../lib/resources';
import { Field, Panel } from './kit';
import { Pick } from './ScopeFilters';

type Cell = string | number | boolean | null;
const SKIP = '__skip';
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

async function readFile(file: File): Promise<Cell[][]> {
  if (/\.csv$/i.test(file.name)) {
    const text = await file.text();
    return text.split(/\r?\n/).filter(l => l.trim()).map(l => (l.match(/("([^"]|"")*"|[^,]*)(,|$)/g) ?? []).slice(0, -1).map(c => c.replace(/,$/, '').replace(/^"|"$/g, '').replace(/""/g, '"')));
  }
  const { readSheet } = await import('read-excel-file/browser');
  const data = await readSheet(file);
  return data.map(r => r.map(c => (c instanceof Date ? c.toISOString().slice(0, 10) : (c as Cell))));
}

export function ExcelImport() {
  const qc = useQueryClient();
  const [resource, setResource] = useState<ResourceKey | ''>('');
  const [sheet, setSheet] = useState<Cell[][] | null>(null);
  const [map, setMap] = useState<Record<string, string>>({});
  const fields = resource ? (RESOURCES[resource].fields as FieldDef[]).filter(f => f.kind !== 'staff') : [];
  const headers = (sheet?.[0] ?? []).map(h => String(h ?? ''));

  const autoMatch = (hs: string[], fs: FieldDef[]) => Object.fromEntries(fs.map(f => {
    const i = hs.findIndex(h => norm(h) === norm(f.label) || norm(h) === norm(f.key) || (norm(h).length > 2 && norm(f.label).includes(norm(h))));
    return [f.key, i >= 0 ? String(i) : SKIP];
  }));

  const onFile = async (file?: File) => {
    if (!file) return;
    try {
      const rows = await readFile(file);
      if (rows.length < 2) return toast.error('The file needs a header row and at least one data row');
      setSheet(rows);
      if (resource) setMap(autoMatch(rows[0].map(h => String(h ?? '')), fields));
    } catch (e) { toast.error(`Could not read the file: ${(e as Error).message}`); }
  };

  const rows = useMemo(() => (sheet ?? []).slice(1).map(r => Object.fromEntries(fields.map(f => [f.key, map[f.key] && map[f.key] !== SKIP ? (r[Number(map[f.key])] ?? null) : null]))), [sheet, map, fields]);

  const m = useMutation({
    mutationFn: () => importResourceRows({ data: { resource: resource as ResourceKey, rows: rows.slice(0, 2000) } }),
    onSuccess: r => {
      toast.success(`Imported ${r.imported} row(s)${r.skipped ? `, skipped ${r.skipped}` : ''}`);
      if (r.errors.length) toast.warning(r.errors.slice(0, 5).join('\n'));
      setSheet(null);
      return qc.invalidateQueries({ queryKey: ['ops', resource] });
    },
    onError: e => toast.error(e.message),
  });

  return (
    <Panel title="Import from Excel or CSV">
      <div className="grid sm:grid-cols-2 gap-3 max-w-3xl mb-4">
        <Field label="1. Import into">
          <Pick value={resource} onChange={x => { const k = (x ?? '') as ResourceKey | ''; setResource(k); if (k && sheet) setMap(autoMatch(headers, (RESOURCES[k].fields as FieldDef[]).filter(f => f.kind !== 'staff'))); }}
            placeholder="Choose a module" className="w-full" options={RESOURCE_KEYS.map(k => ({ id: k, name: RESOURCES[k].title }))} />
        </Field>
        <Field label="2. Spreadsheet (.xlsx or .csv, first row = column names)"><Input type="file" accept=".xlsx,.csv" onChange={e => onFile(e.target.files?.[0])} /></Field>
      </div>
      {!resource || !sheet ? (
        <p className="text-sm text-muted-foreground flex items-center gap-2"><FileSpreadsheet className="h-4 w-4" />Choose a module and a file. Columns are matched by name automatically, and you can change any match.</p>
      ) : (
        <>
          <p className="text-sm font-medium mb-2">3. Match columns ({sheet.length - 1} rows found)</p>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3 mb-4">
            {fields.map(f => (
              <Field key={f.key} label={`${f.label}${f.required ? ' *' : ''}`}>
                <Pick value={map[f.key] ?? SKIP} onChange={x => setMap({ ...map, [f.key]: x ?? SKIP })} placeholder="Column" className="w-full"
                  options={[{ id: SKIP, name: '— Don’t import —' }, ...headers.map((h, i) => ({ id: String(i), name: h || `Column ${i + 1}` }))]} />
              </Field>
            ))}
          </div>
          <p className="text-sm font-medium mb-2">Preview</p>
          <div className="overflow-x-auto border rounded-lg mb-4">
            <table className="text-xs w-full">
              <thead><tr className="bg-muted">{fields.map(f => <th key={f.key} className="text-start p-2 whitespace-nowrap">{f.label}</th>)}</tr></thead>
              <tbody>{rows.slice(0, 5).map((r, i) => <tr key={i} className="border-t">{fields.map(f => <td key={f.key} className="p-2 whitespace-nowrap">{String(r[f.key] ?? '')}</td>)}</tr>)}</tbody>
            </table>
          </div>
          {rows.length > 2000 && <p className="text-sm text-destructive mb-2">Only the first 2,000 rows are imported at a time.</p>}
          <Button disabled={m.isPending || fields.some(f => f.required && (map[f.key] ?? SKIP) === SKIP)} onClick={() => m.mutate()}>
            <Upload className="h-4 w-4 me-1" />{m.isPending ? 'Importing…' : `Import ${Math.min(rows.length, 2000)} rows`}
          </Button>
          <p className="text-xs text-muted-foreground mt-2">Rows with missing required values, invalid numbers, dates not written as YYYY-MM-DD, or unknown choices are skipped and listed afterwards.</p>
        </>
      )}
    </Panel>
  );
}
