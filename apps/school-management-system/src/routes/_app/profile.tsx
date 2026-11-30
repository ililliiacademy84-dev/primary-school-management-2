import { createFileRoute, useRouteContext } from '@tanstack/react-router';
import { useSuspenseQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { toast } from 'sonner';
import { updateProfile } from 'zitejs/auth';
import { UserRound } from 'lucide-react';
import { Button } from '@project/components/ui/button';
import { Input } from '@project/components/ui/input';
import { sessionQuery } from '../../lib/queries';
import { LANGUAGES, useI18n, type Lang } from '../../lib/i18n';
import { Field, PageHeader, Panel } from '../../components/kit';
import { Pick } from '../../components/ScopeFilters';

export const Route = createFileRoute('/_app/profile')({
  head: () => ({ meta: [{ title: 'My profile' }] }),
  component: Profile,
});

function Profile() {
  const { user } = useRouteContext({ from: '/_app' });
  const { data: session } = useSuspenseQuery(sessionQuery);
  const { t, lang, setLang } = useI18n();
  const [first, setFirst] = useState(user.firstName ?? '');
  const [last, setLast] = useState(user.lastName ?? '');
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    const { error } = await updateProfile({ firstName: first, lastName: last });
    setBusy(false);
    if (error) toast.error('Could not save your name');
    else toast.success(t('saved'));
  };
  return (
    <div className="max-w-2xl">
      <PageHeader title={t('profile')} icon={UserRound} />
      <Panel>
        <div className="flex items-center gap-4 mb-5">
          <div className="h-14 w-14 rounded-full bg-primary text-primary-foreground grid place-items-center text-lg font-bold">{(first || user.email).slice(0, 1).toUpperCase()}</div>
          <div><div className="font-semibold">{user.email}</div><div className="text-sm text-muted-foreground">{session.actor.role}</div></div>
        </div>
        <div className="grid sm:grid-cols-2 gap-4">
          <Field label="First name"><Input value={first} onChange={e => setFirst(e.target.value)} /></Field>
          <Field label="Last name"><Input value={last} onChange={e => setLast(e.target.value)} /></Field>
          <Field label={t('language')}><Pick value={lang} onChange={v => v && setLang(v as Lang)} placeholder={t('language')} className="w-full" options={LANGUAGES.map(l => ({ id: l.code, name: l.label }))} /></Field>
        </div>
        <p className="text-xs text-muted-foreground mt-4">You sign in with a one-time code sent to your email, so there is no password to manage.</p>
        <div className="flex justify-end mt-4"><Button disabled={busy} onClick={save}>{t('save')}</Button></div>
      </Panel>
    </div>
  );
}
