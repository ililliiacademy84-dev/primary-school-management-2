import { useQuery } from '@tanstack/react-query';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@project/components/ui/select';
import { lookupsQuery } from '../lib/queries';
import { useI18n } from '../lib/i18n';
import { DateField } from './kit';

export type Scope = { yearId?: string; levelId?: string; gradeId?: string; classId?: string; from: string; to: string };

export function Pick({ value, onChange, placeholder, options, allLabel, className = 'w-40' }: {
  value?: string; onChange: (v?: string) => void; placeholder: string; options: { id: string; name: string }[]; allLabel?: string; className?: string;
}) {
  return (
    <Select value={value ?? '__all'} onValueChange={v => onChange(v === '__all' ? undefined : v)}>
      <SelectTrigger className={className}><SelectValue placeholder={placeholder} /></SelectTrigger>
      <SelectContent>
        {allLabel && <SelectItem value="__all">{allLabel}</SelectItem>}
        {options.map(o => <SelectItem key={o.id} value={o.id}>{o.name}</SelectItem>)}
      </SelectContent>
    </Select>
  );
}

export function ScopeFilters({ value, onChange, dates = true }: { value: Scope; onChange: (s: Scope) => void; dates?: boolean }) {
  const { t } = useI18n();
  const { data } = useQuery(lookupsQuery);
  if (!data) return null;
  const grades = data.grades.filter(g => !value.levelId || g.levelId === value.levelId);
  const classes = data.classes.filter(c => (!value.yearId || c.yearId === value.yearId) && (!value.levelId || c.levelId === value.levelId) && (!value.gradeId || c.gradeId === value.gradeId));
  return (
    <div className="flex flex-wrap items-center gap-2 bg-card border border-border rounded-xl p-3">
      <Pick value={value.yearId} onChange={v => onChange({ ...value, yearId: v, classId: undefined })} placeholder={t('year')} allLabel={`${t('year')}: ${t('all')}`} options={data.years} />
      <Pick value={value.levelId} onChange={v => onChange({ ...value, levelId: v, gradeId: undefined, classId: undefined })} placeholder={t('level')} allLabel={`${t('level')}: ${t('all')}`} options={data.levels.map(l => ({ id: l.id, name: l.code }))} />
      <Pick value={value.gradeId} onChange={v => onChange({ ...value, gradeId: v, classId: undefined })} placeholder={t('grade')} allLabel={`${t('grade')}: ${t('all')}`} options={grades} />
      <Pick value={value.classId} onChange={v => onChange({ ...value, classId: v })} placeholder={t('class')} allLabel={`${t('class')}: ${t('all')}`} options={classes} />
      {dates && (
        <div className="flex items-center gap-2 ms-auto">
          <span className="text-xs text-muted-foreground">{t('from')}</span>
          <div className="w-40"><DateField value={value.from} onChange={v => v && onChange({ ...value, from: v })} /></div>
          <span className="text-xs text-muted-foreground">{t('to')}</span>
          <div className="w-40"><DateField value={value.to} onChange={v => v && onChange({ ...value, to: v })} /></div>
        </div>
      )}
    </div>
  );
}
