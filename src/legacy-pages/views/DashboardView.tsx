import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation, useNavigate } from 'react-router-dom';
import { CreditCard, Eye, Pencil, ReceiptText, Wallet, X } from 'lucide-react';
import type { Card, DashboardData, StateSetter } from './view-types';
import { formatDateOnly } from '../../lib/date-utils';
type Props = { [key: string]: any; activeCards: Card[]; cards: Card[]; dashboard: DashboardData | null; setSummaryExpanded: StateSetter<boolean>; setCardsExpanded: StateSetter<boolean>; onMakePaymentForCard: (card: Card) => void; onViewCardDetails: (card: Card, statementId?: number) => void; onEditCardFromDues: (card: Card) => void; duesDetailsOpen?: boolean; duesRouteCardId?: number | null; duesRouteStatementId?: number | null; onCloseDuesDetails?: () => void };

function daysUntilDate(dateValue: unknown): number | null {
  const value = String(dateValue || '').slice(0, 10);
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  const target = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  if (Number.isNaN(target.getTime()) || target.getFullYear() !== Number(match[1]) || target.getMonth() !== Number(match[2]) - 1 || target.getDate() !== Number(match[3])) return null;
  target.setHours(0, 0, 0, 0);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.round((target.getTime() - today.getTime()) / 86400000);
}

function cycleEndStatus(cycleEndValue: unknown) {
  const days = daysUntilDate(cycleEndValue);
  if (days === null) return null;
  if (days < 0) {
    const elapsed = Math.abs(days);
    return { label: `Cycle ended ${elapsed} ${elapsed === 1 ? 'day' : 'days'} ago`, color: 'text-slate-600 dark:text-neutral-400' };
  }
  if (days === 0) return { label: 'Cycle ends today', color: 'text-amber-700 dark:text-amber-400' };
  return { label: `Cycle ends in ${days} ${days === 1 ? 'day' : 'days'}`, color: 'text-slate-600 dark:text-neutral-400' };
}

function statementDueStatus(dueDateValue: unknown) {
  const dueDateText = String(dueDateValue || '').slice(0, 10);
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dueDateText);
  if (!match) return null;
  const dueDate = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  if (Number.isNaN(dueDate.getTime())) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const daysUntilDue = Math.round((dueDate.getTime() - today.getTime()) / 86400000);
  if (daysUntilDue < 0) {
    const overdueDays = Math.abs(daysUntilDue);
    return { label: `Overdue ${overdueDays} ${overdueDays === 1 ? 'day' : 'days'}`, color: 'text-red-700 dark:text-red-400' };
  }
  if (daysUntilDue === 0) return { label: 'Due today', color: 'text-amber-700 dark:text-amber-400' };
  return { label: `Due in ${daysUntilDue} ${daysUntilDue === 1 ? 'day' : 'days'}`, color: 'text-amber-700 dark:text-amber-400' };
}

type DuesBillRowProps = {
  card: Card | undefined;
  title: string;
  dueDate?: unknown;
  amountMinor: number;
  dueStatus: { label: string; color: string } | null;
  day: (value: unknown) => string;
  formatAmount: (value: number) => string;
  onMakePayment: (card: Card) => void;
  onViewCard: (card: Card) => void;
  onEditCard: (card: Card) => void;
  statements?: any[];
};

