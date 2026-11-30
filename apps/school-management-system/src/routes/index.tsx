import { createFileRoute, redirect } from '@tanstack/react-router';
import { loginWithRedirect } from 'zitejs/auth';
import { GraduationCap, Languages, LogIn } from 'lucide-react';
import { Button } from '@project/components/ui/button';
import { LANGUAGES, useI18n, type Lang } from '../lib/i18n';

const SCHOOL_IMG = 'https://images.fillout.com/941902/igwywl2upi/generated-images/2vGvPhomsaBnEje14SBaDt/img_AOnD8L945eDmRBJ-.jpg';
const BUS_IMG = 'https://images.fillout.com/941902/igwywl2upi/generated-images/bnn5a2eh9ajYJZQ51ZoQkb/img_GPH3oHxMDhxFaSQ1.jpg';

export const Route = createFileRoute('/')({
  beforeLoad: ({ context }) => {
    if (context.user) throw redirect({ to: '/dashboard' });
  },
  head: () => ({ meta: [{ title: 'Sign in · School Management System' }] }),
  component: Welcome,
});

function Welcome() {
  const { t, lang, setLang } = useI18n();
  return (
    <div className="min-h-screen bg-gradient-to-b from-accent via-background to-background flex flex-col">
      <header className="px-6 md:px-10 py-5 flex items-center justify-between">
        <div className="flex items-center gap-2 font-bold">
          <div className="h-9 w-9 rounded-full bg-primary text-primary-foreground grid place-items-center"><GraduationCap className="h-5 w-5" /></div>
          School Management System
        </div>
        <label className="flex items-center gap-2 text-sm">
          <Languages className="h-4 w-4" />
          <select value={lang} onChange={e => setLang(e.target.value as Lang)} className="bg-transparent outline-none">
            {LANGUAGES.map(l => <option key={l.code} value={l.code}>{l.label}</option>)}
          </select>
        </label>
      </header>
      <main className="flex-1 grid lg:grid-cols-[1fr_minmax(340px,420px)_1fr] gap-6 items-end px-6 md:px-10 pb-10">
        <img src={SCHOOL_IMG} alt="" className="hidden lg:block w-full max-h-[480px] object-contain mix-blend-multiply" />
        <div className="bg-card rounded-3xl shadow-xl border border-border p-8 text-center self-center">
          <div className="h-16 w-16 mx-auto rounded-2xl bg-primary text-primary-foreground grid place-items-center shadow-lg shadow-primary/30">
            <GraduationCap className="h-8 w-8" />
          </div>
          <h1 className="mt-4 text-2xl font-extrabold tracking-tight">Primary School Management</h1>
          <p className="text-xs uppercase tracking-[0.2em] text-primary font-semibold mt-1">& Student Support System</p>
          <p className="text-sm text-muted-foreground mt-6">{t('welcomeTagline')}</p>
          <Button size="lg" className="w-full mt-4 gap-2" onClick={() => loginWithRedirect({ redirectUrl: '/dashboard' })}>
            <LogIn className="h-4 w-4 rtl:rotate-180" /> {t('signIn')}
          </Button>
          <p className="text-xs text-muted-foreground mt-4">{t('welcomeNote')}</p>
          <div className="mt-6 pt-4 border-t border-border text-[11px] text-muted-foreground">
            English · Afaan Oromoo · አማርኛ · Soomaali · ትግርኛ · العربية
          </div>
        </div>
        <img src={BUS_IMG} alt="" className="hidden lg:block w-full max-h-[480px] object-contain mix-blend-multiply" />
      </main>
    </div>
  );
}
