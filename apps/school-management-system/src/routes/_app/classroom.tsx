import { createFileRoute } from '@tanstack/react-router';
import { useSuspenseQuery } from '@tanstack/react-query';
import { BookMarked } from 'lucide-react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@project/components/ui/tabs';
import { sessionQuery } from '../../lib/queries';
import { useI18n } from '../../lib/i18n';
import { PageHeader } from '../../components/kit';
import { subjectsQuery } from '../../components/academics/shared';
import { DiaryTab } from '../../components/classroom/DiaryTab';
import { MaterialsTab } from '../../components/classroom/MaterialsTab';

export const Route = createFileRoute('/_app/classroom')({
  head: () => ({ meta: [{ title: 'Classroom' }] }),
  loader: ({ context }) => Promise.all([context.queryClient.query(sessionQuery), context.queryClient.query(subjectsQuery)]),
  component: Classroom,
});

function Classroom() {
  const { t } = useI18n();
  useSuspenseQuery(sessionQuery);
  return (
    <div>
      <PageHeader title={t('classroom')} icon={BookMarked} subtitle="Homework diary, study materials, lectures and online classes" />
      <Tabs defaultValue="diary">
        <TabsList className="mb-4"><TabsTrigger value="diary">Homework diary</TabsTrigger><TabsTrigger value="materials">Study materials & online classes</TabsTrigger></TabsList>
        <TabsContent value="diary"><DiaryTab /></TabsContent>
        <TabsContent value="materials"><MaterialsTab /></TabsContent>
      </Tabs>
    </div>
  );
}
