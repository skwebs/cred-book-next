import React, { createContext, useContext } from 'react';

export type RoutePageContent = {
  dashboard: React.ReactNode;
  transactions: React.ReactNode;
  card: React.ReactNode;
  payments: React.ReactNode;
  settings: React.ReactNode;
  settingsFinancial: React.ReactNode;
  settingsExperience: React.ReactNode;
  settingsStorage: React.ReactNode;
  settingsAccount: React.ReactNode;
  settingsAbout: React.ReactNode;
  cardCreate: React.ReactNode;
  cardEdit: React.ReactNode;
  transactionCreate: React.ReactNode;
  transactionEdit: React.ReactNode;
  paymentCreate: React.ReactNode;
  paymentEdit: React.ReactNode;
};

export type RouteTransaction = {
  id: number;
  card_id: number;
  card_name: string;
  particular: string;
  amount_minor: number;
  txn_at: string;
  settlement_date: string;
  payment_method: 'swipe' | 'online' | 'upi';
  upi_app_id: number | null;
  upi_app_name: string;
  notes: string;
  category?: string;
  tags?: string;
  has_attachment?: number;
};
export type RoutePayment = { id: number; amount_minor?: number; card_name?: string; paid_at?: string; reference?: string; allocated_minor?: number; unallocated_minor?: number; notes?: string };
export type RouteCard = { id: number; name: string; bank_name: string; last4: string; active: number; credit_limit_minor?: number | null; current_minor?: number; dues_minor?: number; dues_display_minor?: number; dues_status?: 'overdue'|'due'|'partially_paid'|'fully_paid'|'no_dues'; dues_status_days?: number; fully_paid_at?: string | null; current_cycle_statement_generated?: boolean; current_cycle_statement_amount_minor?: number | null; cycle_end?: string; latest_statement_id?: number | null; billing_day?: number; due_days?: number };

export type AppRouteContext = {
  pages: RoutePageContent;
  txns: RouteTransaction[];
  paymentsData: RoutePayment[];
  deletedPaymentsData?: RoutePayment[];
  restorePayment?: (payment: any) => void;
  cardsData?: RouteCard[];
  dataReady: boolean;
  deletePayment: (payment: any) => void;
  deleteTransaction: (txn: any) => void;
  removeTransactionAttachment: (txn: any) => Promise<boolean>;
  deleteCard: (card: any) => void;
  appsData?: { id: number; name: string; active: number }[];
  saveUpiApp: (name: string, id?: number) => Promise<boolean>;
  deactivateUpiApp: (id: number) => void;
};


const AppRouteContext = createContext<AppRouteContext | null>(null);

export function AppRouteContextProvider({ value, children }: { value: AppRouteContext; children: React.ReactNode }) {
  return React.createElement(AppRouteContext.Provider, { value }, children);
}

export function useAppRouteContext<T extends AppRouteContext = AppRouteContext>(): T {
  const context = useContext(AppRouteContext);
  if (!context) throw new Error('App route context is unavailable');
  return context as T;
}
