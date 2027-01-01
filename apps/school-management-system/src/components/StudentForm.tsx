import { useState } from 'react';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Camera, Loader2 } from 'lucide-react';
import { useUpload } from 'zitejs/upload';
import { Input } from '@project/components/ui/input';
import { Textarea } from '@project/components/ui/textarea';
import { Button } from '@project/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@project/components/ui/select';
import { saveStudent } from '../lib/students.functions';
import { lookupsQuery } from '../lib/queries';
import { todayISO } from '../lib/format';
import { DateField, Field, Panel } from './kit';

const schema = z.object({
  fullName: z.string().min(2, { error: 'Enter the full name' }),
  gender: z.enum(['Male', 'Female'], { error: 'Choose a gender' }),
  dateOfBirth: z.string().min(1, { error: 'Date of birth is required' }),
  address: z.string(),
  classId: z.string().min(1, { error: 'Choose a class' }),
  enrollmentDate: z.string().min(1, { error: 'Enrollment date is required' }),
  email: z.union([z.literal(''), z.email({ error: 'Enter a valid email' })]),
  busRoute: z.string(),
  emergencyContactName: z.string(),
  emergencyContactPhone: z.string(),
  guardian: z.object({
    id: z.string().optional(),
    fullName: z.string().min(2, { error: 'Guardian name is required' }),
    relationship: z.string(),
    phone: z.string().min(5, { error: 'Guardian phone is required' }),
    email: z.union([z.literal(''), z.email({ error: 'Enter a valid email' })]),
    address: z.string(), nationalId: z.string(), occupation: z.string(),
  }),
});
export type StudentFormValues = z.infer<typeof schema>;

export const emptyStudent = (): StudentFormValues => ({
  fullName: '', gender: 'Male', dateOfBirth: '', address: '', classId: '', enrollmentDate: todayISO(), email: '', busRoute: '',
  emergencyContactName: '', emergencyContactPhone: '',
  guardian: { fullName: '', relationship: 'Father', phone: '', email: '', address: '', nationalId: '', occupation: '' },
});

