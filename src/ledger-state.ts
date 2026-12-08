import type { Dispatch, SetStateAction } from 'react';

/**
 * The single client-side owner for ledger source records and the server's
 * aggregate snapshot. Route components continue receiving the same values;
 * this reducer makes updates to these collections one atomic React transition.
 */
export type LedgerState<
  TCard,
  TTransaction,
  TStatement,
  TPayment,
  TApp,
  TDashboard,
> = {
  cards: TCard[];
  transactions: TTransaction[];
  statements: TStatement[];
  payments: TPayment[];
  deletedPayments: TPayment[];
  apps: TApp[];
  dashboard: TDashboard | null;
  settings: {
    budgetMinor: number;
    categories: string[];
    outstandingDisplayMode: 'monthly' | 'historical' | 'both';
    paymentAllocationPolicy: 'all_fifo' | 'generated_by_payment_date';
    defaultTransactionCardId: number | null;
    defaultTransactionPaymentMethod: 'upi' | 'online' | 'swipe' | null;
    defaultTransactionUpiAppId: number | null;
  };
};


export type LedgerAction<T extends LedgerState<unknown, unknown, unknown, unknown, unknown, unknown>> =
  | { type: 'replace'; value: T }
  | { type: 'patch'; value: Partial<T> }
  | { [K in keyof T]: { type: 'set'; key: K; value: SetStateAction<T[K]> } }[keyof T];

export function ledgerReducer<T extends LedgerState<unknown, unknown, unknown, unknown, unknown, unknown>>(
  state: T,
  action: LedgerAction<T>,
): T {
  if (action.type === 'replace') return action.value;
  if (action.type === 'patch') return { ...state, ...action.value };
  const key = action.key;
  const nextValue = typeof action.value === 'function'
    ? (action.value as (previous: T[typeof key]) => T[typeof key])(state[key])
    : action.value;
  if (Object.is(state[key], nextValue)) return state;
  return { ...state, [key]: nextValue } as T;
}

export function createLedgerSetter<
  T extends LedgerState<unknown, unknown, unknown, unknown, unknown, unknown>,
  K extends keyof T,
>(dispatch: Dispatch<LedgerAction<T>>, key: K): Dispatch<SetStateAction<T[K]>> {
  return value => dispatch({ type: 'set', key, value } as LedgerAction<T>);
}
