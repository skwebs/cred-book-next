function monthDay(y,m,d){const last=new Date(Date.UTC(y,m,0)).getUTCDate();return `${y}-${String(m).padStart(2,'0')}-${String(Math.min(d,last)).padStart(2,'0')}`;}
function shiftMonth(y,m,delta){const d=new Date(Date.UTC(y,m-1+delta,1));return [d.getUTCFullYear(),d.getUTCMonth()+1];}
/** Canonical card cycle rule, using settlement dates and month-end day clamping. */
export function cycleFor(card,date){const [Y,M]=date.slice(0,10).split('-').map(Number),day=Number(card.billing_day);let y=Y,m=M,start,end;if(card.billing_rule==='end'){end=monthDay(y,m,day);if(date.slice(0,10)>end){[y,m]=shiftMonth(y,m,1);end=monthDay(y,m,day);}const [py,pm]=shiftMonth(y,m,-1);start=new Date(`${monthDay(py,pm,day)}T00:00:00Z`);start.setUTCDate(start.getUTCDate()+1);start=start.toISOString().slice(0,10);}else{start=monthDay(y,m,day);if(date.slice(0,10)<start){[y,m]=shiftMonth(y,m,-1);start=monthDay(y,m,day);}const [ny,nm]=shiftMonth(y,m,1);const next=new Date(`${monthDay(ny,nm,day)}T00:00:00Z`);next.setUTCDate(next.getUTCDate()-1);end=next.toISOString().slice(0,10);}const statement=new Date(`${end}T00:00:00Z`);statement.setUTCDate(statement.getUTCDate()+1);const due=new Date(statement);due.setUTCDate(due.getUTCDate()+Math.max(0,Number(card.due_days)||0));
return {start,end,statement_date:statement.toISOString().slice(0,10),due_date:due.toISOString().slice(0,10)};}

/**
 * Select one canonical statement per card and cycle timeline. Prefer protected
 * financial records (locked, confirmed, paid), then the earliest persisted row.
 * Overlapping rows are excluded from ledgers and payment allocation; records
 * remain stored so this selection never destroys financial history.
 */
export function selectNonOverlappingStatements(statements = []) {
  const groups = new Map();
  for (const statement of statements) {
    const key = Number(statement.card_id ?? 0);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(statement);
  }
  const selected = [];
  const priority = item =>
    (item.is_locked ? 4 : 0) +
    (item.confirmed_at ? 2 : 0) +
    (Number(item.paid_minor || 0) > 0 ? 1 : 0);
  for (const group of groups.values()) {
    const ranked = [...group].sort((a, b) => {
      const difference = priority(b) - priority(a);
      if (difference) return difference;
      const created = String(a.created_at || '').localeCompare(String(b.created_at || ''));
      return created || Number(a.id || 0) - Number(b.id || 0);
    });
    const accepted = [];
    for (const statement of ranked) {
      const start = String(statement.cycle_start || '').slice(0, 10);
      const end = String(statement.cycle_end || '').slice(0, 10);
      if (!/^\\d{4}-\\d{2}-\\d{2}$/.test(start) ||
          !/^\\d{4}-\\d{2}-\\d{2}$/.test(end) || start > end) continue;
      const overlaps = accepted.some(existing =>
        start <= String(existing.cycle_end).slice(0, 10) &&
        end >= String(existing.cycle_start).slice(0, 10)
      );
      if (!overlaps) accepted.push(statement);
    }
    selected.push(...accepted);
  }
  return selected.sort((a, b) =>
    String(b.cycle_end || '').localeCompare(String(a.cycle_end || '')) ||
    Number(b.id || 0) - Number(a.id || 0)
  );
}

/**
 * Reconstruct generated/due dates for a persisted statement only when its stored
 * cycle boundaries still match the card's current billing rule. This lets the
 * API repair stale statement_date/due_date metadata without reinterpreting
 * historical cycles after a user changes a card's billing configuration.
 */
export function datesForStoredCycle(card, cycleStart, cycleEnd) {
  const cycle = cycleFor(card, String(cycleStart).slice(0, 10));
  if (cycle.start !== String(cycleStart).slice(0, 10) || cycle.end !== String(cycleEnd).slice(0, 10)) {
    return null;
  }
  return { statement_date: cycle.statement_date, due_date: cycle.due_date };
}

/** True when the statement was generated in the selected reporting month.
 * Monthly billed totals are attributed by statement_date, not cycle_start or due_date.
 */
export function isStatementGeneratedInMonth(statementDate, selectedMonth) {
  return String(statementDate).slice(0, 7) === selectedMonth;
}

/** True when a cycle starts in the selected month. */
export function isCurrentMonthCycle(cycle, selectedMonth) {
  return cycle.start.slice(0, 7) === selectedMonth;
}

/** Resolve the transaction cycle whose statement is delivered on deliveryDate. */
export function cycleForDeliveryDate(card, deliveryDate) {
  const date = String(deliveryDate || '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    throw new TypeError('Invalid bill delivery date.');
  }
  const previous = new Date(`${date}T00:00:00Z`);
  previous.setUTCDate(previous.getUTCDate() - 1);
  const cycle = cycleFor(card, previous.toISOString().slice(0, 10));
  return cycle.statement_date === date ? cycle : null;
}

/**
 * Calculate statement-ledger totals for the dashboard.
 * Billed is the immutable face value of statements generated in selectedMonth.
 * Outstanding is the remaining balance of every statement generated by today,
 * including older unpaid statements carried forward from previous months.
 */
