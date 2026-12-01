import { createFileRoute } from '@tanstack/react-router';
import { useEffect, useRef, useState } from 'react';
import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Webcam from 'react-webcam';
import { toast } from 'sonner';
import { Fingerprint, ScanFace, Trash2, UserCheck, Loader2 } from 'lucide-react';
import { useUpload } from 'zitejs/upload';
import { Button } from '@project/components/ui/button';
import { Card } from '@project/components/ui/card';
import { Badge } from '@project/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@project/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@project/components/ui/select';
import { DatePicker } from '@project/components/ui/date-picker';
import { PageHeader } from '../../components/kit';
import { listStudents } from '../../lib/students.functions';
import { listStaff } from '../../lib/staff.functions';
import { deleteEnrollment, listEnrollments, markBiometric, saveEnrollment, setStaffAttendance, staffAttendanceFor } from '../../lib/biometrics.functions';
import { bestMatch, describe, enrollFingerprint, fingerprintSupported, loadFace, scanFingerprint } from '../../lib/face-recognition';

const enrollQuery = queryOptions({ queryKey: ['biometrics'], queryFn: () => listEnrollments() });

export const Route = createFileRoute('/_app/biometrics')({
  head: () => ({ meta: [{ title: 'Face & fingerprint attendance' }] }),
  loader: ({ context }) => context.queryClient.query(enrollQuery),
  component: () => (
    <div>
      <PageHeader title="Face & fingerprint attendance" icon={ScanFace} subtitle="Recognise students and staff by face or fingerprint and record attendance instantly" />
      <Tabs defaultValue="kiosk">
        <TabsList className="mb-4 flex-wrap h-auto">
          <TabsTrigger value="kiosk">Attendance kiosk</TabsTrigger><TabsTrigger value="enroll">Enroll</TabsTrigger>
          <TabsTrigger value="people">Enrolled people</TabsTrigger><TabsTrigger value="staff">Staff attendance</TabsTrigger>
        </TabsList>
        <TabsContent value="kiosk"><Kiosk /></TabsContent>
        <TabsContent value="enroll"><Enroll /></TabsContent>
        <TabsContent value="people"><People /></TabsContent>
        <TabsContent value="staff"><StaffDay /></TabsContent>
      </Tabs>
    </div>
  ),
});

const VIDEO = { facingMode: 'user', width: 640, height: 480 };
type Hit = { name: string; type: string; action: string; at: string; method: string };

function useModels(active: boolean) {
  const [ready, setReady] = useState(false);
  useEffect(() => { if (active) loadFace().then(() => setReady(true)).catch(() => toast.error('Could not load face models — check internet')); }, [active]);
  return ready;
}

function Kiosk() {
  const { data: people = [] } = useQuery(enrollQuery);
  const cam = useRef<Webcam>(null);
  const [on, setOn] = useState(false);
  const [hits, setHits] = useState<Hit[]>([]);
  const ready = useModels(on);
  const seen = useRef(new Map<string, number>());
  const mark = useMutation({
    mutationFn: (v: { method: 'Face' | 'Fingerprint'; enrollmentId?: string; credentialId?: string }) => markBiometric({ data: v }),
    onSuccess: (r, v) => { setHits(h => [{ ...r, at: new Date().toLocaleTimeString(), method: v.method }, ...h].slice(0, 30)); toast.success(`${r.name}: ${r.action}`); },
    onError: e => toast.error(e.message),
  });
  useEffect(() => {
    if (!on || !ready) return;
    let stop = false;
    const loop = async () => {
      while (!stop) {
        const v = cam.current?.video;
        if (v && v.readyState >= 2) {
          const d = await describe(v).catch(() => null);
          const m = d && bestMatch(d, people);
          if (m && Date.now() - (seen.current.get(m.p.id) ?? 0) > 60_000) { seen.current.set(m.p.id, Date.now()); mark.mutate({ method: 'Face', enrollmentId: m.p.id }); }
        }
        await new Promise(r => setTimeout(r, 900));
      }
    };
    void loop();
    return () => { stop = true; };
  }, [on, ready, people, mark]);
  const finger = async () => {
    const ids = people.flatMap(p => p.credentialIds);
    if (!ids.length) return toast.error('No fingerprints enrolled on this device yet');
    try { mark.mutate({ method: 'Fingerprint', credentialId: await scanFingerprint(ids) }); } catch (e) { toast.error((e as Error).message); }
  };
  return (
    <div className="grid lg:grid-cols-[1fr_340px] gap-4">
      <Card className="p-4 space-y-3">
        <div className="relative aspect-video bg-muted rounded-lg overflow-hidden grid place-items-center">
          {on ? <Webcam ref={cam} audio={false} videoConstraints={VIDEO} mirrored className="w-full h-full object-cover" /> : <ScanFace className="h-16 w-16 text-muted-foreground" />}
          {on && !ready && <div className="absolute inset-0 grid place-items-center bg-black/40 text-white"><Loader2 className="h-8 w-8 animate-spin" /></div>}
          {on && ready && <div className="absolute inset-8 border-2 border-primary/70 rounded-[40%] pointer-events-none" />}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => setOn(!on)}><ScanFace className="h-4 w-4 mr-2" />{on ? 'Stop face scanning' : 'Start face scanning'}</Button>
          <Button variant="outline" onClick={finger}><Fingerprint className="h-4 w-4 mr-2" />Scan fingerprint</Button>
        </div>
        <p className="text-xs text-muted-foreground">{people.filter(p => p.face).length} faces and {people.filter(p => p.credentialIds.length).length} fingerprints enrolled. Students are marked Present (Late after 08:30); staff check in on first scan and out on a later scan.</p>
      </Card>
      <Card className="p-4"><h3 className="font-semibold mb-3">Recognised today</h3>
        <ul className="space-y-2">{hits.map((h, i) => (
          <li key={i} className="flex items-start gap-2 text-sm"><UserCheck className="h-4 w-4 text-primary mt-0.5" />
            <div><p className="font-medium">{h.name} <Badge variant="secondary" className="ml-1">{h.type}</Badge></p><p className="text-muted-foreground">{h.action} · {h.method} · {h.at}</p></div></li>
        ))}{!hits.length && <p className="text-sm text-muted-foreground">Nobody scanned yet.</p>}</ul>
      </Card>
    </div>
  );
}

