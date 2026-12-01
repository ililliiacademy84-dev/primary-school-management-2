import { createFileRoute } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import QRCode from 'qrcode';
import Webcam from 'react-webcam';
import { BarcodeDetector } from 'barcode-detector/pure';
import { Camera, CheckCircle2, ChevronLeft, ChevronRight, Clock, QrCode, XCircle } from 'lucide-react';
import { z } from 'zod';
import { Button } from '@project/components/ui/button';
import { Input } from '@project/components/ui/input';
import { cn } from '@project/components/lib/utils';
import { checkIn, closeSession, myAttendance, openSession, sessionToken } from '../../lib/learning.functions';
import { Field, PageHeader, Panel } from '../../components/kit';
import { Pick } from '../../components/ScopeFilters';
import { useClassOptions, useRole } from '../../components/academics/shared';

export const Route = createFileRoute('/_app/check-in')({
  head: () => ({ meta: [{ title: 'QR attendance' }] }),
  validateSearch: z.object({ code: z.string().optional() }),
  component: CheckInPage,
});

function CheckInPage() {
  const { family } = useRole();
  return family ? <StudentView /> : <TeacherView />;
}

// ---------- Teacher: open a session and show the rotating QR ----------
function TeacherView() {
  const classes = useClassOptions();
  const [classId, setClassId] = useState<string | undefined>();
  const [minutes, setMinutes] = useState(60);
  const [lateAfter, setLateAfter] = useState(15);
  const [title, setTitle] = useState('');
  const [sessionId, setSessionId] = useState<string | null>(null);
  const cid = classId ?? classes[0]?.id;
  const open = useMutation({
    mutationFn: () => openSession({ data: { classId: cid!, title, minutes, lateAfter } }),
    onSuccess: r => setSessionId(r.id), onError: e => toast.error(e.message),
  });
  return (
    <div>
      <PageHeader title="QR attendance" icon={QrCode} subtitle="Open a session and let students scan the code — it refreshes every 15 seconds" />
      {sessionId ? <LiveQr id={sessionId} onDone={() => setSessionId(null)} /> : (
        <Panel title="Start a check-in session">
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <Field label="Class"><Pick value={cid} onChange={setClassId} placeholder="Choose" options={classes} className="w-full" /></Field>
            <Field label="Session title"><Input value={title} placeholder="e.g. Morning class" onChange={e => setTitle(e.target.value)} /></Field>
            <Field label="Open for (minutes)"><Input type="number" min={5} max={240} value={minutes} onChange={e => setMinutes(Number(e.target.value))} /></Field>
            <Field label="Late after (minutes)"><Input type="number" min={0} max={120} value={lateAfter} onChange={e => setLateAfter(Number(e.target.value))} /></Field>
          </div>
          <Button className="mt-4" disabled={!cid || open.isPending || minutes < 5 || minutes > 240} onClick={() => open.mutate()}><QrCode className="h-4 w-4 me-2" />Open session</Button>
        </Panel>
      )}
    </div>
  );
}

function LiveQr({ id, onDone }: { id: string; onDone: () => void }) {
  const { data } = useQuery({ queryKey: ['attendance', 'qr', id], queryFn: () => sessionToken({ data: { id } }), refetchInterval: q => Math.max(1000, (q.state.data?.refreshInMs ?? 5000) + 300) });
  const [img, setImg] = useState('');
  const link = data ? `${window.location.origin}/check-in?code=${data.token}` : '';
  useEffect(() => { if (link) QRCode.toDataURL(link, { width: 480, margin: 1 }).then(setImg); }, [link]);
  const close = useMutation({ mutationFn: () => closeSession({ data: { id } }), onSuccess: onDone });
  return (
    <div className="grid lg:grid-cols-[auto_1fr] gap-6 items-start">
      <div className="bg-card border border-border rounded-2xl p-4">{img && data?.open ? <img src={img} alt="Attendance QR" className="w-[min(80vw,420px)] aspect-square" /> : <div className="w-80 aspect-square grid place-items-center text-muted-foreground">{data && !data.open ? 'Session closed' : 'Loading…'}</div>}</div>
      <Panel title="Session live">
        <div className="text-5xl font-bold">{data?.checkedIn ?? 0}</div>
        <div className="text-sm text-muted-foreground mb-4">students checked in today</div>
        <Field label="Manual link (changes every 15 s)"><Input readOnly value={link} onFocus={e => e.target.select()} /></Field>
        <Button variant="outline" className="mt-4" onClick={() => (data?.open ? close.mutate() : onDone())}>{data?.open ? 'Close session' : 'Done'}</Button>
      </Panel>
    </div>
  );
}

// ---------- Student / parent ----------
function StudentView() {
  const { code } = Route.useSearch();
  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const { data } = useQuery({ queryKey: ['attendance', 'mine', month], queryFn: () => myAttendance({ data: { month } }) });
  const qc = useQueryClient();
  const navigate = Route.useNavigate();
  const ci = useMutation({
    mutationFn: (token: string) => checkIn({ data: { token } }),
    onSuccess: r => { toast.success(r.already ? `Already checked in (${r.status})` : `Checked in — ${r.status}`); return qc.invalidateQueries({ queryKey: ['attendance', 'mine'] }); },
    onError: e => toast.error(e.message),
  });
  const ran = useRef(false);
  useEffect(() => { if (code && !ran.current) { ran.current = true; ci.mutate(code); navigate({ search: {}, replace: true }); } }, [code]);
  const t = data?.totals;
  return (
    <div>
      <PageHeader title="My attendance" icon={QrCode} subtitle="Scan your teacher’s QR code and review your attendance calendar" />
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <Stat label="Present" value={t?.present} icon={CheckCircle2} />
        <Stat label="Late" value={t?.late} icon={Clock} />
        <Stat label="Absent" value={t?.absent} icon={XCircle} />
        <div className="rounded-xl bg-secondary text-secondary-foreground p-4"><div className="text-xs opacity-70">Attendance rate</div><div className="text-3xl font-bold">{t?.rate ?? 0}%</div><div className="text-xs opacity-70">{t?.total ?? 0} recorded days</div></div>
      </div>
      {data?.isStudent && <Scanner onToken={tok => !ci.isPending && ci.mutate(tok)} busy={ci.isPending} />}
      <Calendar month={month} setMonth={setMonth} days={data?.days ?? []} />
    </div>
  );
}

