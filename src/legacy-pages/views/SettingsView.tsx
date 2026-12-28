import { useEffect, useState } from 'react';
import { DATE_FORMATS, DEFAULT_DATE_FORMAT, formatDateOnly, getDateFormat, isValidDateFormat } from '../../lib/date-utils';
import type { AppItem, Card, StateSetter } from './view-types';
import { Check, ChevronDown, CreditCard as CreditCardIcon, History, Info as InfoIcon, Settings as SettingsIcon, SlidersHorizontal as Sliders, Sun, Moon, Monitor, Smartphone, Globe, Wallet as WalletIcon, LogOut, UserRound, Eye, EyeOff, Cloud, RefreshCw, AlertTriangle } from 'lucide-react';
const formatDateExample = (format: string) => format.replace(/YYYY/g, '2026').replace(/YY/g, '26').replace(/MMMM/g, 'November').replace(/MMM/g, 'Nov').replace(/MM/g, '11').replace(/M/g, '11').replace(/DD/g, '16').replace(/D/g, '16');
type SettingsPageKey = 'overview' | 'financial' | 'experience' | 'storage' | 'account' | 'about';
const SETTINGS_PAGE_TITLES: Record<SettingsPageKey, string> = {
  overview: 'Settings',
  financial: 'Financial settings',
  experience: 'Display & interaction',
  storage: 'Storage',
  account: 'Account & security',
  about: 'About',
};
type Props = { [key: string]: any; page?: SettingsPageKey; activeCards: Card[]; apps: AppItem[]; categories: string[]; setCategories: StateSetter<string[]> };