function Enroll() {
  const qc = useQueryClient();
  const [type, setType] = useState<'Student' | 'Staff'>('Student');
  const [personId, setPersonId] = useState('');
  const students = useQuery({ queryKey: ['students', 'list'], queryFn: () => listStudents() });
  const staff = useQuery({ queryKey: ['staff'], queryFn: () => listStaff() });
  const options = type === 'Student' ? (students.data ?? []).map(s => ({ id: s.id, name: `${s.fullName} · ${s.studentNumber}`, plain: s.fullName, classId: s.classId ?? '' }))
    : (staff.data ?? []).map(s => ({ id: s.id, name: `${s.fullName} · ${s.role}`, plain: s.fullName, classId: '' }));
  const person = options.find(o => o.id === personId);
  const cam = useRef<Webcam>(null);
  const ready = useModels(true);
  const { upload } = useUpload();
  const [busy, setBusy] = useState(false);
  const [canFinger, setCanFinger] = useState(false);
  useEffect(() => { void fingerprintSupported().then(setCanFinger); }, []);
  const done = () => qc.invalidateQueries({ queryKey: ['biometrics'] });
  const base = () => ({ personType: type, personRef: person!.id, personName: person!.plain, classRef: person!.classId || undefined });
  const captureFace = async () => {
    const v = cam.current?.video;
    if (!v || !person) return;
    setBusy(true);
    try {
      const samples: number[][] = [];
      for (let i = 0; i < 3; i++) { const d = await describe(v); if (d) samples.push(d); await new Promise(r => setTimeout(r, 300)); }
      if (samples.length < 2) throw new Error('No clear face found — face the camera in good light');
      const avg = samples[0].map((_, k) => samples.reduce((s, x) => s + x[k], 0) / samples.length);
      const shot = cam.current?.getScreenshot();
      const facePhoto = shot ? (await upload(shot, 'face.jpg')).url : undefined;
      await saveEnrollment({ data: { ...base(), faceDescriptor: avg, facePhoto } });
      toast.success(`Face enrolled for ${person.plain}`); await done();
    } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); }
  };
  const captureFinger = async () => {
    if (!person) return;
    try { const credentialId = await enrollFingerprint(person.id, person.plain); await saveEnrollment({ data: { ...base(), credentialId } }); toast.success('Fingerprint enrolled'); await done(); }
    catch (e) { toast.error((e as Error).message); }
  };
  return (
    <div className="grid lg:grid-cols-[320px_1fr] gap-4">
      <Card className="p-4 space-y-3">
        <Select value={type} onValueChange={v => { setType(v as typeof type); setPersonId(''); }}><SelectTrigger><SelectValue /></SelectTrigger>
          <SelectContent><SelectItem value="Student">Student</SelectItem><SelectItem value="Staff">Staff</SelectItem></SelectContent></Select>
        <Select value={personId} onValueChange={setPersonId}><SelectTrigger><SelectValue placeholder={`Choose ${type.toLowerCase()}…`} /></SelectTrigger>
          <SelectContent>{options.map(o => <SelectItem key={o.id} value={o.id}>{o.name}</SelectItem>)}</SelectContent></Select>
        <Button className="w-full" disabled={!person || !ready || busy} onClick={captureFace}>{busy ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <ScanFace className="h-4 w-4 mr-2" />}Capture face</Button>
        <Button className="w-full" variant="outline" disabled={!person || !canFinger} onClick={captureFinger}><Fingerprint className="h-4 w-4 mr-2" />Enroll fingerprint</Button>
        {!canFinger && <p className="text-xs text-muted-foreground">This device has no fingerprint sensor. Use a laptop, tablet or phone with one (Windows Hello, Touch ID, Android).</p>}
      </Card>
      <Card className="p-4"><div className="aspect-video bg-muted rounded-lg overflow-hidden relative">
        <Webcam ref={cam} audio={false} videoConstraints={VIDEO} mirrored screenshotFormat="image/jpeg" className="w-full h-full object-cover" />
        {!ready && <div className="absolute inset-0 grid place-items-center bg-black/40 text-white"><Loader2 className="h-8 w-8 animate-spin" /></div>}
      </div></Card>
    </div>
  );
}