function Stat({ label, value, icon: Icon }: { label: string; value?: number; icon: typeof Clock }) {
  return <div className="rounded-xl bg-card border border-border p-4 flex justify-between"><div><div className="text-xs text-muted-foreground">{label}</div><div className="text-3xl font-bold">{value ?? 0}</div></div><Icon className="h-5 w-5" /></div>;
}

function Scanner({ onToken, busy }: { onToken: (t: string) => void; busy: boolean }) {
  const [on, setOn] = useState(false);
  const [link, setLink] = useState('');
  const cam = useRef<Webcam>(null);
  const last = useRef('');
  useEffect(() => {
    if (!on) return;
    const det = new BarcodeDetector({ formats: ['qr_code'] });
    const iv = setInterval(async () => {
      const v = cam.current?.video;
      if (!v || v.readyState < 2) return;
      try {
        const [hit] = await det.detect(v);
        if (hit?.rawValue && hit.rawValue !== last.current) { last.current = hit.rawValue; onToken(hit.rawValue); setOn(false); }
      } catch { /* keep scanning */ }
    }, 400);
    return () => clearInterval(iv);
  }, [on]);
  return (
    <Panel className="mb-6">
      <div className="grid lg:grid-cols-[1fr_340px] gap-6">
        <div>
          <div className="font-semibold">Scan attendance QR</div>
          <p className="text-sm text-muted-foreground mb-3">The code refreshes every 15 seconds — keep your camera pointed at it until it checks you in.</p>
          <div className="aspect-video bg-black rounded-xl overflow-hidden grid place-items-center">
            {on ? <Webcam ref={cam} audio={false} videoConstraints={{ facingMode: 'environment' }} className="h-full w-full object-cover" /> : <Camera className="h-10 w-10 text-white/50" />}
          </div>
          <Button variant="outline" className="mt-3" onClick={() => setOn(o => !o)}><Camera className="h-4 w-4 me-2" />{on ? 'Stop scanner' : 'Open scanner'}</Button>
        </div>
        <div>
          <div className="font-semibold">Manual link entry</div>
          <p className="text-sm text-muted-foreground mb-3">Paste the attendance link your teacher shared.</p>
          <Input placeholder="https://…/check-in?code=…" value={link} onChange={e => setLink(e.target.value)} />
          <Button className="w-full mt-2" disabled={!link.includes('code=') || busy} onClick={() => { onToken(link); setLink(''); }}>Check in with link</Button>
          <div className="mt-4 rounded-lg bg-muted p-3 text-xs space-y-1"><div><b>Present:</b> within the teacher’s on-time window.</div><div><b>Late:</b> after that, before the session closes.</div><div><b>Absent:</b> no valid scan before closing.</div></div>
        </div>
      </div>
    </Panel>
  );
}

const TONE: Record<string, string> = { Present: 'bg-success/20 border-success', Late: 'bg-warning/20 border-warning', Absent: 'bg-destructive/15 border-destructive', Excused: 'bg-info/15 border-info' };

function Calendar({ month, setMonth, days }: { month: string; setMonth: (m: string) => void; days: { date: string; status: string }[] }) {
  const [y, m] = month.split('-').map(Number);
  const first = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
  const count = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const shift = (d: number) => { const dt = new Date(Date.UTC(y, m - 1 + d, 1)); setMonth(dt.toISOString().slice(0, 7)); };
  const by = new Map(days.map(d => [d.date, d.status]));
  return (
    <Panel>
      <div className="flex items-center mb-4">
        <div className="flex-1"><div className="font-bold">{new Date(Date.UTC(y, m - 1, 1)).toLocaleString('en', { month: 'long', year: 'numeric', timeZone: 'UTC' })}</div>
          <div className="text-xs text-muted-foreground">Green present · amber late · red absent</div></div>
        <Button size="icon" variant="outline" onClick={() => shift(-1)}><ChevronLeft className="h-4 w-4" /></Button>
        <Button variant="outline" className="mx-2" onClick={() => setMonth(new Date().toISOString().slice(0, 7))}>Today</Button>
        <Button size="icon" variant="outline" onClick={() => shift(1)}><ChevronRight className="h-4 w-4" /></Button>
      </div>
      <div className="grid grid-cols-7 gap-1.5 text-center text-xs">
        {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(d => <div key={d} className="text-muted-foreground py-1">{d}</div>)}
        {Array.from({ length: first }).map((_, i) => <div key={`e${i}`} />)}
        {Array.from({ length: count }).map((_, i) => {
          const iso = `${month}-${String(i + 1).padStart(2, '0')}`;
          const s = by.get(iso);
          return <div key={iso} title={s} className={cn('h-14 rounded-lg border border-border p-1.5 text-start font-semibold', s && TONE[s])}>{i + 1}{s && <div className="text-[10px] font-normal">{s}</div>}</div>;
        })}
      </div>
    </Panel>
  );
}
