import { createFileRoute } from '@tanstack/react-router';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { MessageSquare, Send } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@project/components/ui/button';
import { Input } from '@project/components/ui/input';
import { Label } from '@project/components/ui/label';
import { Textarea } from '@project/components/ui/textarea';
import { Card } from '@project/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@project/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@project/components/ui/select';
import { PageHeader } from '../../components/kit';
import { ResourceManager, resourceQuery } from '../../components/ResourceManager';
import { sendMessage } from '../../lib/messaging.functions';

const CHANNELS = ['SMS', 'WhatsApp', 'Telegram', 'Email', 'App notification'] as const;
const AUDIENCES = ['Parents', 'Students', 'Staff', 'Fee defaulters', 'Admission inquiries', 'Specific numbers'] as const;

export const Route = createFileRoute('/_app/messages')({
  head: () => ({ meta: [{ title: 'Messages' }] }),
  loader: ({ context }) => context.queryClient.query(resourceQuery('messageLogs')),
  component: () => (
    <div>
      <PageHeader title="Messages" icon={MessageSquare} subtitle="SMS, WhatsApp, Telegram, email and app notifications" />
      <Tabs defaultValue="compose">
        <TabsList className="mb-4 flex-wrap h-auto">
          <TabsTrigger value="compose">Compose</TabsTrigger>
          <TabsTrigger value="history">History</TabsTrigger>
          <TabsTrigger value="templates">Templates</TabsTrigger>
          <TabsTrigger value="public">Public messages</TabsTrigger>
        </TabsList>
        <TabsContent value="compose"><Compose /></TabsContent>
        <TabsContent value="history"><ResourceManager resource="messageLogs" /></TabsContent>
        <TabsContent value="templates"><ResourceManager resource="messageTemplates" defaults={{ category: 'General' }} /></TabsContent>
        <TabsContent value="public"><ResourceManager resource="publicMessages" defaults={{ status: 'New' }} /></TabsContent>
      </Tabs>
    </div>
  ),
});

function Pick({ label, value, options, onChange }: { label: string; value: string; options: readonly string[]; onChange: (v: string) => void }) {
  return (
    <div className="space-y-1.5"><Label>{label}</Label>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger><SelectValue /></SelectTrigger>
        <SelectContent>{options.map(o => <SelectItem key={o} value={o}>{o}</SelectItem>)}</SelectContent>
      </Select>
    </div>
  );
}

function Compose() {
  const qc = useQueryClient();
  const templates = useQuery(resourceQuery('messageTemplates'));
  const [channel, setChannel] = useState<(typeof CHANNELS)[number]>('SMS');
  const [audience, setAudience] = useState<(typeof AUDIENCES)[number]>('Parents');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [numbers, setNumbers] = useState('');
  const send = useMutation({
    mutationFn: () => sendMessage({ data: { channel, audience, subject, message, numbers } }),
    onSuccess: r => { toast.success(`${r.status === 'Sent' ? 'Sent' : 'Queued'} for ${r.count} recipients`); setMessage(''); setSubject(''); return qc.invalidateQueries({ queryKey: ['ops', 'messageLogs'] }); },
    onError: e => toast.error(e.message),
  });
  return (
    <Card className="p-5 space-y-4 max-w-2xl">
      <div className="grid sm:grid-cols-2 gap-4">
        <Pick label="Channel" value={channel} options={CHANNELS} onChange={v => setChannel(v as typeof channel)} />
        <Pick label="Send to" value={audience} options={AUDIENCES} onChange={v => setAudience(v as typeof audience)} />
      </div>
      {audience === 'Specific numbers' && (
        <div className="space-y-1.5"><Label>{channel === 'Email' ? 'Email addresses' : 'Phone numbers'} (comma or new line)</Label>
          <Textarea value={numbers} onChange={e => setNumbers(e.target.value)} rows={3} /></div>
      )}
      {!!templates.data?.rows.length && (
        <div className="space-y-1.5"><Label>Use a template</Label>
          <Select onValueChange={id => setMessage(String(templates.data!.rows.find(t => t.id === id)?.body ?? ''))}>
            <SelectTrigger><SelectValue placeholder="Choose template…" /></SelectTrigger>
            <SelectContent>{templates.data.rows.map(t => <SelectItem key={t.id} value={t.id}>{String(t.name)}</SelectItem>)}</SelectContent>
          </Select>
        </div>
      )}
      <div className="space-y-1.5"><Label>Subject</Label><Input value={subject} onChange={e => setSubject(e.target.value)} /></div>
      <div className="space-y-1.5"><Label>Message</Label>
        <Textarea value={message} onChange={e => setMessage(e.target.value)} rows={5} maxLength={2000} />
        <p className="text-xs text-muted-foreground">{message.length} characters · {Math.max(1, Math.ceil(message.length / 160))} SMS part(s)</p>
      </div>
      <Button onClick={() => send.mutate()} disabled={send.isPending || !message.trim()}><Send className="h-4 w-4 mr-2" />{send.isPending ? 'Sending…' : 'Send'}</Button>
      {channel !== 'App notification' && <p className="text-xs text-muted-foreground">Messages are logged and queued. Delivery starts once an SMS/WhatsApp/Telegram/email provider is connected.</p>}
    </Card>
  );
}