function People() {
  const qc = useQueryClient();
  const { data = [] } = useQuery(enrollQuery);
  const del = useMutation({ mutationFn: (id: string) => deleteEnrollment({ data: { id } }), onSuccess: () => qc.invalidateQueries({ queryKey: ['biometrics'] }), onError: e => toast.error(e.message) });
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {data.map(p => (
        <Card key={p.id} className="p-3 flex gap-3 items-center">
          {p.photo ? <img src={p.photo} alt="" className="h-12 w-12 rounded-full object-cover" /> : <div className="h-12 w-12 rounded-full bg-muted" />}
          <div className="flex-1 min-w-0"><p className="font-medium truncate">{p.name}</p>
            <div className="flex gap-1 mt-1"><Badge variant="secondary">{p.type}</Badge>{p.face && <Badge>Face</Badge>}{p.credentialIds.length > 0 && <Badge>Finger</Badge>}</div></div>
          <Button size="icon" variant="ghost" onClick={() => del.mutate(p.id)}><Trash2 className="h-4 w-4" /></Button>
        </Card>
      ))}
      {!data.length && <p className="text-sm text-muted-foreground">Nobody enrolled yet.</p>}
    </div>
  );
}

const iso = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const hm = (s: string) => (s ? new Date(s).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '—');

function StaffDay() {
  const qc = useQueryClient();
  const [day, setDay] = useState<Date>(new Date());
  const date = iso(day);
  const { data = [] } = useQuery({ queryKey: ['staffAttendance', date], queryFn: () => staffAttendanceFor({ data: { date } }) });
  const set = useMutation({
    mutationFn: (v: { staffId: string; status: 'Present' | 'Late' | 'Absent' | 'On Leave' }) => setStaffAttendance({ data: { ...v, date } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['staffAttendance'] }), onError: e => toast.error(e.message),
  });
  const present = data.filter(d => d.status === 'Present' || d.status === 'Late').length;
  return (
    <Card className="p-4 space-y-3">
      <div className="flex flex-wrap items-center gap-3"><div className="w-56"><DatePicker value={day} onChange={d => d && setDay(d)} /></div>
        <p className="text-sm text-muted-foreground">{present} of {data.length} staff present</p></div>
      <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="text-left border-b"><th className="py-2">Staff</th><th>Role</th><th>In</th><th>Out</th><th>Method</th><th>Status</th></tr></thead>
        <tbody>{data.map(r => (
          <tr key={r.id} className="border-b last:border-0"><td className="py-2 font-medium">{r.name}</td><td>{r.role}</td><td>{hm(r.checkIn)}</td><td>{hm(r.checkOut)}</td><td>{r.method}</td>
            <td><Select value={r.status} onValueChange={v => set.mutate({ staffId: r.id, status: v as 'Present' })}><SelectTrigger className="h-8 w-32"><SelectValue /></SelectTrigger>
              <SelectContent>{['Present', 'Late', 'Absent', 'On Leave'].map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent></Select></td></tr>
        ))}</tbody></table></div>
    </Card>
  );
}
