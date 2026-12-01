import { createFileRoute } from '@tanstack/react-router';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Award, Printer } from 'lucide-react';
import { Button } from '@project/components/ui/button';
import { Input } from '@project/components/ui/input';
import { Label } from '@project/components/ui/label';
import { Card } from '@project/components/ui/card';
import { Textarea } from '@project/components/ui/textarea';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@project/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@project/components/ui/select';
import { PageHeader } from '../../components/kit';
import { ResourceManager, resourceQuery } from '../../components/ResourceManager';

export const Route = createFileRoute('/_app/certificates')({
  head: () => ({ meta: [{ title: 'Certificates' }] }),
  loader: ({ context }) => context.queryClient.query(resourceQuery('certificateTemplates')),
  component: () => (
    <div>
      <PageHeader title="Certificates" icon={Award} subtitle="Design templates and print student or staff certificates" />
      <Tabs defaultValue="print">
        <TabsList className="mb-4"><TabsTrigger value="print">Print certificates</TabsTrigger><TabsTrigger value="templates">Templates</TabsTrigger></TabsList>
        <TabsContent value="print"><PrintPanel /></TabsContent>
        <TabsContent value="templates"><ResourceManager resource="certificateTemplates" defaults={{ for: 'Student' }} /></TabsContent>
      </Tabs>
    </div>
  ),
});

const NL = String.fromCharCode(10);
const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const CSS = `@page{size:A4 landscape;margin:12mm}body{font-family:Georgia,serif;margin:0}
.c{border:10px double #8a6d1d;padding:40px 60px;height:160mm;text-align:center;page-break-after:always;display:flex;flex-direction:column;justify-content:center}
h1{font-size:42px;margin:10px 0;color:#8a6d1d}.n{font-size:34px;font-style:italic;border-bottom:1px solid #999;display:inline-block;margin:16px auto;padding:0 40px}
p{font-size:18px;line-height:1.6}.s{letter-spacing:4px;text-transform:uppercase}.f{display:flex;justify-content:space-between;margin-top:50px;font-size:14px}.f span{border-top:1px solid #333;padding-top:6px;min-width:160px}`;

function PrintPanel() {
  const { data } = useQuery(resourceQuery('certificateTemplates'));
  const [tid, setTid] = useState('');
  const [names, setNames] = useState('');
  const [cls, setCls] = useState('');
  const [school, setSchool] = useState('');
  const t = data?.rows.find(r => r.id === tid);
  const print = () => {
    if (!t) return;
    const date = new Date().toLocaleDateString();
    const pages = names.split(NL).map(n => n.trim()).filter(Boolean).map(name => {
      const body = String(t.body ?? '').replace(/\{name\}/g, name).replace(/\{class\}/g, cls).replace(/\{date\}/g, date).replace(/\{school\}/g, school);
      return `<div class="c"><div class="s">${esc(school)}</div><h1>${esc(String(t.heading ?? ''))}</h1><div class="n">${esc(name)}</div><p>${esc(body)}</p><div class="f"><span>${esc(date)}</span><span>${esc(String(t.signatory ?? ''))}</span></div></div>`;
    }).join('');
    const w = window.open('', '_blank');
    if (!w) return;
    w.document.write(`<html><head><title>Certificates</title><style>${CSS}</style></head><body>${pages}<script>window.onload=()=>window.print()</script></body></html>`);
    w.document.close();
  };
  return (
    <Card className="p-5 space-y-4 max-w-2xl">
      <div className="space-y-1.5"><Label>Template</Label>
        <Select value={tid} onValueChange={setTid}><SelectTrigger><SelectValue placeholder="Choose a template…" /></SelectTrigger>
          <SelectContent>{data?.rows.map(r => <SelectItem key={r.id} value={r.id}>{String(r.name)} ({String(r.for || 'Student')})</SelectItem>)}</SelectContent></Select>
      </div>
      <div className="grid sm:grid-cols-2 gap-4">
        <div className="space-y-1.5"><Label>School name</Label><Input value={school} onChange={e => setSchool(e.target.value)} /></div>
        <div className="space-y-1.5"><Label>Class / department</Label><Input value={cls} onChange={e => setCls(e.target.value)} /></div>
      </div>
      <div className="space-y-1.5"><Label>Names (one per line — one certificate each)</Label><Textarea rows={6} value={names} onChange={e => setNames(e.target.value)} /></div>
      <Button onClick={print} disabled={!t || !names.trim()}><Printer className="h-4 w-4 mr-2" />Print</Button>
    </Card>
  );
}
