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
    case 'overdue': return { label: `Overdue ${card.dues_status_days || 0} ${card.dues_status_days === 1 ? 'day' : 'days'}`, color: 'text-red-400' };
    case 'due': return { label: card.dues_status_days === 0 ? 'Due today' : `Due in ${card.dues_status_days} ${card.dues_status_days === 1 ? 'day' : 'days'}`, color: 'text-amber-400' };
    case 'partially_paid': return { label: 'Partially paid', color: 'text-amber-400' };
    case 'fully_paid': { const paidDate = card.fully_paid_at ? new Date(String(card.fully_paid_at).replace(' ', 'T')) : null; const formatted = paidDate && !Number.isNaN(paidDate.getTime()) ? new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }).format(paidDate) : null; return { label: formatted ? `Fully paid on ${formatted}` : 'Fully paid', color: 'text-emerald-400' }; }
    default: return { label: 'No dues', color: 'text-neutral-400' };
  }
}

function CardRow({card,onOpen,onEdit,onDelete}:{card:RouteCard;onOpen:string;onEdit:string;onDelete:()=>void}) {
  const status = duesStatusLabel(card);
  // Border communicates whether the current-cycle statement exists and its bill amount.
  const statementGenerated = card.current_cycle_statement_generated === true;
  const statementAmountMinor = Number(card.current_cycle_statement_amount_minor ?? 0);
  // Use a restrained two-tone gradient for the card outline. The status colour
  // remains on the leading edge; the second tone keeps the opposite edge subtle.
  const gradientColors = !statementGenerated
    ? ['#EF4444', '#263449']
    : statementAmountMinor === 0
      ? ['#10B981', '#1E3A5F']
      : ['#F59E0B', '#263449'];
  const iconStatusColor = !statementGenerated
    ? 'card-list-icon-due'
    : statementAmountMinor === 0
      ? 'card-list-icon-zero'
      : 'card-list-icon-generated';
  const cycleCountdown = getCycleCountdown(card.cycle_end);
  return <article className="card-list-shell box-border rounded-2xl border-[1.5px] border-transparent bg-neutral-900 p-3" style={{ background: `linear-gradient(#171717, #171717) padding-box, linear-gradient(135deg, ${gradientColors[0]} 0%, ${gradientColors[1]} 100%) border-box` }}> <div className="flex items-center gap-3"><Link to={onOpen} state={{cardOrigin:'card'}} className="flex min-w-0 flex-1 items-center gap-3 text-left"><span className={`flex h-11 w-11 shrink-0 items-center justify-center card-list-icon ${iconStatusColor} rounded-2xl`}><CreditCard size={20}/></span><span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{card.name}</span><span className="mt-0.5 block truncate text-xs text-neutral-500">{card.bank_name}{card.last4 ? ` · •••• ${card.last4}` : ''}</span></span><ChevronRight size={18} className="shrink-0 text-neutral-500"/></Link><ModalLink to={onEdit} aria-label={`Edit ${card.name}`} className="rounded-xl p-2 text-neutral-400 hover:bg-neutral-800"><Pencil size={16}/></ModalLink><button type="button" onClick={onDelete} aria-label={`Delete or archive ${card.name}`} className="rounded-xl p-2 text-neutral-500 hover:bg-red-950 hover:text-red-300"><Trash2 size={16}/></button></div><div className="mt-3 grid grid-cols-2 gap-2"><div className="card-list-amount-panel rounded-xl bg-neutral-800 p-2"><div className="text-sm font-bold">{money(card.dues_display_minor ?? card.dues_minor)}</div><div className={`mt-1 text-[10px] font-medium ${status.color}`}>{status.label}</div></div><div className="card-list-cycle-panel rounded-xl bg-neutral-800 p-2"><div className="text-sm font-bold">{money(card.current_minor)}</div><div className="mt-1 text-[10px] text-neutral-400">{cycleCountdown}</div></div></div></article>;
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
