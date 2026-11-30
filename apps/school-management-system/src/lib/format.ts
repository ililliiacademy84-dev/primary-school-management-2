import { format, parseISO } from 'date-fns';

export const money = (v: number, currency = 'ETB') =>
  `${currency} ${(v ?? 0).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
export const num = (v: number) => (v ?? 0).toLocaleString('en-US');

export const fmtDate = (s?: string | null) => {
  if (!s) return '—';
  try {
    return format(parseISO(s.length === 10 ? `${s}T12:00:00` : s), 'd MMM yyyy');
  } catch {
    return s;
  }
};

/** Today's date (YYYY-MM-DD) in East Africa Time. */
export const todayISO = () => new Date(Date.now() + 3 * 3600_000).toISOString().slice(0, 10);
export const toISO = (d?: Date) => (d ? format(d, 'yyyy-MM-dd') : '');
export const fromISO = (s?: string) => (s ? parseISO(`${s.slice(0, 10)}T12:00:00`) : undefined);
export const monthStart = (iso: string) => `${iso.slice(0, 7)}-01`;
export const addDays = (iso: string, n: number) => toISO(new Date(fromISO(iso)!.getTime() + n * 86400_000));

export const esc = (s: unknown) =>
  String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export function fmtDateTime(v?: string | null) {
  if (!v) return '—';
  const d = new Date(v);
  return isNaN(d.getTime()) ? '—' : d.toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Nairobi' });
}
