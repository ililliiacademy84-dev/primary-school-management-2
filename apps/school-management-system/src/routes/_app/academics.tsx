import { createFileRoute } from '@tanstack/react-router';
import { useSuspenseQuery } from '@tanstack/react-query';
import { GraduationCap } from 'lucide-react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@project/components/ui/tabs';
import { sessionQuery } from '../../lib/queries';
import { canWrite } from '../../lib/roles';
import { useI18n } from '../../lib/i18n';
import { PageHeader } from '../../components/kit';
import { examsQuery, subjectsQuery } from '../../components/academics/shared';
import { ResultsTab } from '../../components/academics/ResultsTab';
import { MarksEntryTab } from '../../components/academics/MarksEntryTab';
import { ExamsTab } from '../../components/academics/ExamsTab';
import { TimetableTab } from '../../components/academics/TimetableTab';
import { SubjectsTab } from '../../components/academics/SubjectsTab';

export const Route = createFileRoute('/_app/academics')({
  head: () => ({ meta: [{ title: 'Exams & Academics' }] }),
  loader: ({ context }) => Promise.all([context.queryClient.query(sessionQuery), context.queryClient.query(examsQuery), context.queryClient.query(subjectsQuery)]),
  component: Academics,
});

function Academics() {
  const { t } = useI18n();
  const { data: session } = useSuspenseQuery(sessionQuery);
  const role = session.actor.role;
  const family = role === 'Parent' || role === 'Student';
  const writer = !family && canWrite(role, 'academics');
  return (
    <div>
      <PageHeader title={t('academics')} icon={GraduationCap} subtitle={family ? 'Results, timetable and exam schedule' : 'Subjects, timetables, exams, marks, grades and positions'} />
      <Tabs defaultValue="results">
        <TabsList className="flex-wrap h-auto mb-4">
          <TabsTrigger value="results">Results</TabsTrigger>
          {writer && <TabsTrigger value="marks">Marks entry</TabsTrigger>}
          <TabsTrigger value="exams">{family ? 'Exam schedule' : 'Exams & tests'}</TabsTrigger>
          <TabsTrigger value="timetable">Timetable</TabsTrigger>
          {!family && <TabsTrigger value="subjects">Subjects</TabsTrigger>}
        </TabsList>
        <TabsContent value="results"><ResultsTab /></TabsContent>
        {writer && <TabsContent value="marks"><MarksEntryTab /></TabsContent>}
        <TabsContent value="exams"><ExamsTab /></TabsContent>
        <TabsContent value="timetable"><TimetableTab /></TabsContent>
        {!family && <TabsContent value="subjects"><SubjectsTab /></TabsContent>}
      </Tabs>
    </div>
  );
}
