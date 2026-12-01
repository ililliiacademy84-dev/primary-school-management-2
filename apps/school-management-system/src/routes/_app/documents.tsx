import { createFileRoute } from '@tanstack/react-router';
import { queryOptions, useMutation, useQuery, useSuspenseQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Award, IdCard, Printer } from 'lucide-react';
import { Button } from '@project/components/ui/button';
import { Checkbox } from '@project/components/ui/checkbox';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@project/components/ui/tabs';
import { listStudents } from '../../lib/students.functions';
import { listStaff } from '../../lib/staff.functions';
import { issueCertificate } from '../../lib/documents.functions';
import { lookupsQuery, sessionQuery } from '../../lib/queries';
import { addDays, todayISO } from '../../lib/format';
import { openPrint } from '../../lib/exporters';
import { certificateHtml, staffCardsHtml, studentCardsHtml, type CertKind, type School } from '../../lib/templates';
import { Empty, Field, PageHeader, Panel } from '../../components/kit';
import { Pick } from '../../components/ScopeFilters';
import { CertificateDesigner, IdCardDesigner } from '../../components/designs/Designers';

const studentsQuery = queryOptions({ queryKey: ['students', 'list'], queryFn: () => listStudents() });

export const Route = createFileRoute('/_app/documents')({
  head: () => ({ meta: [{ title: 'ID Cards & Certificates' }] }),
  loader: ({ context }) => Promise.all([context.queryClient.query(studentsQuery), context.queryClient.query(lookupsQuery)]),
  component: Documents,
});

function useSchool(): { school: School; year: string } {
  const { data } = useSuspenseQuery(sessionQuery);
  return { school: { ...data.school }, year: data.currentYear?.name ?? '' };
}

function Documents() {
  return (
    <div>
      <PageHeader title="ID Cards & Certificates" icon={IdCard} subtitle="Print-ready documents from student and staff records" />
      <Tabs defaultValue="designed-ids">
        <TabsList className="flex-wrap h-auto"><TabsTrigger value="designed-ids">Designer ID cards</TabsTrigger><TabsTrigger value="designed-certs">Designer certificates</TabsTrigger><TabsTrigger value="students">Student cards</TabsTrigger><TabsTrigger value="staff">Staff cards</TabsTrigger><TabsTrigger value="certs">Certificates</TabsTrigger></TabsList>
        <TabsContent value="designed-ids"><IdCardDesigner /></TabsContent>
        <TabsContent value="designed-certs"><CertificateDesigner /></TabsContent>
        <TabsContent value="students"><StudentCards /></TabsContent>
        <TabsContent value="staff"><StaffCards /></TabsContent>
        <TabsContent value="certs"><Certificates /></TabsContent>
      </Tabs>
    </div>
  );
}

function StudentCards() {
  const { data: students } = useSuspenseQuery(studentsQuery);
  const { data: lk } = useSuspenseQuery(lookupsQuery);
  const { school, year } = useSchool();
  const [classId, setClassId] = useState<string | undefined>(lk.classes[0]?.id);
  const [layout, setLayout] = useState<'portrait' | 'landscape'>('portrait');
  const [skip, setSkip] = useState<Set<string>>(new Set());
  const cls = lk.classes.find(c => c.id === classId);
  const list = students.filter(s => s.classId === classId && s.status === 'Active');
  const chosen = list.filter(s => !skip.has(s.id)).map(s => ({
    name: s.fullName, number: s.studentNumber, className: cls?.name ?? '', guardian: s.guardianName, phone: s.guardianPhone, dob: s.dateOfBirth, gender: s.gender, photo: s.photo,
  }));
  const validTill = lk.years.find(y => y.isCurrent)?.endDate || addDays(todayISO(), 365);
  const html = useMemo(() => studentCardsHtml(school, chosen, layout, year, validTill), [school, chosen, layout, year, validTill]);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2 items-center">
        <Pick value={classId} onChange={v => { setClassId(v); setSkip(new Set()); }} placeholder="Class" options={lk.classes} />
        <Pick value={layout} onChange={v => v && setLayout(v as typeof layout)} placeholder="Design" options={[{ id: 'portrait', name: 'Design: Portrait' }, { id: 'landscape', name: 'Design: Landscape' }]} />
        <Button className="ms-auto" disabled={!chosen.length} onClick={() => openPrint('Student ID cards', html)}><Printer className="h-4 w-4 me-2" />Print {chosen.length} cards</Button>
      </div>
      <div className="grid lg:grid-cols-[240px_1fr] gap-4">
        <Panel title="Students">
          {list.map(s => <label key={s.id} className="flex items-center gap-2 text-sm py-1"><Checkbox checked={!skip.has(s.id)} onCheckedChange={c => { const n = new Set(skip); if (c) n.delete(s.id); else n.add(s.id); setSkip(n); }} />{s.fullName}</label>)}
          {!list.length && <Empty text="No students" />}
        </Panel>
        <div className="bg-muted rounded-xl p-4 overflow-auto"><div className="bg-white p-4 rounded-lg" dangerouslySetInnerHTML={{ __html: html }} /></div>
      </div>
    </div>
  );
}