export default function SettingsView(props: Props) {
  const page: SettingsPageKey = props.page || 'overview';
  const { Activity, Button, Download, Field, Modal, ModalLink, Pencil, Plus, Trash2, Wallet, X, activeCards, apps, budgetEditing, budgetInput, budgetMinor, budgetPct, busy, categories, currentSpend, dashboardMoney, density, modalDisplayMode, setModalDisplayMode, doInstall, editingAppId, editingAppName, editingCategory, editingCategoryName, goTab, inputClass, minorToRupees, navigate, newCategory, notify, rupeesToMinor, setBudgetEditing, setBudgetInput, setDensity, setEditingAppId, setEditingAppName, setEditingCategory, setEditingCategoryName, setNewCategory } = props;
  const { theme, setTheme, resolvedTheme, status, logOut, receiptStorageStatus, refreshReceiptStorageStatus } = props;
  const { outstandingDisplayMode, paymentAllocationPolicy } = props;
  const storageState = receiptStorageStatus?.state || 'unknown';
  const [dateFormat, setDateFormat] = useState(getDateFormat);
  const [customFormatActive, setCustomFormatActive] = useState(() => !DATE_FORMATS.includes(getDateFormat() as typeof DATE_FORMATS[number]));
  const [customDateFormat, setCustomDateFormat] = useState(() => DATE_FORMATS.includes(getDateFormat() as typeof DATE_FORMATS[number]) ? '' : getDateFormat());
  const [passwordFormOpen, setPasswordFormOpen] = useState(false);
  const [dateFormatPickerOpen, setDateFormatPickerOpen] = useState(false);
  const [formPreferencePicker, setFormPreferencePicker] = useState<'card' | 'method' | 'app' | null>(null);
  const [duesDisplayMode, setDuesDisplayMode] = useState<'dues' | 'all'>(() => {
    try {
      return localStorage.getItem('ccm-dashboard-dues-display-mode') === 'all' ? 'all' : 'dues';
    } catch {
      return 'dues';
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem('ccm-dashboard-dues-display-mode', duesDisplayMode);
    } catch {
      // Keep the preference for this session if browser storage is unavailable.
    }
  }, [duesDisplayMode]);
  useEffect(() => { try { localStorage.setItem('ccm-date-format', dateFormat); } catch { /* Keep the in-memory preference if storage is unavailable. */ } }, [dateFormat]);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [passwordBusy, setPasswordBusy] = useState(false);
  const [passwordError, setPasswordError] = useState('');
  const [passwordSuccess, setPasswordSuccess] = useState('');
  const changePassword = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setPasswordError(''); setPasswordSuccess('');
    if (newPassword.length < 10) { setPasswordError('New password must be at least 10 characters.'); return; }
    if (newPassword !== confirmPassword) { setPasswordError('New password and confirmation do not match.'); return; }
    setPasswordBusy(true);
    try { await props.request('change-password', 'POST', { current_password: currentPassword, new_password: newPassword }); setCurrentPassword(''); setNewPassword(''); setConfirmPassword(''); setPasswordFormOpen(false); setPasswordSuccess('Password changed successfully. Other active sessions have been signed out.'); }
    catch (error) { setPasswordError(error instanceof Error ? error.message : 'Unable to change password.'); }
    finally { setPasswordBusy(false); }
  };
  return (
    <div className="settings-screen">
      {page === 'overview' && (
        <>
      <div className="settings-page-intro">
        <div className="settings-page-icon"><SettingsIcon size={22}/></div>
        <div className="min-w-0 flex-1">
          <h2 className="text-xl font-bold tracking-tight">Settings</h2>
          <p className="mt-1 text-sm text-neutral-500">Personalize your finance workspace.</p>
        </div>
      </div>

      <div className="settings-section-label">PERSONALIZATION</div>
      <details id="appearance" name="settings-section" className="settings-accordion" open>
        <summary className="settings-accordion-summary">
          <span className="settings-row-icon"><Sun size={19}/></span>
          <span className="min-w-0 flex-1"><span className="block text-sm font-semibold">Appearance</span><span className="mt-0.5 block text-xs text-neutral-500">Theme and visual preferences</span></span>
          <ChevronDown size={18} className="settings-chevron"/>
        </summary>
        <div className="settings-accordion-content"><section className="settings-detail-card">
  <p className="mb-3 text-xs text-neutral-500">Choose how Cred-Book looks on this device.</p>
  <div className="grid grid-cols-3 gap-2" role="group" aria-label="Application theme">
    <button type="button" onClick={()=>setTheme('light')} aria-pressed={theme==='light'} className={`settings-choice ${theme==='light'?'settings-choice-active':''}`}><Sun size={18}/><span>Light</span>{theme==='light'&&<Check size={16}/>}</button>
    <button type="button" onClick={()=>setTheme('dark')} aria-pressed={theme==='dark'} className={`settings-choice ${theme==='dark'?'settings-choice-active':''}`}><Moon size={18}/><span>Dark</span>{theme==='dark'&&<Check size={16}/>}</button>
    <button type="button" onClick={()=>setTheme('system')} aria-pressed={theme==='system'} className={`settings-choice ${theme==='system'?'settings-choice-active':''}`}><Monitor size={18}/><span>System</span>{theme==='system'&&<Check size={16}/>}</button>
  </div>
</section></div>
      </details>

      <section className="rounded-3xl border border-neutral-800 bg-neutral-900 p-4">
        <div className="mb-3"><h2 className="font-semibold">Date format</h2><p className="mt-1 text-xs leading-5 text-neutral-500">Choose how calendar dates appear throughout the app and in Excel/PDF exports. Stored dates and date calculations are not changed.</p></div>
        <div className="block text-xs font-semibold text-neutral-400">Display format
          <button type="button" aria-haspopup="dialog" aria-expanded={dateFormatPickerOpen} onClick={() => setDateFormatPickerOpen(true)} className="mt-1 flex min-h-12 w-full items-center justify-between gap-3 rounded-xl border border-neutral-700 bg-neutral-950 px-3 py-3 text-left text-sm font-medium text-neutral-100 transition hover:border-violet-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500">
            <span className="min-w-0">{customFormatActive ? `Custom format · ${customDateFormat || 'Not configured'}` : `${dateFormat} · ${formatDateExample(dateFormat)}`}</span><ChevronDown size={18} className="shrink-0 text-neutral-400"/>
          </button>
        </div>
        {dateFormatPickerOpen && <Modal title="Choose date format" onClose={() => setDateFormatPickerOpen(false)}>
          <div className="space-y-2">
            {DATE_FORMATS.map(format => <button key={format} type="button" onClick={() => { setDateFormat(format); setCustomFormatActive(false); setDateFormatPickerOpen(false); }} className={`flex min-h-14 w-full items-center justify-between gap-3 rounded-xl border p-3 text-left transition ${!customFormatActive && dateFormat === format ? 'border-violet-500 bg-violet-500/10' : 'border-neutral-800 bg-neutral-900 hover:border-neutral-700'}`}><span className="min-w-0 text-sm font-medium">{format} <span className="text-neutral-400">· {formatDateExample(format)}</span></span>{!customFormatActive && dateFormat === format && <Check size={18} className={`shrink-0 ${resolvedTheme === 'light' ? 'text-violet-800' : 'text-violet-300'}`}/>}</button>)}
            <button type="button" onClick={() => { setCustomFormatActive(true); setDateFormatPickerOpen(false); }} className={`flex min-h-14 w-full items-center justify-between gap-3 rounded-xl border p-3 text-left transition ${customFormatActive ? 'border-violet-500 bg-violet-500/10' : 'border-neutral-800 bg-neutral-900 hover:border-neutral-700'}`}><span className="text-sm font-semibold">Custom format</span>{customFormatActive && <Check size={18} className={`shrink-0 ${resolvedTheme === 'light' ? 'text-violet-800' : 'text-violet-300'}`}/>}</button>
          </div>
        </Modal>}
        {customFormatActive && <label className="mt-3 block text-xs font-semibold text-neutral-400">Custom format<input value={customDateFormat} onChange={event => { setCustomDateFormat(event.target.value); if (isValidDateFormat(event.target.value)) setDateFormat(event.target.value); }} placeholder="e.g. DD.MM.YYYY" maxLength={40} className="mt-1 w-full rounded-xl border border-neutral-700 bg-neutral-950 px-3 py-3 text-sm text-neutral-100"/><span className="mt-1 block font-normal text-neutral-500">Supported tokens: YYYY, YY, MMMM, MMM, MM, M, DD and D. Example: DD MMM YYYY.</span>{customDateFormat && !isValidDateFormat(customDateFormat) && <span role="alert" className="mt-1 block text-red-400">Invalid format. Use supported date tokens and separators.</span>}</label>}
        <p className="mt-3 text-xs text-neutral-500">Preview: <strong className="text-neutral-200">{formatDateOnly('2026-11-16', dateFormat)}</strong> is the current preview. Recommended default: {DEFAULT_DATE_FORMAT}. CSV exports use ISO dates (YYYY-MM-DD) for spreadsheet compatibility.</p>
      </section>


      <div className="mt-5 space-y-3">
        <div className="settings-section-label">MORE SETTINGS</div>
        {[
          { href: '/settings/financial', title: 'Financial settings', description: 'Cards, budgets, categories and payment rules', icon: CreditCardIcon },
          { href: '/settings/experience', title: 'Display & interaction', description: 'Display density and modal behaviour', icon: Sliders },
          { href: '/settings/storage', title: 'Storage', description: 'Receipt storage status and diagnostics', icon: Cloud },
          { href: '/settings/account', title: 'Account & security', description: 'Account information and password', icon: UserRound },
          { href: '/settings/about', title: 'About', description: 'Application information and installation', icon: InfoIcon },
        ].map(item => { const Icon = item.icon; return <button key={item.href} type="button" onClick={() => navigate(item.href)} className="settings-navigation-row flex w-full items-center gap-3 rounded-2xl border border-neutral-800 bg-neutral-900 p-4 text-left transition hover:border-violet-500/60"><span className="settings-row-icon"><Icon size={19}/></span><span className="min-w-0 flex-1"><span className="block text-sm font-semibold">{item.title}</span><span className="mt-0.5 block text-xs text-neutral-500">{item.description}</span></span><ChevronDown size={18} className="-rotate-90 text-neutral-500"/></button>; })}
      </div>
        </>
      )}
      {page === 'financial' && (
        <>
      <div className="settings-page-intro">
        <button type="button" onClick={() => navigate('/settings')} aria-label="Back to Settings" className="settings-page-icon"><ChevronDown size={22} className="rotate-90"/></button>
        <div className="min-w-0 flex-1">
          <h2 className="text-xl font-bold tracking-tight">{SETTINGS_PAGE_TITLES[page]}</h2>
          <p className="mt-1 text-sm text-neutral-500">Manage this group of preferences.</p>
        </div>
      </div>
      <div className="settings-section-label">FINANCIAL SETTINGS</div>
      <details id="financial-settings" name="settings-section" className="settings-accordion">
        <summary className="settings-accordion-summary">
          <span className="settings-row-icon"><CreditCardIcon size={19}/></span>
          <span className="min-w-0 flex-1"><span className="block text-sm font-semibold">Cards & budgets</span><span className="mt-0.5 block text-xs text-neutral-500">Credit cards and billing-cycle budget</span></span>
          <ChevronDown size={18} className="settings-chevron"/>
        </summary>
        <div className="settings-accordion-content"><section id="card-management" className="mb-4 rounded-3xl border border-neutral-800 bg-neutral-900 p-4"><div className="mb-3 flex items-center justify-between gap-3"><div><h2 className="font-bold">Credit cards</h2><p className="text-xs text-neutral-500">Add a card or update an existing card</p></div><ModalLink to="/cards/new" className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-2xl bg-violet-600 px-4 py-2.5 text-sm font-semibold text-white"><Plus size={15}/> <span className="whitespace-nowrap">Add Card</span></ModalLink></div>{activeCards.length===0?<p className="text-sm text-neutral-500">No active cards yet. Use Add Card to get started.</p>:<div className="space-y-2">{activeCards.map(card=><div key={card.id} className="flex items-center gap-3 border-t border-neutral-800 pt-3"><div className="min-w-0 flex-1"><div className="truncate text-sm font-medium">{card.name}</div><div className="text-xs text-neutral-500">{card.bank_name}{card.last4?` •••• ${card.last4}`:''}</div></div><ModalLink to={`/cards/${card.id}/edit`} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-2xl border border-neutral-700 px-4 py-2.5 text-sm font-semibold"><Pencil size={14}/> Edit</ModalLink><button type="button" aria-label={`Delete or archive ${card.name}`} onClick={()=>void props.deleteCardFromRoute(card)} className="rounded-xl p-2 text-neutral-500 hover:bg-red-950 hover:text-red-300"><Trash2 size={16}/></button></div>)}</div>}</section><section id="budget-setting" className="mb-4 rounded-3xl border border-neutral-800 bg-neutral-900 p-4"><div className="mb-3 flex items-center gap-3"><div className="budget-icon flex h-10 w-10 items-center justify-center rounded-2xl bg-violet-600/20 text-violet-200"><Activity size={20}/></div><div><h2 className="font-bold">Billing-cycle budget</h2><p className="text-xs text-neutral-500">Dashboard progress uses combined active-cycle spending</p></div></div>{!budgetEditing?<div className="flex items-center gap-3"><div className="min-w-0 flex-1"><div className="text-xs text-neutral-500">Budget amount (₹)</div><div className="mt-1 text-xl font-bold tabular-nums">{budgetMinor>0?dashboardMoney(budgetMinor):'Not set'}</div><div className="mt-1 text-xs text-neutral-500">Current cycle total: {dashboardMoney(currentSpend)}</div></div><Button onClick={()=>{setBudgetInput(budgetMinor?minorToRupees(budgetMinor):'');setBudgetEditing(true)}}><Pencil size={15}/> Edit</Button></div>:<form className="space-y-3" onSubmit={e=>{e.preventDefault();void (async()=>{const amt=budgetInput.trim()?rupeesToMinor(budgetInput):0;if(!Number.isFinite(amt)||amt<0){notify('Enter a valid budget amount.','error');return}if(await props.saveBudgetSetting(amt))setBudgetEditing(false)})()}}><Field label="Budget amount (₹)"><div className="relative"><span className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-500">₹</span><input className={`${inputClass} pl-8`} type="number" min="0" step="0.01" value={budgetInput} onChange={e=>setBudgetInput(e.target.value)} placeholder="Set your budget" autoFocus/></div></Field><div className="flex items-center justify-between text-xs text-neutral-500"><span>Current cycle total: {dashboardMoney(currentSpend)}</span><span>{budgetMinor>0?`${budgetPct.toFixed(1)}% used`:'No budget set'}</span></div><div className="flex gap-2"><Button type="submit" disabled={busy} className="flex-1"><Check size={16}/> Save budget</Button><Button variant="secondary" disabled={busy} onClick={()=>{setBudgetInput(budgetMinor?minorToRupees(budgetMinor):'');setBudgetEditing(false)}}>Cancel</Button></div></form>}</section></div>
      </details>
      <section className="mb-4 rounded-3xl border border-neutral-800 bg-neutral-900 p-4">
        <div className="mb-3"><h2 className="font-bold">Form selection preferences</h2><p className="mt-1 text-xs leading-5 text-neutral-500">Choose values to preselect when adding records. You can still change them in each form. Last-used selections are remembered on this device.</p></div>
        <div className="space-y-3">
          <div><h3 className="mb-2 text-sm font-semibold">Add Transaction</h3>
            <Field label="Default card"><button type="button" aria-haspopup="dialog" onClick={()=>setFormPreferencePicker('card')} className="flex w-full min-w-0 items-center gap-3 rounded-xl border border-neutral-800 bg-neutral-900 px-3 py-2.5 text-left hover:border-neutral-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500">{props.defaultTransactionCardId==null?<History size={19} className="shrink-0 text-neutral-400"/>:<CreditCardIcon size={19} className="shrink-0 text-violet-300"/>}<span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{props.defaultTransactionCardId==null?'Use last used card':(activeCards.find((item:Card)=>item.id===props.defaultTransactionCardId)?.name||'Use last used card')}</span><span className="block truncate text-[11px] text-neutral-500">{props.defaultTransactionCardId==null?'Last used selection':(activeCards.find((item:Card)=>item.id===props.defaultTransactionCardId)?.bank_name||'Credit card')}</span></span><ChevronDown size={16} className="shrink-0 text-neutral-500"/></button></Field>
            <div className="mt-2"><Field label="Default payment method"><button type="button" aria-haspopup="dialog" onClick={()=>setFormPreferencePicker('method')} className="flex w-full min-w-0 items-center gap-3 rounded-xl border border-neutral-800 bg-neutral-900 px-3 py-2.5 text-left hover:border-neutral-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500">{!props.defaultTransactionPaymentMethod?<History size={19} className="shrink-0 text-neutral-400"/>:props.defaultTransactionPaymentMethod==='upi'?<Smartphone size={19} className="shrink-0 text-neutral-400"/>:props.defaultTransactionPaymentMethod==='online'?<Globe size={19} className="shrink-0 text-neutral-400"/>:<CreditCardIcon size={19} className="shrink-0 text-neutral-400"/>}<span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{({upi:'UPI',online:'Online',swipe:'Swipe'} as Record<string,string>)[props.defaultTransactionPaymentMethod||'']||'Use last used method'}</span><span className="block truncate text-[11px] text-neutral-500">{props.defaultTransactionPaymentMethod?'Choose method':'Last used selection'}</span></span><ChevronDown size={16} className="shrink-0 text-neutral-500"/></button></Field></div>
          </div>
          <div className="mt-2"><Field label="Default UPI app"><button type="button" aria-haspopup="dialog" onClick={()=>setFormPreferencePicker('app')} className="flex w-full min-w-0 items-center gap-3 rounded-xl border border-neutral-800 bg-neutral-900 px-3 py-2.5 text-left hover:border-neutral-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500">{props.defaultTransactionUpiAppId==null?<History size={19} className="shrink-0 text-neutral-400"/>:<Smartphone size={19} className="shrink-0 text-neutral-400"/>}<span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{props.defaultTransactionUpiAppId==null?'Use last used app':(apps.find((item:any)=>item.active&&item.id===props.defaultTransactionUpiAppId)?.name||'Use last used app')}</span><span className="block truncate text-[11px] text-neutral-500">{props.defaultTransactionUpiAppId==null?'Last used selection':'UPI app'}</span></span><ChevronDown size={16} className="shrink-0 text-neutral-500"/></button></Field></div>
        </div>
        {formPreferencePicker==='card'&&<Modal title="Default card" onClose={()=>setFormPreferencePicker(null)} adaptivePicker><div className="picker-option-list space-y-1">{[{id:null,label:'Use last used card'},...activeCards.map((card:Card)=>({id:card.id,label:`${card.name} · ${card.bank_name}`}))].map(option=>{const selected=props.defaultTransactionCardId===option.id;return <button key={option.id??'last-used'} type="button" onClick={()=>{void props.saveDefaultTransactionCard(option.id);setFormPreferencePicker(null)}} className={`flex min-h-14 w-full items-center gap-3 rounded-xl border p-3 text-left text-sm transition ${selected?'border-violet-500 bg-violet-500/10':'border-neutral-800 bg-neutral-900 hover:border-neutral-700'}`}><>{option.id==null?<History size={19} className={`shrink-0 ${selected?'text-violet-300':'text-neutral-400'}`}/>:<CreditCardIcon size={19} className={`shrink-0 ${selected?'text-violet-300':'text-neutral-400'}`}/>}</><span className="min-w-0 flex-1">{option.label}</span>{selected&&<Check size={18} className="shrink-0 text-violet-300"/>}</button>})}</div></Modal>}
        {formPreferencePicker==='method'&&<Modal title="Default payment method" onClose={()=>setFormPreferencePicker(null)} adaptivePicker><div className="picker-option-list space-y-1">{[{value:null,label:'Use last used method'},{value:'upi',label:'UPI'},{value:'online',label:'Online'},{value:'swipe',label:'Swipe'}].map(option=>{const selected=props.defaultTransactionPaymentMethod===option.value;const MethodIcon=option.value==null?History:option.value==='upi'?Smartphone:option.value==='online'?Globe:CreditCardIcon;return <button key={option.value??'last-used'} type="button" onClick={()=>{void props.saveDefaultTransactionPaymentMethod(option.value);setFormPreferencePicker(null)}} className={`flex min-h-14 w-full items-center gap-3 rounded-xl border p-3 text-left text-sm transition ${selected?'border-violet-500 bg-violet-500/10':'border-neutral-800 bg-neutral-900 hover:border-neutral-700'}`}><MethodIcon size={19} className={`shrink-0 ${selected?'text-violet-300':'text-neutral-400'}`}/><span className="min-w-0 flex-1">{option.label}</span>{selected&&<Check size={18} className="shrink-0 text-violet-300"/>}</button>})}</div></Modal>}
        {formPreferencePicker==='app'&&<Modal title="Default UPI app" onClose={()=>setFormPreferencePicker(null)} adaptivePicker><div className="picker-option-list space-y-1">{[{id:null,label:'Use last used app'},...apps.filter((app:any)=>app.active).map((app:any)=>({id:app.id,label:app.name}))].map(option=>{const selected=props.defaultTransactionUpiAppId===option.id;return <button key={option.id??'last-used'} type="button" onClick={()=>{void props.saveDefaultTransactionUpiApp(option.id);setFormPreferencePicker(null)}} className={`flex min-h-14 w-full items-center gap-3 rounded-xl border p-3 text-left text-sm transition ${selected?'border-violet-500 bg-violet-500/10':'border-neutral-800 bg-neutral-900 hover:border-neutral-700'}`}><>{option.id==null?<History size={19} className={`shrink-0 ${selected?'text-violet-300':'text-neutral-400'}`}/>:<Smartphone size={19} className={`shrink-0 ${selected?'text-violet-300':'text-neutral-400'}`}/>}</><span className="min-w-0 flex-1">{option.label}</span>{selected&&<Check size={18} className="shrink-0 text-violet-300"/>}</button>})}</div></Modal>}
      </section>

      <details id="categories-payment-apps" name="settings-section" className="settings-accordion">
        <summary className="settings-accordion-summary">
          <span className="settings-row-icon"><WalletIcon size={19}/></span>
          <span className="min-w-0 flex-1"><span className="block text-sm font-semibold">Categories & payment apps</span><span className="mt-0.5 block text-xs text-neutral-500">Manage expense categories and UPI apps</span></span>
          <ChevronDown size={18} className="settings-chevron"/>
        </summary>
        <div className="settings-accordion-content"><section className="mb-4 rounded-3xl border border-neutral-800 bg-neutral-900 p-4"><div className="mb-3"><h2 className="font-bold">UPI applications</h2><p className="text-xs text-neutral-500">Manage app names used for transactions</p></div><div className="mb-3"><Button onClick={()=>navigate('/upi-apps/new')}><Plus size={15}/> Add UPI application</Button></div>{apps.length===0?<p className="text-sm text-neutral-500">Add a UPI application when you first need one.</p>:apps.map(app=><div key={app.id} className="flex items-center gap-2 border-t border-neutral-800 py-2.5">{editingAppId===app.id?<><input aria-label={`Edit ${app.name}`} autoFocus className="min-w-0 flex-1 rounded-xl border border-neutral-700 bg-neutral-950 px-3 py-2 text-sm text-neutral-100 outline-none focus:border-violet-500" value={editingAppName} maxLength={80} onChange={e=>setEditingAppName(e.target.value)} onKeyDown={e=>{if(e.key==='Escape'){setEditingAppId(null);setEditingAppName('')}if(e.key==='Enter'){e.preventDefault();const name=editingAppName.trim();if(!name){notify('Application name is required.','error');return}void (async()=>{if(await props.saveUpiApp(name,app.id)){setEditingAppId(null);setEditingAppName('');navigate('/settings')}})()}}}/><button type="button" disabled={busy||!editingAppName.trim()} onClick={()=>{const name=editingAppName.trim();if(!name)return;void (async()=>{if(await props.saveUpiApp(name,app.id)){setEditingAppId(null);setEditingAppName('');navigate('/settings')}})()}} className="rounded-xl p-2 text-emerald-300 hover:bg-emerald-950 disabled:opacity-40" aria-label={`Save ${app.name}`} title="Save changes"><Check size={17}/></button><button type="button" disabled={busy} onClick={()=>{setEditingAppId(null);setEditingAppName('');navigate('/settings')}} className="rounded-xl p-2 text-neutral-400 hover:bg-neutral-800" aria-label="Cancel editing" title="Cancel"><X size={17}/></button></>:<><div className="min-w-0 flex-1"><button type="button" onClick={()=>navigate(`/upi-apps/${app.id}`)} className={`min-w-0 flex-1 truncate text-left text-sm ${app.active?'text-neutral-200':'text-neutral-600 line-through'}`}>{app.name}{!app.active?' (inactive)':''}</button></div><button type="button" disabled={busy} onClick={()=>navigate(`/upi-apps/${app.id}/edit`)} className="rounded-xl p-2 text-neutral-400 hover:bg-neutral-800 hover:text-violet-200" aria-label={`Edit ${app.name}`} title="Edit app name"><Pencil size={16}/></button>{app.active===1&&<button type="button" disabled={busy} onClick={()=>{if(confirm(`Deactivate ${app.name}? Historical transactions retain the app name.`))void props.deactivateUpiApp(app.id)}} className="rounded-xl p-2 text-neutral-500 hover:bg-red-950 hover:text-red-300" aria-label={`Deactivate ${app.name}`} title="Deactivate app"><Trash2 size={16}/></button>}</>}</div>)}</section><section className="mb-4 rounded-3xl border border-neutral-800 bg-neutral-900 p-4"><div className="mb-3 flex items-center justify-between gap-3"><div><h2 className="font-bold">Categories</h2><p className="text-xs text-neutral-500">Manage categories available when recording expenses</p></div></div><form className="mb-3 flex gap-2" onSubmit={e=>{e.preventDefault();const name=newCategory.trim();if(!name)return;if(categories.some(c=>c.toLowerCase()===name.toLowerCase())){notify('That category already exists.','error');return}const next=[...categories,name];void (async()=>{if(await props.saveCategoriesSetting(next))setNewCategory('')})()}}><input className="min-w-0 flex-1 rounded-xl border border-neutral-700 bg-neutral-950 px-3 py-2 text-sm" value={newCategory} onChange={e=>setNewCategory(e.target.value)} placeholder="Add category" maxLength={50}/><Button type="submit" disabled={busy||!newCategory.trim()}><Plus size={15}/> Add</Button></form>{categories.map(category=><div key={category} className="flex items-center gap-2 border-t border-neutral-800 py-2">{editingCategory===category?<><input autoFocus className="min-w-0 flex-1 rounded-xl border border-neutral-700 bg-neutral-950 px-3 py-2 text-sm" value={editingCategoryName} maxLength={50} onChange={e=>setEditingCategoryName(e.target.value)} onKeyDown={e=>{if(e.key==='Escape'){setEditingCategory(null);setEditingCategoryName('')}if(e.key==='Enter'){e.preventDefault();const name=editingCategoryName.trim();if(!name)return;const next=categories.map(c=>c===category?name:c);if(new Set(next.map(c=>c.toLowerCase())).size!==next.length){notify('That category already exists.','error');return}void (async()=>{if(await props.saveCategoriesSetting(next)){setEditingCategory(null);setEditingCategoryName('')}})()}}}/><button type="button" disabled={busy||!editingCategoryName.trim()} onClick={()=>{const name=editingCategoryName.trim();if(!name)return;const next=categories.map(c=>c===category?name:c);if(new Set(next.map(c=>c.toLowerCase())).size!==next.length){notify('That category already exists.','error');return}void (async()=>{if(await props.saveCategoriesSetting(next)){setEditingCategory(null);setEditingCategoryName('')}})()}} className="rounded-xl p-2 text-emerald-300" aria-label="Save category"><Check size={17}/></button><button type="button" onClick={()=>{setEditingCategory(null);setEditingCategoryName('')}} className="rounded-xl p-2 text-neutral-400" aria-label="Cancel category edit"><X size={17}/></button></>:<><span className="min-w-0 flex-1 truncate text-sm">{category}</span><button type="button" onClick={()=>{setEditingCategory(category);setEditingCategoryName(category)}} className="rounded-xl p-2 text-neutral-400 hover:text-violet-200" aria-label={`Edit ${category}`}><Pencil size={16}/></button><button type="button" disabled={busy} onClick={()=>{if(categories.length<=1){notify('Keep at least one category.','error');return}if(confirm(`Remove category “${category}” from the available list? Existing transactions will retain their saved category.`)){const next=categories.filter(c=>c!==category);void props.saveCategoriesSetting(next)}}} className="rounded-xl p-2 text-neutral-500 hover:text-red-300" aria-label={`Remove ${category}`}><Trash2 size={16}/></button></>}</div>)}</section></div>
      </details>

      <div className="settings-section-label">ACCOUNTING PREFERENCES</div>
      <section className="mb-4 rounded-3xl border border-neutral-800 bg-neutral-900 p-4"><h2 className="font-bold">Outstanding bill display</h2><p className="mt-1 text-xs leading-5 text-neutral-500">Choose whether unpaid bills show the selected month's statements, all historical outstanding, or both figures separately. This preference does not change payment allocations.</p><div className="mt-3 space-y-2">{[{value:'monthly',label:'Monthly outstanding only'},{value:'historical',label:'Historical carry-forward outstanding'},{value:'both',label:'Both separately'}].map(option=><label key={option.value} className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3 ${outstandingDisplayMode===option.value?'border-violet-500 bg-violet-500/10':'border-neutral-700 bg-neutral-950'}`}><input type="radio" name="outstanding-display-mode" checked={outstandingDisplayMode===option.value} onChange={()=>void props.saveOutstandingDisplaySetting(option.value)} className="accent-violet-500"/><span className="text-sm font-medium">{option.label}</span></label>)}</div></section>
      <section className="mb-4 rounded-3xl border border-neutral-800 bg-neutral-900 p-4"><h2 className="font-bold">Payment allocation</h2><p className="mt-1 text-xs leading-5 text-neutral-500">Choose which statements can receive a payment. Changing this setting rebuilds payment allocations and may change historical outstanding balances; original payments and statements remain unchanged.</p><div className="mt-3 space-y-2">{[{value:'generated_by_payment_date',label:'FIFO restricted by payment date',description:'Only statements generated on or before the payment date can receive it.'},{value:'all_fifo',label:'FIFO across all statements',description:'Allocate to the oldest outstanding statement, including statements generated later.'}].map(option=><label key={option.value} className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 ${paymentAllocationPolicy===option.value?'border-violet-500 bg-violet-500/10':'border-neutral-700 bg-neutral-950'}`}><input type="radio" name="payment-allocation-policy" checked={paymentAllocationPolicy===option.value} onChange={()=>{if(paymentAllocationPolicy===option.value)return;if(!confirm('Changing payment allocation policy will rebuild allocations for all active payments. Statement balances may change. Continue?'))return;void props.savePaymentAllocationSetting(option.value)}} className="mt-1 accent-violet-500"/><span><span className="block text-sm font-semibold">{option.label}</span><span className="mt-1 block text-xs leading-5 text-neutral-500">{option.description}</span></span></label>)}</div></section>

        </>
      )}
      {page === 'experience' && (
        <>
      <div className="settings-page-intro">
        <button type="button" onClick={() => navigate('/settings')} aria-label="Back to Settings" className="settings-page-icon"><ChevronDown size={22} className="rotate-90"/></button>
        <div className="min-w-0 flex-1">
          <h2 className="text-xl font-bold tracking-tight">{SETTINGS_PAGE_TITLES[page]}</h2>
          <p className="mt-1 text-sm text-neutral-500">Manage this group of preferences.</p>
        </div>
      </div>
      <div className="settings-section-label">DASHBOARD PREFERENCES</div>
      <section className="mb-4 rounded-3xl border border-neutral-800 bg-neutral-900 p-4">
        <h2 className="font-bold">Dues Bill display</h2>
        <p className="mt-1 text-xs leading-5 text-neutral-500">Choose which cards appear in the Dashboard's Dues Bill section.</p>
        <div className="mt-3 space-y-2">
          <label className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3 ${duesDisplayMode === 'dues' ? 'border-violet-500 bg-violet-500/10' : 'border-neutral-700 bg-neutral-950'}`}>
            <input type="radio" name="dashboard-dues-display-mode" value="dues" checked={duesDisplayMode === 'dues'} onChange={() => setDuesDisplayMode('dues')} className="accent-violet-500"/>
            <span className="text-sm font-medium">Only Dues Cards</span>
          </label>
          <label className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3 ${duesDisplayMode === 'all' ? 'border-violet-500 bg-violet-500/10' : 'border-neutral-700 bg-neutral-950'}`}>
            <input type="radio" name="dashboard-dues-display-mode" value="all" checked={duesDisplayMode === 'all'} onChange={() => setDuesDisplayMode('all')} className="accent-violet-500"/>
            <span className="text-sm font-medium">All Cards</span>
          </label>
        </div>
      </section>
      <div className="settings-section-label">APP PREFERENCES</div>
      <details id="app-preferences" name="settings-section" className="settings-accordion">
        <summary className="settings-accordion-summary">
          <span className="settings-row-icon"><Sliders size={19}/></span>
          <span className="min-w-0 flex-1"><span className="block text-sm font-semibold">Display & interaction</span><span className="mt-0.5 block text-xs text-neutral-500">Density and modal behaviour</span></span>
          <ChevronDown size={18} className="settings-chevron"/>
        </summary>
        <div className="settings-accordion-content"><section className="mb-4 rounded-3xl border border-neutral-800 bg-neutral-900 p-4"><h2 className="font-bold">Display density</h2><p className="mt-1 text-xs text-neutral-500">Choose how much fits on screen.</p><div className="mt-3 grid grid-cols-2 gap-2"><button onClick={()=>setDensity('compact')} className={`density-option rounded-xl border p-3 text-sm font-semibold ${density==='compact'?'border-violet-500 bg-violet-500/15 text-violet-200':'border-neutral-700 bg-neutral-950 text-neutral-300'}`}>Compact</button><button onClick={()=>setDensity('comfortable')} className={`rounded-xl border p-3 text-sm font-semibold ${density==='comfortable'?'border-violet-500 bg-violet-500/15 text-violet-200':'border-neutral-700 bg-neutral-950 text-neutral-300'}`}>Comfortable</button></div></section><section className="mb-4 rounded-3xl border border-neutral-800 bg-neutral-900 p-4"><div className="flex items-start gap-3"><div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-violet-500/15 text-violet-300"><Sliders size={19}/></div><div><h2 className="font-bold">Modal & page display</h2><p className="mt-1 text-xs leading-5 text-neutral-500">One preference controls how transaction details and edit screens open throughout the app.</p></div></div><div className="mt-3 space-y-2"><label className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 ${modalDisplayMode==='modal'?'border-violet-500 bg-violet-500/10':'border-neutral-700 bg-neutral-950'}`}><input type="radio" name="modal-display-mode" value="modal" checked={modalDisplayMode==='modal'} onChange={()=>setModalDisplayMode('modal')} className="mt-1 accent-violet-500"/><span><span className="block text-sm font-semibold">Open as modal <span className="ml-1 text-[10px] font-bold uppercase tracking-wide text-violet-300">Recommended</span></span><span className="mt-0.5 block text-xs leading-5 text-neutral-500">Details and edit forms appear over the current screen. Direct links use the Transactions screen as their background.</span></span></label><label className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 ${modalDisplayMode==='full-page'?'border-violet-500 bg-violet-500/10':'border-neutral-700 bg-neutral-950'}`}><input type="radio" name="modal-display-mode" value="full-page" checked={modalDisplayMode==='full-page'} onChange={()=>setModalDisplayMode('full-page')} className="mt-1 accent-violet-500"/><span><span className="block text-sm font-semibold">Open as full page</span><span className="mt-0.5 block text-xs leading-5 text-neutral-500">Details and edit forms replace the current screen and use normal page navigation.</span></span></label></div><p className="mt-3 text-[11px] leading-4 text-neutral-600">This setting applies consistently to transaction details and transaction editing. Other application dialogs retain their own modal behaviour.</p></section></div>
      </details>

        </>
      )}
      {page === 'storage' && (
        <>
      <div className="settings-page-intro">
        <button type="button" onClick={() => navigate('/settings')} aria-label="Back to Settings" className="settings-page-icon"><ChevronDown size={22} className="rotate-90"/></button>
        <div className="min-w-0 flex-1">
          <h2 className="text-xl font-bold tracking-tight">{SETTINGS_PAGE_TITLES[page]}</h2>
          <p className="mt-1 text-sm text-neutral-500">Manage this group of preferences.</p>
        </div>
      </div>
      <div className="settings-section-label">STORAGE</div>
      <section className="receipt-storage-card rounded-3xl border p-4" aria-labelledby="receipt-storage-heading">
        <div className="flex items-start gap-3">
          <div className="settings-feature-icon flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl"><Cloud size={19} strokeWidth={2.2}/></div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2"><h2 id="receipt-storage-heading" className="receipt-storage-title font-semibold">Receipt storage</h2>
              <span className={`receipt-storage-status rounded-full px-2 py-1 text-[10px] font-bold ${storageState==='available'?'is-available':storageState==='checking'?'is-checking':'is-warning'}`}>{storageState==='available'?'Bucket reachable':storageState==='checking'?'Checking…':storageState==='unconfigured'?'Not configured':storageState==='unreachable'?'Unreachable':'Unknown'}</span>
            </div>
            <p className="receipt-storage-description mt-1 text-xs leading-5">{receiptStorageStatus?.message || 'Receipt storage status is not available.'}</p>
          </div>
        </div>
        {storageState!=='available'&&<div className="receipt-storage-followup receipt-storage-warning mt-3 rounded-xl border p-3"><div className="receipt-storage-warning-copy flex items-start gap-2 text-xs leading-5"><AlertTriangle size={15} className="mt-0.5 shrink-0"/><span>Image receipt uploads and previews may not work until the private Cloudflare R2 bucket is configured and reachable. Set the required server-side environment variables in your local environment or Vercel project settings.</span></div>
          {Array.isArray(receiptStorageStatus?.missing)&&receiptStorageStatus.missing.length>0&&<p className="receipt-storage-missing mt-2 break-words text-[11px]">Missing: {receiptStorageStatus.missing.join(', ')}</p>}
        </div>}
        <div className="receipt-storage-followup mt-3 flex flex-wrap items-center justify-between gap-2"><p className="receipt-storage-note text-[11px]">R2_ENDPOINT is optional when using the default Cloudflare endpoint.</p><button type="button" onClick={()=>void refreshReceiptStorageStatus?.()} disabled={storageState==='checking'} className="receipt-storage-action inline-flex min-h-10 items-center gap-2 rounded-xl border px-3 text-xs font-semibold disabled:opacity-50"><RefreshCw size={14} className={storageState==='checking'?'animate-spin':''}/> Check again</button></div>
      </section>

        </>
      )}
      {page === 'account' && (
        <>
      <div className="settings-page-intro">
        <button type="button" onClick={() => navigate('/settings')} aria-label="Back to Settings" className="settings-page-icon"><ChevronDown size={22} className="rotate-90"/></button>
        <div className="min-w-0 flex-1">
          <h2 className="text-xl font-bold tracking-tight">{SETTINGS_PAGE_TITLES[page]}</h2>
          <p className="mt-1 text-sm text-neutral-500">Manage this group of preferences.</p>
        </div>
      </div>
      <div className="settings-section-label">ACCOUNT</div>
      <section className="settings-account-card">
        <div className="settings-account-identity">
          <div className="settings-account-avatar"><UserRound size={20}/></div>
          <div className="min-w-0 flex-1">
            <p className="settings-account-name">{status?.username || 'Personal account'}</p>
            <p className="settings-account-caption">Signed in</p>
          </div>
        </div>
      </section>

      <div className="settings-section-label">SECURITY</div>
      <section className="settings-security-card">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="text-base font-semibold">Password</h2>
          <button type="button" onClick={()=>{setPasswordFormOpen(value=>!value);setPasswordError('');setPasswordSuccess('');}} className="settings-change-password-button" aria-expanded={passwordFormOpen}>{passwordFormOpen ? 'Cancel' : 'Change password'}</button>
        </div>
        {passwordSuccess && <p role="status" className="mb-3 text-sm text-emerald-500">{passwordSuccess}</p>}
        {passwordFormOpen && <form onSubmit={changePassword} className="space-y-3">
          <label className="block"><span className="mb-1.5 block text-xs font-semibold text-neutral-500">Current password</span><div className="settings-password-field"><input className={`${inputClass} pr-12`} type={showCurrentPassword?'text':'password'} autoComplete="current-password" required value={currentPassword} onChange={event=>setCurrentPassword(event.target.value)} /><button type="button" className="settings-password-toggle" onClick={()=>setShowCurrentPassword(value=>!value)} aria-label={showCurrentPassword?'Hide current password':'Show current password'} aria-pressed={showCurrentPassword}>{showCurrentPassword?<EyeOff size={18}/>:<Eye size={18}/>}</button></div></label>
          <label className="block"><span className="mb-1.5 block text-xs font-semibold text-neutral-500">New password</span><div className="settings-password-field"><input className={`${inputClass} pr-12`} type={showNewPassword?'text':'password'} autoComplete="new-password" minLength={10} required value={newPassword} onChange={event=>setNewPassword(event.target.value)} /><button type="button" className="settings-password-toggle" onClick={()=>setShowNewPassword(value=>!value)} aria-label={showNewPassword?'Hide new password':'Show new password'} aria-pressed={showNewPassword}>{showNewPassword?<EyeOff size={18}/>:<Eye size={18}/>}</button></div></label>
          <label className="block"><span className="mb-1.5 block text-xs font-semibold text-neutral-500">Confirm new password</span><div className="settings-password-field"><input className={`${inputClass} pr-12`} type={showConfirmPassword?'text':'password'} autoComplete="new-password" minLength={10} required value={confirmPassword} onChange={event=>setConfirmPassword(event.target.value)} /><button type="button" className="settings-password-toggle" onClick={()=>setShowConfirmPassword(value=>!value)} aria-label={showConfirmPassword?'Hide confirmation password':'Show confirmation password'} aria-pressed={showConfirmPassword}>{showConfirmPassword?<EyeOff size={18}/>:<Eye size={18}/>}</button></div></label>
          {passwordError && <p role="alert" className="text-sm text-red-500">{passwordError}</p>}
          <Button type="submit" disabled={passwordBusy || !currentPassword || !newPassword || !confirmPassword}>{passwordBusy ? 'Updating…' : 'Update password'}</Button>
        </form>}
      </section>

      <div className="settings-section-label">HELP &amp; SUPPORT</div>
      <section className="settings-help-card flex flex-wrap items-center gap-3 rounded-3xl border border-neutral-800 bg-neutral-900 p-4">
        <div className="settings-feature-icon flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl"><InfoIcon size={19} strokeWidth={2.2}/></div>
        <div className="min-w-0 flex-1 basis-[12rem]"><h2 className="font-semibold">Help & Guide</h2><p className="mt-1 text-xs leading-5 text-neutral-500">Learn how to manage cards, transactions, statements and preferences.</p></div>
        <button type="button" onClick={() => navigate('/help')} className="settings-help-button ml-auto rounded-xl bg-violet-600 px-3 py-2.5 text-sm font-semibold text-white">Open guide</button>
      </section>
        </>
      )}
      {page === 'about' && (
        <>
      <div className="settings-page-intro">
        <button type="button" onClick={() => navigate('/settings')} aria-label="Back to Settings" className="settings-page-icon"><ChevronDown size={22} className="rotate-90"/></button>
        <div className="min-w-0 flex-1">
          <h2 className="text-xl font-bold tracking-tight">{SETTINGS_PAGE_TITLES[page]}</h2>
          <p className="mt-1 text-sm text-neutral-500">Manage this group of preferences.</p>
        </div>
      </div>
      <div className="settings-section-label">ABOUT</div>
      <details id="about" name="settings-section" className="settings-accordion">
        <summary className="settings-accordion-summary">
          <span className="settings-row-icon"><InfoIcon size={19}/></span>
          <span className="min-w-0 flex-1"><span className="block text-sm font-semibold">Application & data</span><span className="mt-0.5 block text-xs text-neutral-500">App information and installation</span></span>
          <ChevronDown size={18} className="settings-chevron"/>
        </summary>
        <div className="settings-accordion-content"><section className="rounded-3xl border border-neutral-800 bg-neutral-900 p-4"><h2 className="font-bold">App and data</h2><p className="mt-2 text-sm leading-6 text-neutral-400">Private SQLite storage, responsive Android-style interface, installable PWA support, and browser-controlled session security.</p><div className="mt-3 grid grid-cols-2 gap-2"><Button variant="secondary" onClick={()=>goTab('payments')}><Wallet size={16}/> Bill payments</Button><Button variant="secondary" onClick={()=>void doInstall()}><Download size={16}/> Install app</Button></div><p className="mt-3 text-xs text-neutral-600">For installation, use HTTPS and your browser's Install app / Add to Home screen option.</p></section></div>
      </details>
        </>
      )}
      {page === 'overview' && <p className="settings-footer-note">Your preferences are applied to this application. Financial records remain unchanged when you update display settings.</p>}
      {page === 'account' && <button type="button" disabled={props.busy} onClick={()=>void logOut()} className="settings-logout-button" aria-label={props.busy ? 'Logging out' : 'Log out'}>
        <LogOut size={19} aria-hidden="true" />
        <span>{props.busy ? 'Logging out…' : 'Log out'}</span>
      </button>}
    </div>
  );
}
