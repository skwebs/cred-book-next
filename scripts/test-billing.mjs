import assert from 'node:assert/strict';
import { cycleFor, cycleForDeliveryDate, datesForStoredCycle, selectNonOverlappingStatements, isCurrentMonthCycle, isStatementGeneratedInMonth, calculateStatementTotals, calculateOutstandingBreakdown, budgetAttributionDate, isBudgetAttributedToMonth, upcomingBillAmountMinor, calculateUpcomingBills } from '../api/billing.js';
const end={billing_rule:'end',billing_day:15,due_days:20};
assert.deepEqual(cycleFor(end,'2026-11-15'),{start:'2026-10-16',end:'2026-11-15',statement_date:'2026-11-16',due_date:'2026-12-06'});
assert.deepEqual(cycleFor(end,'2026-11-16'),{start:'2026-11-16',end:'2026-12-15',statement_date:'2026-12-16',due_date:'2027-01-05'});
const start={billing_rule:'start',billing_day:15,due_days:20};
assert.deepEqual(cycleFor(start,'2026-11-14'),{start:'2026-10-15',end:'2026-11-14',statement_date:'2026-11-15',due_date:'2026-12-05'});
assert.deepEqual(cycleFor(start,'2026-11-15'),{start:'2026-11-15',end:'2026-12-14',statement_date:'2026-12-15',due_date:'2027-01-04'});
const end31={billing_rule:'end',billing_day:31,due_days:0};
assert.deepEqual(cycleFor(end31,'2024-02-29'),{start:'2024-02-01',end:'2024-02-29',statement_date:'2024-03-01',due_date:'2024-03-01'});
assert.deepEqual(cycleFor(end31,'2024-03-01'),{start:'2024-03-01',end:'2024-03-31',statement_date:'2024-04-01',due_date:'2024-04-01'});
console.log('Billing tests passed: start/end conventions, generation date, month rollover, leap-year boundaries.');
assert.deepEqual(cycleFor({billing_rule:'start',billing_day:13,due_days:15},'2026-11-13'),{
  start:'2026-11-13',end:'2026-12-12',statement_date:'2026-12-13',due_date:'2026-12-28'
});
assert.deepEqual(cycleFor({billing_rule:'end',billing_day:13,due_days:15},'2026-11-13'),{
  start:'2026-10-14',end:'2026-11-13',statement_date:'2026-11-14',due_date:'2026-11-29'
});



const sliceOverlappingStatements = [
  {id:20439,card_id:3,cycle_start:'2026-11-13',cycle_end:'2026-12-12',created_at:'2026-12-13 00:25:15',amount_minor:142200},
  {id:24490,card_id:3,cycle_start:'2026-11-14',cycle_end:'2026-12-13',created_at:'2026-12-20 04:38:59',amount_minor:142200},
];
assert.deepEqual(selectNonOverlappingStatements(sliceOverlappingStatements).map(statement=>statement.id),[20439]);
const protectedOverlap = [
  {id:10,card_id:4,cycle_start:'2026-11-01',cycle_end:'2026-11-30',created_at:'2026-11-01',amount_minor:1000},
  {id:11,card_id:4,cycle_start:'2026-11-15',cycle_end:'2026-12-14',created_at:'2026-11-15',is_locked:true,amount_minor:2000},
];
assert.deepEqual(selectNonOverlappingStatements(protectedOverlap).map(statement=>statement.id),[11]);
const independentCards = [
  {id:20,card_id:5,cycle_start:'2026-11-01',cycle_end:'2026-11-30'},
  {id:21,card_id:6,cycle_start:'2026-11-15',cycle_end:'2026-12-14'},
];
assert.equal(selectNonOverlappingStatements(independentCards).length,2);
console.log('Statement overlap tests passed: canonical row selection, protected-row priority, and per-card isolation.');
// Upcoming Bills selection is based on effective delivery/cycle-start month,
// independently of statement generation month and due month.
const upcomingStartRule = cycleFor({billing_rule:'start',billing_day:15,due_days:20},'2027-01-01');
assert.equal(upcomingStartRule.start,'2026-12-15');
assert.equal(upcomingStartRule.start.slice(0,7),'2026-12');
const upcomingEndRule = cycleFor({billing_rule:'end',billing_day:15,due_days:20},'2027-01-01');
assert.equal(upcomingEndRule.start,'2026-12-16');
assert.equal(upcomingEndRule.start.slice(0,7),'2026-12');
const upcomingMonthEnd = cycleFor({billing_rule:'end',billing_day:31,due_days:20},'2027-01-01');
assert.equal(upcomingMonthEnd.start,'2027-01-01');
assert.equal(upcomingMonthEnd.start.slice(0,7),'2027-01');
const upcomingDecemberMonthEnd = cycleFor({billing_rule:'end',billing_day:31,due_days:20},'2026-12-01');
assert.equal(upcomingDecemberMonthEnd.start,'2026-12-01');
console.log('Upcoming Bills delivery-month tests passed: start-of-day, end-of-day, and month-end rollover.');

