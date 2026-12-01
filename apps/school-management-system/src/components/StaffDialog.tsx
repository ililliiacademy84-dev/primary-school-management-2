import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Camera, Loader2 } from 'lucide-react';
import { useUpload } from 'zitejs/upload';
import { Input } from '@project/components/ui/input';
import { Button } from '@project/components/ui/button';
import { Switch } from '@project/components/ui/switch';
import { Checkbox } from '@project/components/ui/checkbox';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@project/components/ui/dialog';
import { listStaff, saveStaff } from '../lib/staff.functions';
import { lookupsQuery, sessionQuery } from '../lib/queries';
import { STAFF_ROLES, type StaffRole } from '../lib/roles';
import { DateField, Field } from './kit';
import { Pick } from './ScopeFilters';

export type StaffRow = Awaited<ReturnType<typeof listStaff>>[number];

export function StaffDialog({ value, onClose, nextNumber }: { value: StaffRow | null; onClose: () => void; nextNumber: string }) {
  const qc = useQueryClient();
  const { data: lk } = useQuery(lookupsQuery);
  const { data: session } = useQuery(sessionQuery);
  const { upload, isUploading } = useUpload();
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [v, setV] = useState({
    fullName: value?.fullName ?? '', staffNumber: value?.staffNumber ?? nextNumber, role: (value?.role || 'Teacher') as StaffRole,
    email: value?.email ?? '', gender: (value?.gender === 'Female' ? 'Female' : 'Male') as 'Male' | 'Female', phone: value?.phone ?? '',
    qualification: value?.qualification ?? '', specialization: value?.specialization ?? '', employmentDate: value?.employmentDate ?? '',
    status: (value?.status || 'Active') as 'Active' | 'On Leave' | 'Inactive', accessEnabled: value?.accessEnabled ?? true, classIds: value?.classIds ?? [],
  });
  const [err, setErr] = useState<Record<string, string>>({});
  const m = useMutation({
    mutationFn: () => saveStaff({ data: { ...v, id: value?.id, photoUrl } }),
    onSuccess: async () => {
      toast.success('Staff saved');
      await qc.invalidateQueries({ queryKey: ['staff'] });
      qc.invalidateQueries({ queryKey: ['lookups'] });
      onClose();
    },
    onError: e => toast.error(e.message),
  });
  const submit = () => {
    const e: Record<string, string> = {};
    if (v.fullName.trim().length < 2) e.fullName = 'Name is required';
    if (!v.staffNumber.trim()) e.staffNumber = 'ID is required';
    if (v.email && !/^\S+@\S+\.\S+$/.test(v.email)) e.email = 'Enter a valid email';
    setErr(e);
    if (!Object.keys(e).length) m.mutate();
  };
  const onPhoto = async (ev: React.ChangeEvent<HTMLInputElement>) => {
    const f = ev.target.files?.[0];
    if (!f) return;
    if (!['image/jpeg', 'image/png'].includes(f.type) || f.size > 5 * 1024 * 1024) return toast.error('JPG/PNG up to 5 MB');
    try { setPhotoUrl((await upload(f)).url); } catch { toast.error('Upload failed'); }
  };
  const roles = session?.actor.role === 'Super Administrator' ? STAFF_ROLES : STAFF_ROLES.filter(r => r !== 'Super Administrator');
  const photo = photoUrl ?? value?.photo;
  return (
    <Dialog open onOpenChange={o => !o && onClose()}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>{value ? 'Edit staff member' : 'Add staff member'}</DialogTitle></DialogHeader>
        <div className="flex gap-5">
          <label className="cursor-pointer shrink-0">
            <div className="h-24 w-24 rounded-xl bg-muted border-2 border-dashed border-border grid place-items-center overflow-hidden">
              {isUploading ? <Loader2 className="h-5 w-5 animate-spin" /> : photo ? <img src={photo} alt="" className="h-full w-full object-cover" /> : <Camera className="h-5 w-5 text-muted-foreground" />}
            </div>
            <input type="file" accept="image/jpeg,image/png" className="hidden" onChange={onPhoto} />
          </label>
          <div className="grid sm:grid-cols-2 gap-3 flex-1">
            <Field label="Full name *" error={err.fullName}><Input value={v.fullName} onChange={e => setV({ ...v, fullName: e.target.value })} /></Field>
            <Field label="Staff ID *" error={err.staffNumber}><Input value={v.staffNumber} onChange={e => setV({ ...v, staffNumber: e.target.value })} /></Field>
            <Field label="Role *"><Pick value={v.role} onChange={x => x && setV({ ...v, role: x as StaffRole })} placeholder="Role" className="w-full" options={roles.map(r => ({ id: r, name: r }))} /></Field>
            <Field label="Sign-in email" error={err.email}><Input value={v.email} onChange={e => setV({ ...v, email: e.target.value })} /></Field>
            <Field label="Gender"><Pick value={v.gender} onChange={x => x && setV({ ...v, gender: x as 'Male' | 'Female' })} placeholder="Gender" className="w-full" options={[{ id: 'Male', name: 'Male' }, { id: 'Female', name: 'Female' }]} /></Field>
            <Field label="Phone"><Input value={v.phone} onChange={e => setV({ ...v, phone: e.target.value })} /></Field>
            <Field label="Qualification"><Input value={v.qualification} onChange={e => setV({ ...v, qualification: e.target.value })} placeholder="BA in Education" /></Field>
            <Field label="Specialization"><Input value={v.specialization} onChange={e => setV({ ...v, specialization: e.target.value })} /></Field>
            <Field label="Employment date"><DateField value={v.employmentDate} onChange={x => setV({ ...v, employmentDate: x })} /></Field>
            <Field label="Status"><Pick value={v.status} onChange={x => x && setV({ ...v, status: x as typeof v.status })} placeholder="Status" className="w-full" options={['Active', 'On Leave', 'Inactive'].map(s => ({ id: s, name: s }))} /></Field>
          </div>
        </div>
        {(v.role === 'Teacher' || v.role === 'Homeroom Teacher') && lk && (
          <Field label="Assigned classes">
            <div className="grid sm:grid-cols-3 gap-1.5 max-h-40 overflow-y-auto border border-border rounded-md p-2">
              {lk.classes.map(c => (
                <label key={c.id} className="flex items-center gap-2 text-sm"><Checkbox checked={v.classIds.includes(c.id)} onCheckedChange={x => setV({ ...v, classIds: x ? [...v.classIds, c.id] : v.classIds.filter(i => i !== c.id) })} />{c.name}</label>
              ))}
            </div>
          </Field>
        )}
        <label className="flex items-center gap-2 text-sm"><Switch checked={v.accessEnabled} onCheckedChange={c => setV({ ...v, accessEnabled: c })} />Can sign in to the system</label>
        <div className="flex justify-end gap-2"><Button variant="outline" onClick={onClose}>Cancel</Button><Button onClick={submit} disabled={m.isPending || isUploading}>Save</Button></div>
      </DialogContent>
    </Dialog>
  );
}

export const nextStaffNumber = (rows: StaffRow[], role: string) => {
  const prefix = role === 'Teacher' || role === 'Homeroom Teacher' ? 'TCH-' : 'STF-';
  const max = Math.max(0, ...rows.map(r => (r.staffNumber.startsWith(prefix) ? Number(r.staffNumber.slice(4)) || 0 : 0)));
  return `${prefix}${String(max + 1).padStart(4, '0')}`;
};
