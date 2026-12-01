import { useEffect, useMemo, useState } from 'react';
import { useQuery, useSuspenseQuery } from '@tanstack/react-query';
import QRCode from 'qrcode';
import { toast } from 'sonner';
import { Printer, Upload } from 'lucide-react';
import { useUpload } from 'zitejs/upload';
import { Button } from '@project/components/ui/button';
import { Input } from '@project/components/ui/input';
import { Label } from '@project/components/ui/label';
import { Textarea } from '@project/components/ui/textarea';
import { cn } from '@project/components/lib/utils';
import { listStudents } from '../../lib/students.functions';
import { listStaff } from '../../lib/staff.functions';
import { lookupsQuery, sessionQuery } from '../../lib/queries';
import { openPrint } from '../../lib/exporters';
import { CERT_STYLES, ID_STYLES, certificatePagesHtml, idCardsHtml, type CertData, type CertStyle, type IdPerson, type IdStyle } from '../../lib/designs';
import { Pick } from '../ScopeFilters';
import { Panel } from '../kit';

const NL = String.fromCharCode(10);

function Preview({ html, w, h, scale }: { html: string; w: number; h: number; scale: number }) {
  return (
    <div className="bg-muted rounded-xl p-3 overflow-auto">
      <div style={{ width: w * scale, height: h * scale }} className="mx-auto shadow-lg bg-white">
        <iframe title="preview" srcDoc={`<html><body style="margin:0">${html}</body></html>`} style={{ width: w, height: h, transform: `scale(${scale})`, transformOrigin: '0 0', border: 0 }} />
      </div>
    </div>
  );
}

function ImagePick({ label, value, onChange }: { label: string; value: string | null; onChange: (u: string | null) => void }) {
  const { upload, isUploading } = useUpload();
  return (
    <div className="space-y-1"><Label className="text-xs">{label}</Label>
      <div className="flex items-center gap-2">
        {value ? <img src={value} alt="" className="h-9 w-9 rounded-full object-contain border" /> : <div className="h-9 w-9 rounded-full bg-muted" />}
        <label className="text-xs text-primary cursor-pointer flex items-center gap-1"><Upload className="h-3 w-3" />{isUploading ? 'Uploading…' : 'Upload'}
          <input type="file" accept="image/*" className="hidden" onChange={async ev => { const f = ev.target.files?.[0]; if (!f) return; try { onChange((await upload(f)).url); } catch (er) { toast.error((er as Error).message); } }} /></label>
        {value && <button type="button" className="text-xs text-muted-foreground" onClick={() => onChange(null)}>Remove</button>}
      </div>
    </div>
  );
}

const PRESETS: Record<'appreciation' | 'participation', Partial<CertData>> = {
  appreciation: { subtitle: 'of Appreciation', presented: 'This certificate is proudly presented to', headline: 'For Exceptional Service and Dedication',
    body: 'In recognition of your dedicated leadership, commitment and outstanding contribution to our school community. Your effort and example inspire everyone around you.',
    footnote: 'We extend our deepest gratitude for your inspiring service.', award: 'BEST AWARD' },
  participation: { subtitle: 'of Participation', presented: 'This certificate is proudly presented for honorable participation to', headline: '',
    body: 'This certificate recognizes active participation, engagement, dedication and commitment shown throughout the programme organised by the school.', footnote: '', award: '' },
};

export function CertificateDesigner() {
  const { data: session } = useSuspenseQuery(sessionQuery);
  const { data: lk } = useSuspenseQuery(lookupsQuery);
  const students = useQuery({ queryKey: ['students', 'list'], queryFn: () => listStudents() });
  const [style, setStyle] = useState<CertStyle>('crimson');
  const [logo, setLogo] = useState<string | null>(session.school.logo);
  const [seal, setSeal] = useState<string | null>(session.school.logo);
  const [f, setF] = useState({ title: 'Certificate', role: '', date: new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }), leftSign: '', rightSign: '', ...PRESETS.appreciation } as Omit<CertData, 'style' | 'school' | 'logo' | 'seal' | 'name' | 'certNo'>);
  const [names, setNames] = useState('');
  const set = (k: keyof typeof f) => (ev: { target: { value: string } }) => setF({ ...f, [k]: ev.target.value });
  const list = names.split(NL).map(n => n.trim()).filter(Boolean);
  const make = (name: string, i: number): CertData => ({ ...f, style, school: session.school.name, logo, seal, name, certNo: `No. ${new Date().getFullYear()}-${String(i + 1).padStart(4, '0')}` });
  const preview = useMemo(() => certificatePagesHtml([make(list[0] ?? 'Recipient Name', 0)]), [f, style, logo, seal, names]); // eslint-disable-line react-hooks/exhaustive-deps
  const field = (k: keyof typeof f, label: string, area = false) => (
    <div className="space-y-1"><Label className="text-xs">{label}</Label>{area ? <Textarea rows={3} value={String(f[k])} onChange={set(k)} /> : <Input value={String(f[k])} onChange={set(k)} />}</div>
  );
  return (
    <div className="grid xl:grid-cols-[360px_1fr] gap-4">
      <Panel title="Design">
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2">{CERT_STYLES.map(s => (
            <button key={s.id} type="button" onClick={() => setStyle(s.id)} className={cn('rounded-lg border p-2 text-left text-xs', style === s.id && 'ring-2 ring-primary')}>
              <div className="flex h-5 rounded overflow-hidden mb-1">{s.swatch.map(c => <span key={c} className="flex-1" style={{ background: c }} />)}</div>{s.name}</button>
          ))}</div>
          <div className="flex gap-2">{(['appreciation', 'participation'] as const).map(p => <Button key={p} size="sm" variant="outline" onClick={() => setF({ ...f, ...PRESETS[p] } as typeof f)}>{p === 'appreciation' ? 'Appreciation text' : 'Participation text'}</Button>)}</div>
          <div className="grid grid-cols-2 gap-2"><ImagePick label="Logo" value={logo} onChange={setLogo} /><ImagePick label="Seal / emblem" value={seal} onChange={setSeal} /></div>
          {field('title', 'Title')}{field('subtitle', 'Subtitle')}{field('presented', 'Presented line')}{field('headline', 'Headline')}
          {field('body', 'Body text', true)}{field('footnote', 'Closing line')}
          <div className="grid grid-cols-2 gap-2">{field('date', 'Date')}{field('award', 'Badge text')}</div>
          <div className="grid grid-cols-2 gap-2">{field('leftSign', 'Signatory title')}{field('rightSign', 'Signatory name')}</div>
          {field('role', 'Role (e.g. Class Monitor)')}
          <div className="space-y-1"><Label className="text-xs">Recipients — one name per line</Label><Textarea rows={5} value={names} onChange={ev => setNames(ev.target.value)} /></div>
          <Pick value={undefined} onChange={cid => cid && setNames([...list, ...(students.data ?? []).filter(s => s.classId === cid && s.status === 'Active').map(s => s.fullName)].join(NL))} placeholder="Add a whole class…" className="w-full" options={lk.classes} />
          <Button className="w-full" disabled={!list.length} onClick={() => openPrint('Certificates', certificatePagesHtml(list.map(make)))}><Printer className="h-4 w-4 mr-2" />Print {list.length} certificate{list.length === 1 ? '' : 's'}</Button>
        </div>
      </Panel>
      <Preview html={preview} w={1123} h={794} scale={0.62} />
    </div>
  );
}

