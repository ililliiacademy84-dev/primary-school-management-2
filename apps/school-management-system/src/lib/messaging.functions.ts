import { z } from 'zod';
import { signedInFn, ZiteError } from 'zitejs/start';
import { zite } from 'zitejs/db';
import { audit, getActor, ids, notify } from './actor.server';
import { canRead, canWrite } from './roles';
import { isFamily } from './family.server';

const CHANNELS = ['SMS', 'WhatsApp', 'Telegram', 'Email', 'App notification'] as const;
const AUDIENCES = ['Parents', 'Students', 'Staff', 'Fee defaulters', 'Admission inquiries', 'Specific numbers'] as const;

async function resolveRecipients(audience: (typeof AUDIENCES)[number], email: boolean, custom: string) {
  const pick = (r: { phone?: string; email?: string }) => (email ? r.email : r.phone)?.trim() || null;
  if (audience === 'Specific numbers') return custom.split(/[\n,;]+/).map(s => s.trim()).filter(Boolean);
  if (audience === 'Staff') return (await zite.staffMembers.findAll({ limit: 2000 })).records.filter(s => s.status !== 'Inactive').map(pick);
  if (audience === 'Admission inquiries') return (await zite.admissionInquiries.findAll({ limit: 2000 })).records.filter(r => r.status !== 'Closed' && r.status !== 'Admitted').map(pick);
  if (audience === 'Students') return (await zite.students.findAll({ limit: 2000 })).records.filter(s => (s.status ?? 'Active') === 'Active').map(s => (email ? s.email : s.emergencyContactPhone) ?? null);
  const guardians = (await zite.guardians.findAll({ limit: 2000 })).records;
  if (audience === 'Parents') return guardians.map(pick);
  const owing = new Set((await zite.invoices.findAll({ limit: 2000 })).records.filter(i => i.status === 'Unpaid' || i.status === 'Partial').flatMap(i => ids(i.student)));
  return guardians.filter(g => ids(g.students).some(s => owing.has(s))).map(pick);
}

export const sendMessage = signedInFn({ method: 'POST', description: 'Send a message by SMS, WhatsApp, Telegram, email or app notification to a group' })
  .validator(z.object({
    channel: z.enum(CHANNELS), audience: z.enum(AUDIENCES), subject: z.string().max(200).optional(),
    message: z.string().trim().min(1, { error: 'Write a message' }).max(2000), numbers: z.string().max(5000).optional(),
  }))
  .handler(async ({ data, context }) => {
    const a = await getActor(context.user);
    if (!canWrite(a.role, 'messages')) throw new ZiteError('FORBIDDEN', 'Not allowed');
    const list = [...new Set((await resolveRecipients(data.audience, data.channel === 'Email', data.numbers ?? '')).filter((x): x is string => !!x))];
    if (data.channel !== 'App notification' && !list.length) throw new ZiteError('BAD_REQUEST', 'No recipients with contact details found');
    if (data.channel === 'App notification') {
      const roles = data.audience === 'Staff' ? ['Super Administrator', 'School Director', 'Registrar', 'Teacher', 'Homeroom Teacher', 'Accountant'] : data.audience === 'Students' ? ['Student'] : ['Parent'];
      await notify({ title: data.subject || 'School message', message: data.message, category: 'General', roles });
    }
    const log = await zite.messageLogs.create({ record: {
      subject: data.subject || null, channel: data.channel, audience: data.audience, recipients: list.join('\n'), recipientCount: list.length,
      message: data.message, status: data.channel === 'App notification' ? 'Sent' : 'Queued', sentAt: new Date().toISOString(), sentBy: a.name,
    } });
    await audit(a, 'Messages', `Sent ${data.channel}`, log.id, `${data.audience}: ${list.length}`);
    return { count: list.length, status: data.channel === 'App notification' ? 'Sent' : 'Queued' };
  });

// ---------- Quizzes ----------
type Q = { q: string; options: string[]; answer: number };
function parseQuestions(text?: string | null): Q[] {
  return (text ?? '').split('\n').map(l => l.split('|').map(s => s.trim())).filter(p => p.length >= 4).map(p => {
    const letter = (p[p.length - 1] || 'A').toUpperCase();
    const options = p.slice(1, -1).filter(Boolean);
    return { q: p[0], options, answer: Math.max(0, letter.charCodeAt(0) - 65) };
  });
}

export const listQuizzes = signedInFn({ method: 'GET', description: 'Quizzes the signed-in person can take or manage, with their scores' }).handler(async ({ context }) => {
  const a = await getActor(context.user);
  const manage = canWrite(a.role, 'academics');
  if (!manage && !isFamily(a) && !canRead(a.role, 'academics')) throw new ZiteError('FORBIDDEN', 'No access');
  const [quizzes, attempts] = await Promise.all([zite.quizzes.findAll({ limit: 500 }), zite.quizAttempts.findAll({ limit: 2000 })]);
  return {
    manage,
    quizzes: quizzes.records.filter(q => manage || q.status === 'Published').map(q => {
      const mine = attempts.records.filter(t => ids(t.quiz).includes(q.id));
      const own = mine.find(t => ids(t.takenBy).includes(a.userId));
      return {
        id: q.id, title: q.title ?? '', className: q.className ?? '', subject: q.subject ?? '', minutes: q.durationMinutes ?? 10,
        status: q.status ?? 'Draft', questionCount: parseQuestions(q.questions).length,
        myScore: own ? `${own.score ?? 0}/${own.total ?? 0}` : null,
        attempts: manage ? mine.map(t => ({ id: t.id, name: t.studentName ?? '', score: t.score ?? 0, total: t.total ?? 0, at: t.submittedAt ?? '' })) : [],
      };
    }),
  };
});

export const startQuiz = signedInFn({ method: 'GET', description: 'Questions of a published quiz without the answers' })
  .validator(z.object({ id: z.string() }))
  .handler(async ({ data, context }) => {
    const q = await zite.quizzes.findOne({ id: data.id });
    if (!q || q.status !== 'Published') throw new ZiteError('NOT_FOUND', 'This quiz is not open');
    const { records } = await zite.quizAttempts.findAll({ filters: { takenBy: context.user.id }, limit: 500 });
    if (records.some(t => ids(t.quiz).includes(q.id))) throw new ZiteError('CONFLICT', 'You already took this quiz');
    return { title: q.title ?? '', minutes: q.durationMinutes ?? 10, questions: parseQuestions(q.questions).map(x => ({ q: x.q, options: x.options })) };
  });

export const submitQuiz = signedInFn({ method: 'POST', description: 'Hand in quiz answers and get the score' })
  .validator(z.object({ id: z.string(), answers: z.array(z.number().int().min(-1)) }))
  .handler(async ({ data, context }) => {
    const a = await getActor(context.user);
    const q = await zite.quizzes.findOne({ id: data.id });
    if (!q || q.status !== 'Published') throw new ZiteError('NOT_FOUND', 'This quiz is not open');
    const { records } = await zite.quizAttempts.findAll({ filters: { takenBy: context.user.id }, limit: 500 });
    if (records.some(t => ids(t.quiz).includes(q.id))) throw new ZiteError('CONFLICT', 'You already took this quiz');
    const qs = parseQuestions(q.questions);
    const score = qs.reduce((s, x, i) => s + (data.answers[i] === x.answer ? 1 : 0), 0);
    await zite.quizAttempts.create({ record: { studentName: a.name, quiz: q.id, takenBy: context.user.id, score, total: qs.length, answers: JSON.stringify(data.answers), submittedAt: new Date().toISOString() } });
    return { score, total: qs.length };
  });
