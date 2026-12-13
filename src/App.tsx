'use client';

import React, { Suspense, lazy, useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { QueryClient, QueryClientProvider, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from './query-keys';
import { calculateUpcomingBills } from '../api/billing.js';
import { projectPaymentAllocations } from './financial-projection';
import { ledgerReducer, type LedgerState } from './ledger-state';
import { runOptimisticMutation } from './mutation-coordinator';
import { BrowserRouter, Link, Navigate, useLocation, useNavigate, useRoutes } from 'react-router-dom';
import { createPortal } from 'react-dom';
import { clearBootstrapCache, readBootstrapCache, writeBootstrapCache, enqueueLocalMutation, listOutboxOperations, removeOutboxOperation, updateOutboxOperation, putLocalRecord, deleteLocalRecord, getLocalRecord, listLocalRecords, type BootstrapSnapshot, type LocalRecord } from './data-cache';
import { AppRouteContextProvider, type AppRouteContext } from './routes/route-context';
import { formatDateOnly } from './lib/date-utils';
import ModalLink from './routes/ModalLink';
import ReceiptImagePreview from './components/ReceiptImagePreview';
import ReceiptImage from './components/ReceiptImage';
import { SelectionControl, SelectionSheet } from './components/SelectionSheet';
import AppHeader from './components/AppHeader';
import {
  Activity, ArrowLeft, CalendarDays, Check, ChevronDown, ChevronRight,
  Clock3, CreditCard, Eye, EyeOff, Globe, Home, ImagePlus, Info, MoreHorizontal, Plus,
  ReceiptText, RefreshCw, RotateCcw, Search, Settings, ShieldCheck, SlidersHorizontal, Smartphone,
  Trash2, Wallet, X, Pencil, Paperclip, Download,
} from 'lucide-react';

// Keep route modules out of the initial application chunk. The route context
// remains owned by AppShell, so existing shared state and modal navigation stay intact.
const DashboardPage = lazy(() => import('./legacy-pages/DashboardPage'));
const TransactionsPage = lazy(() => import('./legacy-pages/TransactionsPage'));
const SettingsPage = lazy(() => import('./legacy-pages/SettingsPage'));
const CardsPage = lazy(() => import('./legacy-pages/cards/CardsPage'));
const CardDetailsPage = lazy(() => import('./legacy-pages/cards/CardDetailsPage'));
const PaymentsPage = lazy(() => import('./legacy-pages/payments/PaymentsPage'));
const TransactionDetailsPage = lazy(() => import('./legacy-pages/transactions/TransactionDetailsPage'));
const PaymentDetailsPage = lazy(() => import('./legacy-pages/payments/PaymentDetailsPage'));
const CardCreatePage = lazy(() => import('./legacy-pages/cards/CardCreatePage'));
const CardEditPage = lazy(() => import('./legacy-pages/cards/CardEditPage'));
const TransactionCreatePage = lazy(() => import('./legacy-pages/transactions/TransactionCreatePage'));
const TransactionEditPage = lazy(() => import('./legacy-pages/transactions/TransactionEditPage'));
const PaymentCreatePage = lazy(() => import('./legacy-pages/payments/PaymentCreatePage'));
const PaymentEditPage = lazy(() => import('./legacy-pages/payments/PaymentEditPage'));
const UpiAppFormPage = lazy(() => import('./legacy-pages/upi-apps/UpiAppFormPage'));
const UpiAppDetailsPage = lazy(() => import('./legacy-pages/upi-apps/UpiAppDetailsPage'));
const DashboardView = lazy(() => import('./legacy-pages/views/DashboardView'));
const TransactionsView = lazy(() => import('./legacy-pages/views/TransactionsView'));
const CardView = lazy(() => import('./legacy-pages/views/CardView'));
const PaymentsView = lazy(() => import('./legacy-pages/views/PaymentsView'));
const SettingsOverviewPage = lazy(() => import('./legacy-pages/SettingsSubpages').then(module => ({ default: module.SettingsOverviewPage })));
const FinancialSettingsPage = lazy(() => import('./legacy-pages/SettingsSubpages').then(module => ({ default: module.FinancialSettingsPage })));
const DisplaySettingsPage = lazy(() => import('./legacy-pages/SettingsSubpages').then(module => ({ default: module.DisplaySettingsPage })));
const StorageSettingsPage = lazy(() => import('./legacy-pages/SettingsSubpages').then(module => ({ default: module.StorageSettingsPage })));
const AccountSettingsPage = lazy(() => import('./legacy-pages/SettingsSubpages').then(module => ({ default: module.AccountSettingsPage })));
const AboutSettingsPage = lazy(() => import('./legacy-pages/SettingsSubpages').then(module => ({ default: module.AboutSettingsPage })));
const HelpGuidePage = lazy(() => import('./legacy-pages/HelpGuidePage'));

type RouteLoadingVariant = 'dashboard' | 'cards' | 'transactions' | 'payments' | 'settings' | 'detail' | 'form';

function LoadingBlock({ className = '' }: { className?: string }) {
  return <div aria-hidden="true" className={`animate-pulse rounded-xl bg-neutral-800/80 motion-reduce:animate-none ${className}`} />;
}

/** Skeleton shown while a lazy route's JavaScript chunk is downloaded and evaluated. */
function RouteLoading({ variant = 'detail' }: { variant?: RouteLoadingVariant }) {
  const label = `Loading ${variant === 'detail' ? 'details' : variant} page`;
  const isForm = variant === 'form';
  const isDashboard = variant === 'dashboard';
  const isSettings = variant === 'settings';
  const isList = variant === 'cards' || variant === 'transactions' || variant === 'payments';

  return (
    <section className="space-y-5 py-3" role="status" aria-live="polite" aria-busy="true" aria-label={label}>
      <span className="sr-only">{label}…</span>
      <div className="flex items-center justify-between gap-4">
        <div className="min-w-0 flex-1 space-y-2">
          <LoadingBlock className="h-6 w-36 max-w-[70%]" />
          <LoadingBlock className="h-3 w-52 max-w-[90%]" />
        </div>
        {!isSettings && <LoadingBlock className="h-10 w-10 shrink-0 rounded-2xl" />}
      </div>

      {isDashboard && (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {Array.from({ length: 3 }, (_, i) => <div key={i} className="space-y-3 rounded-2xl border border-neutral-800 bg-neutral-900/70 p-4"><LoadingBlock className="h-3 w-20" /><LoadingBlock className="h-7 w-28 max-w-full" /><LoadingBlock className="h-3 w-24" /></div>)}
          </div>
          <div className="space-y-3 rounded-2xl border border-neutral-800 bg-neutral-900/70 p-4"><LoadingBlock className="h-4 w-32" /><LoadingBlock className="h-40 w-full rounded-xl" /></div>
          <div className="space-y-3 rounded-2xl border border-neutral-800 bg-neutral-900/70 p-4"><LoadingBlock className="h-4 w-40" />{Array.from({ length: 3 }, (_, i) => <LoadingBlock key={i} className="h-12 w-full" />)}</div>
        </>
      )}

      {isList && (
        <>
          {variant === 'transactions' && <LoadingBlock className="h-12 w-full rounded-2xl" />}
          <div className="space-y-3">
            {Array.from({ length: 5 }, (_, i) => <div key={i} className="flex items-center gap-3 rounded-2xl border border-neutral-800 bg-neutral-900/60 p-3"><LoadingBlock className="h-11 w-11 shrink-0 rounded-2xl" /><div className="min-w-0 flex-1 space-y-2"><LoadingBlock className="h-4 w-36 max-w-[85%]" /><LoadingBlock className="h-3 w-24 max-w-[65%]" /></div><div className="space-y-2"><LoadingBlock className="ml-auto h-4 w-16" /><LoadingBlock className="ml-auto h-3 w-12" /></div></div>)}
          </div>
        </>
      )}

      {isForm && <div className="space-y-4 rounded-2xl border border-neutral-800 bg-neutral-900/60 p-4">{Array.from({ length: 5 }, (_, i) => <div key={i} className="space-y-2"><LoadingBlock className="h-3 w-28" /><LoadingBlock className="h-11 w-full rounded-xl" /></div>)}<div className="flex gap-3 pt-2"><LoadingBlock className="h-11 flex-1" /><LoadingBlock className="h-11 flex-1" /></div></div>}

      {isSettings && <div className="space-y-3">{Array.from({ length: 5 }, (_, i) => <div key={i} className="flex items-center justify-between gap-4 rounded-2xl border border-neutral-800 bg-neutral-900/60 p-4"><div className="min-w-0 flex-1 space-y-2"><LoadingBlock className="h-4 w-36 max-w-[80%]" /><LoadingBlock className="h-3 w-52 max-w-full" /></div><LoadingBlock className="h-6 w-11 shrink-0 rounded-full" /></div>)}</div>}

      {variant === 'detail' && <div className="space-y-3 rounded-2xl border border-neutral-800 bg-neutral-900/60 p-4"><LoadingBlock className="h-24 w-full rounded-xl" /><div className="grid grid-cols-2 gap-3">{Array.from({ length: 4 }, (_, i) => <div key={i} className="space-y-2"><LoadingBlock className="h-3 w-20" /><LoadingBlock className="h-5 w-28 max-w-full" /></div>)}</div><LoadingBlock className="h-12 w-full" /></div>}
    </section>
  );
}

/** A failed lazy chunk can occur after a deployment when an old page requests a removed asset. */
class RouteErrorBoundary extends React.Component<{ children: React.ReactNode }, { hasError: boolean }> {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error: Error) {
    console.error('Unable to load route module.', error);
  }

  render() {
    if (this.state.hasError) {
      return <div className="my-6 rounded-2xl border border-amber-900/70 bg-amber-950/30 p-5" role="alert">
        <p className="font-semibold text-amber-100">This section could not be loaded.</p>
        <p className="mt-1 text-sm text-neutral-400">The app may be using an outdated cached version. Reload the app and try again.</p>
        <button type="button" onClick={() => window.location.reload()} className="mt-4 rounded-xl bg-violet-600 px-4 py-2 text-sm font-semibold text-white hover:bg-violet-500">Reload app</button>
      </div>;
    }
    return this.props.children;
  }
}

type Card = { id:number; name:string; bank_name:string; last4:string; credit_limit_minor:number|null; billing_day:number; billing_rule:'end'|'start'; due_days:number; budget_attribution?:'statement'|'due'; active:number; current_minor?:number; dues_minor?:number; dues_display_minor?:number; dues_status?:'overdue'|'due'|'partially_paid'|'fully_paid'|'no_dues'; dues_status_days?:number; cycle_start?:string; cycle_end?:string };
type Txn = { id:number; card_id:number; card_name:string; particular:string; amount_minor:number; txn_at:string; settlement_date:string; payment_method:'swipe'|'online'|'upi'; upi_app_id:number|null; upi_app_name:string; notes:string; category?:string; tags?:string; has_attachment?:number };
type Statement = { id:number; card_id:number; card_name:string; bank_name:string; cycle_start:string; cycle_end:string; statement_date:string; due_date:string; amount_minor:number; bill_amount_minor?:number; bank_amount_minor?:number|null; confirmed_at?:string|null; is_locked?:number; paid_minor:number; outstanding_minor:number; status:string };
type Payment = { id:number; card_id:number; card_name:string; amount_minor:number; paid_at:string; reference:string; notes:string; allocated_minor:number; unallocated_minor:number; pending?:boolean; deleted_at?:string|null; deleted_reason?:string };
type AppItem = { id:number; name:string; active:number };
type Status = { setup_required:boolean; authenticated:boolean; username:string|null; user_id?:number; csrf:string };
type ReceiptStorageStatus = { state:'checking'|'unconfigured'|'available'|'unreachable'|'unknown'; configured:boolean; reachable:boolean; missing?:string[]; message:string; checked_at?:string };
type Tab = 'dashboard'|'transactions'|'settings'|'card'|'payments'|null;
type ModalDisplayMode = 'modal' | 'full-page';
type Filters = { month:string; card_id:string; method:string; upi_app_id:string; category:string; q:string; from:string; to:string };
type BootstrapData = { cards:Card[]; transactions:Txn[]; apps:AppItem[]; dashboard:any; payments:Payment[]; statements:Statement[]; settings:{monthly_budget_minor:number|string;categories?:string[];outstanding_display_mode?:'monthly'|'historical'|'both';payment_allocation_policy?:'all_fifo'|'generated_by_payment_date';default_transaction_card_id?:number|null;default_transaction_payment_method?:'upi'|'online'|'swipe'|null;default_transaction_upi_app_id?:number|null} };

const APP_BASE = '';
const API = `${APP_BASE}/api`;
const money = (minor:number|null|undefined) => new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:2}).format((Number(minor)||0)/100);
const dashboardMoney = (minor:number|null|undefined) => new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:0}).format((Number(minor)||0)/100);
const day = (s:string) => formatDateOnly(s);
const monthLabel = (s:string) => { const [y,m]=s.split('-').map(Number); return new Date(y,m-1,2).toLocaleDateString('en-IN',{month:'long',year:'numeric'}); };
const dateTimeLocal = (s?:string) => { const d=s?new Date(s.replace(' ','T')):new Date(); const p=(n:number)=>String(n).padStart(2,'0'); return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`; };
const toSqlDateTime = (s:string) => s.replace('T',' ')+(s.length===16?':00':'');
const rupeesToMinor = (s:string) => Math.round(Number(s)*100);
const minorToRupees = (n:number|null|undefined) => (Number(n||0)/100).toFixed(2);
const nowMonth = () => { const d=new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`; };

async function request<T=any>(action:string, method='GET', data?:any, params:Record<string,string>={}):Promise<T> {
  const csrfToken=sessionStorage.getItem('ccm-csrf')||'';
  const url=new URL(API,window.location.origin); url.searchParams.set('action',action);
  Object.entries(params).forEach(([k,v])=>{ if(v!=='') url.searchParams.set(k,v); });
  const isForm=typeof FormData!=='undefined' && data instanceof FormData;
  const headers:Record<string,string>={'X-CSRF-Token':csrfToken};
  if(data && !isForm) headers['Content-Type']='application/json';
  const res=await fetch(url.toString(),{method,credentials:'same-origin',headers,...(data?{body:isForm?data:JSON.stringify(data)}:{})});
  const contentType=res.headers.get('content-type')||'';
  const json=contentType.includes('application/json')?await res.json().catch(()=>({error:'The server returned invalid JSON.'})):null;
  if(!json) throw new Error(`The server returned an unexpected response (${res.status}). Check the API URL and serverless function logs.`);
  if(json.csrf) sessionStorage.setItem('ccm-csrf',json.csrf);
  if(!res.ok) throw new Error(json.error||`Request failed (${res.status})`);
  return json as T;
}