export function calculateStatementTotals(statements, selectedMonth, today) {
  let billedMinor = 0;
  let outstandingMinor = 0;

  for (const statement of statements) {
    const statementDate = String(statement.statement_date || '').slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(statementDate) || statementDate > today) continue;

    const bill = Number(statement.bill_amount_minor ?? statement.amount_minor ?? 0);
    const outstanding = Number(statement.outstanding_minor ?? 0);
    if (!Number.isSafeInteger(bill) || bill < 0 || !Number.isSafeInteger(outstanding) || outstanding < 0) {
      throw new TypeError(`Invalid statement amounts for statement ${statement.id ?? 'unknown'}.`);
    }

    if (isStatementGeneratedInMonth(statementDate, selectedMonth)) billedMinor += bill;
    outstandingMinor += outstanding;
  }

  return { billedMinor, outstandingMinor };
}

/**
 * Split unpaid statement balances by their effective generation/delivery month.
 * Monthly is limited to selectedMonth; prior includes every earlier generated
 * statement still outstanding; historical is their non-overlapping sum.
 */
export function calculateOutstandingBreakdown(statements, selectedMonth, today) {
  let monthlyOutstandingMinor = 0;
  let priorOutstandingMinor = 0;

  for (const statement of statements) {
    const statementDate = String(statement.statement_date || '').slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(statementDate) || statementDate > today) continue;

    const outstanding = Number(statement.outstanding_minor ?? 0);
    if (!Number.isSafeInteger(outstanding) || outstanding < 0) {
      throw new TypeError(`Invalid statement outstanding amount for statement ${statement.id ?? 'unknown'}.`);
    }

    const statementMonth = statementDate.slice(0, 7);
    if (statementMonth === selectedMonth) monthlyOutstandingMinor += outstanding;
    else if (statementMonth < selectedMonth) priorOutstandingMinor += outstanding;
  }

  return {
    monthlyOutstandingMinor,
    priorOutstandingMinor,
    historicalOutstandingMinor: monthlyOutstandingMinor + priorOutstandingMinor,
  };
}

/** Select the month used for budget attribution without changing the canonical cycle. */
export function budgetAttributionDate(cycle, card) {
  return card?.budget_attribution === 'due' ? cycle.due_date : cycle.statement_date;
}

export function isBudgetAttributedToMonth(cycle, card, selectedMonth) {
  return String(budgetAttributionDate(cycle, card)).slice(0, 7) === selectedMonth;
}


/**
 * Resolve the amount shown for a cycle in Upcoming Bills. A generated
 * statement contributes only its remaining payable balance; a cycle without
 * a statement contributes its accumulated expenses. Never add both values.
 */
export function upcomingBillAmountMinor(statement, cycleTransactions = []) {
  if (statement) {
    const outstanding = Number(statement.outstanding_minor ?? 0);
    if (!Number.isSafeInteger(outstanding) || outstanding < 0) {
      throw new TypeError(`Invalid statement outstanding amount for statement ${statement.id ?? 'unknown'}.`);
    }
    return outstanding;
  }

  return cycleTransactions.reduce((total, transaction) => {
    const amount = Number(transaction.amount_minor ?? 0);
    if (!Number.isSafeInteger(amount)) {
      throw new TypeError(`Invalid transaction amount for transaction ${transaction.id ?? 'unknown'}.`);
    }
    return total + amount;
  }, 0);
}
/**
 * Build Upcoming Bills as two independent sums for a calendar month:
 * (1) remaining billed amounts for statements delivered in the month; and
 * (2) current-cycle spend for delivery dates in the month that have no
 * generated statement yet. Generated statements are selected by statement_date,
 * not by attempting to match their cycle boundaries to a live cycle.
 */
export function calculateUpcomingBills(statements, cards, transactions, selectedMonth) {
  const items = [];
  const monthStatements = (statements || []).filter(statement =>
    String(statement.statement_date || '').slice(0, 7) === selectedMonth
  );

  for (const statement of monthStatements) {
    const card = (cards || []).find(item => Number(item.id) === Number(statement.card_id));
    const amountMinor = Number(statement.outstanding_minor ?? 0);
    if (!card || !Number.isSafeInteger(amountMinor) || amountMinor <= 0) continue;
    items.push({
      card,
      deliveryDate: String(statement.statement_date).slice(0, 10),
      dueDate: String(statement.due_date || '').slice(0, 10),
      amountMinor,
      cycleStart: String(statement.cycle_start || '').slice(0, 10),
      cycleEnd: String(statement.cycle_end || '').slice(0, 10),
      source: 'generated',
    });
  }

  for (const card of cards || []) {
    for (let day = 1; day <= 31; day++) {
      const deliveryDate = `${selectedMonth}-${String(day).padStart(2, '0')}`;
      const parsed = new Date(`${deliveryDate}T00:00:00Z`);
      if (parsed.toISOString().slice(0, 10) !== deliveryDate) continue;
      const cycle = cycleForDeliveryDate(card, deliveryDate);
      if (!cycle) continue;

      // A statement delivered on this date is already included in the first sum.
      const alreadyGenerated = monthStatements.some(statement =>
        Number(statement.card_id) === Number(card.id) &&
        String(statement.statement_date || '').slice(0, 10) === deliveryDate
      );
      if (alreadyGenerated) continue;

      const cycleTransactions = (transactions || []).filter(transaction =>
        Number(transaction.card_id) === Number(card.id) &&
        String(transaction.settlement_date || '').slice(0, 10) >= cycle.start &&
        String(transaction.settlement_date || '').slice(0, 10) <= cycle.end
      );
      const amountMinor = upcomingBillAmountMinor(null, cycleTransactions);
      if (amountMinor > 0) items.push({
        card, deliveryDate, amountMinor, cycleStart: cycle.start, cycleEnd: cycle.end, source: 'pending',
      });
    }
  }

  return items.sort((a, b) => a.deliveryDate.localeCompare(b.deliveryDate) || a.card.name.localeCompare(b.card.name));
}