function DuesBillRow({ card, title, dueDate, amountMinor, dueStatus, day, formatAmount, onMakePayment, onViewCard, onEditCard, statements = [] }: DuesBillRowProps) {
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  const navigate = useNavigate();
  const location = useLocation();
  const duesPath = card ? `/dashboard/dues/${card.id}` : '';
  const openDetails = () => {
    if (!card) return;
    const statementId = statements.length === 1 ? `?statementId=${encodeURIComponent(String(statements[0].id))}` : '';
    navigate(`${duesPath}${statementId}`, { state: { backgroundLocation: location } });
  };
  const pressTimer = useRef<number | null>(null);
  const longPressTriggered = useRef(false);
  const ignoreLongPressReleaseClick = useRef(false);
  const clearPress = () => {
    if (pressTimer.current !== null) window.clearTimeout(pressTimer.current);
    pressTimer.current = null;
  };
  const openMenu = (x: number, y: number) => {
    setMenu({
      x: Math.max(8, Math.min(x, window.innerWidth - 224)),
      y: Math.max(8, Math.min(y, window.innerHeight - 190)),
    });
  };

  useEffect(() => {
    if (!menu) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenu(null);
    };
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [menu]);

  const makePayment = () => {
    setMenu(null);
    if (card && amountMinor > 0) onMakePayment(card);
  };
  const viewCard = () => {
    setMenu(null);
    if (card) onViewCard(card);
  };
  const editCard = () => {
    setMenu(null);
    if (card) onEditCard(card);
  };

  return (
    <>
      <button
        type="button"
        onClick={() => {
          if (longPressTriggered.current) {
            longPressTriggered.current = false;
            return;
          }
          if (!card) return;
          openDetails();
        }}
        onContextMenu={event => {
          event.preventDefault();
          if (card) openMenu(event.clientX, event.clientY);
        }}
        onTouchStart={event => {
          if (!card) return;
          clearPress();
          longPressTriggered.current = false;
          const touch = event.touches[0];
          const x = touch.clientX;
          const y = touch.clientY;
          pressTimer.current = window.setTimeout(() => {
            longPressTriggered.current = true;
            ignoreLongPressReleaseClick.current = true;
            openMenu(x, y);
          }, 520);
        }}
        onTouchMove={clearPress}
        onTouchEnd={() => {
          clearPress();
          if (longPressTriggered.current) window.setTimeout(() => { longPressTriggered.current = false; ignoreLongPressReleaseClick.current = false; }, 700);
        }}
        onTouchCancel={clearPress}
        aria-label={`${title}, ${formatAmount(amountMinor)}. ${dueStatus?.label || 'No dues'}. Tap to view dues details; long press for more actions.`}
        className="dashboard-dues-item flex w-full min-w-0 items-center justify-between gap-3 border-b border-neutral-800/80 px-2.5 py-2 text-left last:border-b-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-violet-500"
      >
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium">{title}</span>
          <span className="mt-0.5 block text-[11px] text-neutral-500">{dueDate ? `Dues on ${formatDateOnly(String(dueDate), 'DD MMM YYYY')}` : 'No dues'}</span>
        </span>
        <span className="flex shrink-0 flex-col items-end">
          <span className="text-sm font-semibold tabular-nums">{formatAmount(amountMinor)}</span>
          {dueStatus ? <span className={`mt-0.5 text-[10px] font-medium ${dueStatus.color}`}>{dueStatus.label}</span> : <span className="mt-0.5 text-[10px] font-medium text-neutral-500">No dues</span>}
        </span>
      </button>
      {menu && card && createPortal(
        <div className="fixed inset-0 z-[90]" onClick={() => { if (ignoreLongPressReleaseClick.current) { ignoreLongPressReleaseClick.current = false; return; } setMenu(null); }} onContextMenu={event => event.preventDefault()}>
          <div
            data-dues-context-menu
            role="menu"
            aria-label={`${title} actions`}
            onClick={event => event.stopPropagation()}
            style={{ left: menu.x, top: menu.y }}
            className="fixed z-[91] w-56 rounded-2xl border border-neutral-700 bg-neutral-900 p-1.5 text-neutral-100 shadow-2xl shadow-black/40"
          >
            <button type="button" role="menuitem" disabled={amountMinor <= 0} onClick={makePayment} className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-medium hover:bg-neutral-800 disabled:cursor-not-allowed disabled:opacity-40"><Wallet size={17} className="text-violet-300"/>Make payment</button>
            <button type="button" role="menuitem" onClick={viewCard} className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-medium hover:bg-neutral-800"><CreditCard size={17} className="text-neutral-400"/>View card details</button>
            <button type="button" role="menuitem" onClick={editCard} className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-medium hover:bg-neutral-800"><Pencil size={17} className="text-neutral-400"/>Edit card</button>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}


export default function DashboardView(props: Props) {
  const { Activity, CalendarDays, ChevronDown, ChevronRight, CreditCard, Empty, Link, ModalLink, Plus, TxnRow, onCopyTxn, onDeleteTxn, onEditTxn, onViewTxn, upcomingBills = [], activeCards, budgetMinor, budgetMonth, budgetPct, previousCalendarMonthSpend, budgetCalendarMonthSpend, cards, cardsExpanded, currentSpend, dashboard, dashboardMoney, day, excessPct, fillBudgetPct, followingBudgetSpend, goTab, money, monthLabel, nextBudgetMonth, nextBudgetPct, nextBudgetSpend, nextExcessPct, nextFillBudgetPct, nextMonthUnpaid, monthlyOutstanding = 0, priorOutstanding = 0, historicalOutstanding = nextMonthUnpaid, outstandingDisplayMode = 'both', overviewIndex, overviewTrackRef, previousBudgetMonth, previousDues, setActiveCard, setCardsExpanded, setCycle, setEditTxn, setOverviewIndex, setSummaryExpanded, summaryExpanded, statements = [], onMakePaymentForCard, onViewCardDetails, onEditCardFromDues, duesDetailsOpen = false, duesRouteCardId = null, duesRouteStatementId = null, onCloseDuesDetails } = props;
  const latestTransactions = dashboard?.latest ?? [];
  // Monthly overview compares the complete Upcoming Bills total with the budget.
  // Generated statement dues and not-yet-generated cycle spend are already
  // combined by calculateUpcomingBills; do not substitute billed-only totals.
  const upcomingBillsMinor = upcomingBills.reduce((sum: number, item: any) => sum + Number(item.amountMinor || 0), 0);
  const upcomingBudgetPct = budgetMinor > 0 ? upcomingBillsMinor / budgetMinor * 100 : (upcomingBillsMinor > 0 ? Infinity : 0);
  const upcomingFillBudgetPct = budgetMinor > 0 ? (upcomingBillsMinor > budgetMinor ? budgetMinor / upcomingBillsMinor * 100 : Math.min(100, upcomingBudgetPct)) : 0;
  const upcomingExcessPct = upcomingBillsMinor > budgetMinor && upcomingBillsMinor > 0 ? (upcomingBillsMinor - budgetMinor) / upcomingBillsMinor * 100 : (budgetMinor === 0 && upcomingBillsMinor > 0 ? 100 : 0);
  const [activityTab, setActivityTab] = useState<'dues' | 'upcoming' | 'recent'>(() => {
    if (typeof window === 'undefined') return 'dues';
    try {
      const savedTab = window.localStorage.getItem('ccm-dashboard-activity-tab');
      return savedTab === 'recent' || savedTab === 'upcoming' ? savedTab : 'dues';
    } catch {
      return 'dues';
    }
  });
  useEffect(() => {
    try {
      window.localStorage.setItem('ccm-dashboard-activity-tab', activityTab);
    } catch {
      // Keep the in-memory selection when browser storage is unavailable.
    }
  }, [activityTab]);
  // The display preference is configured in Settings and shared through localStorage.
  const [duesDisplayMode] = useState<'dues' | 'all'>(() => {
    if (typeof window === 'undefined') return 'dues';
    try {
      return window.localStorage.getItem('ccm-dashboard-dues-display-mode') === 'all' ? 'all' : 'dues';
    } catch {
      return 'dues';
    }
  });
  const recentTransactions = latestTransactions;
  // Recent Spent shows the forecast amount expected to be billed/attributed for payment next month.
  // Reuse the dashboard forecast already used by Monthly Overview; do not aggregate transactions again.
  const recentSpentMinor = nextBudgetSpend;
  const outstandingStatements = useMemo(() => statements
    .filter((statement: any) => Number(statement.outstanding_minor || 0) > 0)
    .sort((a: any, b: any) => String(a.due_date || '').localeCompare(String(b.due_date || ''))), [statements]);
  const totalDuesMinor = outstandingStatements.reduce((total: number, statement: any) => total + Number(statement.outstanding_minor || 0), 0);
  const duesByCard = useMemo(() => {
    const grouped = new Map<number, any[]>();
    for (const statement of outstandingStatements) {
      const cardId = Number(statement.card_id);
      const existing = grouped.get(cardId) || [];
      existing.push(statement);
      grouped.set(cardId, existing);
    }
    return grouped;
  }, [outstandingStatements]);

  // Dues Details is owned by the Dashboard route, not by an individual list row.
  // This keeps direct URL loads and refreshes independent of the dues tab/list rendering.
  const isDuesDetailsRoute = duesDetailsOpen;
  const routeDuesCard = isDuesDetailsRoute
    ? cards.find((item: Card) => item.id === Number(duesRouteCardId))
    : undefined;
  const requestedStatementId = duesRouteStatementId == null ? null : String(duesRouteStatementId);
  const routeCardStatements = routeDuesCard
    ? outstandingStatements.filter((statement: any) => Number(statement.card_id) === routeDuesCard.id)
    : [];
  const routeDuesStatements = requestedStatementId
    ? routeCardStatements.filter((statement: any) => Number(statement.id) === Number(requestedStatementId))
    : routeCardStatements;
  const routeDuesAmountMinor = routeDuesStatements.reduce((sum: number, statement: any) => sum + Number(statement.outstanding_minor || 0), 0);
  const routeDuesDate = routeDuesStatements[0]?.due_date;
  const routeDuesStatus = routeDuesDate ? statementDueStatus(routeDuesDate) : null;
  const closeDuesDetails = () => onCloseDuesDetails?.();
  const viewDuesCard = () => {
    if (!routeDuesCard) return;
    const statement = routeDuesStatements[0];
    onViewCardDetails(routeDuesCard, statement ? Number(statement.id) : undefined);
  };
  const editDuesCard = () => {
    if (!routeDuesCard) return;
    onEditCardFromDues(routeDuesCard);
  };
  const recordDuesPayment = () => {
    if (!routeDuesCard || routeDuesAmountMinor <= 0) return;
    // Navigate directly from the dues route to the payment route. Calling
    // closeDuesDetails() first causes two competing navigations in one click,
    // which can discard the payment modal's backgroundLocation state.
    onMakePaymentForCard(routeDuesCard);
  };

  return (
    <>
      {isDuesDetailsRoute && routeDuesCard && <div className="dues-details-backdrop fixed inset-0 z-[95] flex items-end justify-center bg-black/60 sm:items-center sm:p-4" onMouseDown={event => { if (event.target === event.currentTarget) closeDuesDetails(); }} role="presentation">
        <section role="dialog" aria-modal="true" aria-labelledby="dues-details-title" onMouseDown={event => event.stopPropagation()} className="dues-details-sheet flex max-h-[calc(100dvh-1.5rem)] w-full max-w-lg flex-col overflow-hidden rounded-3xl border shadow-2xl sm:max-h-[90dvh]">
          <header className="flex shrink-0 items-center justify-between gap-3 border-b border-neutral-200 px-5 py-4 dark:border-neutral-800">
            <h2 id="dues-details-title" className="min-w-0 truncate text-lg font-bold">Dues details</h2>
            <div className="flex shrink-0 items-center gap-2">
              <button type="button" onClick={viewDuesCard} aria-label="View card details" title="View card details" className="flex h-10 w-10 items-center justify-center rounded-full text-neutral-500 hover:bg-neutral-100 dark:hover:bg-neutral-800"><Eye size={19}/></button>
              <button type="button" onClick={editDuesCard} aria-label="Edit card" title="Edit card" className="flex h-10 w-10 items-center justify-center rounded-full text-neutral-500 hover:bg-neutral-100 dark:hover:bg-neutral-800"><Pencil size={19}/></button>
              <button type="button" onClick={closeDuesDetails} aria-label="Close dues details" className="flex h-10 w-10 items-center justify-center rounded-full text-neutral-500 hover:bg-neutral-100 dark:hover:bg-neutral-800"><X size={20}/></button>
            </div>
          </header>
          <div className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain p-5">
            <div className="mb-1 text-sm text-neutral-500">{routeDuesCard.name} · {routeDuesCard.bank_name}{routeDuesCard.last4 ? ` · •••• ${routeDuesCard.last4}` : ''}</div>
            <div className="dues-summary-surface rounded-2xl bg-neutral-100 p-4 dark:bg-neutral-900"><p className="text-xs text-neutral-500">Outstanding amount</p><p className="mt-1 text-3xl font-bold tabular-nums">{dashboardMoney(routeDuesAmountMinor)}</p>{routeDuesStatus && <p className={`mt-1 text-sm font-medium ${routeDuesStatus.color}`}>{routeDuesStatus.label}</p>}</div>
            <div className="space-y-3 rounded-2xl border border-neutral-200 p-4 text-sm dark:border-neutral-800">
              <div className="flex items-center justify-between gap-3"><span className="text-neutral-500">Due date</span><span className="font-medium">{routeDuesDate ? formatDateOnly(String(routeDuesDate), 'DD MMM YYYY') : 'Not available'}</span></div>
              {routeDuesStatements.length > 0 && routeDuesStatements.map((statement: any) => <div key={statement.id} className="border-t border-neutral-200 pt-3 dark:border-neutral-800"><div className="mb-2 text-xs font-semibold text-neutral-500">Statement {routeDuesStatements.length > 1 ? `#${statement.id}` : ''}</div><div className="flex items-center justify-between gap-3"><span className="text-neutral-500">Bill amount</span><span className="font-medium tabular-nums">{dashboardMoney(Number(statement.bill_amount_minor ?? statement.amount_minor ?? 0))}</span></div><div className="mt-1 flex items-center justify-between gap-3"><span className="text-neutral-500">Outstanding</span><span className="font-semibold tabular-nums">{dashboardMoney(Number(statement.outstanding_minor || 0))}</span></div><div className="mt-1 flex items-center justify-between gap-3"><span className="text-neutral-500">Billing cycle</span><span className="text-right text-xs font-medium">{statement.cycle_start && statement.cycle_end ? `${day(statement.cycle_start)} – ${day(statement.cycle_end)}` : '—'}</span></div></div>)}
              {requestedStatementId && routeDuesStatements.length === 0 && <p className="text-sm text-neutral-500">This statement is no longer outstanding.</p>}
            </div>
          </div>
          <footer className="grid shrink-0 grid-cols-[minmax(0,1.85fr)_minmax(0,1fr)] gap-2 border-t border-neutral-200 p-4 dark:border-neutral-800">
            <button type="button" disabled={routeDuesAmountMinor <= 0} onClick={recordDuesPayment} className="flex min-h-12 min-w-0 items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-violet-600 px-3 text-sm font-semibold text-white hover:bg-violet-700 disabled:cursor-not-allowed disabled:opacity-40"><Wallet size={17} className="shrink-0"/><span>Record Payment</span></button>
            <button type="button" onClick={closeDuesDetails} className="flex min-h-12 min-w-0 items-center justify-center gap-2 rounded-xl border border-neutral-300 px-3 text-sm font-semibold hover:bg-neutral-100 dark:border-neutral-700 dark:hover:bg-neutral-800"><X size={17} className="shrink-0"/><span>Cancel</span></button>
          </footer>
        </section>
      </div>}
        
        <section className="mb-2">
          <div ref={overviewTrackRef} className="overview-carousel flex snap-x snap-mandatory gap-0 overflow-x-auto scrollbar-hide" onScroll={e=>{const el=e.currentTarget;setOverviewIndex(Math.round(el.scrollLeft/Math.max(1,el.clientWidth)))}}>
            <article className="overview-slide min-w-full snap-start overflow-hidden rounded-3xl border border-neutral-800 bg-neutral-900/80">
              <button onClick={()=>setSummaryExpanded(v=>!v)} className="flex w-full items-center justify-between gap-2 px-2.5 py-1.5 text-left"><div><div className="flex items-center gap-2 text-sm font-semibold"><Activity size={17} className="monthly-overview-icon text-violet-300"/> Monthly overview</div><div className="mt-0.5 pl-6 text-[10px] text-neutral-500">{monthLabel(previousBudgetMonth)} – {monthLabel(budgetMonth)}</div></div><ChevronDown className={`shrink-0 text-neutral-500 transition-transform ${summaryExpanded?'rotate-180':''}`} size={20}/></button>
              {summaryExpanded&&<div className="px-2.5 pb-2"><div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.45fr)] items-end gap-2"><div><div className="text-[11px] leading-tight text-neutral-500 whitespace-nowrap">Unpaid dues</div><div className="mt-0.5 text-lg font-bold leading-tight tracking-tight tabular-nums">{dashboardMoney(previousDues)}</div></div><div className="text-right"><div className="text-[11px] leading-tight text-neutral-500 whitespace-nowrap">Upcoming / Budget</div><div className="mt-0.5 text-lg font-bold leading-tight tracking-tight tabular-nums">{dashboardMoney(upcomingBillsMinor)} <span className="text-neutral-500">/</span> <span className="text-neutral-300">{budgetMinor>0?dashboardMoney(budgetMinor):'Not set'}</span></div></div></div>
                {budgetMinor>0||upcomingBillsMinor>0?<><div className="mt-1.5 flex h-1.5 w-full overflow-hidden rounded-full bg-neutral-700"><div style={{width:`${upcomingFillBudgetPct}%`,background:'#22c55e',transition:'width .25s ease'}}/><div style={{width:`${upcomingExcessPct}%`,background:'#ef4444',transition:'width .25s ease'}}/></div><div className="mt-1 flex items-center justify-between gap-2 text-[10px] leading-tight"><span className={`budget-usage-status ${upcomingBillsMinor>budgetMinor?'is-over font-semibold text-red-300':'is-under font-semibold text-emerald-300'}`}>{budgetMinor>0?`${upcomingBudgetPct.toFixed(1)}% used`:(upcomingBillsMinor>0?'No budget set · spending exceeds budget':'0% of budget used')}</span><span className="text-right text-neutral-400">{upcomingBillsMinor>budgetMinor?`${dashboardMoney(upcomingBillsMinor-budgetMinor)} over`:`${dashboardMoney(Math.max(0,budgetMinor-upcomingBillsMinor))} remaining`}</span></div></>:<button onClick={()=>{goTab('settings');setTimeout(()=>document.getElementById('budget-setting')?.scrollIntoView({behavior:'smooth',block:'center'}),50)}} className="mt-2 flex w-full items-center justify-between rounded-lg border border-dashed border-neutral-700 px-2 py-1.5 text-left"><span className="text-sm text-neutral-400">Set a budget for active billing cycles</span><ChevronRight size={17} className="text-violet-300"/></button>}
                <div className="mt-1.5 grid grid-cols-2 gap-1.5"><div className="flex min-w-0 items-center justify-between gap-1 rounded-md bg-neutral-800/60 px-2 py-1"><span className="min-w-0 truncate text-[10px] leading-tight text-neutral-400">Next month</span><span className="shrink-0 text-xs font-semibold tabular-nums">{dashboardMoney(nextBudgetSpend)}</span></div><div className="flex min-w-0 items-center justify-between gap-1 rounded-md bg-neutral-800/60 px-2 py-1"><span className="min-w-0 truncate text-[10px] leading-tight text-neutral-400">Calendar spent</span><span className="shrink-0 text-xs font-semibold tabular-nums">{dashboardMoney(previousCalendarMonthSpend)}</span></div></div>
              </div>}
            </article>
            <article className="overview-slide min-w-full snap-start overflow-hidden rounded-3xl border border-neutral-800 bg-neutral-900/80">
              <button onClick={()=>setSummaryExpanded(v=>!v)} className="flex w-full items-center justify-between gap-2 px-2.5 py-1.5 text-left"><div><div className="flex items-center gap-2 text-sm font-semibold"><Activity size={17} className="monthly-overview-icon text-violet-300"/> Monthly overview</div><div className="mt-0.5 pl-6 text-[10px] text-neutral-500">{monthLabel(budgetMonth)} – {monthLabel(nextBudgetMonth)}</div></div><ChevronDown className={`shrink-0 text-neutral-500 transition-transform ${summaryExpanded?'rotate-180':''}`} size={20}/></button>
              {summaryExpanded&&<div className="px-2.5 pb-2"><div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.45fr)] items-end gap-2"><div><div className="text-[11px] leading-tight text-neutral-500 whitespace-nowrap">Unpaid dues</div>{outstandingDisplayMode==='both'?<div className="mt-1 space-y-1 text-[11px] leading-tight"><div className="flex items-center justify-between gap-2"><span className="text-neutral-400">Previous months</span><span className="font-semibold tabular-nums">{dashboardMoney(priorOutstanding)}</span></div><div className="flex items-center justify-between gap-2"><span className="text-neutral-400">This month</span><span className="font-semibold tabular-nums">{dashboardMoney(monthlyOutstanding)}</span></div></div>:<div className="mt-0.5 text-lg font-bold leading-tight tracking-tight tabular-nums">{dashboardMoney(outstandingDisplayMode==='monthly'?monthlyOutstanding:historicalOutstanding)}</div>}</div><div className="text-right"><div className="text-[11px] leading-tight text-neutral-500 whitespace-nowrap">Spent / Budget</div><div className="mt-0.5 text-lg font-bold leading-tight tracking-tight tabular-nums">{dashboardMoney(nextBudgetSpend)} <span className="text-neutral-500">/</span> <span className="text-neutral-300">{budgetMinor>0?dashboardMoney(budgetMinor):'Not set'}</span></div></div></div>
                {budgetMinor>0||nextBudgetSpend>0?<><div className="mt-1.5 flex h-1.5 w-full overflow-hidden rounded-full bg-neutral-700"><div style={{width:`${nextFillBudgetPct}%`,background:'#22c55e',transition:'width .25s ease'}}/><div style={{width:`${nextExcessPct}%`,background:'#ef4444',transition:'width .25s ease'}}/></div><div className="mt-1 flex items-center justify-between gap-2 text-[10px] leading-tight"><span className={`budget-usage-status ${nextBudgetSpend>budgetMinor?'is-over font-semibold text-red-300':'is-under font-semibold text-emerald-300'}`}>{budgetMinor>0?`${nextBudgetPct.toFixed(1)}% used`:(nextBudgetSpend>0?'No budget set · spending exceeds budget':'0% of budget used')}</span><span className="text-right text-neutral-400">{nextBudgetSpend>budgetMinor?`${dashboardMoney(nextBudgetSpend-budgetMinor)} over`:`${dashboardMoney(Math.max(0,budgetMinor-nextBudgetSpend))} remaining`}</span></div></>:<button onClick={()=>{goTab('settings');setTimeout(()=>document.getElementById('budget-setting')?.scrollIntoView({behavior:'smooth',block:'center'}),50)}} className="mt-2 flex w-full items-center justify-between rounded-lg border border-dashed border-neutral-700 px-2 py-1.5 text-left"><span className="text-sm text-neutral-400">Set a budget for active billing cycles</span><ChevronRight size={17} className="text-violet-300"/></button>}
                <div className="mt-1.5 grid grid-cols-2 gap-1.5"><div className="flex min-w-0 items-center justify-between gap-1 rounded-md bg-neutral-800/60 px-2 py-1"><span className="min-w-0 truncate text-[10px] leading-tight text-neutral-400">Next month</span><span className="shrink-0 text-xs font-semibold tabular-nums">{dashboardMoney(followingBudgetSpend)}</span></div><div className="flex min-w-0 items-center justify-between gap-1 rounded-md bg-neutral-800/60 px-2 py-1"><span className="min-w-0 truncate text-[10px] leading-tight text-neutral-400">Calendar spent</span><span className="shrink-0 text-xs font-semibold tabular-nums">{dashboardMoney(budgetCalendarMonthSpend)}</span></div></div>
              </div>}
            </article>
          </div>
          <div className="mt-0.5 flex items-center justify-center gap-1.5" aria-label={`Monthly overview ${overviewIndex+1} of 2`}>
            <button type="button" onClick={()=>overviewTrackRef.current?.scrollTo({left:0,behavior:'smooth'})} aria-label="Show previous billing period" className={`h-1.5 rounded-full transition-all ${overviewIndex===0?'w-5 bg-violet-500':'w-1.5 bg-neutral-500/50'}`}/>
            <button type="button" onClick={()=>overviewTrackRef.current?.scrollTo({left:overviewTrackRef.current.clientWidth,behavior:'smooth'})} aria-label="Show current billing period" className={`h-1.5 rounded-full transition-all ${overviewIndex===1?'w-5 bg-violet-500':'w-1.5 bg-neutral-500/50'}`}/>
          </div>
        </section>

        {/* Individual card details are managed in the Cards tab. Monthly Overview remains the dashboard's financial summary. */}

        <section className="dashboard-activity-card overflow-hidden rounded-2xl border border-neutral-800 bg-neutral-900/80 p-1.5">
          <div className="dashboard-activity-tabs" role="group" aria-label="Dashboard activity tabs">
            <div className="grid grid-cols-3 gap-1" role="tablist" aria-label="Dashboard activity">
            <button type="button" role="tab" aria-selected={activityTab==='dues'} onClick={()=>setActivityTab('dues')} className={`flex min-w-0 items-center justify-between gap-1.5 rounded-xl border-0 px-2.5 py-2 text-left transition-colors ${activityTab==='dues'?'bg-red-600 text-white dashboard-dues-tab':'dashboard-dues-tab hover:bg-red-500/5'}`}>
              <span className="truncate text-xs font-semibold">Dues Bill</span><span className="shrink-0 text-xs font-bold tabular-nums">{dashboardMoney(totalDuesMinor)}</span>
            </button>
            <button type="button" role="tab" aria-selected={activityTab==='upcoming'} onClick={()=>setActivityTab('upcoming')} className={`flex min-w-0 items-center justify-between gap-1 rounded-xl border-0 px-2 py-2 text-left transition-colors ${activityTab==='upcoming'?'bg-blue-600 text-white':'text-blue-400 hover:bg-blue-500/5'}`}>
              <span className="truncate text-xs font-semibold">Upcoming Bills</span><span className="shrink-0 text-xs font-bold tabular-nums">{dashboardMoney(upcomingBills.reduce((sum: number,item: any)=>sum+item.amountMinor,0))}</span>
            </button>
            <button type="button" role="tab" aria-selected={activityTab==='recent'} onClick={()=>setActivityTab('recent')} className={`flex min-w-0 items-center justify-between gap-1.5 rounded-xl border-0 px-2.5 py-2 text-left transition-colors ${activityTab==='recent'?'bg-emerald-600 text-white dashboard-recent-tab':'dashboard-recent-tab hover:bg-emerald-500/5'}`}>
              <span className="truncate text-xs font-semibold">Recent Spent</span><span className="shrink-0 text-xs font-bold tabular-nums">{dashboardMoney(recentSpentMinor)}</span>
            </button>
            </div>
          </div>
          <div className="px-0 pb-0" role="tabpanel">
            {activityTab==='dues' ? (
              <>
                {duesDisplayMode==='dues' ? (
                  outstandingStatements.length===0 ? <Empty title="No outstanding bills" detail="Your unpaid statement bills will appear here."/> :
                  <div className="dashboard-activity-list dashboard-dues-list max-h-[340px] overflow-y-auto overscroll-contain">
                    {outstandingStatements.map((statement: any)=>{
                      const card=cards.find((item: Card)=>item.id===Number(statement.card_id));
                      return <DuesBillRow key={statement.id} card={card} title={statement.card_name || card?.name || 'Credit card'} dueDate={statement.due_date} amountMinor={Number(statement.outstanding_minor || 0)} dueStatus={statementDueStatus(statement.due_date)} day={day} formatAmount={dashboardMoney} onMakePayment={onMakePaymentForCard} onViewCard={onViewCardDetails} onEditCard={onEditCardFromDues} statements={[statement]}/>;
                    })}
                  </div>
                ) : activeCards.length===0 ? <Empty title="No cards available" detail="Add a credit card to see it here."/> :
                  <div className="dashboard-activity-list dashboard-dues-list max-h-[340px] overflow-y-auto overscroll-contain">
                    {activeCards.map((card: Card)=>{
                      const cardStatements=duesByCard.get(card.id) || [];
                      const outstandingMinor=cardStatements.reduce((sum: number, statement: any)=>sum+Number(statement.outstanding_minor || 0),0);
                      const nextDueStatement=cardStatements[0];
                      const dueStatus=nextDueStatement ? statementDueStatus(nextDueStatement.due_date) : null;
                      return <DuesBillRow key={card.id} card={card} title={card.name} dueDate={nextDueStatement?.due_date} amountMinor={outstandingMinor} dueStatus={dueStatus} day={day} formatAmount={dashboardMoney} onMakePayment={onMakePaymentForCard} onViewCard={onViewCardDetails} onEditCard={onEditCardFromDues} statements={cardStatements}/>;
                    })}
                  </div>
                }
              </>
            ) : activityTab==='upcoming' ? (upcomingBills.length===0 ? <Empty title="No upcoming bills" detail="Generated bills show their remaining payable balance; pending bills show current-cycle expenses. Only cycles delivered this month are included."/> :
              <div className="dashboard-activity-list max-h-[340px] overflow-y-auto overscroll-contain">
                {upcomingBills.map((item: any)=>{
                  const remainingStatus = item.source === 'generated'
                    ? statementDueStatus(item.dueDate)
                    : cycleEndStatus(item.cycleEnd);
                  return <button key={`${item.card.id}-${item.cycleStart}-${item.cycleEnd}`} type="button" onClick={()=>onViewCardDetails(item.card)} className="dashboard-upcoming-item flex w-full min-w-0 items-center justify-between gap-3 border-b border-neutral-800/80 px-2.5 py-2 text-left last:border-b-0 transition-colors">
                    <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium">{item.card.name}</span><span className={`mt-0.5 block text-[11px] font-medium ${item.source === 'generated' ? 'text-red-500' : 'text-green-500'}`}>{item.source === 'generated' ? 'Bill delivered on' : 'Bill deliver on'} {formatDateOnly(String(item.deliveryDate), 'DD MMM YYYY')}</span></span>
                    <span className="shrink-0 text-right"><span className="block text-sm font-semibold tabular-nums">{dashboardMoney(item.amountMinor)}</span>{remainingStatus&&<span className={`mt-0.5 block text-[10px] font-medium ${remainingStatus.color}`}>{remainingStatus.label}</span>}</span>
                  </button>;
                })}
              </div>) : recentTransactions.length===0 ? <Empty title="No transactions yet" detail="Add your first expense using the + button."/> :
              <div className="dashboard-activity-list max-h-[340px] overflow-y-auto overscroll-contain">{recentTransactions.map((t: any,index: number)=><TxnRow key={t.id} txn={t} stripeIndex={index} card={cards.find(c=>c.id===t.card_id)} to={`/transactions/${t.id}`} onNavigate={()=>setActiveCard(cards.find(c=>c.id===t.card_id)||null)} onCopyTxn={onCopyTxn} onDeleteTxn={onDeleteTxn} onEditTxn={onEditTxn} onViewTxn={onViewTxn}/>)}</div>}
          </div>
          <div className="mt-2 flex justify-center border-t border-neutral-800 px-2 pb-1.5 pt-2.5"><button onClick={()=>goTab(activityTab==='recent'?'transactions':'card')} className="dashboard-view-all text-xs font-semibold text-violet-300">View all</button></div>
        </section>
      </>
  );
}
