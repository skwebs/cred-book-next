/** Client-side projection that mirrors api/index.ts allocatePayment + statementRows.
 * It is a UI projection only; the API remains authoritative.
 */
export type ProjectableStatement = {
  id: number; card_id: number; statement_date: string; amount_minor: number;
  bank_amount_minor?: number | null; confirmed_at?: string | null; is_locked?: number;
  paid_minor: number; outstanding_minor: number; status: string; bill_amount_minor?: number;
};
export type ProjectablePayment = {
  id: number; card_id: number; amount_minor: number; paid_at: string;
  allocated_minor: number; unallocated_minor: number; deleted_at?: string | null;
};
export function projectPaymentAllocations<TS extends ProjectableStatement, TP extends ProjectablePayment>(
  sourceStatements: TS[], sourcePayments: TP[], policy: 'all_fifo' | 'generated_by_payment_date',
): { statements: TS[]; payments: TP[] } {
  const statements = sourceStatements.map(s => ({ ...s, paid_minor: 0, outstanding_minor: 0, status: 'unpaid', bill_amount_minor: Number(s.confirmed_at && s.bank_amount_minor != null ? s.bank_amount_minor : s.amount_minor) }));
  const allocations = new Map<number, number>();
  const orderedPayments = sourcePayments.filter(p => !p.deleted_at).slice().sort((a,b) => a.paid_at.localeCompare(b.paid_at) || a.id-b.id);
  const remaining = new Map(statements.map(s => [s.id, Math.max(0, Number(s.bill_amount_minor || 0))]));
  const paymentTotals = new Map<number, number>();
  for (const payment of orderedPayments) {
    let left = Math.max(0, Number(payment.amount_minor || 0));
    const eligible = statements.filter(s => s.card_id === payment.card_id && (policy === 'all_fifo' || s.statement_date.slice(0,10) <= payment.paid_at.slice(0,10))).slice().sort((a,b) => a.statement_date.localeCompare(b.statement_date) || a.id-b.id);
    for (const statement of eligible) {
      if (left <= 0) break;
      const due = remaining.get(statement.id) || 0;
      const allocated = Math.min(left, due);
      if (allocated > 0) {
        remaining.set(statement.id, due-allocated);
        allocations.set(statement.id, (allocations.get(statement.id)||0)+allocated);
        left -= allocated;
      }
    }
    paymentTotals.set(payment.id, Number(payment.amount_minor||0)-left);
  }
  const projectedStatements = statements.map(s => {
    const paid = allocations.get(s.id)||0;
    const due = Math.max(0, Number(s.bill_amount_minor||0)-paid);
    return { ...s, paid_minor: paid, outstanding_minor: due, status: due===0?'paid':paid>0?'partial':'unpaid' } as TS;
  });
  const projectedPayments = sourcePayments.map(p => {
    const allocated = p.deleted_at ? 0 : (paymentTotals.get(p.id)||0);
    return { ...p, allocated_minor: allocated, unallocated_minor: Math.max(0, Number(p.amount_minor||0)-allocated) } as TP;
  });
  return { statements: projectedStatements, payments: projectedPayments };
}
