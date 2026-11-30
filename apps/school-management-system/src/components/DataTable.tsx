import { useMemo, useState, type ReactNode } from 'react';
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Search } from 'lucide-react';
import { Input } from '@project/components/ui/input';
import { Button } from '@project/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@project/components/ui/table';
import { Empty } from './kit';

export type Column<T> = {
  key: string;
  header: string;
  cell: (row: T) => ReactNode;
  sort?: (row: T) => string | number;
  className?: string;
};

export function DataTable<T extends { id: string }>({
  rows, columns, searchText, placeholder = 'Search…', pageSize = 25, onRowClick, toolbar, empty = 'Nothing here yet', initialQuery = '',
}: {
  rows: T[]; columns: Column<T>[]; searchText?: (row: T) => string; placeholder?: string; pageSize?: number;
  onRowClick?: (row: T) => void; toolbar?: ReactNode; empty?: string; initialQuery?: string;
}) {
  const [q, setQ] = useState(initialQuery);
  const [sort, setSort] = useState<{ key: string; dir: 1 | -1 } | null>(null);
  const [page, setPage] = useState(0);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    let out = needle && searchText ? rows.filter(r => searchText(r).toLowerCase().includes(needle)) : rows;
    const col = sort && columns.find(c => c.key === sort.key);
    if (col?.sort) {
      const f = col.sort;
      out = [...out].sort((a, b) => {
        const x = f(a), y = f(b);
        return (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y))) * sort!.dir;
      });
    }
    return out;
  }, [rows, q, sort, columns, searchText]);

  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const cur = Math.min(page, pages - 1);
  const slice = filtered.slice(cur * pageSize, cur * pageSize + pageSize);

  return (
    <div className="bg-card border border-border rounded-xl shadow-sm">
      <div className="flex flex-wrap items-center gap-2 p-3 border-b border-border">
        {searchText && (
          <div className="relative w-full sm:w-72">
            <Search className="absolute start-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input value={q} onChange={e => { setQ(e.target.value); setPage(0); }} placeholder={placeholder} className="ps-8" />
          </div>
        )}
        {toolbar}
      </div>
      <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/50">
              {columns.map(c => (
                <TableHead key={c.key} className={c.className}>
                  {c.sort ? (
                    <button
                      className="inline-flex items-center gap-1 font-semibold"
                      onClick={() => setSort(s => (s?.key === c.key ? { key: c.key, dir: (s.dir * -1) as 1 | -1 } : { key: c.key, dir: 1 }))}
                    >
                      {c.header}
                      {sort?.key === c.key && (sort.dir === 1 ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />)}
                    </button>
                  ) : (
                    <span className="font-semibold">{c.header}</span>
                  )}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {slice.map(r => (
              <TableRow key={r.id} onClick={onRowClick ? () => onRowClick(r) : undefined} className={onRowClick ? 'cursor-pointer' : undefined}>
                {columns.map(c => <TableCell key={c.key} className={c.className}>{c.cell(r)}</TableCell>)}
              </TableRow>
            ))}
          </TableBody>
        </Table>
        {!slice.length && <Empty text={empty} />}
      </div>
      <div className="flex items-center justify-between px-4 py-2 border-t border-border text-xs text-muted-foreground">
        <span>{filtered.length ? `${cur * pageSize + 1}–${Math.min(filtered.length, (cur + 1) * pageSize)} / ${filtered.length}` : '0'}</span>
        <div className="flex items-center gap-1">
          <Button size="icon" variant="ghost" className="h-7 w-7" disabled={cur === 0} onClick={() => setPage(cur - 1)}><ChevronLeft className="h-4 w-4 rtl:rotate-180" /></Button>
          <span>{cur + 1} / {pages}</span>
          <Button size="icon" variant="ghost" className="h-7 w-7" disabled={cur >= pages - 1} onClick={() => setPage(cur + 1)}><ChevronRight className="h-4 w-4 rtl:rotate-180" /></Button>
        </div>
      </div>
    </div>
  );
}
