import type { ReactNode } from 'react';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@project/components/ui/alert-dialog';
import type { LucideIcon } from 'lucide-react';
import { ArrowRight } from 'lucide-react';
import { Link } from '@tanstack/react-router';
import { cn } from '@project/components/lib/utils';
import { Label } from '@project/components/ui/label';
import { DatePicker } from '@project/components/ui/date-picker';
import { fromISO, toISO } from '../lib/format';

export function PageHeader({ title, subtitle, icon: Icon, actions }: { title: string; subtitle?: string; icon?: LucideIcon; actions?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3 mb-6">
      <div className="flex items-center gap-3">
        {Icon && (
          <div className="h-10 w-10 rounded-lg bg-primary/10 text-primary grid place-items-center">
            <Icon className="h-5 w-5" />
          </div>
        )}
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
          {subtitle && <p className="text-sm text-muted-foreground">{subtitle}</p>}
        </div>
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

const TONES = {
  red: 'bg-primary text-primary-foreground',
  dark: 'bg-secondary text-secondary-foreground',
  green: 'bg-success text-white',
  amber: 'bg-warning text-white',
  blue: 'bg-info text-white',
  slate: 'bg-zinc-500 text-white',
} as const;
export type Tone = keyof typeof TONES;

export function StatTile({ value, label, icon: Icon, tone = 'red', to, moreLabel }: {
  value: ReactNode; label: string; icon: LucideIcon; tone?: Tone; to?: string; moreLabel?: string;
}) {
  return (
    <div className={cn('relative overflow-hidden rounded-xl shadow-sm flex flex-col', TONES[tone])}>
      <Icon className="absolute -right-3 top-2 h-20 w-20 opacity-15" strokeWidth={1.5} />
      <div className="px-4 pt-4 pb-3 relative">
        <div className="text-2xl md:text-3xl font-extrabold tabular-nums leading-tight">{value}</div>
        <div className="text-sm font-medium opacity-90 mt-1">{label}</div>
      </div>
      {to ? (
        <Link to={to} className="mt-auto bg-black/15 hover:bg-black/25 transition-colors text-xs py-1.5 text-center flex items-center justify-center gap-1">
          {moreLabel ?? 'More info'} <ArrowRight className="h-3 w-3 rtl:rotate-180" />
        </Link>
      ) : (
        <div className="mt-auto bg-black/15 h-1.5" />
      )}
    </div>
  );
}

export function Panel({ title, children, actions, className }: { title?: string; children: ReactNode; actions?: ReactNode; className?: string }) {
  return (
    <section className={cn('bg-card border border-border rounded-xl shadow-sm', className)}>
      {title && (
        <div className="flex items-center justify-between px-4 py-3 border-b border-border">
          <h2 className="font-semibold text-sm">{title}</h2>
          {actions}
        </div>
      )}
      <div className="p-4">{children}</div>
    </section>
  );
}

export function Field({ label, error, children, className }: { label: string; error?: string; children: ReactNode; className?: string }) {
  return (
    <div className={cn('space-y-1.5', className)}>
      <Label className="text-xs font-medium">{label}</Label>
      {children}
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}

export function DateField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return <DatePicker value={fromISO(value)} onChange={d => onChange(toISO(d))} />;
}

const BADGE: Record<string, string> = {
  Active: 'bg-success/15 text-success', Paid: 'bg-success/15 text-success', Present: 'bg-success/15 text-success', Completed: 'bg-success/15 text-success',
  Resolved: 'bg-success/15 text-success', Done: 'bg-success/15 text-success', Success: 'bg-success/15 text-success', Participated: 'bg-success/15 text-success',
  Partial: 'bg-warning/15 text-warning', Late: 'bg-warning/15 text-warning', Monitoring: 'bg-warning/15 text-warning', 'On Leave': 'bg-warning/15 text-warning',
  Moderate: 'bg-warning/15 text-warning', 'Success With Warnings': 'bg-warning/15 text-warning', Scheduled: 'bg-info/15 text-info', Excused: 'bg-info/15 text-info',
  Unpaid: 'bg-primary/10 text-primary', Absent: 'bg-primary/10 text-primary', Ongoing: 'bg-primary/10 text-primary', High: 'bg-primary/10 text-primary',
  Failed: 'bg-primary/10 text-primary', Missed: 'bg-primary/10 text-primary',
};
export function StatusBadge({ value }: { value: string }) {
  return (
    <span className={cn('inline-flex rounded-md px-2 py-0.5 text-xs font-medium whitespace-nowrap', BADGE[value] ?? 'bg-muted text-muted-foreground')}>
      {value || '—'}
    </span>
  );
}

export function Empty({ text, icon: Icon }: { text: string; icon?: LucideIcon }) {
  return (
    <div className="py-12 text-center text-muted-foreground text-sm flex flex-col items-center gap-2">
      {Icon && <Icon className="h-8 w-8 opacity-40" />}
      {text}
    </div>
  );
}

export function Confirm({ title, description, onConfirm, children, actionLabel = 'Delete' }: {
  title: string; description?: string; onConfirm: () => void; children: ReactNode; actionLabel?: string;
}) {
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>{children}</AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          {description && <AlertDialogDescription>{description}</AlertDialogDescription>}
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction onClick={onConfirm} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">{actionLabel}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
