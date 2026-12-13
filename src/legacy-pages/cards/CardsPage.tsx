import { useAppRouteContext } from '../../routes/route-context';
import ModalLink from '../../routes/ModalLink';
import { Link } from 'react-router-dom';
import { CreditCard, ChevronRight, Plus, Pencil, Trash2 } from 'lucide-react';
import type { AppRouteContext, RouteCard } from '../../routes/route-context';

const money = (minor?: number | null) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format((Number(minor) || 0) / 100);

export default function CardsPage() {
  const { cardsData = [], deleteCard, dataReady } = useAppRouteContext<AppRouteContext>();
  const cards = cardsData.filter(card => card.active === 1);
  return <section className="mx-auto w-full max-w-3xl">
    <div className="mb-4 flex items-center justify-between gap-3"><div><h2 className="text-lg font-bold">Credit cards</h2><p className="text-xs text-neutral-500">Manage cards, billing settings and card details</p></div><ModalLink to="/cards/new" className="inline-flex min-h-10 shrink-0 items-center gap-2 whitespace-nowrap rounded-xl bg-violet-600 px-4 py-2 text-sm font-semibold text-white"><Plus size={16} className="shrink-0"/><span className="whitespace-nowrap">Add card</span></ModalLink></div>
    {!dataReady ? <p className="py-8 text-center text-sm text-neutral-500">Loading cards…</p> : cards.length === 0 ? <div className="rounded-3xl border border-dashed border-neutral-800 p-8 text-center"><CreditCard size={26} className="mx-auto mb-3 text-neutral-500"/><p className="font-semibold">No active cards</p><p className="mt-1 text-sm text-neutral-500">Add a credit card to start tracking expenses and dues.</p></div> : <div className="space-y-2">{cards.map(card => <CardRow key={card.id} card={card} onOpen={`/cards/${card.id}`} onEdit={`/cards/${card.id}/edit`} onDelete={() => deleteCard(card)}/>)}</div>}
  </section>;
}

function duesStatusLabel(card: RouteCard) {
  switch (card.dues_status) {
    case 'overdue': return { label: `Overdue ${card.dues_status_days || 0} ${card.dues_status_days === 1 ? 'day' : 'days'}`, color: 'text-red-700 dark:text-red-400' };
    case 'due': return { label: card.dues_status_days === 0 ? 'Due today' : `Due in ${card.dues_status_days} ${card.dues_status_days === 1 ? 'day' : 'days'}`, color: 'text-amber-700 dark:text-amber-400' };
    case 'partially_paid': return { label: 'Partially paid', color: 'text-amber-700 dark:text-amber-400' };
    case 'fully_paid': { const paidDate = card.fully_paid_at ? new Date(String(card.fully_paid_at).replace(' ', 'T')) : null; const formatted = paidDate && !Number.isNaN(paidDate.getTime()) ? new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }).format(paidDate) : null; return { label: formatted ? `Fully paid on ${formatted}` : 'Fully paid', color: 'text-emerald-700 dark:text-emerald-400' }; }
    default: return { label: 'No dues', color: 'text-emerald-700 dark:text-emerald-400' };
  }
}

const cardStatusClasses = {
  due: {
    // Shared 135deg gradient geometry in both themes.
    card: 'bg-linear-to-br from-[#ffe0df] from-0% via-[#f1f2f5] via-70% to-[#e3eaf5] to-100% dark:from-[#54282c] dark:from-0% dark:via-[#292b35] dark:via-70% dark:to-[#171a22] dark:to-100%',
    icon: 'border-red-500/50 bg-red-50 text-red-700 dark:border-red-400/80 dark:bg-red-950/70 dark:text-red-300',
    duePanel: 'bg-[rgba(255,255,255,0.32)] dark:bg-[rgba(0,0,0,0.18)] backdrop-blur-md',
    cyclePanel: 'bg-[rgba(255,255,255,0.32)] dark:bg-[rgba(0,0,0,0.18)] backdrop-blur-md',
  },
  generated: {
    card: 'bg-linear-to-br from-[#ffe7b6] from-0% via-[#f1f2f5] via-70% to-[#e3eaf5] to-100% dark:from-[#513a19] dark:from-0% dark:via-[#292b35] dark:via-70% dark:to-[#171a22] dark:to-100%',
    icon: 'border-amber-500/50 bg-amber-50 text-amber-700 dark:border-amber-400/80 dark:bg-amber-950/70 dark:text-amber-300',
    duePanel: 'bg-[rgba(255,255,255,0.32)] dark:bg-[rgba(0,0,0,0.18)] backdrop-blur-md',
    cyclePanel: 'bg-[rgba(255,255,255,0.32)] dark:bg-[rgba(0,0,0,0.18)] backdrop-blur-md',
  },
  zero: {
    card: 'bg-linear-to-br from-[#c9f0df] from-0% via-[#edf1f2] via-70% to-[#e3eaf5] to-100% dark:from-[#124b3d] dark:from-0% dark:via-[#26343b] dark:via-70% dark:to-[#171a22] dark:to-100%',
    icon: 'border-emerald-600/50 bg-emerald-50 text-emerald-700 dark:border-emerald-400/80 dark:bg-emerald-950/70 dark:text-emerald-300',
    duePanel: 'bg-[rgba(255,255,255,0.32)] dark:bg-[rgba(0,0,0,0.18)] backdrop-blur-md',
    cyclePanel: 'bg-[rgba(255,255,255,0.32)] dark:bg-[rgba(0,0,0,0.18)] backdrop-blur-md',
  },
} as const;