function StaffCards() {
  const { data: staff = [], isLoading } = useQuery({ queryKey: ['staff'], queryFn: () => listStaff() });
  const { data: lk } = useSuspenseQuery(lookupsQuery);
  const { school, year } = useSchool();
  const [role, setRole] = useState<string>();
  const list = staff.filter(s => s.status !== 'Inactive' && (!role || s.role === role));
  const validTill = lk.years.find(y => y.isCurrent)?.endDate || addDays(todayISO(), 365);
  const html = staffCardsHtml(school, list.map(s => ({ name: s.fullName, number: s.staffNumber, role: s.role, specialization: s.specialization, phone: s.phone, joined: s.employmentDate, photo: s.photo })), year, validTill);
  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        <Pick value={role} onChange={setRole} placeholder="Role" allLabel="All roles" options={[...new Set(staff.map(s => s.role))].map(r => ({ id: r, name: r }))} className="w-52" />
        <Button className="ms-auto" disabled={!list.length} onClick={() => openPrint('Staff ID cards', html)}><Printer className="h-4 w-4 me-2" />Print {list.length} cards</Button>
      </div>
      {isLoading ? null : <div className="bg-muted rounded-xl p-4 overflow-auto"><div className="bg-white p-4 rounded-lg" dangerouslySetInnerHTML={{ __html: html }} /></div>}
    </div>
  );
}

function Certificates() {
  const { data: students } = useSuspenseQuery(studentsQuery);
  const { data: lk } = useSuspenseQuery(lookupsQuery);
  const { school, year } = useSchool();
  const [studentId, setStudentId] = useState<string>();
  const [kind, setKind] = useState<CertKind>('character');
  const st = students.find(s => s.id === studentId);
  const cert = st && {
    name: st.fullName, number: st.studentNumber, className: lk.classes.find(c => c.id === st.classId)?.name ?? '', guardian: st.guardianName,
    phone: st.guardianPhone, dob: st.dateOfBirth, gender: st.gender, photo: st.photo, enrolled: st.enrollmentDate,
  };
  const issue = useMutation({
    mutationFn: () => issueCertificate({ data: { studentId: studentId!, kind } }),
    onSuccess: r => { openPrint('Certificate', certificateHtml(school, kind, cert!, r.certNo, year)); toast.success(`Certificate ${r.certNo} issued`); },
    onError: e => toast.error(e.message),
  });
  return (
    <div className="grid lg:grid-cols-[320px_1fr] gap-4">
      <Panel title="Issue certificate">
        <div className="space-y-3">
          <Field label="Student"><Pick value={studentId} onChange={setStudentId} placeholder="Choose student" className="w-full" options={students.map(s => ({ id: s.id, name: `${s.fullName} · ${s.studentNumber}` }))} /></Field>
          <Field label="Certificate"><Pick value={kind} onChange={v => v && setKind(v as CertKind)} placeholder="Type" className="w-full" options={[{ id: 'leaving', name: 'School leaving' }, { id: 'character', name: 'Character' }, { id: 'dob', name: 'Date of birth' }]} /></Field>
          <Button className="w-full" disabled={!st || issue.isPending} onClick={() => issue.mutate()}><Award className="h-4 w-4 me-2" />Issue & print</Button>
          <p className="text-xs text-muted-foreground">Each certificate gets the next number in sequence and is recorded in the audit log.</p>
        </div>
      </Panel>
      <div className="bg-muted rounded-xl p-4 overflow-auto">
        {cert ? <div className="bg-white rounded-lg origin-top scale-[0.6] -mb-[40%]" dangerouslySetInnerHTML={{ __html: certificateHtml(school, kind, cert, 'PREVIEW', year) }} /> : <Empty text="Choose a student to preview" icon={Award} />}
      </div>
    </div>
  );
}
