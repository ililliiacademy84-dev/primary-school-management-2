import { createFileRoute } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { queryOptions, useMutation, useQuery, useQueryClient, useSuspenseQuery } from '@tanstack/react-query';
import { Timer, FileQuestion } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@project/components/ui/button';
import { Card } from '@project/components/ui/card';
import { Badge } from '@project/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@project/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@project/components/ui/tabs';
import { PageHeader } from '../../components/kit';
import { ResourceManager } from '../../components/ResourceManager';
import { listQuizzes, startQuiz, submitQuiz } from '../../lib/messaging.functions';

const quizzesQuery = queryOptions({ queryKey: ['quizzes'], queryFn: () => listQuizzes() });

export const Route = createFileRoute('/_app/quizzes')({
  head: () => ({ meta: [{ title: 'Online quizzes' }] }),
  loader: ({ context }) => context.queryClient.query(quizzesQuery),
  component: Quizzes,
});

function Quizzes() {
  const { data } = useSuspenseQuery(quizzesQuery);
  const [taking, setTaking] = useState<string | null>(null);
  const list = (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {data.quizzes.length === 0 && <p className="text-muted-foreground text-sm">No quizzes yet.</p>}
      {data.quizzes.map(q => (
        <Card key={q.id} className="p-4 space-y-2">
          <div className="flex justify-between gap-2"><h3 className="font-semibold">{q.title}</h3><Badge variant="secondary">{q.status}</Badge></div>
          <p className="text-sm text-muted-foreground">{[q.className, q.subject].filter(Boolean).join(' · ')}</p>
          <p className="text-sm flex items-center gap-1"><Timer className="h-4 w-4" />{q.minutes} min · {q.questionCount} questions</p>
          {q.myScore ? <p className="text-sm font-medium">Your score: {q.myScore}</p>
            : q.status === 'Published' && !data.manage && <Button size="sm" onClick={() => setTaking(q.id)}>Start quiz</Button>}
          {data.manage && q.attempts.length > 0 && (
            <ul className="text-xs border-t pt-2 space-y-0.5">
              {[...q.attempts].sort((x, y) => y.score - x.score).map(t => <li key={t.id} className="flex justify-between"><span>{t.name}</span><span>{t.score}/{t.total}</span></li>)}
            </ul>
          )}
        </Card>
      ))}
    </div>
  );
  return (
    <div>
      <PageHeader title="Online quizzes" icon={FileQuestion} subtitle="Timed multiple-choice quizzes, marked automatically" />
      {data.manage ? (
        <Tabs defaultValue="results">
          <TabsList className="mb-4"><TabsTrigger value="results">Quizzes & results</TabsTrigger><TabsTrigger value="manage">Create & edit</TabsTrigger></TabsList>
          <TabsContent value="results">{list}</TabsContent>
          <TabsContent value="manage"><ResourceManager resource="quizzes" defaults={{ status: 'Draft', durationMinutes: 15 }} /></TabsContent>
        </Tabs>
      ) : list}
      {taking && <TakeQuiz id={taking} onClose={() => setTaking(null)} />}
    </div>
  );
}

function TakeQuiz({ id, onClose }: { id: string; onClose: () => void }) {
  const qc = useQueryClient();
  const quiz = useQuery({ queryKey: ['quizzes', 'take', id], queryFn: () => startQuiz({ data: { id } }), retry: false, staleTime: Infinity });
  const [answers, setAnswers] = useState<number[]>([]);
  const [left, setLeft] = useState<number | null>(null);
  const [result, setResult] = useState<{ score: number; total: number } | null>(null);
  const submit = useMutation({
    mutationFn: () => submitQuiz({ data: { id, answers: (quiz.data?.questions ?? []).map((_, i) => answers[i] ?? -1) } }),
    onSuccess: r => { setResult(r); return qc.invalidateQueries({ queryKey: ['quizzes'] }); },
    onError: e => toast.error(e.message),
  });
  useEffect(() => { if (quiz.data && left === null) setLeft(quiz.data.minutes * 60); }, [quiz.data, left]);
  useEffect(() => {
    if (left === null || result || submit.isPending) return;
    if (left <= 0) { submit.mutate(); return; }
    const t = setTimeout(() => setLeft(left - 1), 1000);
    return () => clearTimeout(t);
  }, [left, result, submit]);
  return (
    <Dialog open onOpenChange={o => !o && !submit.isPending && onClose()}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle className="flex justify-between pr-6">{quiz.data?.title ?? 'Quiz'}
          {left !== null && !result && <span className="font-mono text-primary">{Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}</span>}</DialogTitle></DialogHeader>
        {quiz.error && <p className="text-destructive">{quiz.error.message}</p>}
        {result ? (
          <div className="text-center py-8"><p className="text-4xl font-bold">{result.score}/{result.total}</p><Button className="mt-4" onClick={onClose}>Done</Button></div>
        ) : quiz.data && (
          <div className="space-y-5">
            {quiz.data.questions.map((q, i) => (
              <div key={i}><p className="font-medium mb-2">{i + 1}. {q.q}</p>
                <div className="grid gap-1.5">{q.options.map((o, k) => (
                  <button key={k} type="button" onClick={() => setAnswers(a => { const n = [...a]; n[i] = k; return n; })}
                    className={`text-left rounded-md border px-3 py-2 text-sm ${answers[i] === k ? 'border-primary bg-primary/10' : 'hover:bg-muted'}`}>
                    {String.fromCharCode(65 + k)}. {o}</button>
                ))}</div>
              </div>
            ))}
            <Button onClick={() => submit.mutate()} disabled={submit.isPending}>{submit.isPending ? 'Submitting…' : 'Submit answers'}</Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