function CardRow({card,onOpen,onEdit,onDelete}:{card:RouteCard;onOpen:string;onEdit:string;onDelete:()=>void}) {
  const duesStatus = duesStatusLabel(card);
  const statementGenerated = card.current_cycle_statement_generated === true;
  const statementAmountMinor = Number(card.current_cycle_statement_amount_minor ?? 0);
  const cardStatus = !statementGenerated
    ? 'due'
    : statementAmountMinor === 0
      ? 'zero'
      : 'generated';
  const status = statementGenerated
    ? duesStatus
    : { label: 'Bill not generated', color: 'text-red-700 dark:text-red-400' };
  const visual = cardStatusClasses[cardStatus];
  const cycleCountdown = getCycleCountdown(card.cycle_end);
  return <article className={`card-list-shell box-border rounded-2xl border border-slate-300/70 p-3 text-slate-900 shadow-sm shadow-slate-900/5 dark:border-white/10 dark:text-zinc-100 dark:shadow-none ${visual.card}`}> <div className="flex items-center gap-3"><Link to={onOpen} state={{cardOrigin:'card'}} className="flex min-w-0 flex-1 items-center gap-3 text-left"><span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border card-list-icon ${visual.icon}`}><CreditCard size={20}/></span><span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{card.name}</span><span className="mt-0.5 block truncate text-xs text-slate-600 dark:text-zinc-400">{card.bank_name}{card.last4 ? ` · •••• ${card.last4}` : ''}</span></span><ChevronRight size={18} className="shrink-0 text-slate-500 dark:text-zinc-400"/></Link><ModalLink to={onEdit} aria-label={`Edit ${card.name}`} className="rounded-xl p-2 text-slate-500 hover:bg-slate-200/70 dark:text-zinc-400 dark:hover:bg-zinc-800"><Pencil size={16}/></ModalLink><button type="button" onClick={onDelete} aria-label={`Delete or archive ${card.name}`} className="rounded-xl p-2 text-slate-500 hover:bg-red-100 hover:text-red-700 dark:text-zinc-400 dark:hover:bg-red-950 dark:hover:text-red-300"><Trash2 size={16}/></button></div><div className="mt-3 grid grid-cols-2 gap-2"><ModalLink to={card.latest_statement_id ? `/cards/${card.id}/statements/${card.latest_statement_id}` : `/cards/${card.id}`} state={{cardOrigin:"card"}} aria-label={`Open ${card.name} latest statement items`} className={`block min-w-0 rounded-xl border border-white/55 p-2 text-left shadow-sm shadow-slate-900/5 transition hover:border-violet-400/70 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 dark:border-white/10 dark:shadow-inner dark:shadow-black/20 ${visual.duePanel}`}><div className="text-sm font-bold">{money(card.dues_display_minor ?? card.dues_minor)}</div><div className={`mt-1 text-[10px] font-medium ${status.color}`}>Statement amount · {status.label}</div><div className="mt-1 text-[10px] text-slate-500 dark:text-zinc-400">View statement items</div></ModalLink><ModalLink to={`/cards/${card.id}`} state={{cardOrigin:"card"}} aria-label={`Open ${card.name} current statement`} className={`block min-w-0 rounded-xl border border-white/55 p-2 text-left shadow-sm shadow-slate-900/5 transition hover:border-violet-400/70 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 dark:border-white/10 dark:shadow-inner dark:shadow-black/20 ${visual.cyclePanel}`}><div className="text-sm font-bold">{money(card.current_minor)}</div><div className="mt-1 text-[10px] text-slate-600 dark:text-zinc-400">Current statement</div><div className="mt-1 text-[10px] text-slate-500 dark:text-zinc-400">{cycleCountdown} · View items</div></ModalLink></div></article>;
}


function getCycleCountdown(cycleEnd?: string) {
  if (!cycleEnd || !/^\d{4}-\d{2}-\d{2}$/.test(cycleEnd)) return 'Cycle end unavailable';
  const [year, month, day] = cycleEnd.split('-').map(Number);
  const end = Date.UTC(year, month - 1, day);
  const todayParts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(new Date()).split('-').map(Number);
  const today = Date.UTC(todayParts[0], todayParts[1] - 1, todayParts[2]);
  const days = Math.round((end - today) / 86400000);
  if (days === 0) return 'Cycle ends today';
  if (days === 1) return 'Cycle ends in 1 day';
  if (days > 1) return `Cycle ends in ${days} days`;
  return `Cycle ended ${Math.abs(days)} ${Math.abs(days) === 1 ? 'day' : 'days'} ago`;
}
