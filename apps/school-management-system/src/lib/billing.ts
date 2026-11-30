import type { QueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { getStudentBilling } from './finance.functions';
import { openPrint } from './exporters';
import { feeVoucherHtml, receiptHtml, type School } from './templates';

const billing = (qc: QueryClient, studentId: string) =>
  qc.fetchQuery({ queryKey: ['invoices', 'billing', studentId], queryFn: () => getStudentBilling({ data: { studentId } }), staleTime: 0 });

export async function printVoucher(qc: QueryClient, school: School, studentId: string) {
  try {
    const b = await billing(qc, studentId);
    openPrint(`Fee voucher · ${b.student.name}`, feeVoucherHtml(school, b), '@page{size:A4 landscape}');
  } catch (e) {
    toast.error((e as Error).message);
  }
}

export async function printReceipt(qc: QueryClient, school: School, studentId: string, paymentId: string) {
  try {
    const b = await billing(qc, studentId);
    const p = b.payments.find(x => x.id === paymentId);
    if (!p) return toast.error('Payment not found');
    const open = b.invoices.filter(i => i.status === 'Unpaid' || i.status === 'Partial');
    const remaining = open.reduce((s, i) => s + i.total - i.paid, 0);
    openPrint(`Receipt ${p.number}`, receiptHtml(school, b.student, p, remaining, open.length));
  } catch (e) {
    toast.error((e as Error).message);
  }
}