// Dashboard overview attribution: statement generation month, not cycle-end month.
const hdfcOctober = cycleFor({billing_rule:'start',billing_day:1,due_days:20},'2026-10-15');
assert.deepEqual(hdfcOctober,{start:'2026-10-01',end:'2026-10-31',statement_date:'2026-11-01',due_date:'2026-11-21'});
assert.equal(isStatementGeneratedInMonth(hdfcOctober.statement_date,'2026-11'),true);
assert.equal(isCurrentMonthCycle(hdfcOctober,'2026-11'),false);
const novemberOngoing = cycleFor({billing_rule:'start',billing_day:1,due_days:20},'2026-11-16');
assert.equal(isStatementGeneratedInMonth(novemberOngoing.statement_date,'2026-11'),false);
assert.equal(isCurrentMonthCycle(novemberOngoing,'2026-11'),true);
const axisOctober = cycleFor({billing_rule:'start',billing_day:11,due_days:20},'2026-10-20');
assert.equal(axisOctober.start.slice(0,7),'2026-10');
assert.equal(axisOctober.statement_date.slice(0,7),'2026-11');
assert.equal(isStatementGeneratedInMonth(axisOctober.statement_date,'2026-11'),true);
// HDFC: October cycle, statement delivered 1 Nov, due 20 Nov.
assert.equal(isStatementGeneratedInMonth(hdfcOctober.statement_date,'2026-11'),true);
// A statement generated on 16 Nov belongs to November even when due in December.
const indusNovember = cycleFor({billing_rule:'end',billing_day:15,due_days:20},'2026-11-15');
assert.deepEqual(indusNovember,{start:'2026-10-16',end:'2026-11-15',statement_date:'2026-11-16',due_date:'2026-12-06'});
assert.equal(isStatementGeneratedInMonth(indusNovember.statement_date,'2026-11'),true);
assert.equal(isStatementGeneratedInMonth(indusNovember.statement_date,'2026-12'),false);
console.log('Dashboard attribution tests passed: statement-generation month, including bills due next month.');


// HDFC-style month-end card: 31 Oct closes at end of day, statement is generated 1 Nov.
const hdfcEndOfDay = cycleFor({billing_rule:'end',billing_day:31,due_days:20},'2026-10-31');
assert.deepEqual(hdfcEndOfDay,{start:'2026-10-01',end:'2026-10-31',statement_date:'2026-11-01',due_date:'2026-11-21'});

// Statement-centric dashboard totals: statement month owns the immutable billed value;
// outstanding carries across months and includes partial/overdue balances until paid.
const ledger = [
  {id:1,statement_date:'2026-10-01',due_date:'2026-10-20',bill_amount_minor:50000,outstanding_minor:5000},
  {id:2,statement_date:'2026-11-01',due_date:'2026-11-21',bill_amount_minor:100000,outstanding_minor:25000},
  {id:3,statement_date:'2026-11-16',due_date:'2026-12-06',bill_amount_minor:21000,outstanding_minor:21000},
  {id:4,statement_date:'2026-11-20',due_date:'2026-12-11',bill_amount_minor:70000,outstanding_minor:70000},
];
assert.deepEqual(calculateStatementTotals(ledger,'2026-11','2026-11-17'),{
  billedMinor:121000,
  outstandingMinor:51000,
});
assert.deepEqual(calculateStatementTotals(ledger,'2026-12','2026-11-17'),{
  billedMinor:0,
  outstandingMinor:51000,
});
assert.deepEqual(calculateStatementTotals([
  {...ledger[1],outstanding_minor:0},
  {...ledger[2],outstanding_minor:0},
],'2026-11','2026-11-30'),{
  billedMinor:121000,
  outstandingMinor:0,
});
console.log('Statement ledger tests passed: immutable billed totals, partial payments, carry-forward outstanding, and future statement exclusion.');