export function StudentForm({ id, initial, photo, onDone }: { id?: string; initial: StudentFormValues; photo?: string | null; onDone: (id: string) => void }) {
  const qc = useQueryClient();
  const { data: lk } = useQuery(lookupsQuery);
  const { upload, isUploading } = useUpload();
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const { register, control, handleSubmit, formState: { errors } } = useForm<StudentFormValues>({ resolver: zodResolver(schema), defaultValues: initial });

  const save = useMutation({
    mutationFn: (v: StudentFormValues) => saveStudent({ data: { ...v, id, photoUrl } }),
    onSuccess: async r => {
      toast.success(id ? 'Student updated' : 'Student registered');
      await qc.invalidateQueries({ queryKey: ['students'] });
      qc.invalidateQueries({ queryKey: ['lookups'] });
      onDone(r.id);
    },
    onError: e => toast.error(e.message),
  });

  const onPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    if (!['image/jpeg', 'image/png'].includes(f.type)) return toast.error('Photo must be a JPG or PNG');
    if (f.size > 5 * 1024 * 1024) return toast.error('Photo must be 5 MB or smaller');
    try {
      setPhotoUrl((await upload(f)).url);
    } catch {
      toast.error('Upload failed');
    }
  };

  const shown = photoUrl ?? photo;
  return (
    <form onSubmit={handleSubmit(v => save.mutate(v))} className="space-y-5">
      <Panel title="Student details">
        <div className="flex flex-col md:flex-row gap-6">
          <label className="shrink-0 cursor-pointer self-center md:self-start">
            <div className="h-28 w-28 rounded-2xl bg-muted border-2 border-dashed border-border grid place-items-center overflow-hidden">
              {isUploading ? <Loader2 className="h-6 w-6 animate-spin" /> : shown ? <img src={shown} alt="" className="h-full w-full object-cover" /> : <Camera className="h-6 w-6 text-muted-foreground" />}
            </div>
            <div className="text-xs text-center text-muted-foreground mt-1">JPG/PNG · 5 MB</div>
            <input type="file" accept="image/jpeg,image/png" className="hidden" onChange={onPhoto} disabled={isUploading} />
          </label>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4 flex-1">
            <Field label="Full name *" error={errors.fullName?.message}><Input {...register('fullName')} /></Field>
            <Field label="Gender *" error={errors.gender?.message}>
              <Controller control={control} name="gender" render={({ field }) => (
                <Select value={field.value} onValueChange={field.onChange}><SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent><SelectItem value="Male">Male</SelectItem><SelectItem value="Female">Female</SelectItem></SelectContent></Select>
              )} />
            </Field>
            <Field label="Date of birth *" error={errors.dateOfBirth?.message}>
              <Controller control={control} name="dateOfBirth" render={({ field }) => <DateField value={field.value} onChange={field.onChange} />} />
            </Field>
            <Field label="Class *" error={errors.classId?.message}>
              <Controller control={control} name="classId" render={({ field }) => (
                <Select value={field.value || undefined} onValueChange={field.onChange}><SelectTrigger><SelectValue placeholder="Choose class" /></SelectTrigger>
                  <SelectContent>{lk?.classes.map(c => <SelectItem key={c.id} value={c.id}>{c.name} ({c.studentCount}/{c.capacity})</SelectItem>)}</SelectContent></Select>
              )} />
            </Field>
            <Field label="Enrollment date *" error={errors.enrollmentDate?.message}>
              <Controller control={control} name="enrollmentDate" render={({ field }) => <DateField value={field.value} onChange={field.onChange} />} />
            </Field>
            <Field label="Student email (portal sign-in)" error={errors.email?.message}><Input {...register('email')} placeholder="optional" /></Field>
            <Field label="Bus route (for live tracking)"><Input {...register('busRoute')} placeholder="Exact route name, or leave empty" /></Field>
            <Field label="Address" className="sm:col-span-2 lg:col-span-3"><Textarea rows={2} {...register('address')} /></Field>
          </div>
        </div>
      </Panel>
      <Panel title="Parent / guardian">
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <Field label="Full name *" error={errors.guardian?.fullName?.message}><Input {...register('guardian.fullName')} /></Field>
          <Field label="Relationship">
            <Controller control={control} name="guardian.relationship" render={({ field }) => (
              <Select value={field.value || undefined} onValueChange={field.onChange}><SelectTrigger><SelectValue placeholder="Choose" /></SelectTrigger>
                <SelectContent>{['Father', 'Mother', 'Guardian', 'Other'].map(r => <SelectItem key={r} value={r}>{r}</SelectItem>)}</SelectContent></Select>
            )} />
          </Field>
          <Field label="Phone *" error={errors.guardian?.phone?.message}><Input {...register('guardian.phone')} placeholder="09xx xxx xxx" /></Field>
          <Field label="Email (parent portal sign-in)" error={errors.guardian?.email?.message}><Input {...register('guardian.email')} /></Field>
          <Field label="National ID"><Input {...register('guardian.nationalId')} /></Field>
          <Field label="Occupation"><Input {...register('guardian.occupation')} /></Field>
          <Field label="Address" className="sm:col-span-2 lg:col-span-3"><Input {...register('guardian.address')} /></Field>
        </div>
      </Panel>
      <Panel title="Emergency contact">
        <div className="grid sm:grid-cols-2 gap-4">
          <Field label="Name"><Input {...register('emergencyContactName')} /></Field>
          <Field label="Phone"><Input {...register('emergencyContactPhone')} /></Field>
        </div>
      </Panel>
      <div className="flex justify-end">
        <Button type="submit" size="lg" disabled={save.isPending || isUploading}>
          {save.isPending && <Loader2 className="h-4 w-4 me-2 animate-spin" />}{id ? 'Save changes' : 'Register student'}
        </Button>
      </div>
    </form>
  );
}