export function IdCardDesigner() {
  const { data: session } = useSuspenseQuery(sessionQuery);
  const { data: lk } = useSuspenseQuery(lookupsQuery);
  const students = useQuery({ queryKey: ['students', 'list'], queryFn: () => listStudents() });
  const staff = useQuery({ queryKey: ['staff'], queryFn: () => listStaff() });
  const [kind, setKind] = useState<'Student' | 'Staff'>('Student');
  const [style, setStyle] = useState<IdStyle>('navy');
  const [classId, setClassId] = useState<string | undefined>(lk.classes[0]?.id);
  const [tagline, setTagline] = useState('Learning · Character · Excellence');
  const [people, setPeople] = useState<IdPerson[]>([]);
  const validTill = lk.years.find(y => y.isCurrent)?.endDate || `${new Date().getFullYear() + 1}-07-31`;
  const cls = lk.classes.find(c => c.id === classId)?.name ?? '';
  useEffect(() => {
    const base = kind === 'Student'
      ? (students.data ?? []).filter(s => s.classId === classId && s.status === 'Active').map(s => ({ name: s.fullName, title: cls || 'Student', badge: 'STUDENT', number: s.studentNumber, line1Label: 'CLASS', line1: cls, line2Label: 'GUARDIAN', line2: s.guardianName || '—', photo: s.photo, phone: s.guardianPhone }))
      : (staff.data ?? []).filter(s => s.status !== 'Inactive').map(s => ({ name: s.fullName, title: s.role, badge: 'STAFF', number: s.staffNumber, line1Label: 'DEPARTMENT', line1: s.specialization || s.role, line2Label: 'JOINED', line2: s.employmentDate || '—', photo: s.photo, phone: s.phone }));
    let live = true;
    void Promise.all(base.map(async p => ({ ...p, qr: await QRCode.toDataURL(`${p.badge}:${p.number}:${p.name}`, { margin: 0, width: 240, color: { dark: '#0d1b2a' } }) }))).then(r => live && setPeople(r));
    return () => { live = false; };
  }, [kind, classId, cls, students.data, staff.data]);
  const school = { name: session.school.name, address: session.school.address, phone: session.school.phone, logo: session.school.logo, tagline, validTill };
  const html = idCardsHtml(style, school, people);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2 items-center">
        <Pick value={kind} onChange={v => v && setKind(v as typeof kind)} placeholder="Type" options={[{ id: 'Student', name: 'Student cards' }, { id: 'Staff', name: 'Staff cards' }]} />
        {kind === 'Student' && <Pick value={classId} onChange={setClassId} placeholder="Class" options={lk.classes} />}
        <div className="flex gap-1">{ID_STYLES.map(s => (
          <button key={s.id} type="button" title={s.name} onClick={() => setStyle(s.id)} className={cn('h-9 px-3 rounded-md border text-xs flex items-center gap-1.5', style === s.id && 'ring-2 ring-primary')}>
            <span className="h-4 w-4 rounded-full" style={{ background: `linear-gradient(135deg,${s.dark} 50%,${s.accent} 50%)` }} />{s.name}</button>
        ))}</div>
        <Input className="w-64" value={tagline} onChange={ev => setTagline(ev.target.value)} placeholder="Tagline" />
        <Button className="ms-auto" disabled={!people.length} onClick={() => openPrint(`${kind} ID cards`, html)}><Printer className="h-4 w-4 me-2" />Print {people.length} cards</Button>
      </div>
      <div className="bg-muted rounded-xl p-4 overflow-auto"><iframe title="cards" srcDoc={`<html><body style="margin:0;background:#fff">${html}</body></html>`} className="w-full h-[640px] rounded-lg bg-white border-0" /></div>
    </div>
  );
}