// Dashboard outstanding display: previous reporting month is isolated from the
// current month; historical is prior carry-forward plus current month exactly once.
const dashboardLedger = [
  {id:'oct',statement_date:'2026-10-01',due_date:'2026-10-20',outstanding_minor:5000},
  {id:'nov',statement_date:'2026-11-01',due_date:'2026-11-21',outstanding_minor:21000},
  {id:'dec',statement_date:'2026-12-01',due_date:'2026-12-22',outstanding_minor:221719},
  {id:'future',statement_date:'2027-01-01',due_date:'2027-01-21',outstanding_minor:99900},
];
assert.deepEqual(calculateOutstandingBreakdown(dashboardLedger,'2026-11','2026-12-01'),{
  monthlyOutstandingMinor:21000,
  priorOutstandingMinor:5000,
  historicalOutstandingMinor:26000,
});
assert.deepEqual(calculateOutstandingBreakdown(dashboardLedger,'2026-12','2026-12-01'),{
  monthlyOutstandingMinor:221719,
  priorOutstandingMinor:26000,
  historicalOutstandingMinor:247719,
});
// The requested example has no earlier October balance: Both separately must
// be previous-month ₹210 + current-month ₹2,217.19, not current + historical.
assert.deepEqual(calculateOutstandingBreakdown(dashboardLedger.slice(1,3),'2026-12','2026-12-01'),{
  monthlyOutstandingMinor:221719,
  priorOutstandingMinor:21000,
  historicalOutstandingMinor:242719,
});
// Delivery/generation date, not due date, controls the reporting month.
const dueDateCrossMonth = [{id:'due-next-month',statement_date:'2026-12-01',due_date:'2027-01-21',outstanding_minor:221719}];
assert.equal(calculateOutstandingBreakdown(dueDateCrossMonth,'2026-12','2026-12-01').monthlyOutstandingMinor,221719);
assert.equal(calculateOutstandingBreakdown(dueDateCrossMonth,'2027-01','2026-12-01').monthlyOutstandingMinor,0);
console.log('Dashboard outstanding preference tests passed: prior/current split, historical total without double counting, and statement-date attribution.');


// Existing HDFC month-end statement rows can retain stale dates because the
// previous INSERT ... ON CONFLICT DO NOTHING path never updated their metadata.
const hdfcCard = {billing_rule:'end',billing_day:31,due_days:20};
assert.deepEqual(datesForStoredCycle(hdfcCard,'2026-10-01','2026-10-31'),{
  statement_date:'2026-11-01', due_date:'2026-11-21'
});
assert.equal(datesForStoredCycle(hdfcCard,'2026-10-01','2026-11-30'),null,
  'Do not rewrite historical cycles that no longer match the current card rule');

// The dashboard values must agree when the same November statements are unpaid.
const novemberStatements = [
  {id:'hdfc-tata-neu',statement_date:'2026-11-01',bill_amount_minor:393200,outstanding_minor:393200},
  {id:'other-november-bills',statement_date:'2026-11-16',bill_amount_minor:994800,outstanding_minor:994800},
];
assert.deepEqual(calculateStatementTotals(novemberStatements,'2026-11','2026-11-17'),{
  billedMinor:1388000,
  outstandingMinor:1388000,
});
console.log('Regression passed: HDFC ₹3,932 October cycle is attributed to 1 Nov statement month; no-payment billed and unpaid totals both equal ₹13,880.');

// Per-card budget attribution changes only the reporting month, not cycle boundaries.
const attributionCycle = cycleFor({billing_rule:'end',billing_day:15,due_days:20},'2026-11-15');
assert.equal(attributionCycle.statement_date,'2026-11-16');
assert.equal(attributionCycle.due_date,'2026-12-05');
assert.equal(budgetAttributionDate(attributionCycle,{budget_attribution:'statement'}),'2026-11-16');
assert.equal(budgetAttributionDate(attributionCycle,{budget_attribution:'due'}),'2026-12-05');
assert.equal(isBudgetAttributedToMonth(attributionCycle,{budget_attribution:'statement'},'2026-11'),true);
assert.equal(isBudgetAttributedToMonth(attributionCycle,{budget_attribution:'due'},'2026-11'),false);
assert.equal(isBudgetAttributedToMonth(attributionCycle,{budget_attribution:'due'},'2026-12'),true);
console.log('Budget attribution tests passed: statement-month and due-month modes remain independent of billing-cycle boundaries.');

// Upcoming Bills combines each eligible cycle exactly once: generated bills
// contribute their remaining payable balance; pending bills contribute cycle spend.
assert.equal(upcomingBillAmountMinor({id:1,outstanding_minor:221719},[{amount_minor:776487}]),221719);
assert.equal(upcomingBillAmountMinor({id:2,outstanding_minor:0},[{amount_minor:118450}]),0);
assert.equal(upcomingBillAmountMinor(null,[{amount_minor:776487},{amount_minor:135000}]),911487);
assert.equal(340169+911487,1251656);
console.log('Upcoming Bills amount tests passed: generated outstanding vs pending cycle spend, without double counting.');