function Button({children,onClick,variant='primary',className='',type='button',disabled=false}:{children:React.ReactNode;onClick?:()=>void;variant?:'primary'|'secondary'|'ghost'|'danger';className?:string;type?:'button'|'submit';disabled?:boolean}) {
  const base='inline-flex min-h-11 items-center justify-center gap-2 rounded-2xl px-4 py-2.5 text-sm font-semibold transition active:scale-[.98] disabled:cursor-not-allowed disabled:opacity-45';
  const styles={primary:'bg-violet-600 text-white shadow-sm hover:bg-violet-500',secondary:'border border-neutral-700 bg-neutral-800 text-neutral-100 hover:bg-neutral-700',ghost:'text-neutral-300 hover:bg-neutral-800',danger:'bg-red-950/70 text-red-300 hover:bg-red-900'};
  return <button type={type} disabled={disabled} onClick={onClick} className={`${base} ${styles[variant]} ${className}`}>{children}</button>;
}
function Field({label,children,required=false}:{label:string;children:React.ReactNode;required?:boolean}) { return <label className="block min-w-0"><span className="mb-2 block text-xs font-semibold text-neutral-400">{label}{required&&<span className="text-red-400"> *</span>}</span>{children}</label>; }
const inputClass='w-full rounded-2xl border border-neutral-700 bg-neutral-900 px-3.5 py-3 text-base text-neutral-100 outline-none transition placeholder:text-neutral-600 focus:border-violet-400 focus:ring-0 focus-visible:outline-none focus-visible:ring-0';
// Shared scroll lock: nested modals must not restore page scrolling until the
// final modal has closed. Keep the original inline styles exactly as found.
let modalScrollLockCount = 0;
let modalScrollLockSnapshot: { bodyOverflow:string; htmlOverflow:string; scrollX:number; scrollY:number } | null = null;
function acquireModalScrollLock() {
  if (modalScrollLockCount === 0) {
    modalScrollLockSnapshot = {
      bodyOverflow: document.body.style.overflow,
      htmlOverflow: document.documentElement.style.overflow,
      scrollX: window.scrollX,
      scrollY: window.scrollY,
    };
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';
  }
  modalScrollLockCount += 1;
  let released = false;
  return () => {
    if (released) return;
    released = true;
    modalScrollLockCount = Math.max(0, modalScrollLockCount - 1);
    if (modalScrollLockCount === 0 && modalScrollLockSnapshot) {
      const snapshot = modalScrollLockSnapshot;
      modalScrollLockSnapshot = null;
      document.body.style.overflow = snapshot.bodyOverflow;
      document.documentElement.style.overflow = snapshot.htmlOverflow;
      window.scrollTo(snapshot.scrollX, snapshot.scrollY);
    }
  };
}
function Modal({title,onClose,children,wide=false,noScroll=false,bottomSheet=false,inline=false,fixedActions=false,adaptivePicker=false}:{title:string;onClose:()=>void;children:React.ReactNode;wide?:boolean;noScroll?:boolean;bottomSheet?:boolean;inline?:boolean;fixedActions?:boolean;adaptivePicker?:boolean}) {
  const onCloseRef = useRef(onClose);
  useEffect(() => { onCloseRef.current = onClose; }, [onClose]);
  useEffect(()=>{
    if (inline) return;
    const releaseScrollLock = acquireModalScrollLock();
    const onKey=(e:KeyboardEvent)=>{if(e.key==='Escape')onCloseRef.current();};
    window.addEventListener('keydown',onKey);
    return()=>{window.removeEventListener('keydown',onKey);releaseScrollLock();};
  },[inline]);
  const view=<div className={`sheet-backdrop fixed inset-0 z-[120] flex items-end justify-center ${bottomSheet?'sheet-bottom-backdrop':'sm:items-center sm:p-4'}`} onMouseDown={e=>{if(e.target===e.currentTarget)onClose()}}><section role="dialog" aria-modal="true" aria-label={title} className={`sheet w-full border border-neutral-800 bg-neutral-950 shadow-2xl ${noScroll?'sheet-no-scroll card-form-sheet':''} ${fixedActions?'sheet-fixed-actions':''} ${adaptivePicker?'sheet-adaptive-picker':''} ${bottomSheet?'sheet-bottom-sheet':''} ${wide?'sm:max-w-2xl':'sm:max-w-lg'}`}><div className="sticky top-0 z-10 flex items-center justify-between border-b border-neutral-800 bg-neutral-950/95 px-4 py-4 backdrop-blur"><div className="text-base font-bold text-neutral-100">{title}</div><button type="button" onClick={onClose} aria-label="Close" className="rounded-full p-2 text-neutral-400 hover:bg-neutral-800"><X size={20}/></button></div><div className={`p-4 sm:p-5 ${fixedActions?'sheet-fixed-actions-content':''} ${adaptivePicker?'sheet-adaptive-picker-content':''}`}>{children}</div></section></div>;
  if (inline) return <section role="region" aria-label={title} className="mx-auto w-full max-w-3xl overflow-hidden rounded-3xl border border-neutral-800 bg-neutral-950"><div className="flex items-center justify-between border-b border-neutral-800 px-4 py-3"><h2 className="text-base font-bold">{title}</h2><button type="button" onClick={onClose} aria-label="Close" className="rounded-full p-2 text-neutral-400 hover:bg-neutral-800"><X size={19}/></button></div><div className="p-4">{children}</div></section>;
  return createPortal(view,document.body);
}
function Empty({title,detail}:{title:string;detail:string}) { return <div className="rounded-3xl border border-dashed border-neutral-800 bg-neutral-900/60 px-5 py-10 text-center"><div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-neutral-800 text-neutral-400"><ReceiptText size={21}/></div><p className="font-semibold text-neutral-100">{title}</p><p className="mt-1 text-sm text-neutral-500">{detail}</p></div>; }

function daysInMonth(y:number,m:number) { return new Date(y,m,0).getDate(); }
function localDateString(d:Date) { return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; }
function cycleFor(card:Card,date:string) {
  const [yy,mm]=date.slice(0,10).split('-').map(Number); let y=yy,m=mm;
  const clamp=(Y:number,M:number,D:number)=>`${Y}-${String(M).padStart(2,'0')}-${String(Math.min(D,daysInMonth(Y,M))).padStart(2,'0')}`;
  if(card.billing_rule==='end') {
    let end=clamp(y,m,card.billing_day); if(date.slice(0,10)>end){m++;if(m>12){m=1;y++;}end=clamp(y,m,card.billing_day);}
    const e=new Date(`${end}T12:00:00`); const prev=new Date(e.getFullYear(),e.getMonth()-1,1); const previousEnd=clamp(prev.getFullYear(),prev.getMonth()+1,card.billing_day); const start=new Date(`${previousEnd}T12:00:00`); start.setDate(start.getDate()+1);
    return {start:localDateString(start),end};
  }
  let start=clamp(y,m,card.billing_day);if(date.slice(0,10)<start){m--;if(m<1){m=12;y--;}start=clamp(y,m,card.billing_day);}
  const s=new Date(`${start}T12:00:00`);const next=new Date(s.getFullYear(),s.getMonth()+1,1);const nextStart=clamp(next.getFullYear(),next.getMonth()+1,card.billing_day);const end=new Date(`${nextStart}T12:00:00`);end.setDate(end.getDate()-1);return {start,end:localDateString(end)};
}



function AppShell() {
  const queryClient = useQueryClient();
  // Measure the real responsive app header and transaction search strip so
  // sticky offsets stay aligned at every breakpoint and safe-area size.
  useEffect(() => {
    const root = document.documentElement;
    const header = document.querySelector<HTMLElement>('[data-app-header]');
    const search = document.querySelector<HTMLElement>('[data-transaction-sticky-search]');
    const update = () => {
      if (header) root.style.setProperty('--app-header-height', `${header.getBoundingClientRect().height}px`);
      if (search) root.style.setProperty('--transaction-search-height', `${search.getBoundingClientRect().height}px`);
    };
    update();
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(update) : null;
    const observed = new Set<Element>();
    const attachCurrent = () => {
      const currentHeader = document.querySelector<HTMLElement>('[data-app-header]');
      const currentSearch = document.querySelector<HTMLElement>('[data-transaction-sticky-search]');
      [currentHeader, currentSearch].forEach(element => {
        if (element && !observed.has(element)) { observed.add(element); observer?.observe(element); }
      });
      update();
    };
    const mutations = new MutationObserver(attachCurrent);
    mutations.observe(document.body, { childList: true, subtree: true });
    attachCurrent();
    window.addEventListener('resize', attachCurrent);
    return () => {
      mutations.disconnect();
      observer?.disconnect();
      window.removeEventListener('resize', attachCurrent);
      root.style.removeProperty('--app-header-height');
      root.style.removeProperty('--transaction-search-height');
    };
  }, []);
  const navigate = useNavigate();
  const location = useLocation();
  const [theme,setTheme]=useState<'dark'|'light'|'system'>(()=>{try{const saved=localStorage.getItem('ccm-theme');return saved==='light'||saved==='dark'||saved==='system'?saved:'dark'}catch{return 'dark'}});
  const [systemPrefersDark,setSystemPrefersDark]=useState(()=>typeof window!=='undefined'&&window.matchMedia?.('(prefers-color-scheme: dark)').matches===true);
  const resolvedTheme: 'dark'|'light' = theme==='system'?(systemPrefersDark?'dark':'light'):theme;
  const [modalDisplayMode,setModalDisplayMode]=useState<ModalDisplayMode>(()=>{try{const common=localStorage.getItem('ccm-modal-display-mode');if(common==='full-page'||common==='modal')return common;const edit=localStorage.getItem('ccm-transaction-edit-mode');const details=localStorage.getItem('ccm-transaction-details-mode');return edit==='full-page'||details==='full-page'?'full-page':'modal'}catch{return 'modal'}});
  const explicitBackgroundLocation = (location.state as any)?.backgroundLocation as any;
  // Direct transaction URLs have no router background. When the corresponding
  // display preference is modal, render the transactions list underneath.
  const isDirectTransactionDetails = !explicitBackgroundLocation && /^\/transactions\/\d+$/.test(location.pathname);
  const isDirectTransactionEdit = !explicitBackgroundLocation && /^\/transactions\/\d+\/edit$/.test(location.pathname);
  const shouldOpenDirectTransactionAsModal = modalDisplayMode === 'modal' && (isDirectTransactionDetails || isDirectTransactionEdit);
  const backgroundLocation = useMemo(() => explicitBackgroundLocation || (shouldOpenDirectTransactionAsModal
    ? { ...location, pathname: '/transactions', search: '', hash: '', state: null }
    : null), [explicitBackgroundLocation, shouldOpenDirectTransactionAsModal, location]);
  const isSyntheticTransactionBackground = !explicitBackgroundLocation && Boolean(backgroundLocation);
  const routeElement = useRoutes([
    { path: '/', element: <Navigate to="/dashboard" replace /> },
    { path: '/dashboard', element: <Suspense fallback={<RouteLoading variant="dashboard" />}><DashboardPage /></Suspense> },
    { path: '/dashboard/dues/:cardId', element: <Suspense fallback={<RouteLoading variant="dashboard" />}><DashboardPage /></Suspense> },
    { path: '/cards', element: <Suspense fallback={<RouteLoading variant="cards" />}><CardsPage /></Suspense> },
    { path: '/cards/new', element: <Suspense fallback={<RouteLoading variant="form" />}><CardCreatePage /></Suspense> },
    { path: '/cards/:cardId/edit', element: <Suspense fallback={<RouteLoading variant="form" />}><CardEditPage /></Suspense> },
    { path: '/cards/:cardId/statements/:statementId', element: <Suspense fallback={<RouteLoading variant="detail" />}><CardDetailsPage /></Suspense> },
    { path: '/cards/:cardId', element: <Suspense fallback={<RouteLoading variant="detail" />}><CardDetailsPage /></Suspense> },
    { path: '/transactions', element: <Suspense fallback={<RouteLoading variant="transactions" />}><TransactionsPage /></Suspense> },
    { path: '/transactions/new', element: <Suspense fallback={<RouteLoading variant="form" />}><TransactionCreatePage /></Suspense> },
    { path: '/transactions/:transactionId/edit', element: <Suspense fallback={<RouteLoading variant="form" />}><TransactionEditPage /></Suspense> },
    { path: '/transactions/:transactionId', element: <Suspense fallback={<RouteLoading variant="detail" />}><TransactionDetailsPage /></Suspense> },
    { path: '/payments', element: <Suspense fallback={<RouteLoading variant="payments" />}><PaymentsPage /></Suspense> },
    { path: '/payments/new', element: <Suspense fallback={<RouteLoading variant="form" />}><PaymentCreatePage /></Suspense> },
    { path: '/payments/:paymentId/edit', element: <Suspense fallback={<RouteLoading variant="form" />}><PaymentEditPage /></Suspense> },
    { path: '/payments/:paymentId', element: <Suspense fallback={<RouteLoading variant="detail" />}><PaymentDetailsPage /></Suspense> },
    { path: '/upi-apps/new', element: <Suspense fallback={<RouteLoading variant="form" />}><UpiAppFormPage /></Suspense> },
    { path: '/upi-apps/:appId/edit', element: <Suspense fallback={<RouteLoading variant="form" />}><UpiAppFormPage /></Suspense> },
    { path: '/upi-apps/:appId', element: <Suspense fallback={<RouteLoading variant="detail" />}><UpiAppDetailsPage /></Suspense> },
    { path: '/settings', element: <Suspense fallback={<RouteLoading variant="settings" />}><SettingsPage /></Suspense> },
    { path: '/settings/financial', element: <Suspense fallback={<RouteLoading variant="settings" />}><SettingsPage /></Suspense> },
    { path: '/settings/experience', element: <Suspense fallback={<RouteLoading variant="settings" />}><SettingsPage /></Suspense> },
    { path: '/settings/storage', element: <Suspense fallback={<RouteLoading variant="settings" />}><SettingsPage /></Suspense> },
    { path: '/settings/account', element: <Suspense fallback={<RouteLoading variant="settings" />}><SettingsPage /></Suspense> },
    { path: '/settings/about', element: <Suspense fallback={<RouteLoading variant="settings" />}><SettingsPage /></Suspense> },
    { path: '/settings/*', element: <Suspense fallback={<RouteLoading variant="settings" />}><SettingsPage /></Suspense> },
    { path: '/help', element: <Suspense fallback={<RouteLoading variant="settings" />}><HelpGuidePage theme={theme} resolvedTheme={resolvedTheme} onToggleTheme={()=>setTheme(resolvedTheme==='dark'?'light':'dark')} /></Suspense> },
    { path: '*', element: <Navigate to="/dashboard" replace /> },
  ], backgroundLocation || location);
  const modalPath = location.pathname.replace(/\/$/, '') || '/';
  const isModalRoute = Boolean(backgroundLocation) && (
    modalPath === '/cards/new' ||
    /^\/cards\/\d+\/edit$/.test(modalPath) ||
    modalPath === '/transactions/new' ||
    /^\/transactions\/\d+(?:\/edit)?$/.test(modalPath) ||
    modalPath === '/payments/new' ||
    /^\/payments\/\d+(?:\/edit)?$/.test(modalPath)
  );
  const modalRouteElement = useRoutes(backgroundLocation ? [
    { path: '/cards/new', element: <Suspense fallback={<RouteLoading variant="form" />}><CardCreatePage /></Suspense> },
    { path: '/cards/:cardId/edit', element: <Suspense fallback={<RouteLoading variant="form" />}><CardEditPage /></Suspense> },
    { path: '/transactions/new', element: <Suspense fallback={<RouteLoading variant="form" />}><TransactionCreatePage /></Suspense> },
    { path: '/transactions/:transactionId/edit', element: <Suspense fallback={<RouteLoading variant="form" />}><TransactionEditPage /></Suspense> },
    { path: '/transactions/:transactionId', element: <Suspense fallback={<RouteLoading variant="detail" />}><TransactionDetailsPage /></Suspense> },
    { path: '/payments/new', element: <Suspense fallback={<RouteLoading variant="form" />}><PaymentCreatePage /></Suspense> },
    { path: '/payments/:paymentId/edit', element: <Suspense fallback={<RouteLoading variant="form" />}><PaymentEditPage /></Suspense> },
    { path: '/payments/:paymentId', element: <Suspense fallback={<RouteLoading variant="detail" />}><PaymentDetailsPage /></Suspense> },
    // Match non-modal locations without rendering anything. This prevents
    // React Router's 'No routes matched location' warning when no modal is open.
    { path: '*', element: null },
  ] : [{ path: '*', element: null }], location);
  const routeForTab = (next: Tab) => {
    if (next === 'dashboard') return '/dashboard';
    if (next === 'transactions') return '/transactions';
    if (next === 'settings') return '/settings';
    if (next === 'payments') return '/payments';
    return '/cards';
  };
  const goTab = (next: Tab) => navigate(routeForTab(next));
  const closeRouteModal = (fallback: string) => backgroundLocation ? navigate(-1) : navigate(fallback);
  const finishFormNavigation = (fallback: string) => {
    const returnTo = (location.state as { returnTo?: unknown } | null)?.returnTo;
    // A form opened from a route-level modal (for example Dashboard Dues)
    // must return to its declared parent route, not the previous history entry.
    // The previous entry may still be /dashboard/dues/:cardId and would reopen
    // the Dues Details modal over the form or create a navigation loop.
    if (typeof returnTo === 'string' && returnTo.startsWith('/')) navigate(returnTo, { replace: true });
    else if (backgroundLocation) navigate(-1);
    else navigate(fallback);
  };
  const [status,setStatus]=useState<Status|null>(null); const [receiptStorageStatus,setReceiptStorageStatus]=useState<ReceiptStorageStatus>({state:'checking',configured:false,reachable:false,message:'Checking receipt storage configuration…'}); const statusRef=useRef<Status|null>(null); const [loading,setLoading]=useState(true); const [error,setError]=useState(''); const [syncState,setSyncState]=useState<'syncing'|'synced'|'pending'|'offline'|'error'>('syncing'); const [dataReady,setDataReady]=useState(false); const lastSyncRef=useRef(0); const [toast,setToast]=useState<{message:string;kind:'success'|'error'|'info'}|null>(null);
  useEffect(() => { statusRef.current = status; }, [status]);
  const tab:Tab = (()=>{const path=(backgroundLocation?.pathname || location.pathname).replace(/\/$/,'')||'/'; if(path==='/help'||path.startsWith('/help/'))return null; if(path==='/transactions'||path.startsWith('/transactions/'))return 'transactions'; if(path==='/settings'||path.startsWith('/settings/'))return 'settings'; if(path==='/payments'||path.startsWith('/payments/'))return 'payments'; if(path.startsWith('/cards/'))return 'card'; if(path==='/cards')return 'card'; if(path==='/dashboard'||path==='/')return 'dashboard'; return null;})(); const [ledgerState,dispatchLedger]=useReducer(ledgerReducer<LedgerState<Card,Txn,Statement,Payment,AppItem,any>>, {cards:[],transactions:[],statements:[],payments:[],deletedPayments:[],apps:[],dashboard:null,settings:{budgetMinor:0,categories:['Groceries','Fuel','Food & dining','Shopping','Bills & utilities','Travel','Education','Health','Entertainment','Other'],outstandingDisplayMode:'both',paymentAllocationPolicy:'generated_by_payment_date',defaultTransactionCardId:null,defaultTransactionPaymentMethod:null,defaultTransactionUpiAppId:null}});
  const ledgerStateRef=useRef(ledgerState); ledgerStateRef.current=ledgerState;
  const commitLedgerPatch=useCallback((patch:Partial<typeof ledgerState>)=>{ledgerStateRef.current={...ledgerStateRef.current,...patch};dispatchLedger({type:'patch',value:patch});},[]);
  const cards=ledgerState.cards; const txns=ledgerState.transactions; const statements=ledgerState.statements; const payments=ledgerState.payments; const deletedPayments=ledgerState.deletedPayments; const apps=ledgerState.apps; const dashboard=ledgerState.dashboard;
  const setCards=useCallback((value:React.SetStateAction<Card[]>)=>commitLedgerPatch({cards:typeof value==='function'?value(ledgerStateRef.current.cards):value}),[commitLedgerPatch]);
  const setTxns=useCallback((value:React.SetStateAction<Txn[]>)=>commitLedgerPatch({transactions:typeof value==='function'?value(ledgerStateRef.current.transactions):value}),[commitLedgerPatch]);
  const setStatements=useCallback((value:React.SetStateAction<Statement[]>)=>commitLedgerPatch({statements:typeof value==='function'?value(ledgerStateRef.current.statements):value}),[commitLedgerPatch]);
  const setPayments=useCallback((value:React.SetStateAction<Payment[]>)=>commitLedgerPatch({payments:typeof value==='function'?value(ledgerStateRef.current.payments):value}),[commitLedgerPatch]);
  const setDeletedPayments=useCallback((value:React.SetStateAction<Payment[]>)=>commitLedgerPatch({deletedPayments:typeof value==='function'?value(ledgerStateRef.current.deletedPayments):value}),[commitLedgerPatch]);
  const setApps=useCallback((value:React.SetStateAction<AppItem[]>)=>commitLedgerPatch({apps:typeof value==='function'?value(ledgerStateRef.current.apps):value}),[commitLedgerPatch]);
  const setDashboard=useCallback((value:React.SetStateAction<any>)=>commitLedgerPatch({dashboard:typeof value==='function'?value(ledgerStateRef.current.dashboard):value}),[commitLedgerPatch]);
  const budgetMinor=ledgerState.settings.budgetMinor; const categories=ledgerState.settings.categories; const outstandingDisplayMode=ledgerState.settings.outstandingDisplayMode; const paymentAllocationPolicy=ledgerState.settings.paymentAllocationPolicy; const defaultTransactionCardId=ledgerState.settings.defaultTransactionCardId; const defaultTransactionPaymentMethod=ledgerState.settings.defaultTransactionPaymentMethod; const defaultTransactionUpiAppId=ledgerState.settings.defaultTransactionUpiAppId;
  const setBudgetMinor=useCallback((value:number|((previous:number)=>number))=>commitLedgerPatch({settings:{...ledgerStateRef.current.settings,budgetMinor:typeof value==='function'?value(ledgerStateRef.current.settings.budgetMinor):value}}),[commitLedgerPatch]);
  const setCategories=useCallback((value:string[]|((previous:string[])=>string[]))=>commitLedgerPatch({settings:{...ledgerStateRef.current.settings,categories:typeof value==='function'?value(ledgerStateRef.current.settings.categories):value}}),[commitLedgerPatch]);
  const setOutstandingDisplayMode=useCallback((value:'monthly'|'historical'|'both')=>commitLedgerPatch({settings:{...ledgerStateRef.current.settings,outstandingDisplayMode:value}}),[commitLedgerPatch]);
  const setPaymentAllocationPolicy=useCallback((value:'all_fifo'|'generated_by_payment_date')=>commitLedgerPatch({settings:{...ledgerStateRef.current.settings,paymentAllocationPolicy:value}}),[commitLedgerPatch]);
  const [lastUsedTransactionCardId,setLastUsedTransactionCardId]=useState<number|null>(null);
  const [lastUsedTransactionPaymentMethod,setLastUsedTransactionPaymentMethod]=useState<'upi'|'online'|'swipe'|null>(null);
  const [lastUsedTransactionUpiAppId,setLastUsedTransactionUpiAppId]=useState<number|null>(null);
  useEffect(()=>{
    setLastUsedTransactionCardId(null);setLastUsedTransactionPaymentMethod(null);setLastUsedTransactionUpiAppId(null);
    if(!status?.user_id)return;
    try{
      const suffix=String(status.user_id);
      const transactionCard=Number(localStorage.getItem(`ccm-last-transaction-card:${suffix}`));
      const transactionMethod=localStorage.getItem(`ccm-last-transaction-method:${suffix}`);
      const transactionApp=Number(localStorage.getItem(`ccm-last-transaction-app:${suffix}`));
      setLastUsedTransactionCardId(transactionCard>0?transactionCard:null);
      setLastUsedTransactionPaymentMethod(transactionMethod==='upi'||transactionMethod==='online'||transactionMethod==='swipe'?transactionMethod:null);
      setLastUsedTransactionUpiAppId(transactionApp>0?transactionApp:null);
    }catch{/* Device storage can be unavailable; forms retain their normal fallback. */}
  },[status?.user_id]);
  const rememberLastUsed=(key:'transaction-card'|'transaction-method'|'transaction-app',value:number|string)=>{const normalized=String(value);if(key==='transaction-card')setLastUsedTransactionCardId(Number(value));else if(key==='transaction-method'&&['upi','online','swipe'].includes(normalized))setLastUsedTransactionPaymentMethod(normalized as 'upi'|'online'|'swipe');else if(key==='transaction-app')setLastUsedTransactionUpiAppId(Number(value));try{const suffix=String(status?.user_id||'guest');localStorage.setItem(`ccm-last-${key}:${suffix}`,normalized);}catch{/* Keep the current form session usable if storage is unavailable. */}};

  const [activeCard,setActiveCard]=useState<Card|null>(null); const [cycle,setCycle]=useState('current'); const [cycleSheetOpen,setCycleSheetOpen]=useState(false);
  const [editTxn,setEditTxn]=useState<Txn|null>(null); const [editCard,setEditCard]=useState<Card|null>(null); const [editPayment,setEditPayment]=useState<Payment|null>(null);
  const [filters,setFilters]=useState<Filters>({month:'',card_id:'',method:'',upi_app_id:'',category:'',q:'',from:'',to:''}); const [filtersOpen,setFiltersOpen]=useState(false); const [cardTxnQuery,setCardTxnQuery]=useState('');
 const [summaryExpanded,setSummaryExpanded]=useState(true); const [cardsExpanded,setCardsExpanded]=useState(true); const [busy,setBusy]=useState(false); const mutationLocksRef=useRef<Set<string>>(new Set()); const mutationEpochRef=useRef(0); const noteMutationStart=()=>{mutationEpochRef.current+=1}; const overviewIndexPreferenceExists=useRef(false); const [overviewIndex,setOverviewIndex]=useState<0|1>(()=>{try{const saved=localStorage.getItem('ccm-dashboard-overview-index'); overviewIndexPreferenceExists.current=saved==='0'||saved==='1'; return saved==='1'?1:0}catch{return 0}}); const overviewTrackRef=useRef<HTMLDivElement>(null);
  useEffect(()=>{try{localStorage.setItem('ccm-dashboard-overview-index',String(overviewIndex))}catch{}},[overviewIndex]);
  useEffect(()=>{const track=overviewTrackRef.current;if(!track)return;const target=track.clientWidth*overviewIndex;if(Math.abs(track.scrollLeft-target)>2)track.scrollTo({left:target,behavior:'auto'})},[overviewIndex]);
  const [density,setDensity]=useState<'compact'|'comfortable'>(()=>{try{const saved=localStorage.getItem('ccm-density');if(saved==='compact'||saved==='comfortable')return saved;return window.matchMedia('(max-width: 640px)').matches?'compact':'comfortable'}catch{return 'compact'}});
  const [budgetInput,setBudgetInput]=useState(''); const [budgetEditing,setBudgetEditing]=useState(false); const [editingCategory,setEditingCategory]=useState<string|null>(null); const [editingCategoryName,setEditingCategoryName]=useState(''); const [newCategory,setNewCategory]=useState(''); const [installPrompt,setInstallPrompt]=useState<any>(null);
  const [cycleData,setCycleData]=useState<{key:string;list:Txn[]}|null>(null); const [editingAppId,setEditingAppId]=useState<number|null>(null); const [editingAppName,setEditingAppName]=useState('');
  useEffect(() => {
    if (location.pathname !== '/settings' || !location.hash) return;
    const frame = window.requestAnimationFrame(() => {
      const target = document.getElementById(decodeURIComponent(location.hash.slice(1)));
      if (target instanceof HTMLDetailsElement) target.open = true;
      target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [location.pathname, location.hash]);

  useEffect(() => {
    const path = location.pathname.replace(/\/$/, '') || '/';
    const parts = path.split('/').filter(Boolean);
    if (parts[0] === 'cards' && parts[1] && parts[1] !== 'new') {
      const id = Number(parts[1]);
      if (!Number.isInteger(id) || id <= 0) { navigate('/cards', { replace: true }); return; }
      const found = cards.find(card => card.id === id);
      if (found) {
        setActiveCard(found);
        if (parts[2] === 'statements') {
          const statementId = Number(parts[3]);
          const statement = statements.find(item => Number(item.id) === statementId && Number(item.card_id) === id);
          if (Number.isInteger(statementId) && statement) {
            setCycle(String(statement.id));
          } else if (dataReady) {
            navigate(`/cards/${id}`, { replace: true });
          }
        } else {
          setCycle('current');
        }
      }
      else if (dataReady) navigate('/cards', { replace: true });
    }
    if (parts[0] === 'cards' && !parts[1]) { setActiveCard(null); }
    if (parts[0] === 'cards' && parts[1] === 'new') { setActiveCard(null); setEditCard(null);  }
    else if (parts[0] === 'cards' && parts[2] === 'edit') {
      const found = cards.find(card => card.id === Number(parts[1]));
      if (found) { setEditCard(found);  }
      else if (dataReady) navigate('/cards', { replace: true });
    }
    if (parts[0] === 'transactions' && parts[1] === 'new') { setEditTxn(null);   }
    else if (parts[0] === 'transactions' && parts[2] === 'edit') {
      const found = txns.find(txn => txn.id === Number(parts[1]));
      if (found) { setEditTxn(found);  setActiveCard(cards.find(card => card.id === found.card_id) || null);   }
      else if (dataReady) navigate('/transactions', { replace: true });
    }
    if (parts[0] === 'payments' && parts[1] === 'new') { setEditPayment(null);  }
    else if (parts[0] === 'payments' && parts[2] === 'edit') { const found=payments.find(payment=>payment.id===Number(parts[1])); if(found){setEditPayment(found);} else if(dataReady) navigate('/payments',{replace:true}); }
  }, [location.pathname, cards, statements, txns, apps, payments, dataReady, navigate]);

  // Every page route starts at the top of the page content. The sticky
  // application header remains in normal layout flow and is never covered.
  useEffect(() => {
    if (backgroundLocation) return; // Keep the underlying page's exact scroll position while a route modal is open.
    const frame = window.requestAnimationFrame(() => {
      window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
      const main = document.querySelector<HTMLElement>('main.safe-bottom');
      if (main) main.scrollTop = 0;
    });
    return () => window.cancelAnimationFrame(frame);
  }, [location.pathname, activeCard?.id, backgroundLocation]);

  useEffect(() => {
    if (!backgroundLocation) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = previousOverflow; };
  }, [backgroundLocation]);
  useEffect(() => {
    if (!backgroundLocation) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { if (isSyntheticTransactionBackground) navigate('/transactions', { replace: true }); else navigate(-1); }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [backgroundLocation, navigate, isSyntheticTransactionBackground]);

  const notify=useCallback((message:string,kind:'success'|'error'|'info'='success')=>setToast({message,kind}),[]);
  useEffect(()=>{try{localStorage.setItem('ccm-density',density)}catch{}},[density]);
  useEffect(()=>{try{localStorage.setItem('ccm-modal-display-mode',modalDisplayMode);localStorage.setItem('ccm-transaction-details-mode',modalDisplayMode);localStorage.setItem('ccm-transaction-edit-mode',modalDisplayMode)}catch{}},[modalDisplayMode]);
  useEffect(()=>{if(!filtersOpen)return;const onKeyDown=(event:KeyboardEvent)=>{if(event.key==='Escape')setFiltersOpen(false)};window.addEventListener('keydown',onKeyDown);return()=>window.removeEventListener('keydown',onKeyDown)},[filtersOpen]);
  useEffect(()=>{try{localStorage.setItem('ccm-theme',theme)}catch{}},[theme]);
  useEffect(()=>{const media=window.matchMedia('(prefers-color-scheme: dark)');const update=(event:MediaQueryListEvent)=>setSystemPrefersDark(event.matches);media.addEventListener?.('change',update);return()=>media.removeEventListener?.('change',update)},[]);
  useEffect(()=>{document.documentElement.dataset.theme=resolvedTheme;document.documentElement.style.colorScheme=resolvedTheme;const themeColor=document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');if(themeColor)themeColor.content=resolvedTheme==='dark'?'#09090b':'#f8fafc'},[resolvedTheme]);
  useEffect(()=>{if(!toast)return;const timer=window.setTimeout(()=>setToast(null),3500);return()=>window.clearTimeout(timer)},[toast]);
  useEffect(()=>{
    const installHandler=(event:any)=>{event.preventDefault();setInstallPrompt(event)};
    window.addEventListener('beforeinstallprompt',installHandler);
    if(process.env.NODE_ENV === 'production' && 'serviceWorker' in navigator) navigator.serviceWorker.register(`${'/'}sw.js`,{scope:'/'}).catch(()=>{});
    return()=>window.removeEventListener('beforeinstallprompt',installHandler);
  },[]);

  const refreshStatus=useCallback(async()=>{const s=await queryClient.fetchQuery({queryKey:queryKeys.session.status,queryFn:()=>request<Status>('status'),staleTime:0});if(s.csrf)sessionStorage.setItem('ccm-csrf',s.csrf);setStatus(s);return s},[queryClient]);
  const refreshReceiptStorageStatus=useCallback(async()=>{try{const result=await request<ReceiptStorageStatus>('receipt-storage-status');setReceiptStorageStatus(result);return result;}catch(error){const result:ReceiptStorageStatus={state:'unknown',configured:false,reachable:false,message:(error as Error).message||'Could not check receipt storage.'};setReceiptStorageStatus(result);return result;}},[]);
  useEffect(()=>{if(status?.authenticated)void refreshReceiptStorageStatus();},[status?.authenticated,refreshReceiptStorageStatus]);
  const syncTransactionOutbox=useCallback(async(ownerId:string)=>{
    if(!navigator.onLine)return {} as Record<string,number>;
    const operations=await listOutboxOperations(ownerId);
    let deliveredAny = false;
    const syncedTransactionIds:Record<string,number>={};
    for(const operation of operations){
      if(operation.entity!=='transaction'||operation.status==='failed')continue;
      if(operation.nextAttemptAt>Date.now())continue;
      await updateOutboxOperation(ownerId,operation.opId,{status:'syncing',attempts:operation.attempts+1});
      try{
        if(operation.action==='create'){
          const result=await request<{id:number}>('transactions','POST',{...(operation.payload as any),client_mutation_id:operation.opId});
          syncedTransactionIds[operation.entityId]=Number(result.id);
          const record=await getLocalRecord<Txn>(ownerId,'transaction',operation.entityId);
          if(record){const serverTxn={...record.data,id:Number(result.id)};await putLocalRecord({...record,id:String(result.id),data:serverTxn,syncState:'synced',updatedAt:Date.now()});await deleteLocalRecord(ownerId,'transaction',operation.entityId);setTxns((previous: Txn[])=>previous.map((txn: Txn)=>txn.id===Number(operation.entityId)?serverTxn:txn));setDashboard((previous: any)=>previous?{...previous,latest:(previous.latest||[]).map((txn:Txn)=>txn.id===Number(operation.entityId)?serverTxn:txn)}:previous);}
        }else if(operation.action==='update'){
          await request('transactions','PUT',operation.payload);
          syncedTransactionIds[operation.entityId]=Number(operation.entityId);
          const record=await getLocalRecord<Txn>(ownerId,'transaction',operation.entityId);
          if(record)await putLocalRecord({...record,syncState:'synced',updatedAt:Date.now()});
        }else{
          await request('transactions','DELETE',undefined,{id:operation.entityId});
          await deleteLocalRecord(ownerId,'transaction',operation.entityId);
          setTxns(previous=>previous.filter(txn=>String(txn.id)!==operation.entityId));
        }
        await removeOutboxOperation(ownerId,operation.opId);
        deliveredAny = true;
      }catch(error){
        // A mutation that reached the server and was rejected must not remain
        // visible as if it were saved. Restore the last confirmed value and
        // remove the failed outbox operation. Offline changes are still queued
        // without attempting delivery; this rollback runs only after an actual
        // synchronization attempt fails.
        const previousData = operation.previousData as Txn | null | undefined;
        const optimisticId = Number(operation.entityId);
        const optimisticRecord = await getLocalRecord<Txn>(ownerId, 'transaction', operation.entityId);
        const optimisticValue = operation.action === 'delete' ? null : optimisticRecord?.data || null;
        const restored = previousData || null;
        const adjustments = [
          ...(restored ? [{ transaction: restored, delta: Number(restored.amount_minor || 0) }] : []),
          ...(optimisticValue ? [{ transaction: optimisticValue, delta: -Number(optimisticValue.amount_minor || 0) }] : []),
        ];
        if (operation.action === 'create') {
          await deleteLocalRecord(ownerId, 'transaction', operation.entityId);
          setTxns(current => current.filter(item => item.id !== optimisticId));
          setDashboard((current: any) => current ? { ...current, latest: (current.latest || []).filter((item: Txn) => item.id !== optimisticId) } : current);
        } else if (restored) {
          await putLocalRecord({ ownerId, entity: 'transaction', id: String(restored.id), data: restored, updatedAt: Date.now(), syncState: 'synced' });
          setTxns(current => {
            const withoutOptimistic = current.filter(item => item.id !== optimisticId);
            return [...withoutOptimistic, restored].sort((a, b) => b.txn_at.localeCompare(a.txn_at) || b.id - a.id);
          });
          setDashboard((current: any) => current ? {
            ...current,
            latest: [...(current.latest || []).filter((item: Txn) => item.id !== optimisticId), restored]
              .sort((a: Txn, b: Txn) => b.txn_at.localeCompare(a.txn_at) || b.id - a.id).slice(0, 5),
          } : current);
        }
        if (adjustments.length) {
          const applyAdjustments = (card: Card) => adjustments.reduce((amount, adjustment) => {
            const txn = adjustment.transaction;
            const inCycle = card.id === txn.card_id && !!card.cycle_start && !!card.cycle_end
              && txn.settlement_date >= card.cycle_start && txn.settlement_date <= card.cycle_end;
            return inCycle ? amount + adjustment.delta : amount;
          }, Number(card.current_minor || 0));
          setCards(current => current.map(card => ({ ...card, current_minor: applyAdjustments(card) })));
          setDashboard((current: any) => current ? {
            ...current,
            cards: (current.cards || []).map((card: Card) => ({ ...card, current_minor: applyAdjustments(card) })),
          } : current);
        }
        await removeOutboxOperation(ownerId, operation.opId);
        const message = (error as Error).message || 'Synchronization failed.';
        setSyncState(navigator.onLine ? 'error' : 'offline');
        notify(`Transaction was reverted because synchronization failed: ${message}`, 'error');
        break;
      }
    }
    if (deliveredAny) {
      await queryClient.invalidateQueries({ queryKey: queryKeys.all, refetchType: 'none' });
    }
    return syncedTransactionIds;
  },[notify,queryClient]);
  const applyBootstrap=useCallback((b:BootstrapData)=>{
    const enriched=(b.cards||[]).map(card=>({...card,...((b.dashboard?.cards||[]).find((x:Card)=>x.id===card.id)||{})}));
    const bm=Number(b.settings?.monthly_budget_minor||0);
    const current=ledgerStateRef.current;
    const locks=mutationLocksRef.current;
    const hasLock=(prefix:string)=>[...locks].some(key=>key===prefix||key.startsWith(`${prefix}:`));
    const preserveCards=hasLock('card');
    const preserveTransactions=hasLock('transaction');
    const preservePayments=locks.has('payment-ledger')||hasLock('statement');
    const preserveApps=hasLock('upi-app');
    const preserveBudget=locks.has('setting:budget');
    const preserveCategories=locks.has('setting:categories');
    const preserveOutstanding=locks.has('setting:outstanding-display');
    const preserveAllocation=locks.has('setting:payment-allocation');
    const preserveFormPreferences=locks.has('setting:default-transaction-card')||locks.has('setting:default-transaction-method')||locks.has('setting:default-transaction-app');
    const hasLedgerMutation=preserveCards||preserveTransactions||preservePayments||preserveApps||preserveBudget||preserveCategories||preserveOutstanding||preserveAllocation||preserveFormPreferences;
    const settings={
      budgetMinor:preserveBudget?current.settings.budgetMinor:bm,
      categories:preserveCategories?current.settings.categories:(Array.isArray(b.settings?.categories)&&b.settings.categories.length?b.settings.categories:ledgerStateRef.current.settings.categories),
      outstandingDisplayMode:preserveOutstanding?current.settings.outstandingDisplayMode:(b.settings?.outstanding_display_mode||'both'),
      paymentAllocationPolicy:preserveAllocation?current.settings.paymentAllocationPolicy:(b.settings?.payment_allocation_policy||'generated_by_payment_date'),
      defaultTransactionCardId:locks.has('setting:default-transaction-card')?current.settings.defaultTransactionCardId:(Number(b.settings?.default_transaction_card_id)||null),
      defaultTransactionPaymentMethod:locks.has('setting:default-transaction-method')?current.settings.defaultTransactionPaymentMethod:(['upi','online','swipe'].includes(String(b.settings?.default_transaction_payment_method))?b.settings?.default_transaction_payment_method:null),
      defaultTransactionUpiAppId:locks.has('setting:default-transaction-app')?current.settings.defaultTransactionUpiAppId:(Number(b.settings?.default_transaction_upi_app_id)||null),
    };
    dispatchLedger({type:'replace',value:{
      cards:preserveCards?current.cards:enriched,
      transactions:preserveTransactions?current.transactions:(b.transactions||[]),
      apps:preserveApps?current.apps:(b.apps||[]),
      dashboard:hasLedgerMutation?current.dashboard:(b.dashboard||null),
      payments:preservePayments?current.payments:(b.payments||[]).filter((p:Payment)=>!p.deleted_at),
      deletedPayments:preservePayments?current.deletedPayments:(b.payments||[]).filter((p:Payment)=>!!p.deleted_at),
      statements:preservePayments?current.statements:(b.statements||[]),settings,
    }});
    if(!preserveBudget)setBudgetInput(bm?minorToRupees(bm):'');
    setActiveCard(prev=>prev?(preserveCards?current.cards:enriched).find(card=>card.id===prev.id)||prev:null);setDataReady(true);
  },[]);
  const applyPendingTransactionOverlay=useCallback(async(ownerId:string,serverTransactions:Txn[],serverCards:Card[])=>{
    const [records,operations]=await Promise.all([
      listLocalRecords<Txn>(ownerId,'transaction'),
      listOutboxOperations(ownerId),
    ]);
    const transactionOps=operations.filter(op=>op.entity==='transaction');
    const deletedIds=new Set(transactionOps.filter(op=>op.action==='delete').map(op=>op.entityId));
    const byId=new Map<number,Txn>(serverTransactions.map(txn=>[Number(txn.id),txn]));
    for(const record of records){
      const id=Number(record.id);
      if(!Number.isFinite(id))continue;
      if(deletedIds.has(record.id)){byId.delete(id);continue;}
      if(record.syncState!=='synced' || transactionOps.some(op=>op.entityId===record.id)) byId.set(id,record.data as Txn);
    }
    const merged=[...byId.values()].sort((a,b)=>b.txn_at.localeCompare(a.txn_at)||b.id-a.id);
    setTxns(merged);
    // Keep the API's full-cycle aggregate as the baseline. Bootstrap returns a
    // bounded transaction list, so summing that list replaces a complete cycle
    // total with a partial total and makes the displayed value jump on refresh.
    const sumCycle=(list:Txn[],card:Card)=>list
      .filter(txn=>txn.card_id===card.id&&!!card.cycle_start&&!!card.cycle_end&&txn.settlement_date>=card.cycle_start&&txn.settlement_date<=card.cycle_end)
      .reduce((sum,txn)=>sum+Number(txn.amount_minor||0),0);
    const mergedCards=serverCards.map(card=>{
      const serverTotal=sumCycle(serverTransactions,card);
      const mergedTotal=sumCycle(merged,card);
      const serverAggregate=Number(card.current_minor||0);
      return {...card,current_minor:serverAggregate+(mergedTotal-serverTotal)};
    });
    setCards(mergedCards);
    setDashboard((previous:any)=>previous?{...previous,latest:merged.slice(0,5),cards:previous.cards?.map((item:Card)=>mergedCards.find(card=>card.id===item.id)||item)}:previous);
    return merged;
  },[]);
  const loadData=useCallback(async(ownerId?:string,silent=false)=>{
    if(!silent)setSyncState('syncing');
    const mutationEpochAtStart=mutationEpochRef.current;
    const mutationAlreadyRunning=mutationLocksRef.current.size>0;
    try{
      const b=await queryClient.fetchQuery({queryKey:queryKeys.bootstrap,queryFn:()=>request<BootstrapData>('bootstrap'),staleTime:0});
      // A bootstrap request can have been served from a snapshot taken before a
      // mutation. Never let that response overwrite the newer local ledger.
      const mutationChangedDuringFetch=mutationEpochRef.current!==mutationEpochAtStart;
      if(mutationAlreadyRunning||mutationChangedDuringFetch){
        if(!silent)setSyncState('synced');
        return b;
      }
      applyBootstrap(b);
      const currentStatus=statusRef.current;
      const effectiveOwnerId=ownerId??(currentStatus?.user_id?String(currentStatus.user_id):'');
      if(effectiveOwnerId){const serverCards=(b.cards||[]).map(card=>({...card,...((b.dashboard?.cards||[]).find((x:Card)=>x.id===card.id)||{})}));await applyPendingTransactionOverlay(effectiveOwnerId,b.transactions||[],serverCards);}
      lastSyncRef.current=Date.now();if(!silent)setSyncState('synced');
      return b;
    }catch(e){if(!silent)setSyncState(navigator.onLine?'error':'offline');throw e;}
  },[applyBootstrap,applyPendingTransactionOverlay,queryClient]);
  const boot=useCallback(async()=>{
    setError('');
    let cached:BootstrapSnapshot|null=null;
    try{
      cached=await readBootstrapCache();
      if(cached?.data){
        applyBootstrap(cached.data as BootstrapData);
        // Show the last known data immediately while the server validates the session.
        setStatus({setup_required:false,authenticated:true,username:null,csrf:sessionStorage.getItem('ccm-csrf')||''});
        setSyncState('syncing');setLoading(false);
      }
    }catch{/* A cache failure must never prevent normal server startup. */}
    try{
      const s=await refreshStatus();
      if(s.authenticated){
        // Deliver queued mutations first, then request one authoritative bootstrap.
        // The previous load -> sync -> load sequence caused visible dashboard
        // replacement twice on every startup.
        if(s.user_id) await syncTransactionOutbox(String(s.user_id));
        await loadData(s.user_id?String(s.user_id):undefined);
      }else{
        await clearBootstrapCache().catch(()=>{});
        setDataReady(false);setCards([]);setTxns([]);setApps([]);setDashboard(null);setPayments([]);setDeletedPayments([]);setStatements([]);setActiveCard(null);
      }
    }catch(e){
      const message=(e as Error).message;
      if(cached?.data){setSyncState(navigator.onLine?'error':'offline');setError(navigator.onLine?`Showing saved data. Background sync failed: ${message}`:'Offline — showing the last saved data.');}
      else {setError(message);setSyncState(navigator.onLine?'error':'offline');}
    }finally{setLoading(false)}
  },[applyBootstrap,refreshStatus,loadData,syncTransactionOutbox]);
  useEffect(()=>{void boot()},[boot]);
  useEffect(()=>{
    if(!dataReady||!status?.authenticated)return;
    const snapshot:BootstrapSnapshot={version:1,savedAt:Date.now(),data:{cards,transactions:txns,apps,dashboard,payments,statements,settings:{monthly_budget_minor:budgetMinor,categories,outstanding_display_mode:outstandingDisplayMode,payment_allocation_policy:paymentAllocationPolicy,default_transaction_card_id:defaultTransactionCardId,default_transaction_payment_method:defaultTransactionPaymentMethod,default_transaction_upi_app_id:defaultTransactionUpiAppId}}};
    void writeBootstrapCache(snapshot).catch(()=>{});
  },[dataReady,status?.authenticated,cards,txns,apps,dashboard,payments,statements,budgetMinor,categories,defaultTransactionCardId,defaultTransactionPaymentMethod,defaultTransactionUpiAppId]);
  useEffect(()=>{
    // Replay pending transaction writes on reconnect/resume. Shared React state
    // propagates mutations across all screens in this running app instance, so
    // periodic bootstrap polling is unnecessary and intentionally disabled.
    let syncInFlight=false;
    let disposed=false;
    const syncPending=async()=>{
      if(disposed||syncInFlight||!navigator.onLine||!status?.authenticated||!status.user_id)return;
      syncInFlight=true;
      try{
        await syncTransactionOutbox(String(status.user_id));
        if(!disposed){
          const remaining=await listOutboxOperations(String(status.user_id));
          setSyncState(remaining.some(operation=>operation.entity==='transaction')?'pending':'synced');
        }
      }catch{
        if(!disposed)setSyncState(navigator.onLine?'error':'offline');
      }finally{syncInFlight=false;}
    };
    const onOnline=()=>{void syncPending();};
    const onVisible=()=>{if(document.visibilityState==='visible')void syncPending();};
    window.addEventListener('online',onOnline);
    document.addEventListener('visibilitychange',onVisible);
    return()=>{disposed=true;window.removeEventListener('online',onOnline);document.removeEventListener('visibilitychange',onVisible);};
  },[status?.authenticated,status?.user_id,syncTransactionOutbox]);
  const perform=async(fn:()=>Promise<any>,success?:string)=>{
    // Generic command helper is intentionally not a data-refresh mechanism.
    // Ledger mutations must update/reconcile their exact records through the
    // mutation coordinator; only explicit user refresh/bootstrap calls reload all data.
    setBusy(true);setError('');setSyncState('syncing');
    try{await fn();setSyncState('synced');if(success)notify(success);return true;}
    catch(e){const message=(e as Error).message;setSyncState(navigator.onLine?'error':'offline');setError(message);notify(message,'error');return false;}
    finally{setBusy(false)}
  };
  const recalcTransactionSummaries=(list:Txn[])=>{
    const sorted=[...list].sort((a,b)=>b.txn_at.localeCompare(a.txn_at)||b.id-a.id);
    // Preserve the server aggregate as the baseline because bootstrap transaction
    // data is bounded. Apply only the visible-list delta to current-cycle totals.
    const refreshedCards=cards.map(card=>{
      const inCycle=(t:Txn)=>t.card_id===card.id&&!!card.cycle_start&&!!card.cycle_end&&t.settlement_date>=card.cycle_start&&t.settlement_date<=card.cycle_end;
      const before=txns.filter(inCycle).reduce((sum,t)=>sum+Number(t.amount_minor||0),0);
      const after=list.filter(inCycle).reduce((sum,t)=>sum+Number(t.amount_minor||0),0);
      return {...card,current_minor:Number(card.current_minor||0)+(after-before)};
    });
    // Project statement bills from transaction changes only for unlocked rows.
    // Confirmed bank amounts remain authoritative until the server reconciles them.
    const projectedStatements=statements.map(statement=>{
      if(statement.is_locked) return statement;
      const total=list.filter(t=>t.card_id===statement.card_id && t.settlement_date>=statement.cycle_start && t.settlement_date<=statement.cycle_end).reduce((sum,t)=>sum+Number(t.amount_minor||0),0);
      const changed=total!==Number(statement.amount_minor||0);
      return {...statement,amount_minor:total,bill_amount_minor:statement.confirmed_at&&!changed&&statement.bank_amount_minor!=null?Number(statement.bank_amount_minor):total,confirmed_at:changed?null:statement.confirmed_at};
    });
    const allocation=projectPaymentAllocations(projectedStatements,payments,paymentAllocationPolicy);
    setStatements(allocation.statements);
    setPayments(allocation.payments);
    setCards(refreshedCards);
    setDashboard((prev:any)=>prev?{...prev,cards:prev.cards?.map((item:Card)=>refreshedCards.find(c=>c.id===item.id)||item),latest:sorted.slice(0,5)}:prev);
    setTxns(list);
  };
  const logOut=async()=>{setBusy(true);setError('');try{await request('logout','POST');sessionStorage.removeItem('ccm-csrf');await clearBootstrapCache().catch(()=>{});await queryClient.clear();setDataReady(false);const s=await refreshStatus();setStatus(s);setCards([]);setTxns([]);setDashboard(null);setStatements([]);setPayments([]);setDeletedPayments([]);setApps([]);setActiveCard(null);setToast({message:'You have been logged out.',kind:'info'});}catch(e){const m=(e as Error).message;setError(m);notify(m,'error')}finally{setBusy(false)}};

  const shownTxns=useMemo(()=>{
    let list=[...txns];if(filters.month)list=list.filter(t=>t.txn_at.slice(0,7)===filters.month);if(filters.card_id)list=list.filter(t=>String(t.card_id)===filters.card_id);if(filters.method)list=list.filter(t=>t.payment_method===filters.method);if(filters.upi_app_id)list=list.filter(t=>String(t.upi_app_id||'')===filters.upi_app_id);if(filters.category)list=list.filter(t=>(t.category||'')===filters.category);if(filters.q)list=list.filter(t=>(`${t.particular} ${t.card_name} ${t.notes} ${t.upi_app_name}`).toLowerCase().includes(filters.q.toLowerCase()));if(filters.from)list=list.filter(t=>t.txn_at.slice(0,10)>=filters.from);if(filters.to)list=list.filter(t=>t.txn_at.slice(0,10)<=filters.to);
    return list.sort((a,b)=>b.txn_at.localeCompare(a.txn_at)||b.id-a.id);
  },[txns,filters]);
  const grouped=useMemo(()=>{const months=new Map<string,Map<string,Txn[]>>();shownTxns.forEach(t=>{const m=t.txn_at.slice(0,7),d=t.txn_at.slice(0,10);if(!months.has(m))months.set(m,new Map());const dates=months.get(m)!;if(!dates.has(d))dates.set(d,[]);dates.get(d)!.push(t)});return [...months.entries()].sort((a,b)=>b[0].localeCompare(a[0])).map(([month,dates])=>[month,[...dates.entries()].sort((a,b)=>b[0].localeCompare(a[0]))] as [string,[string,Txn[]][]])},[shownTxns]);
  const cardStatements=statements.filter(s=>s.card_id===activeCard?.id).sort((a,b)=>b.cycle_end.localeCompare(a.cycle_end));
  const selectedStatement=cycle==='current'?undefined:cardStatements.find(s=>String(s.id)===cycle);
  const currentStart=activeCard?.cycle_start||''; const currentEnd=activeCard?.cycle_end||'';
  const localCycleTxns=txns.filter(t=>t.card_id===activeCard?.id&&(selectedStatement?(t.settlement_date>=selectedStatement.cycle_start&&t.settlement_date<=selectedStatement.cycle_end):(currentStart&&currentEnd&&t.settlement_date>=currentStart&&t.settlement_date<=currentEnd))).sort((a,b)=>b.txn_at.localeCompare(a.txn_at)||b.id-a.id);
  const rangeStart=selectedStatement?.cycle_start||currentStart; const rangeEnd=selectedStatement?.cycle_end||currentEnd; const cycleKey=activeCard?`${activeCard.id}|${rangeStart}|${rangeEnd}`:'';
  const cycleTxns=cycleData&&cycleData.key===cycleKey?cycleData.list:localCycleTxns;
  const shownCycleTxns=useMemo(()=>cycleTxns.filter(t=>!cardTxnQuery.trim()||`${t.particular} ${t.card_name} ${t.notes} ${t.upi_app_name} ${t.category||''}`.toLowerCase().includes(cardTxnQuery.trim().toLowerCase())).sort((a,b)=>b.txn_at.localeCompare(a.txn_at)||b.id-a.id),[cycleTxns,cardTxnQuery]);
  const groupedCycleTxns=useMemo(()=>{const months=new Map<string,Map<string,Txn[]>>();shownCycleTxns.forEach(t=>{const m=t.txn_at.slice(0,7),d=t.txn_at.slice(0,10);if(!months.has(m))months.set(m,new Map());const dates=months.get(m)!;if(!dates.has(d))dates.set(d,[]);dates.get(d)!.push(t)});return [...months.entries()].sort((a,b)=>b[0].localeCompare(a[0])).map(([month,dates])=>[month,[...dates.entries()].sort((a,b)=>b[0].localeCompare(a[0]))] as [string,[string,Txn[]][]])},[shownCycleTxns]);
  const activeCards=cards.filter(c=>c.active); const currentSpend=Number(dashboard?.current_expenses_minor||0); const nextBudgetSpend=Number(dashboard?.next_budget_expenses_minor||0); const previousDues=Number(dashboard?.previous_month_outstanding_minor??dashboard?.previous_dues_minor??0); const monthlyOutstanding=Number(dashboard?.monthly_outstanding_minor||0); const priorOutstanding=Number(dashboard?.prior_outstanding_minor||0); const historicalOutstanding=Number(dashboard?.historical_outstanding_minor??(monthlyOutstanding+priorOutstanding)); const dashboardOutstandingDisplayMode=outstandingDisplayMode||dashboard?.outstanding_display_mode||'both'; const thisMonth=nowMonth(); const budgetMonth=String(dashboard?.budget_month||thisMonth); const nextBudgetMonth=String(dashboard?.next_budget_month||(()=>{const d=new Date(`${budgetMonth}-02T12:00:00`);d.setMonth(d.getMonth()+1);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`})()); const followingBudgetMonth=(()=>{const d=new Date(`${nextBudgetMonth}-02T12:00:00`);d.setMonth(d.getMonth()+1);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`})(); const calendarPreviousMonth=(()=>{const d=new Date(`${budgetMonth}-02T12:00:00`);d.setMonth(d.getMonth()-1);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`})(); const previousCalendarMonthSpend=txns.filter(t=>t.txn_at.slice(0,7)===calendarPreviousMonth).reduce((sum,t)=>sum+t.amount_minor,0); const budgetCalendarMonthSpend=txns.filter(t=>t.txn_at.slice(0,7)===budgetMonth).reduce((sum,t)=>sum+t.amount_minor,0);
  const shiftIsoDate=(value:string,days:number)=>{const d=new Date(`${value.slice(0,10)}T12:00:00`);d.setDate(d.getDate()+days);return localDateString(d)};
  // Select the second monthly overview once every active card's bill is
  // scheduled to be available for the current calendar month. The configured
  // billing_rule is authoritative: "start" means available on billing day;
  // "end" means available on the following day. This intentionally does not
  // depend on whether a statement record has already been generated.
  const [todayForOverview] = useState(() => localDateString(new Date()));
  const [overviewYear,overviewMonth]=todayForOverview.split('-').map(Number);
  const overviewBillingAvailabilityDates=activeCards.map(card=>{
    const billingDate=`${overviewYear}-${String(overviewMonth).padStart(2,'0')}-${String(Math.min(Math.max(1,Number(card.billing_day)||1),daysInMonth(overviewYear,overviewMonth))).padStart(2,'0')}`;
    return card.billing_rule==='end'?shiftIsoDate(billingDate,1):billingDate;
  });
  const lastBillingAvailabilityDate=overviewBillingAvailabilityDates.length
    ?overviewBillingAvailabilityDates.reduce((latest,date)=>date>latest?date:latest)
    :'';
  const overviewDefaultIndex=lastBillingAvailabilityDate&&todayForOverview>=lastBillingAvailabilityDate?1:0;
  const overviewCardScheduleKey=activeCards.map(card=>`${card.id}:${card.billing_day}:${card.billing_rule}`).sort().join('|');
  const followingBudgetSpend=txns.reduce((sum,t)=>{const card=activeCards.find(c=>c.id===t.card_id);if(!card||!t.settlement_date)return sum;const cycle=cycleFor(card,t.settlement_date);const attributionDate=card.budget_attribution==='due'?shiftIsoDate(cycle.end,Number(card.due_days)||0):shiftIsoDate(cycle.end,1);return attributionDate.slice(0,7)===followingBudgetMonth?sum+t.amount_minor:sum},0);
  // Upcoming Bills is intentionally calculated as two independent sums:
  // generated statement outstanding for statements delivered this month, plus
  // current-cycle spend for this month's delivery dates with no statement yet.
  const upcomingBills=calculateUpcomingBills(statements,activeCards,txns,thisMonth);
  // Outstanding display is based on statement delivery month, never budget attribution.
  // The second overview represents budgetMonth (the current statement-generation month).
  const nextMonthUnpaid=dashboardOutstandingDisplayMode==='monthly'?monthlyOutstanding:historicalOutstanding;
  const previousBudgetMonth=(()=>{const d=new Date(`${budgetMonth}-02T12:00:00`);d.setMonth(d.getMonth()-1);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`})(); const nextBudgetPct=budgetMinor>0?nextBudgetSpend/budgetMinor*100:(nextBudgetSpend>0?Infinity:0); const nextFillBudgetPct=budgetMinor>0?(nextBudgetSpend>budgetMinor?budgetMinor/nextBudgetSpend*100:Math.min(100,nextBudgetPct)):(nextBudgetSpend>0?0:0); const nextExcessPct=nextBudgetSpend>budgetMinor&&nextBudgetSpend>0?(nextBudgetSpend-budgetMinor)/nextBudgetSpend*100:(budgetMinor===0&&nextBudgetSpend>0?100:0); 
  // Apply the billing-schedule default only when the user has never chosen
  // an overview slide. Once a preference exists, navigation and refresh must
  // restore that exact slide instead of replacing it with the calculated default.
  useEffect(()=>{
    if(tab!=='dashboard'||!dataReady||overviewIndexPreferenceExists.current)return;
    let frame=0;
    frame=window.requestAnimationFrame(()=>{
      const track=overviewTrackRef.current;
      if(!track)return;
      track.scrollTo({left:track.clientWidth*overviewDefaultIndex,behavior:'auto'});
      setOverviewIndex(overviewDefaultIndex);
      overviewIndexPreferenceExists.current=true;
    });
    return()=>window.cancelAnimationFrame(frame);
  },[tab,dataReady,overviewDefaultIndex,overviewCardScheduleKey,budgetMonth]);

  const budgetPct=budgetMinor>0?currentSpend/budgetMinor*100:(currentSpend>0?Infinity:0); const fillBudgetPct=budgetMinor>0?(currentSpend>budgetMinor?budgetMinor/currentSpend*100:Math.min(100,budgetPct)):(currentSpend>0?0:0); const excessPct=currentSpend>budgetMinor&&currentSpend>0?(currentSpend-budgetMinor)/currentSpend*100:(budgetMinor===0&&currentSpend>0?100:0);
  const shellPath=(backgroundLocation?.pathname || location.pathname).replace(/\/$/,'')||'/';
  const isCardsListRoute=shellPath==='/cards';
  const isCardDetailsRoute=/^\/cards\/\d+$/.test(location.pathname.replace(/\/$/,''));
  const cardOrigin=(location.state as any)?.cardOrigin==='dashboard'?'dashboard':'card';
  const navigationTab:Tab=isCardDetailsRoute?cardOrigin:tab;
  const activeTitle=tab==='dashboard'?'Dashboard':tab==='transactions'?'Transactions':tab==='settings'?'Settings':tab==='card'?(isCardsListRoute?'Credit cards':(activeCard?.name||'Card details')):'Bill payments';
  const isHelpRoute=location.pathname.replace(/\/$/,'')==='/help' || location.pathname.startsWith('/help/');
  const filterCount=[filters.month,filters.card_id,filters.method,filters.upi_app_id,filters.category,filters.from,filters.to].filter(Boolean).length;

  useEffect(()=>{
    // Bootstrap returns only the newest 2000 transactions, so older cycles must be loaded per card/cycle from the API.
    if(tab!=='card'||!activeCard||!rangeStart||!rangeEnd)return;
    let cancelled=false;
    queryClient.fetchQuery({
      queryKey:queryKeys.transactions.cycle(activeCard.id,rangeStart,rangeEnd),
      queryFn:()=>request<{transactions:Txn[]}>('transactions','GET',undefined,{card_id:String(activeCard.id),settle_from:rangeStart,settle_to:rangeEnd}),
      staleTime:60_000,
    })
      .then(r=>{if(!cancelled)setCycleData({key:cycleKey,list:r.transactions||[]})})
      .catch(()=>{if(!cancelled)setCycleData(null)});
    return()=>{cancelled=true};
  },[tab,activeCard?.id,rangeStart,rangeEnd,cycleKey,txns,queryClient]);

  const uploadAttachment=async(id:number,file:File)=>{
    const form=new FormData();form.append('transaction_id',String(id));form.append('attachment',file);
    await request('transaction-attachment','POST',form);
  };
  const saveTransaction=async(data:any,file:File|null,removeAttachment=false)=>{
    const isEdit=!!editTxn; const original=editTxn; const lockKey=`transaction:${original?.id??'new'}`;
    if(mutationLocksRef.current.has(lockKey)) return;
    mutationLocksRef.current.add(lockKey);
    noteMutationStart();
    setError(''); setSyncState('syncing');
    const ownerId=status?.user_id?String(status.user_id):'';
    const optimisticId=isEdit?original!.id:-Date.now();
    const selectedCard=cards.find(c=>c.id===Number(data.card_id));
    const selectedApp=apps.find(a=>a.id===Number(data.upi_app_id));
    const optimistic:Txn={id:optimisticId,card_id:Number(data.card_id),card_name:selectedCard?.name||'Card',particular:String(data.particular||''),amount_minor:Number(data.amount_minor||0),txn_at:String(data.txn_at||'').replace('T',' '),settlement_date:String(data.settlement_date||''),payment_method:data.payment_method||'swipe',upi_app_id:data.upi_app_id==null?null:Number(data.upi_app_id),upi_app_name:data.payment_method==='upi'?(selectedApp?.name||''):'',notes:String(data.notes||''),category:String(data.category||''),tags:String(data.tags||''),has_attachment:original?.has_attachment||0};
    const previousList=txns;
    const optimisticList=isEdit?txns.map(t=>t.id===original!.id?optimistic:t):[optimistic,...txns];
    try{
      if(!ownerId)throw new Error('Account identity is unavailable. Reconnect and sign in before saving.');
      if(isEdit&&original!.id<0)throw new Error('This transaction is still waiting to synchronize. Edit it after synchronization completes.');
      const record:LocalRecord<Txn>={ownerId,entity:'transaction',id:String(optimisticId),data:optimistic,updatedAt:Date.now(),syncState:'pending'};
      // Apply to the shared UI synchronously; IndexedDB persistence follows in
      // the background save lifecycle and does not block route propagation.
      recalcTransactionSummaries(optimisticList);
      setTxns(optimisticList);
      setEditTxn(null); finishFormNavigation('/transactions');
      await enqueueLocalMutation({ownerId,entity:'transaction',entityId:String(optimisticId),action:isEdit?'update':'create',payload:isEdit?{...data,id:original!.id}:{...data},previousData:isEdit?original:null,record});
      void writeBootstrapCache({version:1,savedAt:Date.now(),data:{cards,transactions:optimisticList,apps,dashboard,payments,statements,settings:{monthly_budget_minor:budgetMinor,categories,outstanding_display_mode:outstandingDisplayMode,payment_allocation_policy:paymentAllocationPolicy,default_transaction_card_id:defaultTransactionCardId,default_transaction_payment_method:defaultTransactionPaymentMethod,default_transaction_upi_app_id:defaultTransactionUpiAppId}}}).catch(()=>{});
      setSyncState(navigator.onLine?'pending':'offline');
      if(file&&!navigator.onLine)notify('Transaction saved locally, but the selected receipt was not uploaded because you are offline. Reopen the transaction after synchronization and select the image again.','info');
      else if(removeAttachment&&!navigator.onLine)notify('Transaction saved locally. The existing receipt was kept because removal requires an internet connection.','info');
      else notify(navigator.onLine?'Transaction saved locally. Sync will continue in the background.':'Transaction saved on this device. It will sync when internet returns.','info');
      if(navigator.onLine){
        // Do not keep the form/save flow open while the network is slow.
        void (async()=>{
          try{
            const syncedIds=await syncTransactionOutbox(ownerId);
            const persistedId=isEdit?Number(original!.id):Number(syncedIds[String(optimisticId)]||0);
            if(persistedId>0&&file){await uploadAttachment(persistedId,file);setTxns(previous=>previous.map(txn=>txn.id===persistedId?{...txn,has_attachment:1}:txn));setDashboard((previous:any)=>previous?{...previous,latest:(previous.latest||[]).map((txn:Txn)=>txn.id===persistedId?{...txn,has_attachment:1}:txn)}:previous);notify('Receipt image uploaded successfully.');}
            else if(persistedId>0&&removeAttachment&&navigator.onLine){await request('transaction-attachment','DELETE',undefined,{id:String(persistedId)});setTxns(previous=>previous.map(txn=>txn.id===persistedId?{...txn,has_attachment:0}:txn));setDashboard((previous:any)=>previous?{...previous,latest:(previous.latest||[]).map((txn:Txn)=>txn.id===persistedId?{...txn,has_attachment:0}:txn)}:previous);notify('Receipt attachment removed.');}
            else if(file)notify('The transaction has not synchronized yet, so the receipt was not uploaded. Reopen the transaction after synchronization and select the image again.','info');
            const remaining=await listOutboxOperations(ownerId);setSyncState(remaining.some(op=>op.entity==='transaction')?'pending':'synced');
          }catch(syncError){setSyncState('error');const attachmentFailure=file?'The transaction is saved, but its receipt was not uploaded. Reopen it and select the image again. ':removeAttachment?'Transaction changes were saved, but the receipt could not be removed. Try removing it again from the transaction details. ':'Transaction is saved locally; background synchronization will retry. ';notify(`${attachmentFailure}${(syncError as Error).message}`,'info');}
        })();
      }
    }catch(e){
      const message=(e as Error).message;
      recalcTransactionSummaries(previousList);
      setTxns(previousList);
      setSyncState(navigator.onLine?'error':'offline');setError(message);notify(`Could not save transaction locally. ${message}`,'error');
    }finally{mutationLocksRef.current.delete(lockKey);}
  };
  const removeTransactionAttachment=async(txn:Txn)=>{
    if(!navigator.onLine){notify('Connect to the internet to remove this receipt.','error');return false;}
    try{await request('transaction-attachment','DELETE',undefined,{id:String(txn.id)});setTxns(previous=>previous.map(item=>item.id===txn.id?{...item,has_attachment:0}:item));setDashboard((previous:any)=>previous?{...previous,latest:(previous.latest||[]).map((item:Txn)=>item.id===txn.id?{...item,has_attachment:0}:item)}:previous);notify('Receipt attachment removed.');return true;}
    catch(error){notify(`Could not remove receipt: ${(error as Error).message}`,'error');return false;}
  };
  const deleteTransactionOptimistic=async(txn:Txn)=>{
    const ownerId=status?.user_id?String(status.user_id):'';
    const next=txns.filter(t=>t.id!==txn.id);noteMutationStart();setBusy(true);setError('');setSyncState('syncing');
    try{
      if(!ownerId)throw new Error('Account identity is unavailable. Reconnect and sign in before deleting.');
      if(txn.id<0)throw new Error('This transaction is still waiting to synchronize. Wait until synchronization completes before deleting it.');
      const record:LocalRecord<Txn>={ownerId,entity:'transaction',id:String(txn.id),data:txn,updatedAt:Date.now(),syncState:'pending'};
      recalcTransactionSummaries(next);setTxns(next);
      await enqueueLocalMutation({ownerId,entity:'transaction',entityId:String(txn.id),action:'delete',payload:txn,previousData:txn,record});
      void writeBootstrapCache({version:1,savedAt:Date.now(),data:{cards,transactions:next,apps,dashboard,payments,statements,settings:{monthly_budget_minor:budgetMinor,categories,outstanding_display_mode:outstandingDisplayMode,payment_allocation_policy:paymentAllocationPolicy,default_transaction_card_id:defaultTransactionCardId,default_transaction_payment_method:defaultTransactionPaymentMethod,default_transaction_upi_app_id:defaultTransactionUpiAppId}}}).catch(()=>{});
      setSyncState(navigator.onLine?'pending':'offline');
      notify(navigator.onLine?'Transaction deletion saved locally. Sync will continue in the background.':'Transaction deletion saved locally. It will sync when internet returns.','info');
      if(navigator.onLine){void (async()=>{try{await syncTransactionOutbox(ownerId);const remaining=await listOutboxOperations(ownerId);setSyncState(remaining.some(op=>op.entity==='transaction')?'pending':'synced');}catch(syncError){setSyncState('error');notify(`Deletion is saved locally; background synchronization will retry. ${(syncError as Error).message}`,'info');}})();}
    }catch(e){const message=(e as Error).message;recalcTransactionSummaries(txns);setTxns(txns);setSyncState(navigator.onLine?'error':'offline');setError(message);notify(`Could not save deletion locally. ${message}`,'error');}
    finally{setBusy(false)}
  };
  const saveCardOptimistic=async(data:any)=>{
    const original=editCard;
    const tempId=original?.id??-Date.now();
    const lockKey=`card:${original?.id??'new'}`;
    const current=cards.find(card=>card.id===tempId);
    const optimistic:Card={...(current||{} as Card),...(data as Partial<Card>),id:tempId,name:data.name,bank_name:data.bank_name,last4:data.last4,credit_limit_minor:data.credit_limit_minor,billing_day:data.billing_day,billing_rule:data.billing_rule,due_days:data.due_days,active:Number(data.active??1),current_minor:current?.current_minor||0,dues_minor:current?.dues_minor||0,cycle_start:current?.cycle_start,cycle_end:current?.cycle_end};
    setEditCard(null);
    await runOptimisticMutation({
      lockKey,locks:mutationLocksRef.current,
      onStart:()=>{noteMutationStart();setError('');setSyncState('syncing');},
      applyOptimistic:()=>{
        setCards(previous=>original?previous.map(card=>card.id===original.id?optimistic:card):[optimistic,...previous]);
        if(original&&activeCard?.id===original.id)setActiveCard(optimistic);
        setDashboard(previous=>previous?{...previous,cards:original?(previous.cards||[]).map((card:Card)=>card.id===original.id?optimistic:card).filter((card:Card)=>card.active):[optimistic,...(previous.cards||[])].filter((card:Card)=>card.active)}:previous);
        finishFormNavigation('/cards');
      },
      persist:()=>request<{id?:number}>('cards',original?'PUT':'POST',original?{...data,id:original.id}:data),
      reconcile:(savedCard)=>{
        const persistedId=original?.id??Number(savedCard.id||0);
        if(persistedId>0&&persistedId!==tempId){
          const persisted={...optimistic,id:persistedId};
          setCards(previous=>previous.map(card=>card.id===tempId?persisted:card));
          setDashboard(previous=>previous?{...previous,cards:(previous.cards||[]).map((card:Card)=>card.id===tempId?persisted:card)}:previous);
          if(activeCard?.id===tempId)setActiveCard(persisted);
        }
      },
      rollback:()=>{
        setCards(previous=>original?previous.map(card=>card.id===original.id?original:card):previous.filter(card=>card.id!==tempId));
        if(original&&activeCard?.id===original.id)setActiveCard(original);
        setDashboard(previous=>previous?{...previous,cards:original?(previous.cards||[]).map((card:Card)=>card.id===original.id?original:card):(previous.cards||[]).filter((card:Card)=>card.id!==tempId)}:previous);
      },
      onSuccess:()=>{setSyncState('synced');notify(original?'Card updated':'Card added');},
      onError:error=>{const message=(error as Error).message||'Could not save card.';setSyncState(navigator.onLine?'error':'offline');setError(message);notify(`Could not save card. The optimistic change was reverted. ${message}`,'error');},
    });
  };
  const applyPaymentProjection=(nextPayments:Payment[], nextStatements:Statement[]=ledgerStateRef.current.statements)=>{
    const projection=projectPaymentAllocations(nextStatements,nextPayments,ledgerStateRef.current.settings.paymentAllocationPolicy);
    commitLedgerPatch({
      payments:projection.payments.filter(p=>!p.deleted_at),
      deletedPayments:projection.payments.filter(p=>!!p.deleted_at),
      statements:projection.statements,
    });
  };
  const savePaymentOptimistic=async(data:any)=>{
    const original=editPayment;
    const lockKey='payment-ledger';
    const tempId=original?.id??-Date.now();
    const card=cards.find(item=>item.id===Number(data.card_id));
    const optimistic:Payment={id:tempId,card_id:Number(data.card_id),card_name:card?.name||'Card',amount_minor:Number(data.amount_minor||0),paid_at:String(data.paid_at||'').replace('T',' '),reference:String(data.reference||''),notes:String(data.notes||''),allocated_minor:original?.allocated_minor||0,unallocated_minor:original?.unallocated_minor||0,pending:true};
    setEditPayment(null);
    await runOptimisticMutation({
      lockKey,locks:mutationLocksRef.current,
      onStart:()=>{noteMutationStart();setSyncState('syncing');setError('');},
      applyOptimistic:()=>{const current=ledgerStateRef.current;const next=original?current.payments.map(payment=>payment.id===original.id?optimistic:payment):[optimistic,...current.payments];applyPaymentProjection(next);finishFormNavigation('/payments');},
      persist:()=>request<{id?:number}>('payments',original?'PUT':'POST',original?{...data,id:original.id}:data),
      reconcile:saved=>{const persistedId=original?.id??Number(saved.id||0);if(persistedId>0){const current=ledgerStateRef.current;const next=current.payments.map(payment=>payment.id===tempId?{...payment,id:persistedId,pending:false}:payment);applyPaymentProjection(next);}},
      rollback:()=>{const current=ledgerStateRef.current;const next=original?current.payments.map(payment=>payment.id===original.id?original:payment):current.payments.filter(payment=>payment.id!==tempId);applyPaymentProjection(next);},
      onSuccess:()=>{setSyncState('synced');notify(original?'Payment updated':'Payment recorded; allocations are synchronized');},
      onError:error=>{const message=(error as Error).message;setSyncState(navigator.onLine?'error':'offline');setError(message);notify(`Payment could not be saved. The optimistic change was reverted. ${message}`,'error');},
    });
  };
  const deletePaymentOptimistic=async(payment:Payment)=>{
    const lockKey='payment-ledger';
    const deleted={...payment,deleted_at:new Date().toISOString(),deleted_reason:'Deleted by user'};
    await runOptimisticMutation({
      lockKey,locks:mutationLocksRef.current,
      onStart:()=>{noteMutationStart();setSyncState('syncing');setError('');},
      applyOptimistic:()=>{const current=ledgerStateRef.current;applyPaymentProjection(current.payments.filter(item=>item.id!==payment.id),current.statements);commitLedgerPatch({deletedPayments:[deleted,...current.deletedPayments.filter(item=>item.id!==payment.id)]});},
      persist:()=>request('payments','DELETE',undefined,{id:String(payment.id)}),
      rollback:()=>{const current=ledgerStateRef.current;applyPaymentProjection([...current.payments,payment].sort((a,b)=>b.paid_at.localeCompare(a.paid_at)||b.id-a.id));commitLedgerPatch({deletedPayments:current.deletedPayments.filter(item=>item.id!==payment.id)});},
      onSuccess:()=>{setSyncState('synced');notify('Payment moved to Deleted Payments; bill allocations recalculated');},
      onError:error=>{const message=(error as Error).message;setSyncState(navigator.onLine?'error':'offline');setError(message);notify(`Could not delete payment. It was restored. ${message}`,'error');},
    });
  };
  const restorePaymentOptimistic=async(payment:Payment)=>{
    const lockKey='payment-ledger';
    const restored={...payment,deleted_at:null,deleted_reason:''};
    await runOptimisticMutation({
      lockKey,locks:mutationLocksRef.current,
      onStart:()=>{noteMutationStart();setSyncState('syncing');setError('');},
      applyOptimistic:()=>{const current=ledgerStateRef.current;commitLedgerPatch({deletedPayments:current.deletedPayments.filter(item=>item.id!==payment.id)});applyPaymentProjection([restored,...current.payments]);},
      persist:()=>request('payment-restore','POST',{id:payment.id}),
      rollback:()=>{const current=ledgerStateRef.current;applyPaymentProjection(current.payments.filter(item=>item.id!==payment.id));commitLedgerPatch({deletedPayments:[payment,...current.deletedPayments.filter(item=>item.id!==payment.id)]});},
      onSuccess:()=>{setSyncState('synced');notify('Payment restored and bill allocations recalculated');},
      onError:error=>{const message=(error as Error).message;setSyncState(navigator.onLine?'error':'offline');setError(message);notify(`Could not restore payment. ${message}`,'error');},
    });
  };

  const doInstall=async()=>{if(!installPrompt){notify('Open your browser menu and choose Install app or Add to Home screen.','info');return;}await installPrompt.prompt();await installPrompt.userChoice;setInstallPrompt(null)};

  const deleteCardFromRoute = (card:Card) => {
    if (!confirm(`Remove ${card.name}? Cards with transaction, statement or payment history will be archived instead of permanently deleted.`)) return;
    const wasActive=activeCard?.id===card.id;
    void runOptimisticMutation({
      lockKey:`card:${card.id}`,locks:mutationLocksRef.current,
      onStart:()=>{noteMutationStart();setSyncState('syncing');setError('');},
      applyOptimistic:()=>{
        setCards(current=>current.filter(item=>item.id!==card.id));
        setDashboard(current=>current?{...current,cards:(current.cards||[]).filter((item:Card)=>item.id!==card.id)}:current);
        if(wasActive)setActiveCard(null);
      },
      persist:()=>request('cards','DELETE',undefined,{id:String(card.id)}),
      rollback:()=>{
        setCards(current=>current.some(item=>item.id===card.id)?current:[card,...current]);
        setDashboard(current=>current?{...current,cards:(current.cards||[]).some((item:Card)=>item.id===card.id)?current.cards:[card,...(current.cards||[])]}:current);
        if(wasActive)setActiveCard(card);
      },
      onSuccess:()=>{setSyncState('synced');notify('Card removed or archived');},
      onError:error=>{const message=(error as Error).message||'Could not remove card.';setSyncState(navigator.onLine?'error':'offline');setError(message);notify(`Card removal failed. The previous data was restored. ${message}`,'error');},
    });
  };

  const saveUpiApp = async (name:string, id?:number) => {
    const original=id?ledgerStateRef.current.apps.find(item=>item.id===id):undefined;
    const optimisticId=id??-Date.now();
    const optimistic:AppItem={id:optimisticId,name,active:original?.active??1};
    return runOptimisticMutation({
      lockKey:`upi-app:${id??'new'}`,locks:mutationLocksRef.current,
      onStart:()=>{noteMutationStart();setSyncState('syncing');setError('');},
      applyOptimistic:()=>setApps(current=>id?current.map(item=>item.id===id?optimistic:item):[optimistic,...current]),
      persist:()=>id?request('upi-apps','PUT',{id,name,active:original?.active??1}):request<{id:number}>('upi-apps','POST',{name}),
      reconcile:result=>{if(!id&&Number(result?.id)>0)setApps(current=>current.map(item=>item.id===optimisticId?{...item,id:Number(result.id)}:item));},
      rollback:()=>setApps(current=>id?current.map(item=>item.id===id?original!:item):current.filter(item=>item.id!==optimisticId)),
      onSuccess:()=>{setSyncState('synced');notify(id?'UPI application updated':'UPI application added');},
      onError:error=>{setSyncState(navigator.onLine?'error':'offline');notify(`UPI application could not be saved: ${(error as Error).message}`,'error');},
    });
  };
  const deactivateUpiApp = (id:number) => {
    const original=ledgerStateRef.current.apps.find(item=>item.id===id);if(!original)return;
    void runOptimisticMutation({
      lockKey:`upi-app:${id}`,locks:mutationLocksRef.current,
      onStart:()=>{noteMutationStart();setSyncState('syncing');setError('');},
      applyOptimistic:()=>setApps(current=>current.map(item=>item.id===id?{...item,active:0}:item)),
      persist:()=>request('upi-apps','DELETE',undefined,{id:String(id)}),
      rollback:()=>setApps(current=>current.map(item=>item.id===id?original:item)),
      onSuccess:()=>{setSyncState('synced');notify('UPI application deactivated');},
      onError:error=>{setSyncState(navigator.onLine?'error':'offline');notify(`UPI application could not be deactivated: ${(error as Error).message}`,'error');},
    });
  };

  const saveBudgetSetting = async (amount:number) => mutateSetting('budget',amount,()=>request('settings','POST',{monthly_budget_minor:amount}));
  const saveCategoriesSetting = async (next:string[]) => mutateSetting('categories',next,()=>request('settings','POST',{categories:next}));
  const saveOutstandingDisplaySetting = async (value:'monthly'|'historical'|'both') => mutateSetting('outstanding-display',value,()=>request('settings','POST',{outstanding_display_mode:value}));
  const savePaymentAllocationSetting = async (value:'all_fifo'|'generated_by_payment_date') => {
    const previous=ledgerStateRef.current.settings.paymentAllocationPolicy;
    return runOptimisticMutation({
      lockKey:'setting:payment-allocation',locks:mutationLocksRef.current,
      onStart:()=>{noteMutationStart();setSyncState('syncing');setError('');},
      applyOptimistic:()=>{const current=ledgerStateRef.current;const projection=projectPaymentAllocations(current.statements,current.payments,value);commitLedgerPatch({settings:{...current.settings,paymentAllocationPolicy:value},payments:projection.payments.filter(item=>!item.deleted_at),deletedPayments:projection.payments.filter(item=>!!item.deleted_at),statements:projection.statements});},
      persist:()=>request('settings','POST',{payment_allocation_policy:value,confirm_reallocation:true}),
      rollback:()=>{const current=ledgerStateRef.current;const projection=projectPaymentAllocations(current.statements,current.payments,previous);commitLedgerPatch({settings:{...current.settings,paymentAllocationPolicy:previous},payments:projection.payments.filter(item=>!item.deleted_at),deletedPayments:projection.payments.filter(item=>!!item.deleted_at),statements:projection.statements});},
      onSuccess:()=>{setSyncState('synced');notify('Payment allocations rebuilt using the selected policy');},
      onError:error=>{setSyncState(navigator.onLine?'error':'offline');notify(`Payment allocation setting was reverted: ${(error as Error).message}`,'error');},
    });
  };
  const saveDefaultTransactionCard = (value:number|null) => mutateSetting('default-transaction-card',value,()=>request('settings','POST',{default_transaction_card_id:value}));
  const saveDefaultTransactionPaymentMethod = (value:'upi'|'online'|'swipe'|null) => mutateSetting('default-transaction-method',value,()=>request('settings','POST',{default_transaction_payment_method:value}));
  const saveDefaultTransactionUpiApp = (value:number|null) => mutateSetting('default-transaction-app',value,()=>request('settings','POST',{default_transaction_upi_app_id:value}));

  async function mutateSetting<T>(key:string,value:T,persist:()=>Promise<unknown>):Promise<boolean>{
    const current=ledgerStateRef.current.settings;
    const previous=key==='budget'?current.budgetMinor:key==='categories'?current.categories:key==='outstanding-display'?current.outstandingDisplayMode:key==='default-transaction-card'?current.defaultTransactionCardId:key==='default-transaction-method'?current.defaultTransactionPaymentMethod:key==='default-transaction-app'?current.defaultTransactionUpiAppId:undefined;
    const apply=(next:T)=>{const latest=ledgerStateRef.current.settings;const settings=key==='budget'?{...latest,budgetMinor:next as number}:key==='categories'?{...latest,categories:next as string[]}:key==='outstanding-display'?{...latest,outstandingDisplayMode:next as 'monthly'|'historical'|'both'}:key==='default-transaction-card'?{...latest,defaultTransactionCardId:next as number|null}:key==='default-transaction-method'?{...latest,defaultTransactionPaymentMethod:next as 'upi'|'online'|'swipe'|null}:{...latest,defaultTransactionUpiAppId:next as number|null};commitLedgerPatch({settings});};
    return runOptimisticMutation({lockKey:`setting:${key}`,locks:mutationLocksRef.current,onStart:()=>{noteMutationStart();setSyncState('syncing');setError('');},applyOptimistic:()=>apply(value),persist,reconcile:()=>{},rollback:()=>apply(previous as T),onSuccess:()=>{setSyncState('synced');},onError:error=>{setSyncState(navigator.onLine?'error':'offline');notify(`Setting could not be saved: ${(error as Error).message}`,'error');}});
  }

  const applyStatementAction = async(statement:Statement,operation:'confirm'|'lock'|'unlock',bankAmount?:number)=>{
    const original=ledgerStateRef.current.statements.find(item=>item.id===statement.id)||statement;
    const optimistic:Statement={...original,...(operation==='confirm'?{bank_amount_minor:bankAmount,confirmed_at:new Date().toISOString()}:{}),...(operation==='lock'?{is_locked:1}:{}),...(operation==='unlock'?{is_locked:0}:{})};
    await runOptimisticMutation({
      lockKey:`statement:${statement.id}`,locks:mutationLocksRef.current,
      onStart:()=>{noteMutationStart();setSyncState('syncing');setError('');},
      applyOptimistic:()=>{const current=ledgerStateRef.current;const next=current.statements.map(item=>item.id===statement.id?optimistic:item);const projection=projectPaymentAllocations(next,current.payments,current.settings.paymentAllocationPolicy);commitLedgerPatch({statements:projection.statements,payments:projection.payments.filter(item=>!item.deleted_at),deletedPayments:projection.payments.filter(item=>!!item.deleted_at)});},
      persist:()=>request('statement-action','POST',{id:statement.id,operation,...(operation==='confirm'?{bank_amount_minor:bankAmount}:{})}),
      rollback:()=>{const current=ledgerStateRef.current;const next=current.statements.map(item=>item.id===statement.id?original:item);const projection=projectPaymentAllocations(next,current.payments,current.settings.paymentAllocationPolicy);commitLedgerPatch({statements:projection.statements,payments:projection.payments.filter(item=>!item.deleted_at),deletedPayments:projection.payments.filter(item=>!!item.deleted_at)});},
      onSuccess:()=>{setSyncState('synced');notify(operation==='confirm'?'Statement confirmed against bank statement':operation==='lock'?'Statement locked':'Statement unlocked');},
      onError:error=>{setSyncState(navigator.onLine?'error':'offline');notify(`Statement change was reverted: ${(error as Error).message}`,'error');},
    });
  };

  const editTransactionFromMenu = (txn: Txn) => {
    setEditTxn(txn);
    const returnTo = `${location.pathname}${location.search}${location.hash}`;
    navigate(`/transactions/${txn.id}/edit`, modalDisplayMode === 'modal'
      ? { state: { backgroundLocation: location, returnTo } }
      : { state: { returnTo } });
  };
  const deleteTransactionFromMenu = async (txn: Txn) => {
    if (txn.id <= 0) { notify('This transaction cannot be deleted until it finishes synchronizing.', 'info'); return; }
    if (!confirm(`Delete “${txn.particular}” (${money(txn.amount_minor)})? This cannot be undone.`)) return;
    const ownerId = status?.user_id ? String(status.user_id) : '';
    if (!ownerId) { notify('Account identity is unavailable. Reconnect and sign in before deleting.', 'error'); return; }
    const previous = txns;
    const next = previous.filter(item => item.id !== txn.id);
    noteMutationStart();
    try {
      recalcTransactionSummaries(next);
      setTxns(next);
      setDashboard((current: any) => current ? { ...current, latest: (current.latest || []).filter((item: Txn) => item.id !== txn.id) } : current);
      await enqueueLocalMutation({ ownerId, entity: 'transaction', entityId: String(txn.id), action: 'delete', payload: txn, previousData: txn });
      void writeBootstrapCache({ version: 1, savedAt: Date.now(), data: { cards, transactions: next, apps, dashboard, payments, statements, settings: { monthly_budget_minor: budgetMinor, categories, outstanding_display_mode: outstandingDisplayMode, payment_allocation_policy: paymentAllocationPolicy, default_transaction_card_id: defaultTransactionCardId, default_transaction_payment_method: defaultTransactionPaymentMethod, default_transaction_upi_app_id: defaultTransactionUpiAppId } } }).catch(() => {});
      setSyncState(navigator.onLine ? 'pending' : 'offline');
      notify(navigator.onLine ? 'Transaction deleted locally. Synchronization will continue in the background.' : 'Transaction deleted on this device. It will sync when internet returns.', 'info');
      if (navigator.onLine) void syncTransactionOutbox(ownerId).catch(error => notify(`Delete is queued; synchronization will retry. ${(error as Error).message}`, 'info'));
    } catch (error) {
      setTxns(current=>current.some(item=>item.id===txn.id)?current:[txn,...current].sort((a,b)=>b.txn_at.localeCompare(a.txn_at)||b.id-a.id));
      recalcTransactionSummaries(previous);
      notify(`Could not delete transaction: ${(error as Error).message}`, 'error');
    }
  };
  const copyTransactionFromMenu = async (txn: Txn) => {
    const text = [txn.particular, money(txn.amount_minor), txn.card_name, txn.txn_at, txn.payment_method.toUpperCase(), txn.category || '', txn.notes || ''].filter(Boolean).join(' · ');
    try { await navigator.clipboard.writeText(text); notify('Transaction details copied.'); }
    catch { notify('Clipboard access is unavailable in this browser.', 'error'); }
  };
  const txnMenuProps = { detailsMode: modalDisplayMode, onEditTxn: editTransactionFromMenu, onDeleteTxn: deleteTransactionFromMenu, onCopyTxn: copyTransactionFromMenu, onViewTxn: (txn: Txn) => { const openAsModal = modalDisplayMode === 'modal'; navigate(`/transactions/${txn.id}`, openAsModal ? { state: { backgroundLocation: location } } : undefined); } };
  const makePaymentFromDues = (card: Card) => {
    setActiveCard(card);
    setEditPayment(null);

    // Treat the current screen as the parent in the card workflow stack.
    // From a Dues Details route this keeps that modal mounted underneath the
    // payment modal; from the Dues context menu it keeps Dashboard underneath.
    // PaymentForm closes/saves with navigate(-1), restoring the actual parent
    // entry (including its card and statementId) without hard-coded return URLs.
    navigate('/payments/new', {
      state: {
        backgroundLocation: location,
        source: 'dashboard-dues',
        cardId: card.id,
      },
    });
  };
  const viewCardFromDues = (card: Card, statementId?: number) => {
    setActiveCard(card);
    if (statementId) {
      setCycle(String(statementId));
      navigate(`/cards/${card.id}/statements/${statementId}`);
      return;
    }
    setCycle('current');
    navigate(`/cards/${card.id}`);
  };
  const selectCardCycle = (statementId?: number) => {
    if (!activeCard) return;
    setCycle(statementId ? String(statementId) : 'current');
    navigate(statementId
      ? `/cards/${activeCard.id}/statements/${statementId}`
      : `/cards/${activeCard.id}`);
  };
  const editCardFromDues = (card: Card) => {
    setEditCard(card);
    const returnTo = `${location.pathname}${location.search}${location.hash}`;
    navigate(`/cards/${card.id}/edit`, modalDisplayMode === 'modal'
      ? { state: { backgroundLocation: location, returnTo } }
      : { state: { returnTo } });
  };
  // When a payment modal is opened from Dues Details, Dashboard is rendered
  // at the Dues route as the payment modal's background. Resolve dues params
  // from that background location so the parent Dues modal remains mounted.
  // For direct context-menu launches, the background is simply /dashboard.
  const dashboardContextLocation = modalPath === '/payments/new'
    && backgroundLocation?.pathname.match(/^\/dashboard\/dues\/\d+\/?$/)
    ? backgroundLocation
    : location;
  const duesRouteMatch = dashboardContextLocation.pathname.match(/^\/dashboard\/dues\/(\d+)\/?$/);
  const duesRouteStatementMatch = new URLSearchParams(dashboardContextLocation.search).get('statementId');
  const dashboardViewProps = { upcomingBills, onMakePaymentForCard: makePaymentFromDues, onViewCardDetails: viewCardFromDues, onEditCardFromDues: editCardFromDues, duesDetailsOpen: Boolean(duesRouteMatch), duesRouteCardId: duesRouteMatch ? Number(duesRouteMatch[1]) : null, duesRouteStatementId: duesRouteStatementMatch && /^\d+$/.test(duesRouteStatementMatch) ? Number(duesRouteStatementMatch) : null, onCloseDuesDetails: () => { if (backgroundLocation) navigate(-1); else navigate('/dashboard', { replace: true }); }, Activity, CalendarDays, ChevronDown, ChevronRight, CreditCard, Empty, Link, ModalLink, Plus, TxnRow, ...txnMenuProps, statements, activeCards, budgetMinor, budgetMonth, budgetPct, previousCalendarMonthSpend, budgetCalendarMonthSpend, cards, cardsExpanded, currentSpend, dashboard, dashboardMoney, day, excessPct, fillBudgetPct, followingBudgetSpend, goTab, money, monthLabel, nextBudgetMonth, nextBudgetPct, nextBudgetSpend, nextExcessPct, nextFillBudgetPct, nextMonthUnpaid, monthlyOutstanding, priorOutstanding, historicalOutstanding, outstandingDisplayMode:dashboardOutstandingDisplayMode, overviewIndex, overviewTrackRef, previousBudgetMonth, previousDues, setActiveCard, setCardsExpanded, setCycle, setEditTxn, setOverviewIndex, setSummaryExpanded, summaryExpanded };
  const transactionsViewProps = { Empty, ModalLink, Plus, Search, SlidersHorizontal, TxnRow, ...txnMenuProps, X, cards, day, filterCount, filters, grouped, money, monthLabel, setActiveCard, setEditTxn, setFilters, setFiltersOpen, shownTxns, txns, request, notify, statements };
  const cardViewProps = { Button, Check, ChevronDown, CreditCard, Empty, Modal, ModalLink, Pencil, Plus, Search, ShieldCheck, TxnRow, ...txnMenuProps, Wallet, X, activeCard, cardTxnQuery, currentEnd, currentStart, cycle, cycleSheetOpen, cycleTxns, day, groupedCycleTxns, minorToRupees, money, monthLabel, notify, perform, request, onStatementAction:applyStatementAction, rupeesToMinor, selectedStatement, setActiveCard, setCardTxnQuery, setCycleSheetOpen, setEditTxn, shownCycleTxns };
  const paymentsViewProps = { Empty, Metric, ModalLink, Plus, RefreshCw, Trash2, RotateCcw, day, deletePaymentOptimistic, restorePaymentOptimistic, deletedPayments, money, payments, statements };
  const settingsViewProps = { defaultTransactionCardId, defaultTransactionPaymentMethod, defaultTransactionUpiAppId, saveDefaultTransactionCard, saveDefaultTransactionPaymentMethod, saveDefaultTransactionUpiApp, outstandingDisplayMode, setOutstandingDisplayMode, paymentAllocationPolicy, setPaymentAllocationPolicy, Modal, theme, setTheme, resolvedTheme, status, receiptStorageStatus, refreshReceiptStorageStatus, logOut, modalDisplayMode, setModalDisplayMode, Activity, Button, Check, Download, Field, ModalLink, Pencil, Plus, Trash2, Wallet, X, activeCards, apps, budgetEditing, budgetInput, budgetMinor, budgetPct, busy, categories, currentSpend, dashboardMoney, density, doInstall, editingAppId, editingAppName, editingCategory, editingCategoryName, goTab, inputClass, minorToRupees, navigate, newCategory, notify, perform, request, saveBudgetSetting, saveCategoriesSetting, saveOutstandingDisplaySetting, savePaymentAllocationSetting, saveUpiApp, deactivateUpiApp, deleteCardFromRoute, rupeesToMinor, setBudgetEditing, setBudgetInput, setCategories, setDensity, setEditingAppId, setEditingAppName, setEditingCategory, setEditingCategoryName, setNewCategory };

  const editRouteMatch = location.pathname.match(/^\/transactions\/(\d+)\/edit$/);
  const routeEditTxn = editTxn || (editRouteMatch ? txns.find(item => item.id === Number(editRouteMatch[1])) ?? null : null);

  const routePages: AppRouteContext['pages'] = {
    dashboard: <DashboardView {...dashboardViewProps} />,
    transactions: <TransactionsView {...transactionsViewProps} />,
    card: <CardView {...cardViewProps} />,
    payments: <PaymentsView {...paymentsViewProps} />,
    settings: <SettingsOverviewPage {...settingsViewProps} />,
    settingsFinancial: <FinancialSettingsPage {...settingsViewProps} />,
    settingsExperience: <DisplaySettingsPage {...settingsViewProps} />,
    settingsStorage: <StorageSettingsPage {...settingsViewProps} />,
    settingsAccount: <AccountSettingsPage {...settingsViewProps} />,
    settingsAbout: <AboutSettingsPage {...settingsViewProps} />,
    cardCreate: <CardForm key="new-card" page initial={null} busy={busy} onClose={()=>finishFormNavigation('/settings')} onSave={data=>void saveCardOptimistic(data)}/>,
    cardEdit: <CardForm key={editCard?.id ?? 'edit-card-loading'} page initial={editCard} busy={busy} onClose={()=>finishFormNavigation(editCard?`/cards/${editCard.id}`:'/settings')} onSave={data=>void saveCardOptimistic(data)}/>,
    transactionCreate: <TxnForm key="new-transaction" page initial={null} cards={activeCards.filter(c=>c.id>0)} apps={apps} categories={categories} defaultCard={activeCard} preferredCardId={defaultTransactionCardId} lastUsedCardId={lastUsedTransactionCardId} preferredPaymentMethod={defaultTransactionPaymentMethod} lastUsedPaymentMethod={lastUsedTransactionPaymentMethod} preferredUpiAppId={defaultTransactionUpiAppId} lastUsedUpiAppId={lastUsedTransactionUpiAppId} onRememberLastUsed={rememberLastUsed} busy={busy} receiptStorageStatus={receiptStorageStatus} onClose={()=>finishFormNavigation(activeCard?`/cards/${activeCard.id}`:'/transactions')} onSave={saveTransaction}/>,
    transactionEdit: <TxnForm key={routeEditTxn?.id ?? 'edit-transaction-loading'} page initial={routeEditTxn} cards={activeCards.filter(c=>c.id>0)} apps={apps} categories={categories} defaultCard={activeCard} preferredCardId={defaultTransactionCardId} lastUsedCardId={lastUsedTransactionCardId} preferredPaymentMethod={defaultTransactionPaymentMethod} lastUsedPaymentMethod={lastUsedTransactionPaymentMethod} preferredUpiAppId={defaultTransactionUpiAppId} lastUsedUpiAppId={lastUsedTransactionUpiAppId} onRememberLastUsed={rememberLastUsed} busy={busy} receiptStorageStatus={receiptStorageStatus} onClose={()=>{const returnTo=(location.state as any)?.returnTo; if(backgroundLocation) closeRouteModal('/transactions'); else navigate(typeof returnTo==='string'&&returnTo.startsWith('/')?returnTo:'/transactions')}} onSave={saveTransaction}/>,
    paymentCreate: <PaymentForm key="new-payment" page initial={null} cards={activeCards.filter(c=>c.id>0)} defaultCard={activeCard} preferredCardId={null} lastUsedCardId={null} statements={statements} busy={busy} onClose={()=>finishFormNavigation(activeCard?`/cards/${activeCard.id}`:'/payments')} onSave={data=>void savePaymentOptimistic(data)}/>,
    paymentEdit: <PaymentForm key={editPayment?.id ?? 'edit-payment-loading'} page initial={editPayment} cards={activeCards.filter(c=>c.id>0)} defaultCard={activeCard} preferredCardId={null} lastUsedCardId={null} statements={statements} busy={busy} onClose={()=>finishFormNavigation(editPayment?`/payments/${editPayment.id}`:'/payments')} onSave={data=>void savePaymentOptimistic(data)}/>,
  };

  if(loading) return <div className="min-h-dvh bg-neutral-950 p-5 text-neutral-100"><div className="mx-auto flex min-h-[70dvh] max-w-md flex-col justify-center gap-4"><div className="h-12 w-12 animate-pulse rounded-2xl bg-violet-600/70"/><div className="h-5 w-40 animate-pulse rounded bg-neutral-800"/><div className="h-4 w-56 animate-pulse rounded bg-neutral-900"/><div className="mt-4 h-28 animate-pulse rounded-3xl bg-neutral-900"/></div></div>;
  if(!status?.authenticated) return <div className="flex min-h-dvh items-center justify-center bg-neutral-950 px-4 py-8 text-neutral-100"><div className="w-full max-w-sm rounded-4xlrder border-neutral-800 bg-neutral-900 p-6 shadow-2xl"><div className="mb-5 flex h-12 w-12 items-center justify-center rounded-2xl bg-violet-600 text-white"><CreditCard/></div><h1 className="text-2xl font-bold tracking-tight">Cred-Book</h1><p className="mt-1 text-sm text-neutral-400">Private credit card expense manager</p>{error&&<p className="mt-4 rounded-2xl border border-red-900 bg-red-950/70 p-3 text-sm text-red-200">{error}</p>}<AuthForm setup={!!status?.setup_required} busy={busy} onSubmit={async(username,password,remember)=>{setBusy(true);setError('');try{await request(status?.setup_required?'setup':'login','POST',{username,password,remember});const s=await refreshStatus();if(s.authenticated){if(s.user_id)await syncTransactionOutbox(String(s.user_id));await loadData(s.user_id?String(s.user_id):undefined);notify(status?.setup_required?'Account created':'Welcome back')}}catch(e){const m=(e as Error).message;setError(m);notify(m,'error')}finally{setBusy(false)}}}/><p className="mt-5 text-xs leading-5 text-neutral-500"><ShieldCheck className="mr-1 inline" size={13}/> Your records remain in your own SQLite database.</p></div>{toast&&<Toast toast={toast} onClose={()=>setToast(null)}/>}</div>;

  return <div data-theme={resolvedTheme} className={`min-h-dvh bg-neutral-950 text-neutral-100 ${density==='compact'?'density-compact':'density-comfortable'}`}>
    {!isHelpRoute && <AppHeader
      title={activeTitle}
      subtitle={tab==='card'&&activeCard ? `${activeCard.bank_name}${activeCard.last4?` · •••• ${activeCard.last4}`:''}` : (syncState==='syncing'?'Refreshing…':syncState==='pending'?'Saved · pending sync':syncState==='offline'?'Offline · saved data':syncState==='error'?'Sync needs attention':'Personal finance · synced')}
      theme={theme}
      resolvedTheme={resolvedTheme}
      onToggleTheme={()=>setTheme(resolvedTheme==='dark'?'light':'dark')}
      onBack={isCardDetailsRoute?()=>goTab(cardOrigin):undefined}
      trailing={<><span role="status" aria-live="polite" className="app-header-status hidden max-w-18 truncate text-[10px] sm:inline">{syncState==='syncing'?'Refreshing':syncState==='pending'?'Pending':syncState==='offline'?'Offline':syncState==='error'?'Sync issue':'Saved'}</span><button type="button" title="Sync data" aria-label="Sync data" onClick={()=>void perform(async()=>{await queryClient.invalidateQueries({queryKey:queryKeys.all});await loadData()},'Updated')} className="app-header-icon-button"><RefreshCw size={18} className={syncState==='syncing'?'animate-spin':''}/></button></>}
    />}

    <main className="safe-bottom mx-auto max-w-3xl px-4 pb-32 pt-4">
      {error&&<div className="mb-4 flex items-start justify-between gap-3 rounded-2xl border border-red-900 bg-red-950/70 p-3 text-sm text-red-200"><span>{error}</span><button onClick={()=>setError('')} aria-label="Dismiss error"><X size={16}/></button></div>}

      <AppRouteContextProvider value={{pages: routePages, txns, paymentsData: payments, deletedPaymentsData: deletedPayments, restorePayment: (payment:Payment)=>void restorePaymentOptimistic(payment), cardsData: cards.map(card => ({ ...card, latest_statement_id: statements.filter(statement => statement.card_id === card.id).sort((a, b) => b.cycle_end.localeCompare(a.cycle_end) || b.id - a.id)[0]?.id ?? null })), dataReady, deletePayment: (payment:Payment)=>void deletePaymentOptimistic(payment), deleteTransaction: (txn:Txn)=>void deleteTransactionOptimistic(txn), removeTransactionAttachment, deleteCard: (card:Card)=>deleteCardFromRoute(card), appsData: apps, saveUpiApp, deactivateUpiApp} satisfies AppRouteContext}>
        <RouteErrorBoundary key={`route-${location.pathname}`}>{routeElement}</RouteErrorBoundary>
        {isModalRoute && modalRouteElement && <div className="route-modal-backdrop fixed inset-0 z-[110] flex items-end justify-center overflow-hidden bg-black/65 backdrop-blur-sm sm:items-center sm:p-5" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) { if (isSyntheticTransactionBackground) navigate('/transactions', { replace: true }); else navigate(-1); } }}>
          <div className="route-modal-surface w-full max-w-2xl max-h-[calc(100dvh-env(safe-area-inset-top))] overflow-hidden rounded-t-[1.75rem] border border-neutral-800 bg-neutral-950 shadow-none sm:max-h-[90dvh] sm:rounded-3xl" role="dialog" aria-modal="true" onMouseDown={event => event.stopPropagation()}>
            <RouteErrorBoundary key={`modal-${location.pathname}`}>{modalRouteElement}</RouteErrorBoundary>
          </div>
        </div>}
      </AppRouteContextProvider>

      

      

      {cycleSheetOpen&&activeCard&&<Modal title="Select billing cycle" onClose={()=>setCycleSheetOpen(false)}><p className="mb-3 text-sm text-neutral-400">Choose a cycle to view its transactions and statement details.</p><div className="max-h-[58dvh] space-y-2 overflow-y-auto overscroll-contain pr-1"><button type="button" onClick={()=>{selectCardCycle();setCycleSheetOpen(false)}} className={`flex w-full items-center gap-3 rounded-2xl border p-3 text-left ${cycle==='current'?'border-violet-500 bg-violet-500/10':'border-neutral-800 bg-neutral-900'}`}><span className={`flex h-5 w-5 items-center justify-center rounded-full border ${cycle==='current'?'border-violet-400 text-violet-300':'border-neutral-600 text-transparent'}`}>{cycle==='current'&&<Check size={13}/>}</span><span className="min-w-0 flex-1"><span className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-semibold leading-5"><span>{activeCard.name}</span><span className="billing-cycle-active text-xs font-semibold text-violet-300">Current cycle</span></span><span className="mt-1 block text-xs leading-5 text-neutral-400">{day(currentStart)} – {day(currentEnd)}</span></span><span className="billing-cycle-active shrink-0 text-xs font-semibold text-violet-300">Active</span></button>{cardStatements.map(st=>{const value=String(st.id);return <button key={st.id} type="button" onClick={()=>{selectCardCycle(Number(value));setCycleSheetOpen(false)}} className={`flex w-full items-center gap-3 rounded-2xl border p-3 text-left ${cycle===value?'border-violet-500 bg-violet-500/10':'border-neutral-800 bg-neutral-900'}`}><span className={`flex h-5 w-5 items-center justify-center rounded-full border ${cycle===value?'border-violet-400 text-violet-300':'border-neutral-600 text-transparent'}`}>{cycle===value&&<Check size={13}/>}</span><span className="min-w-0 flex-1"><span className="block font-semibold leading-5">{activeCard.name}</span><span className="mt-1 block text-xs leading-5 text-neutral-400">{day(st.cycle_start)} – {day(st.cycle_end)}</span></span><span className="shrink-0 text-right text-sm font-semibold">{money(st.amount_minor)}</span></button>})}</div><Button className="mt-4 w-full" variant="secondary" onClick={()=>setCycleSheetOpen(false)}>Close</Button></Modal>}

      

      
    </main>

    <nav aria-label="Primary navigation" className="bottom-nav fixed inset-x-0 bottom-0 z-40 border-t border-neutral-800 bg-neutral-950/95 pb-[env(safe-area-inset-bottom)] backdrop-blur"><div className="bottom-nav-inner grid w-full grid-cols-5 items-center px-1 pt-1.5"><button type="button" aria-current={navigationTab==='dashboard'?'page':undefined} onClick={()=>goTab('dashboard')} className={`bottom-nav-item flex min-w-0 w-full flex-col items-center justify-center gap-0.5 rounded-2xl px-0 py-1 font-semibold ${navigationTab==='dashboard'?'text-violet-300':'text-neutral-500'}`}><span className={`bottom-nav-icon flex h-7 w-12 max-w-full items-center justify-center rounded-2xl ${navigationTab==='dashboard'?'bg-violet-500/15':''}`}><Home size={20}/></span><span className="bottom-nav-label">Dashboard</span></button><button type="button" aria-current={navigationTab==='card'?'page':undefined} onClick={()=>goTab('card')} className={`bottom-nav-item flex min-w-0 w-full flex-col items-center justify-center gap-0.5 rounded-2xl px-0 py-1 font-semibold ${navigationTab==='card'?'text-violet-300':'text-neutral-500'}`}><span className={`bottom-nav-icon flex h-7 w-12 max-w-full items-center justify-center rounded-2xl ${navigationTab==='card'?'bg-violet-500/15':''}`}><CreditCard size={20}/></span><span className="bottom-nav-label">Cards</span></button><div className="bottom-nav-add-slot relative flex min-h-14 w-full items-center justify-center"><ModalLink to="/transactions/new" onClick={()=>{setActiveCard(tab==='card'?activeCard:null);setEditTxn(null)}} aria-label="Add transaction" title="Add transaction" className="bottom-nav-add absolute left-1/2 -top-2 z-10 flex h-16 w-16 -translate-x-1/2 items-center justify-center rounded-full text-white transition active:scale-95"><Plus size={34} strokeWidth={2.5}/></ModalLink></div><button type="button" aria-current={navigationTab==='transactions'?'page':undefined} onClick={()=>goTab('transactions')} className={`bottom-nav-item flex min-w-0 w-full flex-col items-center justify-center gap-0.5 rounded-2xl px-0 py-1 font-semibold ${navigationTab==='transactions'?'text-violet-300':'text-neutral-500'}`}><span className={`bottom-nav-icon flex h-7 w-12 max-w-full items-center justify-center rounded-2xl ${navigationTab==='transactions'?'bg-violet-500/15':''}`}><ReceiptText size={20}/></span><span className="bottom-nav-label">Transactions</span></button><button type="button" aria-current={navigationTab==='settings'?'page':undefined} onClick={()=>goTab('settings')} className={`bottom-nav-item flex min-w-0 w-full flex-col items-center justify-center gap-0.5 rounded-2xl px-0 py-1 font-semibold ${navigationTab==='settings'?'text-violet-300':'text-neutral-500'}`}><span className={`bottom-nav-icon flex h-7 w-12 max-w-full items-center justify-center rounded-2xl ${navigationTab==='settings'?'bg-violet-500/15':''}`}><Settings size={20}/></span><span className="bottom-nav-label">Settings</span></button></div></nav>

    {filtersOpen&&<div className="fixed inset-0 z-70 flex items-end justify-center bg-black/65 p-3 backdrop-blur-sm sm:items-center sm:p-5" onMouseDown={event=>{if(event.target===event.currentTarget)setFiltersOpen(false)}}><section role="dialog" aria-modal="true" aria-label="Transaction filters" className="flex max-h-[calc(100dvh-env(safe-area-inset-top)-env(safe-area-inset-bottom)-1.5rem)] w-full max-w-lg flex-col overflow-hidden rounded-3xl border border-neutral-700 bg-neutral-950 shadow-2xl"><div className="flex shrink-0 items-center justify-between border-b border-neutral-800 p-4"><div className="flex items-center gap-3"><button onClick={()=>setFiltersOpen(false)} aria-label="Close filters" className="rounded-xl p-2 hover:bg-neutral-800"><ArrowLeft size={19}/></button><h2 className="text-lg font-bold">Filters</h2></div><button onClick={()=>setFilters({month:'',card_id:'',method:'',upi_app_id:'',category:'',q:filters.q,from:'',to:''})} className="filter-clear-all text-sm font-semibold">Clear all</button></div><div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-4">
      <section className="space-y-2"><h3 className="text-xs font-bold uppercase tracking-wide text-neutral-500">Period</h3><Field label="Calendar month"><div className="relative"><input type="month" className={`${inputClass} min-w-0 pr-12 filter-month-input`} value={filters.month} onChange={e=>setFilters({...filters,month:e.target.value,from:'',to:''})}/><ChevronDown aria-hidden="true" size={18} className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-neutral-400"/></div></Field></section>
      <section className="space-y-2"><h3 className="text-xs font-bold uppercase tracking-wide text-neutral-500">Transaction details</h3><div className="grid grid-cols-2 gap-3">
        <Field label="Credit card"><SelectionControl title="Credit card" value={filters.card_id} onChange={value=>setFilters({...filters,card_id:value})} options={[{value:"",label:"All cards"},...cards.map(c=>({value:String(c.id),label:`${c.name} · ${c.bank_name}`}))]}/></Field>
        <Field label="Payment method"><SelectionControl title="Payment method" value={filters.method} onChange={value=>setFilters({...filters,method:value,upi_app_id:value===''||value==='upi'?filters.upi_app_id:''})} options={[{value:"",label:"All methods"},{value:"upi",label:"UPI"},{value:"online",label:"Online"},{value:"swipe",label:"Swipe"}]}/></Field>
        <Field label="UPI application"><SelectionControl title="UPI application" value={filters.upi_app_id} disabled={filters.method!==''&&filters.method!=='upi'} onChange={value=>setFilters({...filters,upi_app_id:value})} options={[{value:"",label:"All apps"},...apps.map(a=>({value:String(a.id),label:`${a.name}${!a.active?' (inactive)':''}`}))]}/></Field>
        <Field label="Category"><SelectionControl title="Category" value={filters.category} onChange={value=>setFilters({...filters,category:value})} options={[{value:"",label:"All categories"},...[...new Set(txns.map(t=>t.category||'').filter(Boolean))].sort().map(c=>({value:c,label:c}))]}/></Field>
      </div></section>
      <section className="space-y-2"><h3 className="text-xs font-bold uppercase tracking-wide text-neutral-500">Custom date range</h3><div className="grid grid-cols-2 gap-3"><Field label="From date"><div className="relative"><input type="date" className={`${inputClass} min-w-0 pr-4 filter-date-input`} value={filters.from} onChange={e=>setFilters({...filters,month:'',from:e.target.value})}/><ChevronDown aria-hidden="true" size={18} className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-neutral-400"/></div></Field><Field label="To date"><div className="relative"><input type="date" className={`${inputClass} min-w-0 pr-4 filter-date-input`} value={filters.to} onChange={e=>setFilters({...filters,month:'',to:e.target.value})}/><ChevronDown aria-hidden="true" size={18} className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-neutral-400"/></div></Field></div></section>
      <div className="rounded-2xl bg-neutral-900 p-3 text-xs leading-5 text-neutral-500">All Transactions stays grouped by transaction calendar month. A card's detail screen uses that card's settlement-date billing cycles.</div>
    </div><div className="grid shrink-0 grid-cols-2 gap-3 border-t border-neutral-800 p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:pb-4"><Button variant="secondary" className="min-w-0 flex-1 whitespace-nowrap text-sm sm:text-base" onClick={()=>setFiltersOpen(false)}>Cancel</Button><Button className="min-w-0 flex-1 whitespace-nowrap text-sm sm:text-base" onClick={()=>setFiltersOpen(false)}>Apply filters ({shownTxns.length})</Button></div></section></div>}

    {toast&&<Toast toast={toast} onClose={()=>setToast(null)}/>}
  </div>;
}

function Metric({label,value,tone}:{label:string;value:string;tone:'amber'|'green'}) {return <div className="rounded-3xl border border-neutral-800 bg-neutral-900 p-4"><div className={`text-xs font-semibold ${tone==='amber'?'payment-metric-label-amber':'payment-metric-label-green'}`}>{label}</div><div className="mt-1 text-lg font-bold">{value}</div></div>}
function Toast({toast,onClose}:{toast:{message:string;kind:'success'|'error'|'info'};onClose:()=>void}) {const color=toast.kind==='error'?'border-red-900 bg-red-950 text-red-100':toast.kind==='success'?'border-emerald-900 bg-emerald-950 text-emerald-100':'border-neutral-700 bg-neutral-900 text-neutral-100';return <div role="status" aria-live="polite" className={`fixed left-4 right-4 top-[calc(env(safe-area-inset-top)+1rem)] z-100 mx-auto flex max-w-md items-center gap-3 rounded-2xl border px-4 py-3 text-sm shadow-2xl ${color}`}><span className="flex-1">{toast.message}</span><button onClick={onClose} aria-label="Dismiss message"><X size={17}/></button></div>}

function AuthForm({setup,busy,onSubmit}:{setup:boolean;busy:boolean;onSubmit:(u:string,p:string,remember:boolean)=>void}) {
  const [username,setUsername]=useState('');const [password,setPassword]=useState('');const [showPassword,setShowPassword]=useState(false);const [remember,setRemember]=useState(true);
  return <form className="mt-6 space-y-4" onSubmit={e=>{e.preventDefault();onSubmit(username,password,remember)}}>
    {setup&&<Field label="Username" required><input className={inputClass} autoComplete="username" minLength={3} required value={username} onChange={e=>setUsername(e.target.value)} placeholder="Choose a username"/></Field>}
    <Field label="Password" required><div className="relative"><input className={`${inputClass} pr-12`} type={showPassword?'text':'password'} autoComplete={setup?'new-password':'current-password'} minLength={setup?10:1} required value={password} onChange={e=>setPassword(e.target.value)} placeholder={setup?'At least 10 characters':'Your password'}/><button type="button" onClick={()=>setShowPassword(v=>!v)} className="absolute inset-y-0 right-2 flex w-10 items-center justify-center rounded-xl text-neutral-400 hover:bg-neutral-800" aria-label={showPassword?'Hide password':'Show password'}>{showPassword?<EyeOff size={18}/>:<Eye size={18}/>}</button></div></Field>
    {!setup&&<label className="flex items-center gap-3 rounded-2xl border border-neutral-800 bg-neutral-950 px-3 py-3 text-sm text-neutral-300"><input type="checkbox" className="h-4 w-4 accent-violet-500" checked={remember} onChange={e=>setRemember(e.target.checked)}/>Remember me for 30 days</label>}
    <Button type="submit" disabled={busy} className="w-full">{busy?'Please wait…':setup?'Create secure account':'Log in'}</Button>
    {setup&&<p className="text-xs leading-5 text-neutral-500">Initial setup creates your single account. Use a strong password and keep it safe.</p>}
  </form>;
}

function CardForm({initial,busy,onClose,onSave,page=false}:{initial:Card|null;busy:boolean;onClose:()=>void;onSave:(data:any)=>void;page?:boolean}) {
  const [v,setV]=useState({name:initial?.name||'',bank_name:initial?.bank_name||'',last4:initial?.last4||'',credit_limit:initial?.credit_limit_minor==null?'':minorToRupees(initial.credit_limit_minor),billing_day:String(initial?.billing_day||5),billing_rule:initial?.billing_rule||'end',due_days:String(initial?.due_days??20),budget_attribution:initial?.budget_attribution||'statement',active:!!(initial?.active??1)});
  const [timingSheetOpen,setTimingSheetOpen]=useState(false);
  const [budgetAttributionSheetOpen,setBudgetAttributionSheetOpen]=useState(false);
  const [billingInfoOpen,setBillingInfoOpen]=useState(false);
  const update=(key:string,value:any)=>setV(prev=>({...prev,[key]:value}));
  const billingDay=Math.max(1,Math.min(31,Number(v.billing_day)||1));
  const ordinal=(n:number)=>`${n}${n%100>=11&&n%100<=13?'th':n%10===1?'st':n%10===2?'nd':n%10===3?'rd':'th'}`;
  const startAvailable=ordinal(billingDay);
  const endAvailable=ordinal(billingDay===31?1:billingDay+1);
  return <Modal title={initial?'Edit card':'Add credit card'} onClose={onClose} noScroll inline={page}><form className="card-form-content" onSubmit={e=>{e.preventDefault();onSave({name:v.name.trim(),bank_name:v.bank_name.trim(),last4:v.last4,credit_limit_minor:v.credit_limit===''?null:rupeesToMinor(v.credit_limit),billing_day:Number(v.billing_day),billing_rule:v.billing_rule,due_days:Number(v.due_days),budget_attribution:v.budget_attribution,active:v.active?1:0})}}>
    <div className="card-form-row">
      <Field label="Card nickname" required><input className={inputClass} required value={v.name} onChange={e=>update('name',e.target.value)} placeholder="e.g. Grocery card"/></Field>
      <Field label="Bank name" required><input className={inputClass} required value={v.bank_name} onChange={e=>update('bank_name',e.target.value)} placeholder="e.g. HDFC Bank"/></Field>
    </div>
    <div className="card-form-row">
      <Field label="Last 4 digits"><input inputMode="numeric" maxLength={4} className={inputClass} value={v.last4} onChange={e=>update('last4',e.target.value.replace(/\D/g,'').slice(0,4))} placeholder="Optional"/></Field>
      <Field label="Credit limit (₹)"><input type="number" min="0" step="0.01" className={inputClass} value={v.credit_limit} onChange={e=>update('credit_limit',e.target.value)} placeholder="Optional"/></Field>
    </div>
    <div className="card-form-row">
      <Field label="Billing day (1–31)" required><input type="number" min="1" max="31" required className={inputClass} value={v.billing_day} onChange={e=>update('billing_day',e.target.value)}/></Field>
      <Field label="Due days after cycle" required><input type="number" min="0" max="90" required className={inputClass} value={v.due_days} onChange={e=>update('due_days',e.target.value)}/></Field>
    </div>
    <div className="card-form-row">
      <Field label="Budget attribution" required><button type="button" onClick={()=>setBudgetAttributionSheetOpen(true)} className={`${inputClass} flex min-w-0 items-center justify-between gap-2 text-left`} aria-haspopup="dialog" aria-expanded={budgetAttributionSheetOpen}><span className="min-w-0 flex-1 truncate whitespace-nowrap">{v.budget_attribution==='due'?'Bill payable in selected month':'Bill generated in selected month'}</span><ChevronDown size={18} className="shrink-0 text-neutral-400"/></button></Field>
      <Field label="Bill generation timing" required><button type="button" onClick={()=>setTimingSheetOpen(true)} className={`${inputClass} flex min-w-0 items-center justify-between gap-2 text-left`} aria-haspopup="dialog" aria-expanded={timingSheetOpen}><span className="min-w-0 flex-1 truncate whitespace-nowrap">{v.billing_rule==='start'?'Start of day':'End of day'}</span><ChevronDown size={18} className="shrink-0 text-neutral-400"/></button></Field>
    </div>
    <SelectionSheet
      open={budgetAttributionSheetOpen}
      title="Budget attribution"
      value={v.budget_attribution}
      options={[
        { value: 'due', label: 'Bill payable in selected month', description: 'Use the statement due date to assign the budget month.' },
        { value: 'statement', label: 'Bill generated in selected month', description: 'Use the statement generation date, even if payment is due next month.' },
      ]}
      onChange={(value) => update('budget_attribution', value)}
      onClose={() => setBudgetAttributionSheetOpen(false)}
      description="This changes budget reporting only. It does not change billing cycles, statements, or payment dates."
    />
    <SelectionSheet
      open={timingSheetOpen}
      title="Bill generation timing"
      value={v.billing_rule}
      options={[
        { value: 'start', label: 'Start of day', description: `Bill available on ${startAvailable} (billing date itself).` },
        { value: 'end', label: 'End of day', description: `Bill available on ${endAvailable} (day after billing date).` },
      ]}
      onChange={(value) => update('billing_rule', value)}
      onClose={() => setTimingSheetOpen(false)}
      description="Choose when your bank makes the statement available. The billing day itself is configured separately above."
    />
    <div className="relative flex items-center gap-2 text-xs text-neutral-500">
      <button type="button" className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-neutral-500 hover:bg-neutral-800 hover:text-violet-400 focus-visible:outline-2 focus-visible:outline-violet-400" aria-label="Billing cycle allocation information" aria-expanded={billingInfoOpen} aria-describedby={billingInfoOpen?'billing-cycle-allocation-tooltip':undefined} onClick={()=>setBillingInfoOpen(open=>!open)}><Info size={17}/></button>
      <span>Billing cycle allocation information</span>
      {billingInfoOpen&&<div id="billing-cycle-allocation-tooltip" role="tooltip" className="absolute bottom-full left-0 z-30 mb-2 max-w-[min(22rem,calc(100vw-3rem))] rounded-xl border border-neutral-700 bg-neutral-900 px-3 py-2.5 text-xs leading-5 text-neutral-200 shadow-xl">Cycle allocation uses settlement date. Billing days 29–31 are adjusted to the final day in shorter months.</div>}
    </div>
    {initial&&<label className="flex items-center gap-3 text-sm text-neutral-300"><input type="checkbox" className="accent-violet-500" checked={v.active} onChange={e=>update('active',e.target.checked)}/> Card active</label>}
    <div className="sheet-card-actions grid grid-cols-2 gap-2 pt-1"><Button variant="secondary" type="button" disabled={busy} onClick={onClose} className="min-h-14 w-full">Cancel</Button><Button type="submit" disabled={busy} className="min-h-14 w-full">{busy?'Saving…':'Save card'}</Button></div>
  </form></Modal>;
}

function TxnForm({initial,cards,apps,categories,defaultCard,preferredCardId,lastUsedCardId,preferredPaymentMethod,lastUsedPaymentMethod,preferredUpiAppId,lastUsedUpiAppId,onRememberLastUsed,busy,receiptStorageStatus,onClose,onSave,page=false}:{initial:Txn|null;cards:Card[];apps:AppItem[];categories:string[];defaultCard:Card|null;preferredCardId:number|null;lastUsedCardId:number|null;preferredPaymentMethod:'upi'|'online'|'swipe'|null;lastUsedPaymentMethod:'upi'|'online'|'swipe'|null;preferredUpiAppId:number|null;lastUsedUpiAppId:number|null;onRememberLastUsed:(key:'transaction-card'|'transaction-method'|'transaction-app',value:number|string)=>void;busy:boolean;receiptStorageStatus:ReceiptStorageStatus;onClose:()=>void;onSave:(data:any,file:File|null,removeAttachment?:boolean)=>void;page?:boolean}) {
  const now=dateTimeLocal();
  // Always seed settlement date from the saved settlement date, falling back to the
  // transaction date. Same-date transactions start checked; different dates stay unchecked.
  const initialTxnDate=(initial?.txn_at||now).slice(0,10);
  const initialSettlementDate=(initial?.settlement_date||'').slice(0,10)||initialTxnDate;
  const validCard=(id:number|null|undefined)=>id!=null&&cards.some(card=>card.id===id);
  const prefilledCardId=validCard(preferredCardId)?preferredCardId:validCard(lastUsedCardId)?lastUsedCardId:defaultCard?.id||cards[0]?.id||'';
  const validApp=(id:number|null|undefined)=>id!=null&&apps.some(app=>app.active&&app.id===id);
  const prefilledMethod=preferredPaymentMethod||lastUsedPaymentMethod||'upi';
  const prefilledAppId=validApp(preferredUpiAppId)?preferredUpiAppId:validApp(lastUsedUpiAppId)?lastUsedUpiAppId:apps.find(a=>a.active)?.id||'';
  const [v,setV]=useState({card_id:String(initial?.card_id||prefilledCardId),amount:initial?minorToRupees(initial.amount_minor):'',txn_at:dateTimeLocal(initial?.txn_at),settlement_date:initialSettlementDate,sameSettlement:initial?initialSettlementDate===initialTxnDate:true,payment_method:initial?.payment_method||prefilledMethod,upi_app_id:String(initial?.upi_app_id||prefilledAppId),particular:initial?.particular||'',notes:initial?.notes||'',category:initial?.category||'',tags:initial?.tags||''});
  const [file,setFile]=useState<File|null>(null);const [removeExistingAttachment,setRemoveExistingAttachment]=useState(false);const [receiptPreviewOpen,setReceiptPreviewOpen]=useState(false);const [moreOpen,setMoreOpen]=useState(false);const moreOptionsSnapshot=useRef<{v:typeof v;file:File|null;removeExistingAttachment:boolean}|null>(null);const openMoreOptions=()=>{moreOptionsSnapshot.current={v:{...v},file,removeExistingAttachment};setMoreOpen(true)};const cancelMoreOptions=()=>{const snapshot=moreOptionsSnapshot.current;if(snapshot){setV(snapshot.v);setFile(snapshot.file);setRemoveExistingAttachment(snapshot.removeExistingAttachment)}moreOptionsSnapshot.current=null;setMoreOpen(false)};const finishMoreOptions=()=>{moreOptionsSnapshot.current=null;setMoreOpen(false)};const [categoryPickerOpen,setCategoryPickerOpen]=useState(false);const [upiPickerOpen,setUpiPickerOpen]=useState(false);const [cardPickerOpen,setCardPickerOpen]=useState(false);const [methodPickerOpen,setMethodPickerOpen]=useState(false);const [upiSearch,setUpiSearch]=useState('');const [cardSearch,setCardSearch]=useState('');
  const manualCardSelection=useRef(false);const manualMethodSelection=useRef(false);const manualAppSelection=useRef(false);
  const cardsKey=cards.map(card=>card.id).join(',');
  const update=(key:string,value:any)=>{if(key==='card_id'){manualCardSelection.current=true;if(!initial&&Number(value)>0)onRememberLastUsed('transaction-card',Number(value));}if(key==='payment_method'){manualMethodSelection.current=true;if(!initial&&['upi','online','swipe'].includes(String(value)))onRememberLastUsed('transaction-method',String(value));}if(key==='upi_app_id'){manualAppSelection.current=true;if(!initial&&Number(value)>0)onRememberLastUsed('transaction-app',Number(value));}setV(prev=>({...prev,[key]:value}));};
  useEffect(()=>{
    if(initial)return;
    const nextCard=String(validCard(preferredCardId)?preferredCardId:validCard(lastUsedCardId)?lastUsedCardId:defaultCard?.id||cards[0]?.id||'');
    const nextMethod=preferredPaymentMethod||lastUsedPaymentMethod||'upi';
    setV(previous=>{
      const cardId=manualCardSelection.current?previous.card_id:nextCard;
      const paymentMethod=manualMethodSelection.current?previous.payment_method:nextMethod;
      if(previous.card_id===cardId&&previous.payment_method===paymentMethod)return previous;
      return {...previous,card_id:cardId,payment_method:paymentMethod};
    });
  },[initial,preferredCardId,lastUsedCardId,preferredPaymentMethod,lastUsedPaymentMethod,defaultCard?.id,cardsKey]);
  const appsKey=apps.filter(app=>app.active).map(app=>app.id).join(',');
  useEffect(()=>{if(initial||manualAppSelection.current)return;const nextApp=String(validApp(preferredUpiAppId)?preferredUpiAppId:validApp(lastUsedUpiAppId)?lastUsedUpiAppId:apps.find(app=>app.active)?.id||'');setV(previous=>previous.upi_app_id===nextApp?previous:{...previous,upi_app_id:nextApp});},[initial,preferredUpiAppId,lastUsedUpiAppId,appsKey]);
  const selectedCard=cards.find(c=>String(c.id)===v.card_id);const selectedApp=apps.find(a=>String(a.id)===v.upi_app_id);
  const setTxnDate=(date:string)=>setV(prev=>({...prev,txn_at:`${date}T${prev.txn_at.slice(11,16)}`,settlement_date:prev.sameSettlement?date:prev.settlement_date}));
  const setTxnTime=(time:string)=>update('txn_at',`${v.txn_at.slice(0,10)}T${time}`);
  const methodLabel=(method:string)=>method==='upi'?'UPI':method==='online'?'Online':'Swipe';
  const methodIcon=(method:string)=>method==='upi'?<Smartphone size={18}/>:method==='online'?<Globe size={18}/>:<CreditCard size={18}/>;
  return <div className={`txn-page ${page?'mx-auto min-h-0 w-full max-w-3xl':'fixed inset-0 z-50'} flex flex-col bg-neutral-950 text-neutral-100`} role={page?'region':'dialog'} aria-modal={page?undefined:true} aria-label={initial?'Edit transaction':'Add expense'}>
    <header className="txn-modal-header flex w-full shrink-0 items-center justify-between border-b border-neutral-800 px-4 py-4" style={{paddingTop:'max(.75rem, env(safe-area-inset-top))'}}><h1 className="min-w-0 flex-1 text-lg font-bold">{initial?'Edit transaction':'Add expense'}</h1><button type="button" onClick={onClose} aria-label="Close" className="rounded-full p-2 text-neutral-400 hover:bg-neutral-800"><X size={20}/></button></header>
    <form className="txn-page-form mx-auto flex min-h-0 w-full max-w-3xl flex-1 flex-col gap-2 px-3 pt-2" onSubmit={e=>{e.preventDefault();const dt=toSqlDateTime(v.txn_at);onSave({card_id:Number(v.card_id),particular:v.particular.trim(),category:v.category.trim(),tags:v.tags.split(',').map(x=>x.trim()).filter(Boolean).join(', '),amount_minor:rupeesToMinor(v.amount),txn_at:dt,settlement_date:v.sameSettlement?dt.slice(0,10):v.settlement_date,payment_method:v.payment_method,upi_app_id:v.payment_method==='upi'?Number(v.upi_app_id):null,notes:v.notes.trim()},file,removeExistingAttachment)}}>
      <div className="rounded-2xl border border-neutral-800 bg-neutral-900 px-3 py-1.5 focus-within:border-violet-500"><label className="flex items-center gap-2"><span aria-hidden="true" className="text-2xl font-semibold text-neutral-400">₹</span><input aria-label="Expense amount in rupees" className="amount-entry-input min-w-0 flex-1 bg-transparent py-1 text-2xl font-bold tabular-nums text-neutral-100 outline-none placeholder:text-neutral-700" inputMode="decimal" type="number" min="0.01" step="0.01" required autoComplete="off" value={v.amount} onChange={e=>update('amount',e.target.value)} placeholder="0.00"/></label></div>
      <label className="flex min-w-0 items-center gap-3 rounded-xl border border-neutral-800 bg-neutral-900 px-3 py-1.5 focus-within:border-violet-500"><ReceiptText size={18} className="shrink-0 text-neutral-400"/><input aria-label="Particulars or merchant" className="min-w-0 flex-1 bg-transparent py-0.5 text-sm text-neutral-100 outline-none placeholder:text-neutral-500" value={v.particular} onChange={e=>update('particular',e.target.value)} placeholder="What was this for?"/></label>
      <div className="grid grid-cols-2 gap-2">
        <label className="flex min-w-0 items-center gap-2 rounded-xl border border-neutral-800 bg-neutral-900 px-2.5 py-1.5 focus-within:border-violet-500"><CalendarDays size={18} className="shrink-0 text-neutral-400"/><input aria-label="Transaction date" type="date" required className="txn-date-value min-w-0 w-full bg-transparent text-sm text-neutral-100 outline-none" value={v.txn_at.slice(0,10)} onChange={e=>setTxnDate(e.target.value)}/></label>
        <label className="flex min-w-0 items-center gap-2 rounded-xl border border-neutral-800 bg-neutral-900 px-2.5 py-1.5 focus-within:border-violet-500"><Clock3 size={18} className="shrink-0 text-neutral-400"/><input aria-label="Transaction time" type="time" required className="min-w-0 w-full bg-transparent text-sm text-neutral-100 outline-none" value={v.txn_at.slice(11,16)} onChange={e=>setTxnTime(e.target.value)}/></label>
      </div>
      <div className="space-y-2">
        <button type="button" onClick={()=>setCardPickerOpen(true)} aria-label={`Credit card: ${selectedCard?.name||'Choose card'}`} className="flex w-full min-w-0 items-center gap-3 rounded-xl border border-neutral-800 bg-neutral-900 px-3 py-1.5 text-left hover:border-neutral-700"><CreditCard size={19} className="shrink-0 text-violet-300"/><span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{selectedCard?.name||'Choose card'}</span><span className="block truncate text-[11px] text-neutral-500">{selectedCard?.bank_name||'Credit card'}</span></span><ChevronDown size={16} className="shrink-0 text-neutral-500"/></button>
        <button type="button" onClick={()=>setMethodPickerOpen(true)} aria-label={`Payment method: ${methodLabel(v.payment_method)}`} className="flex w-full min-w-0 items-center gap-3 rounded-xl border border-neutral-800 bg-neutral-900 px-3 py-1.5 text-left hover:border-neutral-700">{methodIcon(v.payment_method)}<span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{methodLabel(v.payment_method)}</span><span className="block truncate text-[11px] text-neutral-500">Choose method</span></span><ChevronDown size={16} className="shrink-0 text-neutral-500"/></button>
      </div>
      {v.payment_method==='upi'&&<button type="button" onClick={()=>setUpiPickerOpen(true)} className="flex w-full items-center gap-3 rounded-xl border border-neutral-800 bg-neutral-900 px-3 py-1.5 text-left hover:border-neutral-700"><Smartphone size={19} className="shrink-0 text-neutral-400"/><span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{selectedApp?.name||'Choose UPI application'}</span><span className="block text-[11px] text-neutral-500">UPI app</span></span><ChevronDown size={16} className="text-neutral-500"/></button>}
      <button type="button" onClick={openMoreOptions} className="flex w-full shrink-0 items-center gap-3 rounded-xl border border-neutral-800 bg-neutral-900 px-3 py-1.5 text-left hover:border-neutral-700"><SlidersHorizontal size={19} className="text-neutral-400"/><span className="flex-1 text-sm font-semibold">More options</span>{(initial?.has_attachment===1&&!removeExistingAttachment||Boolean(file))&&<span className="inline-flex items-center gap-1 rounded-full bg-violet-500/15 px-2 py-1 text-[10px] font-semibold text-violet-300"><Paperclip size={11}/>{file?'New image':'Image attached'}</span>}<ChevronRight size={18} className="text-neutral-500"/></button>
      <div className="txn-page-actions mt-auto grid shrink-0 grid-cols-2 gap-2 pt-1" style={{paddingBottom:'max(.75rem, env(safe-area-inset-bottom))'}}>
        <Button variant="secondary" type="button" disabled={busy} onClick={onClose} className="w-full">Cancel</Button>
        <Button type="submit" disabled={busy||!cards.length} className="w-full">{busy?(initial?'Saving…':'Saving…'):(initial?'Save changes':'Save expense')}</Button>
      </div>
    </form>
    {receiptPreviewOpen&&initial?.has_attachment===1&&!removeExistingAttachment&&<ReceiptImagePreview src={`${API}?action=transaction-attachment&id=${initial.id}`} alt={`Receipt for ${initial.particular||'transaction'}`} onClose={()=>setReceiptPreviewOpen(false)} />}
    {moreOpen&&<Modal title="More options" onClose={cancelMoreOptions} fixedActions><div className="receipt-more-options-layout"><div className="receipt-more-options-content space-y-3 overscroll-contain">
      <div className="rounded-xl border border-neutral-800 bg-neutral-900 p-2.5"><label className="flex items-center gap-2 text-sm text-neutral-200"><input type="checkbox" className="h-4 w-4 accent-violet-500" checked={v.sameSettlement} onChange={e=>{update('sameSettlement',e.target.checked);if(e.target.checked)update('settlement_date',v.txn_at.slice(0,10))}}/>Settlement date follows transaction date</label>{!v.sameSettlement&&<label className="mt-2 flex items-center gap-2"><CalendarDays size={18} className="text-neutral-400"/><input aria-label="Settlement date" type="date" required className="min-w-0 flex-1 rounded-xl border border-neutral-700 bg-neutral-950 px-3 py-2 text-sm" value={v.settlement_date} onChange={e=>{update('settlement_date',e.target.value);update('sameSettlement',e.target.value===v.txn_at.slice(0,10))}}/></label>}</div>
      <Field label="Category"><button type="button" onClick={()=>setCategoryPickerOpen(true)} className="flex w-full items-center justify-between rounded-xl border border-neutral-700 bg-neutral-900 px-3 py-2.5 text-left text-sm"><span className={v.category?'text-neutral-100':'text-neutral-500'}>{v.category||'No category'}</span><ChevronDown size={17} className="text-neutral-500"/></button></Field>
      <Field label="Tags (comma-separated)"><input className="w-full rounded-xl border border-neutral-700 bg-neutral-900 px-3 py-2.5 text-sm text-neutral-100 outline-none placeholder:text-neutral-600 focus:border-violet-400" value={v.tags} onChange={e=>update('tags',e.target.value)} placeholder="work, family, reimbursable"/></Field>
      <Field label="Notes"><textarea rows={2} className="w-full rounded-xl border border-neutral-700 bg-neutral-900 px-3 py-2.5 text-sm text-neutral-100 outline-none placeholder:text-neutral-600 focus:border-violet-400" value={v.notes} onChange={e=>update('notes',e.target.value)} placeholder="Extra details (optional)"/></Field>

      <section className="receipt-attachment-card space-y-2 rounded-xl border p-3" aria-label="Receipt attachment">
        <div className="flex items-center justify-between gap-2"><div className="receipt-attachment-title text-sm font-semibold">Receipt / Screenshot</div>{(initial?.has_attachment===1&&!removeExistingAttachment||file)&&<span className="receipt-attachment-badge rounded-full px-2 py-1 text-[10px] font-semibold">Attached</span>}</div>
        {initial?.has_attachment===1&&!removeExistingAttachment&&<div className="receipt-current-card rounded-lg border p-2"><div className="flex items-center gap-3"><button type="button" onClick={()=>setReceiptPreviewOpen(true)} className="shrink-0" aria-label="View current receipt image"><ReceiptImage src={`${API}?action=transaction-attachment&id=${initial.id}`} alt="Current transaction receipt thumbnail" className="h-16 w-16 shrink-0 rounded-lg" imageClassName="receipt-current-thumb h-16 w-16 rounded-lg border object-contain" /></button><span className="min-w-0 flex-1"><span className="receipt-current-title block text-sm font-semibold">Current image</span><span className="receipt-secondary-text block text-xs">Preview without leaving this form</span><a href={`${API}?action=transaction-attachment&id=${initial.id}`} target="_blank" rel="noreferrer" className="receipt-preview-text-action mt-2 inline-block text-xs font-semibold">Open original</a></span><button type="button" onClick={()=>setReceiptPreviewOpen(true)} className="receipt-preview-text-action shrink-0 text-xs font-semibold">View</button></div><button type="button" onClick={()=>{setRemoveExistingAttachment(true);setFile(null)}} className="receipt-remove-action mt-2 rounded-lg px-2 py-1.5 text-xs font-semibold">Remove current image</button></div>}
        {removeExistingAttachment&&<div className="receipt-remove-pending flex items-center justify-between gap-2 rounded-lg border p-2.5"><span className="text-xs">Current image will be removed when you save.</span><button type="button" onClick={()=>setRemoveExistingAttachment(false)} className="receipt-undo-action text-xs font-semibold">Undo</button></div>}
        {file&&<div className="receipt-selected-file flex items-center justify-between gap-2 rounded-lg border p-2.5"><span className="min-w-0 truncate text-xs">Selected: {file.name}</span><button type="button" onClick={()=>setFile(null)} className="receipt-remove-action shrink-0 text-xs font-semibold">Remove</button></div>}
        <label className={`receipt-upload-control flex cursor-pointer items-center gap-3 rounded-lg border border-dashed p-3 ${receiptStorageStatus.state==='available'?'':'cursor-not-allowed opacity-60'}`}><div className="receipt-upload-icon flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"><ImagePlus size={18}/></div><div className="min-w-0 flex-1"><div className="receipt-upload-title text-sm font-semibold">{initial?.has_attachment===1&&!removeExistingAttachment?'Replace image':'Attach an image'}</div><div className="receipt-secondary-text text-xs">JPG, PNG or WebP · up to 5 MB</div></div><Paperclip size={18} className="receipt-secondary-icon"/><input className="hidden" type="file" accept="image/jpeg,image/png,image/webp" disabled={receiptStorageStatus.state!=='available'} onChange={e=>{setFile(e.target.files?.[0]||null);setRemoveExistingAttachment(false);e.currentTarget.value='';}}/></label>
        {receiptStorageStatus.state!=='available'&&<p role="status" className="receipt-storage-warning rounded-lg border p-3 text-xs leading-5">{receiptStorageStatus.message} Receipt image upload is unavailable until storage is configured and reachable. Check Settings → Receipt storage.</p>}
      </section>
      </div><div className="receipt-more-options-footer"><div className="grid grid-cols-2 gap-2"><Button type="button" variant="secondary" className="w-full" onClick={cancelMoreOptions}>Cancel</Button><Button type="button" className="w-full" onClick={finishMoreOptions}>Done</Button></div></div></div></Modal>}
    {cardPickerOpen&&<Modal title="Choose credit card" onClose={()=>setCardPickerOpen(false)} adaptivePicker><div className="picker-dialog-content"><input className={inputClass} placeholder="Search cards" aria-label="Search credit cards" value={cardSearch} onChange={e=>setCardSearch(e.target.value)}/><div className="picker-option-list space-y-1">{cards.filter(c=>`${c.name} ${c.bank_name} ${c.last4}`.toLowerCase().includes(cardSearch.toLowerCase())).map(c=><button type="button" key={c.id} onClick={()=>{update('card_id',String(c.id));setCardPickerOpen(false);setCardSearch('')}} className={`flex w-full items-center gap-3 rounded-xl border p-3 text-left ${v.card_id===String(c.id)?'border-violet-500 bg-violet-500/10':'border-neutral-800 bg-neutral-900'}`}><CreditCard size={19} className="text-violet-300"/><span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{c.name}</span><span className="block truncate text-xs text-neutral-500">{c.bank_name}{c.last4?` · •••• ${c.last4}`:''}</span></span>{v.card_id===String(c.id)&&<Check size={17} className="text-violet-300"/>}</button>)}{cards.filter(c=>`${c.name} ${c.bank_name} ${c.last4}`.toLowerCase().includes(cardSearch.toLowerCase())).length===0&&<p className="p-3 text-sm text-neutral-500">No matching cards.</p>}</div></div></Modal>}
    {methodPickerOpen&&<Modal title="Payment method" onClose={()=>setMethodPickerOpen(false)}><div className="space-y-2">{(['upi','online','swipe'] as const).map(method=><button type="button" key={method} onClick={()=>{update('payment_method',method);setMethodPickerOpen(false)}} className={`flex w-full items-center gap-3 rounded-xl border p-3 text-left ${v.payment_method===method?'border-violet-500 bg-violet-500/10':'border-neutral-800 bg-neutral-900'}`}>{methodIcon(method)}<span className="flex-1 text-sm font-semibold">{methodLabel(method)}</span>{v.payment_method===method&&<Check size={17} className="text-violet-300"/>}</button>)}</div></Modal>}
    {upiPickerOpen&&<Modal title="Choose UPI application" onClose={()=>setUpiPickerOpen(false)}><div className="space-y-3"><input autoFocus={false} className={inputClass} placeholder="Search apps" aria-label="Search UPI applications" value={upiSearch} onChange={e=>setUpiSearch(e.target.value)}/><div className="max-h-[50dvh] space-y-1 overflow-y-auto">{apps.filter(a=>a.active&&a.name.toLowerCase().includes(upiSearch.toLowerCase())).map(a=><button type="button" key={a.id} onClick={()=>{update('upi_app_id',String(a.id));setUpiPickerOpen(false);setUpiSearch('')}} className={`flex w-full items-center gap-3 rounded-xl border p-3 text-left transition ${v.upi_app_id===String(a.id)?'border-violet-500 bg-violet-500/10':'border-neutral-800 bg-neutral-900 hover:border-neutral-700'}`}><Smartphone size={19} className={`shrink-0 ${v.upi_app_id===String(a.id)?'text-violet-300':'text-neutral-400'}`}/><span className="min-w-0 flex-1 text-sm font-medium">{a.name}</span>{v.upi_app_id===String(a.id)&&<Check size={17} className="shrink-0 text-violet-300"/>}</button>)}{apps.filter(a=>a.active&&a.name.toLowerCase().includes(upiSearch.toLowerCase())).length===0&&<p className="p-3 text-sm text-neutral-500">No matching apps.</p>}</div><p className="text-center text-xs text-neutral-500">Manage application names in Settings → UPI applications.</p></div></Modal>}
    {categoryPickerOpen&&<Modal title="Choose category" onClose={()=>setCategoryPickerOpen(false)}><div className="space-y-1"><button type="button" onClick={()=>{update('category','');setCategoryPickerOpen(false)}} className={`flex w-full items-center justify-between rounded-xl border p-3 text-left ${!v.category?'border-violet-500 bg-violet-500/10':'border-neutral-800 bg-neutral-900'}`}><span>No category</span>{!v.category&&<Check size={17}/>}</button>{categories.map(c=><button type="button" key={c} onClick={()=>{update('category',c);setCategoryPickerOpen(false)}} className={`flex w-full items-center justify-between rounded-xl border p-3 text-left ${v.category===c?'border-violet-500 bg-violet-500/10':'border-neutral-800 bg-neutral-900'}`}><span>{c}</span>{v.category===c&&<Check size={17} className="text-violet-300"/>}</button>)}</div></Modal>}
  </div>;
}

function PaymentForm({initial,cards,defaultCard,preferredCardId,lastUsedCardId,statements,busy,onClose,onSave,page=false}:{initial:Payment|null;cards:Card[];defaultCard:Card|null;preferredCardId:number|null;lastUsedCardId:number|null;statements:Statement[];busy:boolean;onClose:()=>void;onSave:(data:any)=>void;page?:boolean}) {
 const initialDateTime=initial?dateTimeLocal(initial.paid_at):dateTimeLocal();const suggestedAmount=(cardId:string)=>minorToRupees(statements.filter(s=>s.card_id===Number(cardId)).reduce((total,s)=>total+Math.max(0,s.outstanding_minor),0));const validCard=(id:number|null|undefined)=>id!=null&&cards.some(card=>card.id===id);const preferredId=validCard(preferredCardId)?preferredCardId:validCard(lastUsedCardId)?lastUsedCardId:defaultCard?.id||cards[0]?.id||'';const initialCardId=String(initial?.card_id||preferredId);const amountEdited=useRef(Boolean(initial));const manualCardSelection=useRef(false);const cardsKey=cards.map(card=>card.id).join(',');const [v,setV]=useState({card_id:initialCardId,amount:initial?minorToRupees(initial.amount_minor):suggestedAmount(initialCardId),paid_date:initialDateTime.slice(0,10),paid_time:initialDateTime.slice(11,16),reference:initial?.reference||'',notes:initial?.notes||''});const update=(k:string,x:any)=>setV(p=>({...p,[k]:x}));const updateCard=(cardId:string)=>{manualCardSelection.current=true;setV(p=>({...p,card_id:cardId,...(!amountEdited.current&&!initial?{amount:suggestedAmount(cardId)}:{})}));};useEffect(()=>{if(initial)return;const nextCard=String(validCard(preferredCardId)?preferredCardId:validCard(lastUsedCardId)?lastUsedCardId:defaultCard?.id||cards[0]?.id||'');setV(p=>{const cardId=manualCardSelection.current?p.card_id:nextCard;const amount=!amountEdited.current?suggestedAmount(cardId):p.amount;if(p.card_id===cardId&&p.amount===amount)return p;return {...p,card_id:cardId,amount};});},[initial,preferredCardId,lastUsedCardId,defaultCard?.id,cardsKey]);const selectedSuggestedAmount=suggestedAmount(v.card_id);useEffect(()=>{if(!initial&&!amountEdited.current)setV(p=>p.amount===selectedSuggestedAmount?p:{...p,amount:selectedSuggestedAmount});},[initial,selectedSuggestedAmount]);
 return <Modal title={initial?'Edit bill payment':'Record bill payment'} onClose={onClose} inline={page}><form className="payment-form space-y-4" onSubmit={e=>{e.preventDefault();onSave({...(initial?{id:initial.id}:{}),card_id:Number(v.card_id),amount_minor:rupeesToMinor(v.amount),paid_at:toSqlDateTime(`${v.paid_date}T${v.paid_time}`),reference:v.reference,notes:v.notes})}}><Field label="Credit card" required><SelectionControl title="Credit card" value={v.card_id} onChange={value=>updateCard(value)} options={cards.map(c=>({value:String(c.id),label:`${c.name} · ${c.bank_name}`}))}/></Field><Field label="Payment amount (₹)" required><input type="number" min="0.01" step="0.01" inputMode="decimal" required className={`${inputClass} text-xl font-bold`} value={v.amount} onChange={e=>{amountEdited.current=true;update('amount',e.target.value)}} placeholder="0.00"/></Field><div className="grid grid-cols-2 gap-3"><Field label="Payment date" required><input type="date" required className={inputClass} value={v.paid_date} onChange={e=>update('paid_date',e.target.value)}/></Field><Field label="Payment time" required><input type="time" required className={inputClass} value={v.paid_time} onChange={e=>update('paid_time',e.target.value)}/></Field></div><Field label="Reference (optional)"><input className={inputClass} value={v.reference} onChange={e=>update('reference',e.target.value)} placeholder="Bank reference / UTR"/></Field><Field label="Notes (optional)"><input className={inputClass} value={v.notes} onChange={e=>update('notes',e.target.value)} placeholder="Payment details"/></Field><p className="payment-allocation-note rounded-2xl bg-amber-950/60 p-3 text-xs leading-5 text-amber-200">Payment is allocated to oldest outstanding statements first. Bill payments reduce dues; they do not increase expense totals.</p><div className="flex gap-2"><Button type="submit" disabled={busy||!cards.length} className="flex-1">{busy?'Saving…':initial?'Save changes':'Record payment'}</Button><Button variant="secondary" onClick={onClose}>Cancel</Button></div></form></Modal>;
}
function TxnRow({txn,card,to,onNavigate,stripeIndex=0,detailsMode='modal',onEditTxn,onDeleteTxn,onCopyTxn,onViewTxn}:{txn:Txn;card?:Card;to:string;onNavigate?:()=>void;stripeIndex?:number;detailsMode?:ModalDisplayMode;onEditTxn?:(txn:Txn)=>void;onDeleteTxn?:(txn:Txn)=>void;onCopyTxn?:(txn:Txn)=>void;onViewTxn?:(txn:Txn)=>void}) {
  void card;
  const [menu, setMenu] = useState<{x:number;y:number}|null>(null);
  const pressTimer = useRef<number|undefined>(undefined);
  const longPressed = useRef(false);
  const method=txn.payment_method==='upi'?'UPI':txn.payment_method==='online'?'Online':'Swipe';
  const date=new Date(`${txn.txn_at.slice(0,10)}T12:00:00`);
  const dateDay=date.toLocaleDateString('en-IN',{day:'2-digit'});
  const dateMonth=date.toLocaleDateString('en-IN',{month:'short'}).toUpperCase();
  const time=new Date(txn.txn_at.replace(' ','T')).toLocaleTimeString('en-IN',{hour:'2-digit',minute:'2-digit'});
  const openMenu = (x:number,y:number) => setMenu({x:Math.max(8,Math.min(x,window.innerWidth-224)),y:Math.max(8,Math.min(y,window.innerHeight-250))});
  const clearPress = () => { if(pressTimer.current!==undefined) window.clearTimeout(pressTimer.current); pressTimer.current=undefined; };
  useEffect(() => {
    if(!menu) return;
    const close=(event:PointerEvent)=>{const target=event.target as HTMLElement|null;if(!target?.closest('[data-txn-context-menu]'))setMenu(null);};
    const key=(event:KeyboardEvent)=>{if(event.key==='Escape')setMenu(null);};
    window.addEventListener('pointerdown',close);window.addEventListener('keydown',key);
    return()=>{window.removeEventListener('pointerdown',close);window.removeEventListener('keydown',key);};
  },[menu]);
  const copy = () => { onCopyTxn?.(txn); setMenu(null); };
  return <>
    <div className="relative">
    <ModalLink to={to} modal={detailsMode !== 'full-page'} onClick={event=>{if(longPressed.current){event.preventDefault();longPressed.current=false;return;}onNavigate?.();}} onContextMenu={event=>{event.preventDefault();openMenu(event.clientX,event.clientY);}} onTouchStart={event=>{longPressed.current=false;const touch=event.touches[0];const x=touch.clientX,y=touch.clientY;clearPress();pressTimer.current=window.setTimeout(()=>{longPressed.current=true;openMenu(x,y);},520);}} onTouchMove={clearPress} onTouchEnd={clearPress} className={`txn-row ${stripeIndex % 2 === 1 ? "txn-row-even" : "txn-row-odd"} flex w-full items-center gap-2 border-b border-neutral-800 px-2.5 py-2 pr-10 text-left last:border-b-0 hover:bg-neutral-800/50`}>
      <div className="txn-date-badge flex h-10.5 w-10.5 shrink-0 flex-col items-center justify-center rounded-lg"><span className="text-lg font-bold leading-5 tabular-nums">{dateDay}</span><span className="text-[10px] font-semibold leading-3 tracking-wide">{dateMonth}</span></div>
      <div className="min-w-0 flex-1"><div className="flex min-w-0 items-center justify-between gap-2"><span className="min-w-0 truncate text-[13px] font-semibold text-neutral-100">{txn.particular}</span><span className="shrink-0 text-[13px] font-bold tabular-nums text-neutral-100">{money(txn.amount_minor)}</span></div><div className="txn-meta-divider my-1 h-px w-full"/><div className="txn-meta-line flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[10px] leading-4 text-neutral-400"><span className="shrink-0">{time}</span><span className="shrink-0" aria-hidden="true">·</span><span className="min-w-0 max-w-36 shrink truncate">{txn.card_name}</span><span className="txn-method-label shrink-0 rounded px-1 py-px font-medium">{method}</span>{txn.payment_method==='upi'&&txn.upi_app_name&&<span className="min-w-0 max-w-20 shrink truncate">{txn.upi_app_name}</span>}{txn.has_attachment===1&&<Paperclip size={11} className="shrink-0" aria-label="Attachment"/>}</div></div>
    </ModalLink>
    <button type="button" aria-label={`More actions for ${txn.particular}`} title="More actions" onClick={event=>{event.preventDefault();event.stopPropagation();const rect=(event.currentTarget as HTMLButtonElement).getBoundingClientRect();openMenu(rect.right-8,rect.bottom+4);}} className="txn-context-trigger absolute right-1 top-1/2 flex h-9 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-neutral-500 hover:bg-neutral-700 hover:text-neutral-100 focus-visible:text-neutral-100"><MoreHorizontal size={19}/></button>
    </div>
    {menu&&createPortal(<div data-txn-context-menu role="menu" aria-label="Transaction actions" style={{position:'fixed',left:menu.x,top:menu.y,zIndex:150}} className="txn-context-menu w-56 overflow-hidden rounded-2xl border border-neutral-700 bg-neutral-900 p-1.5 shadow-2xl shadow-black/50">
      <button role="menuitem" type="button" onClick={()=>{setMenu(null);onViewTxn?.(txn);}} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm text-neutral-200 hover:bg-neutral-800"><Eye size={16}/>View details</button>
      <button role="menuitem" type="button" onClick={()=>{setMenu(null);onEditTxn?.(txn);}} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm text-neutral-200 hover:bg-neutral-800"><Pencil size={16}/>Edit transaction</button>
      <button role="menuitem" type="button" onClick={copy} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm text-neutral-200 hover:bg-neutral-800"><Download size={16}/>Copy details</button>
      <div className="my-1 border-t border-neutral-800"/>
      <button role="menuitem" type="button" onClick={()=>{setMenu(null);onDeleteTxn?.(txn);}} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm text-red-300 hover:bg-red-950/50"><Trash2 size={16}/>Delete transaction</button>
    </div>,document.body)}
  </>;
}


const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      gcTime: 10 * 60_000,
      refetchOnWindowFocus: false,
      refetchOnReconnect: false,
      refetchOnMount: false,
      retry: 1,
    },
    mutations: { retry: 0 },
  },
});

export default function App() {
  const basename = '/';
  return <QueryClientProvider client={queryClient}><BrowserRouter basename={basename}><AppShell /></BrowserRouter></QueryClientProvider>;
}