// Regression: HDFC statement delivered on 1 Dec belongs to the Oct/Nov
// transaction cycle. Match the generated statement by cycle boundaries rather
// than incorrectly selecting the Nov/Dec live cycle and showing its ₹765.67 spend.
const hdfcDeliveryCycle = cycleForDeliveryDate({billing_rule:'start',billing_day:1,due_days:20},'2026-12-01');
assert.deepEqual(hdfcDeliveryCycle,{start:'2026-11-01',end:'2026-11-30',statement_date:'2026-12-01',due_date:'2026-12-21'});
const hdfcGeneratedStatement = {id:42,card_id:3,cycle_start:'2026-11-01',cycle_end:'2026-11-30',outstanding_minor:221719};
const hdfcLiveCycleTransactions = [{amount_minor:76567}];
assert.equal(
  upcomingBillAmountMinor(
    [hdfcGeneratedStatement].find(statement=>Number(statement.card_id)===3&&String(statement.cycle_start).slice(0,10)===hdfcDeliveryCycle.start&&String(statement.cycle_end).slice(0,10)===hdfcDeliveryCycle.end),
    hdfcLiveCycleTransactions
  ),
  221719
);
assert.equal(cycleForDeliveryDate({billing_rule:'end',billing_day:15,due_days:20},'2026-12-16').statement_date,'2026-12-16');
console.log('Upcoming Bills regression passed: generated HDFC statement is matched by its actual delivery date and cycle boundaries.');
// Upcoming Bills uses two independent calendar-month sums. Generated statements
// are selected directly by statement_date; pending cycles are added only when
// no statement has been generated for that card and delivery date.
const upcomingCards = [
  {id: 1, name: 'Generated A', billing_rule: 'start', billing_day: 1, due_days: 20},
  {id: 2, name: 'Generated B', billing_rule: 'start', billing_day: 1, due_days: 20},
  {id: 3, name: 'Pending A', billing_rule: 'start', billing_day: 1, due_days: 20},
  {id: 4, name: 'Pending B', billing_rule: 'start', billing_day: 1, due_days: 20},
  {id: 5, name: 'Other month', billing_rule: 'start', billing_day: 15, due_days: 20},
];
const upcomingStatements = [
  {id: 11, card_id: 1, statement_date: '2026-12-01', due_date: '2026-12-21', cycle_start: '2026-11-01', cycle_end: '2026-11-30', outstanding_minor: 221719},
  {id: 12, card_id: 2, statement_date: '2026-12-15', due_date: '2027-01-04', cycle_start: '2026-11-15', cycle_end: '2026-12-14', outstanding_minor: 118450},
  // This statement is in November and must not contribute to December.
  {id: 13, card_id: 5, statement_date: '2026-11-15', cycle_start: '2026-10-15', cycle_end: '2026-11-14', outstanding_minor: 999999},
];
const upcomingTransactions = [
  {id: 1, card_id: 3, settlement_date: '2026-11-01', amount_minor: 776487},
  {id: 2, card_id: 4, settlement_date: '2026-11-15', amount_minor: 135000},
  // Must not add live-cycle spend for card 1: its December delivery is generated.
  {id: 3, card_id: 1, settlement_date: '2026-12-01', amount_minor: 76567},
];
const upcomingItems = calculateUpcomingBills(upcomingStatements, upcomingCards, upcomingTransactions, '2026-12');
assert.equal(upcomingItems.filter(item => item.source === 'generated').reduce((sum, item) => sum + item.amountMinor, 0), 340169);
assert.equal(upcomingItems.filter(item => item.source === 'pending').reduce((sum, item) => sum + item.amountMinor, 0), 911487);
assert.equal(upcomingItems.reduce((sum, item) => sum + item.amountMinor, 0), 1251656);
assert.equal(upcomingItems.some(item => item.card.id === 1 && item.source === 'pending'), false);
assert.equal(upcomingItems.some(item => item.card.id === 5), false);
assert.equal(upcomingItems.find(item => item.card.id === 1)?.dueDate, '2026-12-21');
assert.equal(upcomingItems.find(item => item.card.id === 1)?.cycleEnd, '2026-11-30');
assert.equal(upcomingItems.find(item => item.card.id === 3)?.cycleEnd, '2026-11-30');
console.log('Upcoming Bills two-sum regression passed: generated ₹3,401.69 + pending ₹9,114.87 = ₹12,516.56.');

