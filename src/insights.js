// تحليلاتي: كل أرقام الصفحة ورسوماتها من مصدر واحد.
// كل الدوال هنا نقية: بتاخد الحركات والمحافظ والتحويلات، وبترجّع أرقام وسلاسل،
// والرسم نفسه SVG محلي من غير أي مكتبة خارجية.
import {
  LEGACY_CATEGORY_ALIASES,
  calculateWealth,
  countsAsSpending,
  countsInDailySpending,
  currentMonthKey,
  dailyExpectationCopy,
  dailyExpectationSummary,
  daysInMonth,
  getCairoDate,
  goalLinkedSaved,
  investmentLinkedCost,
  toEGP,
} from './finance.js?v=20261226w';

export const SHORT_MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
export const WEEKDAY_LABELS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
export const CATEGORY_PALETTE = ['#6ff0b8', '#7fd0ff', '#c3aaff', '#ffd166', '#ff9db1', '#a8f0a0', '#8fc4ff', '#e0b6ff', '#ffc59e', '#9ff0dd', '#ffb3d1', '#c8f08a'];

/** لون من توكنز الثيم. المتصفح بيرجّع القيمة المحسوبة، فالرسومات بتتلوّن مع الثيم. */
export function themeColor(name, fallback = '#1e7fd0') {
  try {
    const value = getComputedStyle(document.documentElement).getPropertyValue(`--${name}`).trim();
    return value || fallback;
  } catch { return fallback; }
}
const CHART_KEYS = ['chart-1', 'chart-2', 'chart-3', 'chart-4', 'chart-5', 'chart-6', 'chart-7', 'chart-8'];
/** ألوان الفئات الافتراضية: بتتقري من الثيم عشان تتوضح على أي خلفية. */
export function chartPalette() { return CHART_KEYS.map((key, index) => themeColor(key, CATEGORY_PALETTE[index])); }


/**
 * الشهر اللي التراكمي بيبدأ منه من صفر.
 * طلب أيمن (٢٦ ديسمبر ٢٠٢٦): التراكمي اتصفّر وبيتعاد من أول ديسمبر،
 * وأي حركة قبل كده مش محسوبة في التراكمي خالص.
 */
export const CUMULATIVE_EPOCH = '2026-12';

function num(value) {
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : 0;
}

function round2(value) {
  return Math.round(num(value) * 100) / 100;
}

function monthOf(transaction) {
  return String(transaction?.date || '').slice(0, 7);
}

function isMonthKey(value) {
  return /^\d{4}-\d{2}$/.test(String(value || ''));
}

function amountEGP(transaction, rates) {
  return toEGP(num(transaction?.amount), transaction?.currency, rates);
}

function shiftMonth(monthKey, delta) {
  if (!isMonthKey(monthKey)) return monthKey;
  const year = Number(monthKey.slice(0, 4));
  const month = Number(monthKey.slice(5, 7)) - 1 + delta;
  const date = new Date(Date.UTC(year, month, 1));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
}

export function shortMonthLabel(monthKey) {
  if (!isMonthKey(monthKey)) return '';
  const index = Number(monthKey.slice(5, 7)) - 1;
  return SHORT_MONTHS[index] || monthKey;
}

/** الشهور اللي فيها أي حركة، الأقدم الأول. */
export function monthsWithData(transactions = []) {
  const seen = new Set();
  transactions.forEach(transaction => {
    const month = monthOf(transaction);
    if (isMonthKey(month)) seen.add(month);
  });
  return [...seen].sort();
}

/**
 * مدى شهور متصل من أول شهر فيه بيانات لآخر شهر، عشان الرسم ما ينطش شهر فاضي
 * ويبان كأنه شهر مش موجود.
 */
export function monthRange({ transactions = [], endMonth = currentMonthKey(), maxMonths = 12 } = {}) {
  const months = monthsWithData(transactions);
  const last = isMonthKey(endMonth) ? endMonth : (months[months.length - 1] || currentMonthKey());
  const first = months[0] || last;
  const range = [];
  let cursor = first;
  let guard = 0;
  while (cursor <= last && guard < 240) {
    range.push(cursor);
    cursor = shiftMonth(cursor, 1);
    guard += 1;
  }
  if (!range.length) range.push(last);
  return range.slice(-Math.max(1, maxMonths));
}

/** دخل ومصروف وسحب وصافي شهر واحد، كله بالجنيه. */
export function monthFlow({ transactions = [], monthKey = currentMonthKey(), rates = {} } = {}) {
  let income = 0;
  let expense = 0;
  let withdrawal = 0;
  let count = 0;
  let incomeCount = 0;
  let expenseCount = 0;
  transactions.forEach(transaction => {
    if (monthOf(transaction) !== monthKey) return;
    const amount = amountEGP(transaction, rates);
    count += 1;
    if (transaction.type === 'income') {
      income += amount;
      incomeCount += 1;
    } else if (countsAsSpending(transaction)) {
      // السحب المتكرر بيتحسب مصروف مرة واحدة بس، ومابيتحسبش تاني كسحب.
      expense += amount;
      expenseCount += 1;
    } else if (transaction.type === 'withdrawal') {
      withdrawal += amount;
    }
  });
  return {
    month: monthKey,
    income: round2(income),
    expense: round2(expense),
    withdrawal: round2(withdrawal),
    // اللي خرج من محفظتك فعلاً: المصروف + السحوبات.
    spending: round2(expense + withdrawal),
    net: round2(income - expense - withdrawal),
    count,
    incomeCount,
    expenseCount,
  };
}

/** صف شهور متصل: دخل/مصروف/صافي/تراكمي لكل شهر. */
export function monthlyFlows({ transactions = [], rates = {}, endMonth = currentMonthKey(), maxMonths = 12 } = {}) {
  const months = monthRange({ transactions, endMonth, maxMonths });
  let running = 0;
  return months.map(month => {
    const flow = monthFlow({ transactions, monthKey: month, rates });
    running += flow.net;
    return { ...flow, cumulative: round2(running) };
  });
}

/**
 * كاش المحافظ دلوقتي: مجموع أرصدة المحافظ بالجنيه.
 * ده الرقم اللي في إيده فعلاً، مش تراكم الحركات.
 */
export function walletCash({ wallets = [], rates = {} } = {}) {
  const list = Array.isArray(wallets) ? wallets : [];
  return round2(list.reduce((sum, wallet) => sum + toEGP(num(wallet?.balance), wallet?.currency, rates), 0));
}

/**
 * صافي كل الحركات المسجلة، من أول شهر مسجل لآخر شهر، من غير حد ١٢ شهر.
 * المطابقة لازم تشوف كل الشهور، وإلا التراكمي يبقى ناقص من أوله.
 */
export function ledgerTotals({ transactions = [], rates = {} } = {}) {
  let income = 0;
  let expense = 0;
  let withdrawal = 0;
  let count = 0;
  transactions.forEach(transaction => {
    const amount = amountEGP(transaction, rates);
    count += 1;
    if (transaction.type === 'income') income += amount;
    else if (countsAsSpending(transaction)) expense += amount;
    else if (transaction.type === 'withdrawal') withdrawal += amount;
  });
  const months = monthsWithData(transactions);
  return {
    income: round2(income),
    expense: round2(expense),
    withdrawal: round2(withdrawal),
    net: round2(income - expense - withdrawal),
    count,
    firstMonth: months[0] || '',
    lastMonth: months[months.length - 1] || '',
    monthCount: months.length,
  };
}

/** فلوس خرجت من المحافظ ومش مصروف: مدخر في الأهداف + تكلفة الاستثمارات المدفوعة. */
export function parkedMoney({ goals = [], investments = [] } = {}) {
  const goalsSaved = (Array.isArray(goals) ? goals : []).reduce((sum, goal) => sum + goalLinkedSaved(goal), 0);
  const invested = (Array.isArray(investments) ? investments : []).reduce((sum, investment) => sum + investmentLinkedCost(investment), 0);
  return { goalsSaved: round2(goalsSaved), invested: round2(invested), total: round2(goalsSaved + invested) };
}

/**
 * مطابقة التراكمي مع الواقع: الحركات المسجلة بتقول المفروض يبقى في المحافظ كام،
 * وأرصدة المحافظ بتقول الحقيقة كام. الفرق بينهم هو اللي الحركات مش شايفاه:
 * رصيد بداية، شهور قبل أول شهر مسجل، أو كاش مش مسجل.
 */
export function cumulativeReconciliation({ transactions = [], wallets = [], goals = [], investments = [], rates = {} } = {}) {
  const ledger = ledgerTotals({ transactions, rates });
  const parked = parkedMoney({ goals, investments });
  const cash = walletCash({ wallets, rates });
  const expected = round2(ledger.net - parked.total);
  const gap = round2(cash - expected);
  return { ledger, parked, cash, expected, gap, reconciled: Math.abs(gap) < 1, hasWallets: (Array.isArray(wallets) ? wallets : []).length > 0 };
}

/** صرف كل يوم في الشهر + التراكمي لحد اليوم ده. */
export function dailySpending({ transactions = [], monthKey = currentMonthKey(), rates = {}, includeWithdrawals = false } = {}) {
  const days = daysInMonth(monthKey);
  const buckets = new Array(days).fill(0);
  transactions.forEach(transaction => {
    const counts = countsInDailySpending(transaction) || (includeWithdrawals && transaction.type === 'withdrawal');
    if (!counts || monthOf(transaction) !== monthKey) return;
    const day = Number(String(transaction.date || '').slice(8, 10));
    if (day >= 1 && day <= days) buckets[day - 1] += amountEGP(transaction, rates);
  });
  let running = 0;
  return buckets.map((amount, index) => {
    running += amount;
    return { day: index + 1, amount: round2(amount), cumulative: round2(running) };
  });
}

/**
 * حركة كل يوم في الشهر: دخل، مصروف، سحب، صافي اليوم، والتراكمي من أول الشهر.
 * التراكمي بيبدأ من صفر يوم ١، عشان الرسم يوري من فين الشهر بدأ.
 */
export function dailyNet({ transactions = [], monthKey = currentMonthKey(), rates = {} } = {}) {
  const days = daysInMonth(monthKey);
  const rows = Array.from({ length: days }, (_, index) => ({ day: index + 1, income: 0, expense: 0, withdrawal: 0 }));
  transactions.forEach(transaction => {
    if (monthOf(transaction) !== monthKey) return;
    const day = Number(String(transaction.date || '').slice(8, 10));
    if (!(day >= 1 && day <= days)) return;
    const amount = amountEGP(transaction, rates);
    const row = rows[day - 1];
    if (transaction.type === 'income') row.income += amount;
    else if (countsAsSpending(transaction)) row.expense += amount;
    else if (transaction.type === 'withdrawal') row.withdrawal += amount;
  });
  let running = 0;
  return rows.map(row => {
    const income = round2(row.income);
    const expense = round2(row.expense);
    const withdrawal = round2(row.withdrawal);
    const spending = round2(expense + withdrawal);
    const net = round2(income - spending);
    running += net;
    return { day: row.day, income, expense, withdrawal, spending, net, cumulative: round2(running) };
  });
}

/**
 * التراكمي من أول شهر البداية لحد آخر الشهر المختار، من غير ما يبص على أي حاجة قبل كده.
 * ده اللي طلبه: صفر من أول ديسمبر، ومش بيحسب الشهور اللي قبله.
 */
export function cumulativeSince({ transactions = [], rates = {}, startMonth = CUMULATIVE_EPOCH, endMonth = currentMonthKey() } = {}) {
  const start = isMonthKey(startMonth) ? startMonth : CUMULATIVE_EPOCH;
  const end = isMonthKey(endMonth) ? endMonth : start;
  if (end < start) {
    return { startMonth: start, endMonth: end, rows: [], income: 0, expense: 0, withdrawal: 0, spending: 0, net: 0, count: 0, beforeStart: true };
  }
  const rows = [];
  let cursor = start;
  let guard = 0;
  while (cursor <= end && guard < 240) {
    const flow = monthFlow({ transactions, monthKey: cursor, rates });
    rows.push({
      month: cursor,
      income: flow.income,
      expense: flow.expense,
      withdrawal: flow.withdrawal,
      spending: flow.spending,
      net: flow.net,
      count: flow.count,
    });
    cursor = shiftMonth(cursor, 1);
    guard += 1;
  }
  const total = key => round2(rows.reduce((sum, row) => sum + num(row[key]), 0));
  return {
    startMonth: start,
    endMonth: end,
    rows,
    income: total('income'),
    expense: total('expense'),
    withdrawal: total('withdrawal'),
    spending: total('spending'),
    net: total('net'),
    count: rows.reduce((sum, row) => sum + row.count, 0),
    beforeStart: false,
  };
}

/** متوسط متحرك: أول نقطة بتظهر بعد ما تكتمل النافذة، والباقي بمتوسط اللي قبله. */
export function movingAverage(values = [], window = 7) {
  const size = Math.max(1, Number(window) || 1);
  return values.map((_, index) => {
    if (index + 1 < size) return null;
    const slice = values.slice(index + 1 - size, index + 1);
    return round2(slice.reduce((sum, value) => sum + num(value), 0) / size);
  });
}

/** فلوسك جاية منين: الدخل مجمّع بالوصف اللي انت كتبته. */
export function incomeSources({ transactions = [], monthKey = currentMonthKey(), rates = {}, limit = 6 } = {}) {
  const map = new Map();
  let total = 0;
  transactions.forEach(transaction => {
    if (transaction.type !== 'income' || monthOf(transaction) !== monthKey) return;
    const amount = amountEGP(transaction, rates);
    const label = String(transaction.desc || '').trim() || 'دخل من غير وصف';
    const row = map.get(label) || { label, amount: 0, count: 0 };
    row.amount += amount;
    row.count += 1;
    map.set(label, row);
    total += amount;
  });
  const rows = [...map.values()].sort((a, b) => b.amount - a.amount);
  const head = rows.slice(0, limit);
  const rest = rows.slice(limit);
  if (rest.length) {
    head.push({
      label: 'حاجات تانية',
      amount: round2(rest.reduce((sum, row) => sum + row.amount, 0)),
      count: rest.reduce((sum, row) => sum + row.count, 0),
    });
  }
  return {
    total: round2(total),
    sources: head.map(row => ({ ...row, amount: round2(row.amount), share: total > 0 ? (row.amount / total) * 100 : 0 })),
  };
}

/** الفئات: مبلغ الشهر ده، نسبته، والشهر اللي فات للمقارنة. */
export function categoryBreakdown({
  transactions = [], monthKey = currentMonthKey(), categories = [], rates = {},
  categoryName = value => String(value || 'مصروف'), categoryIcon = () => '🧾',
} = {}) {
  const previous = shiftMonth(monthKey, -1);
  const current = new Map();
  const before = new Map();
  let total = 0;
  transactions.forEach(transaction => {
    if (!countsAsSpending(transaction)) return;
    const month = monthOf(transaction);
    const key = String(transaction.cat || transaction.catKey || 'other');
    const amount = amountEGP(transaction, rates);
    if (month === monthKey) {
      const row = current.get(key) || { key, amount: 0, count: 0 };
      row.amount += amount;
      row.count += 1;
      current.set(key, row);
      total += amount;
    } else if (month === previous) {
      before.set(key, (before.get(key) || 0) + amount);
    }
  });
  const merged = new Map();
  [...current.values()].sort((a, b) => b.amount - a.amount).forEach(row => {
    const label = categoryName(row.key);
    const hit = merged.get(label);
    if (hit) {
      hit.amount += row.amount;
      hit.count += row.count;
      hit.previous += before.get(row.key) || 0;
      return;
    }
    merged.set(label, { key: row.key, label, amount: row.amount, count: row.count, previous: before.get(row.key) || 0 });
  });
  const rows = [...merged.values()]
    .sort((a, b) => b.amount - a.amount)
    .map((row, index) => {
      const previousAmount = round2(row.previous || 0);
      const core = LEGACY_CATEGORY_ALIASES.find(category => category.key === row.key);
      return {
        key: row.key,
        name: row.label,
        icon: categoryIcon(row.key),
        color: core?.color || chartPalette()[index % CHART_KEYS.length],
        amount: round2(row.amount),
        count: row.count,
        share: total > 0 ? (row.amount / total) * 100 : 0,
        previous: previousAmount,
        delta: round2(row.amount - previousAmount),
        deltaShare: previousAmount > 0 ? ((row.amount - previousAmount) / previousAmount) * 100 : null,
      };
    });
  return { total: round2(total), previousTotal: round2([...before.values()].reduce((sum, value) => sum + value, 0)), rows };
}

/** صرفك على أيام الأسبوع: يوم الجمعة غالباً بيفرق، وده اللي الرسم بيوريه. */
export function weekdayProfile({ transactions = [], monthKey = currentMonthKey(), rates = {} } = {}) {
  const totals = new Array(7).fill(0);
  const counts = new Array(7).fill(0);
  transactions.forEach(transaction => {
    if (!countsAsSpending(transaction) || monthOf(transaction) !== monthKey) return;
    const date = new Date(`${String(transaction.date).slice(0, 10)}T12:00:00Z`);
    if (Number.isNaN(date.getTime())) return;
    totals[date.getUTCDay()] += amountEGP(transaction, rates);
    counts[date.getUTCDay()] += 1;
  });
  const total = totals.reduce((sum, value) => sum + value, 0);
  return {
    total: round2(total),
    days: totals.map((amount, index) => ({
      index,
      label: WEEKDAY_LABELS[index],
      amount: round2(amount),
      count: counts[index],
      share: total > 0 ? (amount / total) * 100 : 0,
    })),
  };
}

/** فلوسك واقفة فين: محافظ واستثمارات ومدخر في الأهداف، مقابل اللي عليك. */
export function allocationSplit({ wallets = [], investments = [], goals = [], debts = {}, rates = {} } = {}) {
  const wealth = calculateWealth({ wallets, debts, investments, goals, rates });
  const assets = [
    { key: 'wallets', label: 'المحافظ', amount: round2(wealth.walletAssets), color: themeColor('chart-income', '#79e2c0') },
    { key: 'investments', label: 'الاستثمارات', amount: round2(wealth.investmentAssets), color: themeColor('chart-3', '#b19bf4') },
    { key: 'goals', label: 'مدخر في الأهداف', amount: round2(wealth.savedAssets), color: themeColor('chart-2', '#78c9ef') },
    { key: 'lent', label: 'فلوس ليك عند حد', amount: round2(wealth.receivables), color: themeColor('chart-5', '#f0c273') },
  ].filter(row => row.amount > 0);
  const totalAssets = round2(assets.reduce((sum, row) => sum + row.amount, 0));
  return {
    assets: assets.map(row => ({ ...row, share: totalAssets > 0 ? (row.amount / totalAssets) * 100 : 0 })),
    totalAssets,
    liabilities: round2(wealth.liabilities),
    netWorth: round2(wealth.netWorth),
    walletAssets: round2(wealth.walletAssets),
    investmentAssets: round2(wealth.investmentAssets),
    savedAssets: round2(wealth.savedAssets),
    receivables: round2(wealth.receivables),
  };
}

/** أرقام صغيرة بتكمّل الصورة: أكبر حركة، أكثر محفظة، عدد أيام الصرف. */
export function headlineStats({ transactions = [], monthKey = currentMonthKey(), rates = {}, wallets = [] } = {}) {
  let biggestExpense = null;
  let biggestIncome = null;
  let expenseCount = 0;
  let incomeCount = 0;
  let transferCount = 0;
  let withdrawalCount = 0;
  let withdrawalTotal = 0;
  let expenseTotal = 0;
  const spendDays = new Set();
  const walletUse = new Map();
  transactions.forEach(transaction => {
    if (monthOf(transaction) !== monthKey) return;
    const amount = amountEGP(transaction, rates);
    const walletName = (wallets.find(wallet => wallet.key === transaction.wallet) || {}).name || '';
    if (countsAsSpending(transaction)) {
      expenseCount += 1;
      expenseTotal += amount;
      spendDays.add(String(transaction.date).slice(0, 10));
      if (!biggestExpense || amount > biggestExpense.amount) {
        biggestExpense = { amount: round2(amount), desc: String(transaction.desc || '').trim() || 'مصروف', date: String(transaction.date || '') };
      }
      if (walletName) walletUse.set(walletName, (walletUse.get(walletName) || 0) + 1);
    } else if (transaction.type === 'income') {
      incomeCount += 1;
      if (!biggestIncome || amount > biggestIncome.amount) {
        biggestIncome = { amount: round2(amount), desc: String(transaction.desc || '').trim() || 'دخل', date: String(transaction.date || '') };
      }
    } else if (transaction.type === 'transfer') {
      transferCount += 1;
    } else if (transaction.type === 'withdrawal') {
      withdrawalCount += 1;
      withdrawalTotal += amount;
    }
  });
  const topWallet = [...walletUse.entries()].sort((a, b) => b[1] - a[1])[0];
  return {
    biggestExpense,
    biggestIncome,
    expenseCount,
    incomeCount,
    transferCount,
    withdrawalCount,
    withdrawalTotal: round2(withdrawalTotal),
    avgExpense: expenseCount ? round2(expenseTotal / expenseCount) : 0,
    spendDays: spendDays.size,
    topWallet: topWallet ? { name: topWallet[0], count: topWallet[1] } : null,
  };
}

/** أكبر الحركات في الشهر، للقائمة اللي تحت الرسومات. */
export function topExpenses({ transactions = [], monthKey = currentMonthKey(), rates = {}, limit = 5, categoryName = value => String(value || ''), categoryIcon = () => '🧾' } = {}) {
  return transactions
    .filter(transaction => countsAsSpending(transaction) && monthOf(transaction) === monthKey)
    .map(transaction => ({
      id: transaction.id,
      date: String(transaction.date || ''),
      desc: String(transaction.desc || '').trim() || categoryName(transaction.cat || 'other'),
      category: categoryName(transaction.cat || transaction.catKey || 'other'),
      icon: categoryIcon(transaction.cat || transaction.catKey || 'other'),
      amount: round2(amountEGP(transaction, rates)),
    }))
    .sort((a, b) => b.amount - a.amount)
    .slice(0, limit);
}

/**
 * كل أرقام الصفحة في كائن واحد. app.js بيرسم منه، والاختبارات بتتأكد من الحساب لوحده.
 */
export function buildInsights({
  state = {}, monthKey = currentMonthKey(), today = '', categoryName = value => String(value || 'مصروف'), categoryIcon = () => '🧾',
} = {}) {
  const transactions = Array.isArray(state.transactions) ? state.transactions : [];
  const rates = state.rates || {};
  const categories = state.categories || [];
  const month = isMonthKey(monthKey) ? monthKey : currentMonthKey();
  const days = daysInMonth(month);
  const flow = monthFlow({ transactions, monthKey: month, rates });
  const daily = dailySpending({ transactions, monthKey: month, rates });
  const dailyRows = dailyNet({ transactions, monthKey: month, rates });
  const isCurrent = today ? month === today.slice(0, 7) : month === currentMonthKey();
  const elapsed = isCurrent ? Math.max(1, Math.min(days, Number(String(today).slice(8, 10)) || days)) : days;
  // «مصروف الشهر» هنا = اللي خرج من محافظك: المصروف + السحوبات، كل حركة مرة واحدة
  // (طلب أيمن، ٢٦ ديسمبر ٢٠٢٦). السحوبات لسه ليها رقمها لوحدها تحت، بس مش بتتحسب مرتين.
  const spending = flow.spending;
  const averagePerDay = elapsed > 0 ? round2(spending / elapsed) : 0;
  const forecast = spending > 0 ? round2((spending / elapsed) * days) : 0;
  // صرف اليوم اللي احنا واقفين عليه لوحده — غير إجمالي الشهر. اللبس بينهم هو اللي كان مضيّع أيمن.
  const todayRow = daily[Math.max(0, Math.min(days, elapsed) - 1)] || { day: elapsed, amount: 0, cumulative: 0 };
  const todaySpending = round2(todayRow.amount);
  // إجمالي السحوبات من أول ما بدأ يسجل، عشان يشوف سحب كام في المجمل مش الشهر بس.
  const withdrawalLedger = ledgerTotals({ transactions, rates });
  const budget = round2(Object.values(state.coreBudget || {}).reduce((sum, value) => sum + num(value), 0));
  const categories_ = categoryBreakdown({ transactions, monthKey: month, categories, rates, categoryName, categoryIcon });
  const income = incomeSources({ transactions, monthKey: month, rates });
  const monthly = monthlyFlows({ transactions, rates, endMonth: month, maxMonths: 12 });
  const weekdays = weekdayProfile({ transactions, monthKey: month, rates });
  const allocation = allocationSplit({ wallets: state.wallets || [], investments: state.investments || [], goals: state.goals || [], debts: state.debts || {}, rates });
  const stats = headlineStats({ transactions, monthKey: month, rates, wallets: state.wallets || [] });
  const reconciliation = cumulativeReconciliation({
    transactions,
    wallets: state.wallets || [],
    goals: state.goals || [],
    investments: state.investments || [],
    rates,
  });
  const cumulative = cumulativeSince({ transactions, rates, startMonth: CUMULATIVE_EPOCH, endMonth: month });
  const top = topExpenses({ transactions, monthKey: month, rates, limit: 5, categoryName, categoryIcon });
  // متوقع النهاردة: نفس حساب كارت الداشبورد، عشان الرقمين ما يتعارضوش.
  const dailyExpectation = dailyExpectationSummary({
    transactions,
    expectations: state.dailyExpectations || {},
    today: today || getCairoDate(),
    rates,
  });
  const hasData = flow.count > 0;
  return {
    month,
    monthDays: days,
    elapsedDays: elapsed,
    isCurrentMonth: isCurrent,
    hasData,
    flow,
    spending,
    withdrawals: {
      month: flow.withdrawal,
      monthCount: stats.withdrawalCount,
      total: withdrawalLedger.withdrawal,
    },
    todaySpending,
    todayDay: todayRow.day,
    dailyExpectation,
    daily,
    dailyRows,
    cumulative,
    cumulativeEpoch: CUMULATIVE_EPOCH,
    budget,
    budgetLeft: budget > 0 ? round2(budget - spending) : null,
    budgetProgress: budget > 0 ? (spending / budget) * 100 : 0,
    averagePerDay,
    forecast,
    savingRate: flow.income > 0 ? (flow.net / flow.income) * 100 : 0,
    daysLeft: Math.max(0, days - elapsed),
    categories: categories_,
    income,
    monthly,
    weekdays,
    allocation,
    reconciliation,
    stats,
    topExpenses: top,
    previous: monthFlow({ transactions, monthKey: shiftMonth(month, -1), rates }),
  };
}

/* ===== رسومات SVG: محاور وشبكة ومنحنيات، من غير أي مكتبة ===== */

const SVG_ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

export function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, character => SVG_ESCAPES[character]);
}

/** أرقام المحاور: 1,234 بتبقى «1.2 ألف» عشان تفضل مقروءة على الموبايل. */
export function compactNumber(value) {
  const amount = Math.abs(Number(value) || 0);
  const trim = number => {
    const rounded = Math.round(number * 10) / 10;
    return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
  };
  const sign = Number(value) < 0 ? '−' : '';
  if (amount >= 1000000) return `${sign}${trim(amount / 1000000)} مليون`;
  if (amount >= 1000) return `${sign}${trim(amount / 1000)} ألف`;
  return `${sign}${Math.round(amount)}`;
}

/** تدريج محور Y: خطوات مستديرة (1، 2، 5، 10) بدل أرقام عشوائية. */
export function niceTicks(minValue, maxValue, targetTicks = 5) {
  const min = Number.isFinite(Number(minValue)) ? Number(minValue) : 0;
  const max = Number.isFinite(Number(maxValue)) ? Number(maxValue) : 0;
  const span = Math.max(1, max - min);
  const rawStep = span / Math.max(1, targetTicks);
  const magnitude = Math.pow(10, Math.floor(Math.log10(rawStep)));
  const normalized = rawStep / magnitude;
  const step = (normalized <= 1 ? 1 : normalized <= 2 ? 2 : normalized <= 2.5 ? 2.5 : normalized <= 5 ? 5 : 10) * magnitude;
  const top = Math.ceil(max / step) * step;
  const bottom = Math.floor(min / step) * step;
  const ticks = [];
  for (let value = bottom; value <= top + step / 2; value += step) ticks.push(Math.round(value * 1000) / 1000);
  return { min: bottom, max: top, step, ticks };
}

function frameOf({ width, height, pad }) {
  return { left: pad.left, top: pad.top, width: width - pad.left - pad.right, height: height - pad.top - pad.bottom };
}

function xAt(value, xMax, frame) {
  const span = xMax || 1;
  return frame.left + (Math.max(0, Math.min(span, value)) / span) * frame.width;
}

function yAt(value, scale, frame) {
  const span = Math.max(0.0001, scale.max - scale.min);
  const ratio = (value - scale.min) / span;
  return frame.top + frame.height - Math.max(0, Math.min(1, ratio)) * frame.height;
}

function yGrid(scale, frame) {
  return scale.ticks.map(tick => {
    const y = yAt(tick, scale, frame);
    return `<line class="ch-grid" x1="${frame.left}" x2="${frame.left + frame.width}" y1="${y.toFixed(1)}" y2="${y.toFixed(1)}"/>`
      + `<text class="ch-tick" x="${frame.left - 6}" y="${(y + 3.4).toFixed(1)}" text-anchor="end">${esc(compactNumber(tick))}</text>`;
  }).join('');
}

function svgWrap({ width, height, label, body }) {
  return `<svg class="ch-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="${esc(label)}" preserveAspectRatio="xMidYMid meet">${body}</svg>`;
}

/**
 * أعمدة مجمّعة بمحورين: أعمدة لكل شهر (دخل/مصروف) + خط الصافي فوقهم.
 * groups: [{ label, values: [دخل, مصروف], net }]
 */
export function groupedBarsSVG({ groups = [], series = [], width = 340, height = 208, label = 'أعمدة', format = value => String(Math.round(Number(value) || 0)) } = {}) {
  const pad = { left: 40, right: 10, top: 16, bottom: 28 };
  const frame = frameOf({ width, height, pad });
  const allValues = groups.flatMap(group => group.values);
  const scale = niceTicks(0, Math.max(1, ...allValues), 5);
  const slot = frame.width / Math.max(1, groups.length);
  const barWidth = Math.min(16, Math.max(5, slot * 0.3));
  const gap = 2.5;
  const bars = groups.map((group, groupIndex) => {
    const center = frame.left + slot * groupIndex + slot / 2;
    const count = group.values.length;
    const totalWidth = barWidth * count + gap * (count - 1);
    return group.values.map((value, valueIndex) => {
      const x = center - totalWidth / 2 + valueIndex * (barWidth + gap);
      const y = yAt(value, scale, frame);
      const zero = yAt(0, scale, frame);
      const height_ = Math.max(value > 0 ? 1.5 : 0, Math.abs(zero - y));
      const color = series[valueIndex]?.color || themeColor('chart-income', '#79e2c0');
      const tip = `${group.label} · ${series[valueIndex]?.label || ''}: ${format(value)}`;
      return `<rect class="ch-bar" x="${x.toFixed(1)}" y="${Math.min(y, zero).toFixed(1)}" width="${barWidth.toFixed(1)}" height="${height_.toFixed(1)}" rx="2.4" fill="${color}" data-tip="${esc(tip)}"><title>${esc(tip)}</title></rect>`;
    }).join('');
  }).join('');
  const xLabels = groups.map((group, groupIndex) => {
    const x = frame.left + slot * groupIndex + slot / 2;
    return `<text class="ch-tick" x="${x.toFixed(1)}" y="${(frame.top + frame.height + 15).toFixed(1)}" text-anchor="middle">${esc(group.label)}</text>`;
  }).join('');
  const baseline = `<line class="ch-axis" x1="${frame.left}" x2="${frame.left + frame.width}" y1="${yAt(0, scale, frame).toFixed(1)}" y2="${yAt(0, scale, frame).toFixed(1)}"/>`;
  return svgWrap({ width, height, label, body: `${yGrid(scale, frame)}${baseline}${bars}${xLabels}` });
}

/**
 * منحنيات بمحاور: كل سلسلة نقاط في مساحة البيانات، مع إمكانية تعبئة تحت الخط
 * وخط متقطع للتوقع ونقطة معلّمة لليوم.
 */
export function lineChartSVG({ series = [], xMax = 30, xTicks = [], yMin = 0, yMax = 1, width = 340, height = 200, label = 'منحنى', format = value => String(Math.round(Number(value) || 0)), xLabel = value => String(value), hitTip = null } = {}) {
  const pad = { left: 42, right: 12, top: 16, bottom: 26 };
  const frame = frameOf({ width, height, pad });
  const scale = niceTicks(yMin, yMax, 5);
  const body = series.map(entry => {
    const points = entry.points.filter(point => Number.isFinite(point.x) && Number.isFinite(point.y));
    if (!points.length) return '';
    const path = points.map((point, index) => `${index === 0 ? 'M' : 'L'}${xAt(point.x, xMax, frame).toFixed(1)},${yAt(point.y, scale, frame).toFixed(1)}`).join(' ');
    const area = entry.area
      ? `<path class="ch-area" d="${path} L${xAt(points[points.length - 1].x, xMax, frame).toFixed(1)},${yAt(Math.max(scale.min, 0), scale, frame).toFixed(1)} L${xAt(points[0].x, xMax, frame).toFixed(1)},${yAt(Math.max(scale.min, 0), scale, frame).toFixed(1)} Z" fill="${entry.color}"/>`
      : '';
    const stroke = entry.dashed
      ? `<path class="ch-line" d="${path}" fill="none" stroke="${entry.color}" stroke-dasharray="4 4"/>`
      : `<path class="ch-line is-draw" pathLength="1" d="${path}" fill="none" stroke="${entry.color}"/>`;
    const dots = (entry.dots || []).map(dot => {
      const x = xAt(dot.x, xMax, frame);
      const y = yAt(dot.y, scale, frame);
      const tip = dot.label ? `${dot.label}${dot.tip ? ` · ${dot.tip}` : ''}` : (dot.tip || '');
      return `<circle class="ch-dot" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3" fill="${entry.color}" data-tip="${esc(tip)}"><title>${esc(tip)}</title></circle>`
        + (dot.text ? `<text class="ch-flag" x="${Math.min(frame.left + frame.width - 4, Math.max(frame.left + 22, x)).toFixed(1)}" y="${(y - 8).toFixed(1)}" text-anchor="middle">${esc(dot.text)}</text>` : '');
    }).join('');
    return `${area}${stroke}${dots}`;
  }).join('');
  const xLabels = xTicks.map(tick => {
    const x = xAt(tick.x, xMax, frame);
    return `<text class="ch-tick" x="${x.toFixed(1)}" y="${(frame.top + frame.height + 15).toFixed(1)}" text-anchor="middle">${esc(tick.label)}</text>`;
  }).join('');
  const zeroLine = scale.min < 0
    ? `<line class="ch-zero" x1="${frame.left}" x2="${frame.left + frame.width}" y1="${yAt(0, scale, frame).toFixed(1)}" y2="${yAt(0, scale, frame).toFixed(1)}"/>`
    : '';
  // مناطق التقاط لكل نقطة على المحور الأفقي: الوقوف أو اللمس في أي مكان فوق الخط
  // بيعرض رقم النقطة دي، مش بس على النقطة نفسها.
  const tickLabels = new Map(xTicks.map(tick => [tick.x, tick.label]));
  const xValues = [...new Set(series.flatMap(entry => entry.points
    .filter(point => Number.isFinite(point.x) && Number.isFinite(point.y))
    .map(point => point.x)))].sort((a, b) => a - b);
  const hits = xValues.map((x, index) => {
    const prev = xValues[index - 1];
    const next = xValues[index + 1];
    const leftEdge = prev === undefined ? x - ((next ?? x + 1) - x) / 2 : (prev + x) / 2;
    const rightEdge = next === undefined ? x + (x - (prev ?? x - 1)) / 2 : (x + next) / 2;
    const left = xAt(Math.max(0, leftEdge), xMax, frame);
    const right = xAt(rightEdge, xMax, frame);
    const readings = series.map(entry => {
      const point = entry.points.find(item => item.x === x && Number.isFinite(item.y));
      return point ? `${entry.label || 'قيمة'} ${format(point.y)}` : '';
    }).filter(Boolean).join(' · ');
    const custom = typeof hitTip === 'function' ? hitTip(x) : null;
    const tip = custom || `${tickLabels.get(x) || xLabel(x)} — ${readings}`;
    return `<rect class="ch-hit" x="${left.toFixed(1)}" y="${frame.top}" width="${Math.max(2, right - left).toFixed(1)}" height="${frame.height}" data-tip="${esc(tip)}"/>`;
  }).join('');
  return svgWrap({
    width, height, label,
    body: `${yGrid(scale, frame)}<line class="ch-axis" x1="${frame.left}" x2="${frame.left + frame.width}" y1="${yAt(scale.min, scale, frame).toFixed(1)}" y2="${yAt(scale.min, scale, frame).toFixed(1)}"/>${zeroLine}${body}${xLabels}${hits}`,
  });
}

/** أعمدة يومية + منحنى المتوسط المتحرك فوقها، بمحور Y مشترك. */
export function barsWithCurveSVG({ bars = [], curve = [], xMax = 30, xTicks = [], width = 340, height = 196, label = 'أعمدة ومنحنى', format = value => String(Math.round(Number(value) || 0)) } = {}) {
  const pad = { left: 40, right: 10, top: 14, bottom: 26 };
  const frame = frameOf({ width, height, pad });
  const maxValue = Math.max(1, ...bars.map(bar => bar.value), ...curve.filter(value => Number.isFinite(value)));
  const scale = niceTicks(0, maxValue, 5);
  const slot = frame.width / Math.max(1, xMax);
  const barWidth = Math.max(2.4, Math.min(11, slot * 0.62));
  const rects = bars.map(bar => {
    const x = xAt(bar.x, xMax, frame) - slot / 2 + (slot - barWidth) / 2;
    const y = yAt(bar.value, scale, frame);
    const zero = yAt(0, scale, frame);
    const height_ = Math.max(bar.value > 0 ? 1.2 : 0, Math.abs(zero - y));
    const tip = bar.label || `يوم ${bar.x}: ${format(bar.value)}`;
    return `<rect class="ch-bar" x="${x.toFixed(1)}" y="${Math.min(y, zero).toFixed(1)}" width="${barWidth.toFixed(1)}" height="${height_.toFixed(1)}" rx="1.8" fill="${bar.color || themeColor('chart-income', '#79e2c0')}" data-tip="${esc(tip)}"><title>${esc(tip)}</title></rect>`;
  }).join('');
  const points = curve.map((value, index) => (Number.isFinite(value) ? `${xAt(index + 1, xMax, frame).toFixed(1)},${yAt(value, scale, frame).toFixed(1)}` : null)).filter(Boolean);
  const curvePath = points.length > 1 ? `<polyline class="ch-line is-average" points="${points.join(' ')}" fill="none"/>` : '';
  const xLabels = xTicks.map(tick => {
    const x = xAt(tick.x, xMax, frame);
    return `<text class="ch-tick" x="${x.toFixed(1)}" y="${(frame.top + frame.height + 15).toFixed(1)}" text-anchor="middle">${esc(tick.label)}</text>`;
  }).join('');
  // منطقة التقاط لكل يوم: الرقم اللي بيظهر بيجمع صرف اليوم ومتوسط آخر ٧ أيام.
  const hits = bars.map((bar, index) => {
    const left = xAt(bar.x, xMax, frame) - slot / 2;
    const average = Number.isFinite(curve[index]) ? ` · متوسط ٧ أيام ${format(curve[index])}` : '';
    const tip = `${bar.label || `يوم ${bar.x}: ${format(bar.value)}`}${average}`;
    return `<rect class="ch-hit" x="${left.toFixed(1)}" y="${frame.top}" width="${Math.max(2, slot).toFixed(1)}" height="${frame.height}" data-tip="${esc(tip)}"/>`;
  }).join('');
  return svgWrap({
    width, height, label,
    body: `${yGrid(scale, frame)}<line class="ch-axis" x1="${frame.left}" x2="${frame.left + frame.width}" y1="${yAt(0, scale, frame).toFixed(1)}" y2="${yAt(0, scale, frame).toFixed(1)}"/>${rects}${curvePath}${xLabels}${hits}`,
  });
}

/** دونات الفئات: كل قطاع بنسبته، وفي النص إجمالي الشهر. */
export function donutSVG({ slices = [], size = 176, thickness = 24, centerValue = '', centerLabel = '', label = 'توزيع', format = value => String(Math.round(Number(value) || 0)) } = {}) {
  const total = slices.reduce((sum, slice) => sum + Math.max(0, Number(slice.value) || 0), 0);
  const radius = (size - thickness) / 2;
  const center = size / 2;
  const circumference = 2 * Math.PI * radius;
  if (total <= 0) {
    return `<div class="ch-empty">مفيش مصروف مسجل الشهر ده، فمفيش توزيع يتعرض.</div>`;
  }
  let offset = 0;
  const rings = slices.map(slice => {
    const share = Math.max(0, Number(slice.value) || 0) / total;
    const length = Math.max(0, share * circumference - 2.4);
    const dash = `${length.toFixed(2)} ${(circumference - length).toFixed(2)}`;
    const shift = (-offset).toFixed(2);
    const tip = `${slice.label}: ${format(slice.value)} · ${Math.round(share * 100)}%`;
    // حلقة مرئية + حلقة التقاط أعرض منها، عشان الإصبع على الموبايل يلاقي القطاع بسهولة.
    const ring = `<circle class="ch-ring" cx="${center}" cy="${center}" r="${radius}" fill="none" stroke="${slice.color || themeColor('chart-income', '#79e2c0')}" stroke-width="${thickness}" stroke-dasharray="${dash}" stroke-dashoffset="${shift}" stroke-linecap="round" transform="rotate(-90 ${center} ${center})" data-tip="${esc(tip)}"><title>${esc(tip)}</title></circle>`
      + `<circle class="ch-slice-hit" cx="${center}" cy="${center}" r="${radius}" fill="none" stroke="transparent" stroke-width="${thickness + 18}" stroke-dasharray="${dash}" stroke-dashoffset="${shift}" transform="rotate(-90 ${center} ${center})" data-tip="${esc(tip)}"/>`;
    offset += share * circumference;
    return ring;
  }).join('');
  return svgWrap({
    width: size, height: size, label,
    body: `<circle cx="${center}" cy="${center}" r="${radius}" fill="none" stroke="${themeColor('track', 'rgba(255,255,255,.055)')}" stroke-width="${thickness}"/>${rings}`
      + `<text class="ch-center-value" x="${center}" y="${center - 1}" text-anchor="middle">${esc(centerValue)}</text>`
      + `<text class="ch-center-label" x="${center}" y="${center + 14}" text-anchor="middle">${esc(centerLabel)}</text>`,
  });
}

/* ===== تركيب الصفحة ===== */

const SHORT_WEEKDAYS = ['أحد', 'اثنين', 'ثلاثاء', 'أربعاء', 'خميس', 'جمعة', 'سبت'];

function defaultMoney(value) {
  return `${Math.round(Number(value) || 0)} ج.م`;
}

function defaultPercent(value) {
  return `${Math.round(Number(value) || 0)}%`;
}

function metricCard({ label, value, note = '', tone = '' }) {
  return `<article class="metric-card${tone ? ` ${tone}` : ''}"><span class="metric-label">${esc(label)}</span>`
    + `<strong class="metric-value">${esc(value)}</strong>`
    + (note ? `<small>${esc(note)}</small>` : '')
    + `</article>`;
}

function factBox(label, value, note = '', tone = '') {
  return `<div class="ins-fact${tone ? ` ${tone}` : ''}"><span>${esc(label)}</span><strong>${esc(value)}</strong>${note ? `<small>${esc(note)}</small>` : ''}</div>`;
}

function legend(items) {
  return `<div class="ins-legend">${items.map(item => `<span class="ins-key"><i style="background:${item.color}"></i>${esc(item.label)}</span>`).join('')}</div>`;
}

function panel({ eyebrow = '', title, tag = '', body, note = '', className = '' }) {
  return `<article class="panel ins-panel${className ? ` ${className}` : ''}">`
    + `<div class="panel-heading"><div>${eyebrow ? `<p class="eyebrow">${esc(eyebrow)}</p>` : ''}<h3>${esc(title)}</h3></div>${tag ? `<span class="subtle-tag">${esc(tag)}</span>` : ''}</div>`
    + body
    + (note ? `<p class="ins-note">${note}</p>` : '')
    + `</article>`;
}

function emptyBlock(text) {
  return `<div class="ins-empty">${esc(text)}</div>`;
}

/** خلاصة مكتوبة: اللي رايح، اللي جاي، واللي مستني. */
export function insightSummary(analysis, fmt = {}) {
  const money = fmt.money || defaultMoney;
  const percent = fmt.percent || defaultPercent;
  const monthLabel = fmt.monthLabel || shortMonthLabel;
  const lines = [];
  const { flow, categories, income, allocation, budget, budgetLeft, budgetProgress, forecast, isCurrentMonth, hasData, stats } = analysis;
  if (!hasData) {
    lines.push(`مفيش حركات مسجلة في ${monthLabel(analysis.month)}، فالرسومات اللي تحت فاضلة. اختار شهر تاني من فوق، أو سجّل أول حركة.`);
    if (allocation.liabilities > 0) lines.push(`اللي عليك ${money(allocation.liabilities)}، وصافي ثروتك ${money(allocation.netWorth)}.`);
    return lines;
  }
  if (flow.count < 5) {
    lines.push(`الشهر ده لسه فيه ${flow.count} حركة بس، فالأرقام دي مبدئية. الرسومات اللي تحت بتوضّح الصورة أكتر لما تسجّل حركات أكتر.`);
  }
  const spent = Number.isFinite(Number(analysis.spending)) ? Number(analysis.spending) : flow.expense;
  lines.push(`صرفت ${money(spent)} ودخلك ${money(flow.income)}، فالصافي ${money(flow.net, { sign: true })}.`);
  if (flow.withdrawal > 0) {
    lines.push(`وسحبت كمان ${money(flow.withdrawal)} في ${stats.withdrawalCount} سحبة، داخلة في مصروف الشهر بس مش في المصروف اليومي.`);
  }
  if (categories.rows[0]) {
    lines.push(`أكبر بند صرف «${categories.rows[0].name}» بـ ${money(categories.rows[0].amount)}، يعني ${percent(categories.rows[0].share)} من مصروف الشهر.`);
  }
  if (budget > 0) {
    lines.push(budgetLeft < 0
      ? `خطة الشهر ${money(budget)} وعدّيتها بـ ${money(Math.abs(budgetLeft))}.`
      : `خطة الشهر ${money(budget)}، صرفت ${percent(budgetProgress)} منها وفاضل ${money(budgetLeft)}.`);
  }
  if (isCurrentMonth && forecast > 0) {
    lines.push(`لو كملت بنفس معدل ${money(analysis.averagePerDay)} في اليوم، آخر الشهر هتوصل حوالي ${money(forecast)}.`);
  }
  const todayExpectation = analysis.dailyExpectation;
  if (isCurrentMonth && todayExpectation?.hasExpectation && todayExpectation.remaining < 0) {
    lines.push(`عدّيت متوقعك النهارده بـ ${money(Math.abs(todayExpectation.remaining))}.`);
  }
  if (income.total > 0) {
    const names = income.sources.slice(0, 3).map(source => source.label);
    lines.push(`فلوسك جاية من ${names.join('، ')}${income.sources.length > 3 ? ' وغيرها' : ''}.`);
  }
  if (allocation.liabilities > 0) {
    lines.push(`وفلوسك واقفة في ${money(allocation.totalAssets)} أصول، وعليك ${money(allocation.liabilities)} ديون، فصافي ثروتك ${money(allocation.netWorth)}.`);
  }
  if (stats.topWallet) {
    lines.push(`أكتر محفظة بتدفع منها «${stats.topWallet.name}» (${stats.topWallet.count} حركة).`);
  }
  return lines;
}

/**
 * الصفحة كلها كنص HTML واحد. app.js بيحطّه في #insightsBody.
 */
export function renderInsightsPage(analysis, fmt = {}) {
  const money = fmt.money || defaultMoney;
  const percent = fmt.percent || defaultPercent;
  const monthLabel = fmt.monthLabel || shortMonthLabel;
  const dateLabel = fmt.dateLabel || (value => String(value || ''));
  const { flow, daily, categories, income, monthly, weekdays, allocation, stats, topExpenses, budget, budgetLeft, budgetProgress } = analysis;
  const monthName = monthLabel(analysis.month);
  // عرض الرسم حسب الشاشة: على الموبايل ٣٤٠ وحدة (نص مقروء)، وعلى اللابتوب أوسع.
  const wide = fmt.wide === true;
  const chartWidth = wide ? 640 : 340;
  const chartHeight = wide ? 248 : 208;
  const parts = [];

  /* 1) الأرقام الكبيرة */
  const monthSpend = analysis.spending;
  parts.push(`<div class="ins-kpis">${[
    metricCard({ label: 'مصروف الشهر', value: money(monthSpend), note: stats.expenseCount ? `${stats.expenseCount} حركة` : 'مفيش مصروف مسجل' }),
    metricCard({ label: `صرفت يوم ${analysis.todayDay} لوحده`, value: money(analysis.todaySpending), note: analysis.isCurrentMonth ? 'يوم واحد بس، مش إجمالي الشهر' : 'آخر يوم في الشهر' }),
    metricCard({ label: 'الدخل', value: money(flow.income), note: flow.incomeCount ? `${flow.incomeCount} حركة دخل` : 'مفيش دخل مسجل' }),
    metricCard({ label: 'الصافي', value: money(flow.net, { sign: true }), note: flow.withdrawal > 0 ? `بعد سحب ${money(flow.withdrawal)}` : 'الدخل ناقص اللي خرج', tone: flow.net < 0 ? 'is-negative' : 'is-positive' }),
    metricCard({ label: 'المتوقع بنهاية الشهر', value: monthSpend > 0 ? money(analysis.forecast) : '—', note: `بمعدل ${money(analysis.averagePerDay)} في اليوم` }),
    metricCard({ label: 'معدل الادخار', value: flow.income > 0 ? percent(analysis.savingRate) : '—', note: flow.income > 0 ? 'من الدخل المسجل' : 'محتاج دخل مسجل' }),
    metricCard({ label: budget > 0 ? 'الباقي من الخطة' : 'خطة الشهر', value: budget > 0 ? money(budgetLeft) : 'مش محددة', note: budget > 0 ? `الخطة ${money(budget)} · صرفت ${percent(budgetProgress)}` : 'حدد سقوف الفئات من الميزانية', tone: budget > 0 && budgetLeft < 0 ? 'is-negative' : '' }),
    metricCard({ label: 'أيام فيها صرف', value: `${stats.spendDays} من ${analysis.monthDays}`, note: stats.spendDays ? `متوسط ${money(stats.avgExpense)} للحركة` : 'مفيش أيام صرف' }),
  ].join('')}</div>`);

  /* 1ب) السحوبات: رقم باين لوحده، مش مصروف الشهر ومش في الفئات */
  const wd = analysis.withdrawals || { month: 0, monthCount: 0, total: 0 };
  parts.push(`<div class="ins-withdraw${wd.month > 0 ? ' has-amount' : ''}">`
    + `<span class="ins-withdraw-icon" aria-hidden="true">↗</span>`
    + `<span class="ins-withdraw-main"><strong>سحبت في ${esc(monthName)}: ${esc(money(wd.month))}</strong>`
    + `<small>${wd.monthCount > 0 ? `${wd.monthCount} سحبة · ` : ''}داخلة في مصروف الشهر مرة واحدة · ومش في المصروف اليومي ولا في الفئات · إجمالي سحوباتك من الأول ${esc(money(wd.total))}</small></span>`
    + `</div>`);

  /* 1ج) متوقع النهاردة مقابل اللي اتصرف فعلاً — لليوم الحالي بس */
  if (analysis.isCurrentMonth) {
    const expectation = analysis.dailyExpectation || {};
    const hasExpectation = expectation.hasExpectation === true;
    const over = hasExpectation && expectation.remaining < 0;
    const ratio = hasExpectation ? Math.max(expectation.ratio > 0 ? 3 : 0, Math.min(100, expectation.ratio * 100)) : 0;
    const expectationBody = hasExpectation
      ? `<div class="ins-facts">${[
        factBox('متوقع النهاردة', money(expectation.expected), 'الرقم اللي انت كتبته'),
        factBox('اتصرف فعلاً', money(expectation.spent), 'من كل الفئات'),
        factBox(over ? 'زيادة عن المتوقع' : 'الباقي من المتوقع', money(expectation.remaining, { sign: true }), over ? 'عدّيت اللي خططته' : 'لسه معاك', over ? 'is-negative' : ''),
      ].join('')}</div>`
        + `<div class="meter-track ins-daily-expect-meter"><span style="width:${ratio}%${over ? ';background:var(--danger)' : ''}"></span></div>`
      : `<div class="ins-empty ins-empty-action"><p>${esc('لسه ما حددتش متوقع النهاردة.')}</p><button class="button button-mint" type="button" data-action="daily-expect">حدد متوقع النهاردة</button></div>`;
    parts.push(panel({
      eyebrow: 'النهاردة',
      title: 'متوقع النهاردة مقابل اللي اتصرف',
      tag: dateLabel(expectation.date || analysis.month),
      body: expectationBody,
      note: hasExpectation
        ? `${dailyExpectationCopy(expectation, money)} الرقم ده للمقارنة بس، مش داخل في خطة الشهر ولا ميزانية اليوم.`
        : 'السؤال بييجي أول ما تفتح التطبيق بعد ٦ الصبح، ولو قلت «مش دلوقتي» بيرجع تاني في الفتحة اللي بعدها.',
      className: 'ins-daily-expect',
    }));
  }

  /* 2) الخلاصة */
  const summaryLines = insightSummary(analysis, fmt);
  parts.push(`<article class="ins-summary"><span class="ins-summary-star" aria-hidden="true">✦</span><div><strong>الخلاصة في ${esc(monthName)}</strong><ul>${summaryLines.map(line => `<li>${esc(line)}</li>`).join('')}</ul></div></article>`);

  /* 3) شهر بشهر */
  // عمود «مصروف» في الجدول والرسم = اللي خرج فعلاً من المحافظ: المصروف + السحوبات.
  const monthlyGroups = monthly.map(row => ({
    label: shortMonthLabel(row.month),
    values: [row.income, round2(row.expense + row.withdrawal)],
    net: row.net,
  }));
  const monthlyTable = monthly.filter(row => row.count > 0 || row.month === analysis.month);
  parts.push(panel({
    eyebrow: 'كل الفترة المسجلة',
    title: 'الدخل والمصروف شهر بشهر',
    tag: 'بالجنيه المصري',
    body: `${legend([{ label: 'دخل', color: themeColor('chart-income', '#79e2c0') }, { label: 'مصروف', color: themeColor('chart-expense', '#f092a4') }])}`
      + `<div class="ins-chart">${groupedBarsSVG({ groups: monthlyGroups, series: [{ label: 'دخل', color: themeColor('chart-income', '#79e2c0') }, { label: 'مصروف', color: themeColor('chart-expense', '#f092a4') }], label: 'الدخل والمصروف شهر بشهر', format: money, width: chartWidth, height: chartHeight })}</div>`
      + `<div class="ins-table" role="table" aria-label="جدول الشهور">`
      + `<div class="ins-tr ins-th" role="row"><span>الشهر</span><span>دخل</span><span>مصروف</span><span>صافي</span></div>`
      + monthlyTable.map(row => `<div class="ins-tr" role="row"><span>${esc(shortMonthLabel(row.month))}</span><span>${esc(money(row.income))}</span><span>${esc(money(row.expense + row.withdrawal))}</span><span class="${row.net < 0 ? 'is-down' : 'is-up'}">${esc(money(row.net, { sign: true }))}</span></div>`).join('')
      + `</div>`,
    note: 'كل شهر ليه عمودين: الدخل والمصروف. الصافي في الجدول تحت (الدخل ناقص المصروف والسحب)، والمنحنى اللي بعده بيوضّحه شهر ورا شهر.',
  }));

  /* 3ب) التراكمي: من أول الشهر اللي اتصفّر فيه، ومن غير أي حاجة قبله */
  const cumulative = analysis.cumulative || { rows: [], income: 0, expense: 0, withdrawal: 0, spending: 0, net: 0, count: 0, beforeStart: true };
  const epochMonth = analysis.cumulativeEpoch || CUMULATIVE_EPOCH;
  const signedMoney = value => `${value < 0 ? '−' : value > 0 ? '+' : ''}${money(Math.abs(value))}`;
  if (cumulative.beforeStart) {
    parts.push(panel({
      eyebrow: 'تراكمي',
      title: `التراكمي من أول ${monthLabel(epochMonth)}`,
      body: emptyBlock(`التراكمي اتصفّر من أول ${monthLabel(epochMonth)}، ومش بيحسب أي حاجة قبله. اختار ${monthLabel(epochMonth)} أو أي شهر بعده عشان تشوفه.`),
    }));
  } else {
    const startLabel = monthLabel(cumulative.startMonth);
    const priorNet = round2((cumulative.rows || []).filter(row => row.month < analysis.month).reduce((sum, row) => sum + row.net, 0));
    const dailyMap = new Map((analysis.dailyRows || []).map(row => [row.day, row]));
    const lastDay = analysis.isCurrentMonth ? analysis.elapsedDays : analysis.monthDays;
    const points = (analysis.dailyRows || []).slice(0, lastDay).map(row => ({ x: row.day, y: round2(priorNet + row.cumulative) }));
    const lastPoint = points[points.length - 1] || { x: 1, y: priorNet };
    const cumulativeHitTip = day => {
      const row = dailyMap.get(day);
      if (!row) return null;
      const withdrew = row.withdrawal > 0 ? ` · سحبت ${money(row.withdrawal)}` : '';
      return `يوم ${day} · التراكمي ${signedMoney(round2(priorNet + row.cumulative))} · صرفت النهارده ${money(row.expense)}${withdrew}`;
    };
    const startNote = cumulative.startMonth < analysis.month
      ? `الحساب من أول ${startLabel}: ${signedMoney(cumulative.net)}، وده اللي الرسم بيبدأ منه فوق الشهر ده.`
      : `الحساب بيبدأ من صفر يوم 1 ${startLabel}.`;
    parts.push(panel({
      eyebrow: `تراكمي — من أول ${startLabel}`,
      title: 'التراكمي من أول الشهر',
      tag: `الصافي ${signedMoney(cumulative.net)}`,
      body: `<div class="ins-bridge">`
        + `<div class="ins-bridge-row"><span class="ins-bridge-label">دخل من أول ${esc(startLabel)}<small>كل الدخل المسجل في الفترة دي</small></span><strong class="is-up">${esc(signedMoney(cumulative.income))}</strong></div>`
        + `<div class="ins-bridge-row"><span class="ins-bridge-label">صرفت من أول ${esc(startLabel)}<small>مصروف عادي، من غير السحوبات</small></span><strong class="${cumulative.expense > 0 ? 'is-down' : ''}">${esc(signedMoney(-cumulative.expense))}</strong></div>`
        + (cumulative.withdrawal > 0
          ? `<div class="ins-bridge-row"><span class="ins-bridge-label">سحبت من أول ${esc(startLabel)}<small>خرج من محافظك في سحوبات</small></span><strong class="is-down">${esc(signedMoney(-cumulative.withdrawal))}</strong></div>`
          : '')
        + `<div class="ins-bridge-row is-total"><span class="ins-bridge-label">= التراكمي</span><strong class="${cumulative.net < 0 ? 'is-down' : 'is-up'}">${esc(signedMoney(cumulative.net))}</strong></div>`
        + `</div>`
        + `<p class="ins-sub-title">التراكمي يوم بيوم في ${esc(monthName)}</p>`
        + `${legend([{ label: 'التراكمي من أول الشهر', color: themeColor('chart-income', '#6ff0b8') }])}`
        + `<div class="ins-chart">${lineChartSVG({
          series: [{ label: 'التراكمي', points, color: themeColor('chart-income', '#6ff0b8'), area: true, dots: [{ x: lastPoint.x, y: lastPoint.y, label: 'آخر يوم', tip: signedMoney(lastPoint.y) }] }],
          xMax: lastDay,
          xTicks: [1, 5, 10, 15, 20, 25, analysis.monthDays].filter((day, index, list) => day <= lastDay && list.indexOf(day) === index).map(day => ({ x: day, label: String(day) })),
          yMin: Math.min(0, ...points.map(point => point.y)),
          yMax: Math.max(0, ...points.map(point => point.y)),
          label: 'التراكمي من أول الشهر يوم بيوم',
          format: money,
          xLabel: day => `يوم ${day}`,
          hitTip: cumulativeHitTip,
          width: chartWidth,
          height: chartHeight,
        })}</div>`,
      note: `${startNote} أي حركة قبل كده مش داخلة في الحساب خالص. الخط بيطلع مع الدخل وينزل مع المصروف والسحب، والقيمة على أي يوم هي مجموع الفترة كلها لحد اليوم ده.`
        + ' السحوبات بتتحسب هنا فلوس خرجت من محفظتك، حتى لو مش متسجلة كمصروف في الفئات.',
    }));
  }

  /* 4) إيقاع الصرف: كل رقم متسمّى، والفرق بين «النهارده» و«إجمالي الشهر» مكتوب صريح */
  if (analysis.hasData) {
    const elapsed = analysis.elapsedDays;
    const actual = daily.slice(0, elapsed).map(row => ({ x: row.day, y: row.cumulative }));
    // الرقم اللي في التلميح لازم يطابق الخط الأخضر: صرف اليوم، وإجمالي الصرف من أول الشهر.
    const spendingByDay = new Map(daily.map(row => [row.day, row]));
    const paceHitTip = day => {
      const row = spendingByDay.get(day);
      if (!row) return null;
      return `يوم ${day} · صرفت النهارده ${money(row.amount)} · إجمالي من أول الشهر ${money(row.cumulative)}`;
    };
    const series = [{ label: 'إجمالي اللي صرفته من أول الشهر', points: actual, color: themeColor('chart-expense', '#6ff0b8'), area: true, dots: [{ x: actual[actual.length - 1].x, y: actual[actual.length - 1].y, label: `إجمالي لحد يوم ${elapsed}`, tip: money(actual[actual.length - 1].y), text: money(actual[actual.length - 1].y) }] }];
    // خطة الشهر بتترسم بس لو قريبة من أرقامك؛ لو أعلى بكتير بتضغط الرسم ويبقى مش مقروء،
    // فبنتكلم عنها في سطر لوحده بدل ما نرسمها.
    const planShown = budget > 0 && budget <= Math.max(analysis.spending, analysis.forecast, 1) * 2.5;
    if (planShown) series.push({ label: 'خطة الشهر', points: [{ x: 1, y: budget / analysis.monthDays }, { x: analysis.monthDays, y: budget }], color: themeColor('chart-plan', '#ffd166'), dashed: true });
    if (analysis.isCurrentMonth && analysis.forecast > 0) {
      series.push({ label: 'المتوقع بنهاية الشهر', points: [{ x: elapsed, y: analysis.spending }, { x: analysis.monthDays, y: analysis.forecast }], color: themeColor('chart-forecast', '#c3aaff'), dashed: true });
    }
    const xTicks = [1, 5, 10, 15, 20, 25, analysis.monthDays].filter((day, index, list) => day <= analysis.monthDays && list.indexOf(day) === index).map(day => ({ x: day, label: String(day) }));
    const yMax = Math.max(planShown ? budget : 0, analysis.forecast, analysis.spending, 1) * 1.12;
    parts.push(panel({
      eyebrow: 'الصرف التراكمي — يوم بيوم',
      title: `فلوسك بتخلص على إيقاع إيه في ${monthName}`,
      tag: `يوم ${elapsed} من ${analysis.monthDays}`,
      body: `${legend([{ label: 'إجمالي اللي صرفته من أول الشهر', color: themeColor('chart-expense', '#6ff0b8') }, ...(planShown ? [{ label: 'خطة الشهر', color: themeColor('chart-plan', '#ffd166') }] : []), ...(analysis.isCurrentMonth && analysis.forecast > 0 ? [{ label: 'المتوقع بنهاية الشهر', color: themeColor('chart-forecast', '#c3aaff') }] : [])])}`
        + `<div class="ins-chart">${lineChartSVG({ series, xMax: analysis.monthDays, xTicks, yMax, label: 'الصرف التراكمي مقابل الخطة', format: money, xLabel: day => `يوم ${day}`, hitTip: paceHitTip, width: chartWidth, height: chartHeight })}</div>`
        + `<div class="ins-facts">${[
          factBox(`صرفت يوم ${elapsed} لوحده`, money(analysis.todaySpending), 'اليوم ده بس'),
          factBox(`إجمالي من 1 ${monthName} ليوم ${elapsed}`, money(analysis.spending), `${elapsed} يوم مع بعض`),
          factBox('المتوقع توصل آخر الشهر', money(analysis.forecast), `بمعدل ${money(analysis.averagePerDay)} × ${analysis.monthDays} يوم`),
        ].join('')}</div>`,
      note: 'الخط الأخضر مجموع، مش صرف اليوم: النقطة اللي على يوم ٢٥ معناها كل اللي صرفته من يوم ١ لحد ٢٥. صرف يوم ٢٥ لوحده مكتوب تحت الرسم.'
        + (analysis.isCurrentMonth && analysis.forecast > 0 ? ` والمتوقع = لو كملت بنفس معدلك (${money(analysis.averagePerDay)} في اليوم) هتوصل ${money(analysis.forecast)} آخر الشهر.` : '')
        + (planShown
          ? ` والخط المتقطع الكهرماني خطة الشهر (${money(budget)}) موزعة على ${analysis.monthDays} يوم: طالما الأخضر تحته، انت جوه الخطة.`
          : budget > 0
            ? ` خطة الشهر ${money(budget)} أعلى من اللي بتصرفه بكتير (صرفت ${percent(budgetProgress)} منها)، فمش مرسومة عشان الرسم يفضل مقروء.`
            : ' مفيش سقوف فئات محددة، فمفيش خط خطة — حددها من صفحة الميزانية.'),
    }));
  }

  /* 5) يوم بيوم */
  if (analysis.hasData) {
    const bars = daily.map(row => ({ x: row.day, value: row.amount, label: `يوم ${row.day}: ${money(row.amount)}` }));
    const curve = movingAverage(daily.map(row => row.amount), 7);
    const xTicks = [1, 5, 10, 15, 20, 25, analysis.monthDays].filter((day, index, list) => day <= analysis.monthDays && list.indexOf(day) === index).map(day => ({ x: day, label: String(day) }));
    parts.push(panel({
      eyebrow: 'يوم بيوم',
      title: 'الصرف اليومي ومتوسط آخر ٧ أيام',
      tag: `أعلى يوم ${money(Math.max(...daily.map(row => row.amount)))}`,
      body: `${legend([{ label: 'صرف اليوم', color: themeColor('chart-daily', '#79e2c0') }, { label: 'متوسط ٧ أيام', color: themeColor('chart-avg', '#f0c273') }])}`
        + `<div class="ins-chart">${barsWithCurveSVG({ bars, curve, xMax: analysis.monthDays, xTicks, label: 'الصرف اليومي ومتوسط ٧ أيام', format: money, width: chartWidth, height: chartHeight })}</div>`,
      note: 'الأعمدة هي صرف كل يوم، والخط الكهرماني متوسط آخر ٧ أيام: لما يطلع فوق الأعمدة يبقى الصرف زاد، ولما ينزل يبقى الدنيا هديت.',
    }));
  }

  /* 6) رايحة فين + جاية منين */
  const donutSlices = categories.rows.slice(0, 7).map(row => ({ label: row.name, value: row.amount, color: row.color }));
  const rest = categories.rows.slice(7);
  if (rest.length) donutSlices.push({ label: 'حاجات تانية', value: rest.reduce((sum, row) => sum + row.amount, 0), color: themeColor('chart-other', '#7a8b82') });
  const donutBody = categories.rows.length
    ? `<div class="ins-split"><div class="ins-donut">${donutSVG({ slices: donutSlices, centerValue: money(categories.total), centerLabel: 'مصروف الشهر', label: 'توزيع المصروف على الفئات', format: money, size: wide ? 210 : 176 })}</div>`
      + `<div class="ins-donut-legend">${donutSlices.map(slice => `<div class="ins-dl-row"><i style="background:${slice.color}"></i><span class="ins-dl-name">${esc(slice.label)}</span><strong>${esc(money(slice.value))}</strong><span class="ins-dl-share">${esc(percent(categories.total > 0 ? (slice.value / categories.total) * 100 : 0))}</span></div>`).join('')}</div></div>`
    : emptyBlock('مفيش مصروف مسجل في الشهر ده، فمفيش توزيع.');

  const incomeBody = income.total > 0
    ? `<div class="ins-bars">${income.sources.map(source => `<div class="ins-bar-row"><div class="ins-bar-head"><strong>${esc(source.label)}</strong><span>${esc(money(source.amount))} · ${esc(percent(source.share))}</span></div><div class="ins-bar-track"><span style="width:${Math.max(3, source.share)}%"></span></div></div>`).join('')}</div>`
      + `<p class="ins-inline-total">إجمالي الدخل ${esc(money(income.total))} من ${income.sources.length} مصدر.</p>`
    : emptyBlock('مفيش دخل مسجل في الشهر ده.');

  parts.push(`<div class="ins-grid-2">${panel({
    eyebrow: 'اللي رايح',
    title: 'فلوسك رايحة فين',
    tag: `${categories.rows.length} فئة`,
    body: donutBody,
    note: 'كل قطاع في الدونات فئة، وحجمه نسبته من مصروف الشهر. الفئات اللي تحت ٧ بتتجمّع في «حاجات تانية».',
  })}${panel({
    eyebrow: 'اللي جاي',
    title: 'فلوسك جاية منين',
    tag: income.total > 0 ? money(income.total) : 'مفيش دخل',
    body: incomeBody,
    note: 'الدخل مجمّع بالاسم اللي انت كتبته في الحركة، عشان تشوف أكتر مصدر بيجيب فلوس.',
  })}</div>`);

  /* 7) الفئات مقابل الشهر اللي فات */
  if (categories.rows.length) {
    const rows = categories.rows.map(row => {
      const deltaText = row.previous === 0 ? 'جديد' : `${row.delta > 0 ? '+' : row.delta < 0 ? '−' : ''}${money(Math.abs(row.delta))}`;
      const deltaClass = row.delta > 0 ? 'is-down' : row.delta < 0 ? 'is-up' : '';
      return `<div class="ins-cat-row"><span class="ins-cat-name"><span class="category-emoji">${esc(row.icon)}</span><span>${esc(row.name)}</span></span>`
        + `<span class="ins-cat-meter"><span style="width:${Math.max(2, row.share)}%;background:${row.color}"></span></span>`
        + `<strong class="ins-cat-amount">${esc(money(row.amount))}</strong>`
        + `<span class="ins-cat-share">${esc(percent(row.share))}</span>`
        + `<span class="ins-cat-delta ${deltaClass}">${esc(deltaText)}</span></div>`;
    }).join('');
    parts.push(panel({
      eyebrow: 'مقارنة',
      title: 'الفئات: الشهر ده مقابل اللي فات',
      tag: analysis.previous.expense > 0 ? `الشهر اللي فات ${money(analysis.previous.expense)}` : 'مفيش شهر سابق',
      body: `<div class="ins-cat-list">${rows}</div>`,
      note: 'النسبة هي نصيب الفئة من مصروف الشهر، والعمود اللي في الآخر هو الفرق عن الشهر اللي فات. «جديد» يعني مكنش فيه صرف على الفئة دي الشهر اللي فات.',
    }));
  }

  /* 8) أيام الأسبوع */
  if (analysis.hasData) {
    const heaviest = [...weekdays.days].sort((a, b) => b.amount - a.amount)[0];
    const weekdayGroups = weekdays.days.map(day => ({ label: SHORT_WEEKDAYS[day.index], values: [day.amount], net: 0 }));
    parts.push(panel({
      eyebrow: 'العادة',
      title: 'صرفك على أيام الأسبوع',
      tag: heaviest && heaviest.amount > 0 ? `أتقل يوم ${heaviest.label}` : 'مفيش صرف',
      body: `<div class="ins-chart">${groupedBarsSVG({ groups: weekdayGroups, series: [{ label: 'صرف', color: themeColor('chart-1', '#78c9ef') }], label: 'الصرف على أيام الأسبوع', format: money, width: chartWidth, height: wide ? 230 : 190 })}</div>`,
      note: heaviest && heaviest.amount > 0
        ? `${heaviest.label} هو أتقل يوم بـ ${money(heaviest.amount)} (${percent(heaviest.share)} من صرف الشهر). ${weekdays.days.filter(day => day.amount === 0).length} من أيام الأسبوع مفيش فيهم صرف خالص.`
        : 'مفيش صرف مسجل الشهر ده.',
    }));
  }

  /* 9) فلوسك واقفة فين */
  const allocationRows = allocation.assets.map(row => `<div class="ins-alloc-row"><i style="background:${row.color}"></i><span>${esc(row.label)}</span><strong>${esc(money(row.amount))}</strong><span class="ins-dl-share">${esc(percent(row.share))}</span></div>`).join('');
  const allocationBar = allocation.totalAssets > 0
    ? `<div class="ins-alloc-bar">${allocation.assets.map(row => `<span style="width:${row.share}%;background:${row.color}" data-tip="${esc(`${row.label}: ${money(row.amount)} · ${percent(row.share)}`)}" title="${esc(row.label)}"></span>`).join('')}</div>`
    : emptyBlock('مفيش أصول مسجلة.');
  parts.push(panel({
    eyebrow: 'الصورة الكبيرة',
    title: 'فلوسك واقفة فين',
    tag: `صافي الثروة ${money(allocation.netWorth)}`,
    body: allocationBar + `<div class="ins-alloc-list">${allocationRows}</div>`
      + `<div class="ins-alloc-foot"><div><span>إجمالي الأصول</span><strong>${esc(money(allocation.totalAssets))}</strong></div><div class="is-down"><span>اللي عليك</span><strong>${esc(money(allocation.liabilities))}</strong></div><div><span>الصافي</span><strong>${esc(money(allocation.netWorth))}</strong></div></div>`,
    note: 'المحافظ هي الكاش والحسابات، والاستثمارات قيمتها الحالية، والمدخر في الأهداف خرج من المحفظة بس لسه من فلوسك. اللي عليك بيتخصم من الإجمالي.',
  }));

  /* 10) أرقام صغيرة */
  parts.push(panel({
    eyebrow: 'تفاصيل',
    title: 'أرقام من الشهر',
    body: `<div class="ins-stats">${[
      ['أكبر مصروف', stats.biggestExpense ? `${money(stats.biggestExpense.amount)} · ${stats.biggestExpense.desc}` : '—'],
      ['أكبر دخل', stats.biggestIncome ? `${money(stats.biggestIncome.amount)} · ${stats.biggestIncome.desc}` : '—'],
      ['متوسط الحركة', stats.avgExpense ? money(stats.avgExpense) : '—'],
      ['عدد الحركات', String(flow.count)],
      ['تحويلات بين محافظك', String(stats.transferCount)],
      ['سحوبات', stats.withdrawalCount ? `${money(stats.withdrawalTotal)} · ${stats.withdrawalCount}` : 'مفيش'],
      ['أكتر محفظة استخدمتها', stats.topWallet ? `${stats.topWallet.name} · ${stats.topWallet.count} حركة` : '—'],
      ['أيام من غير صرف', String(Math.max(0, analysis.elapsedDays - stats.spendDays))],
    ].map(([label, value]) => `<div class="ins-stat"><span>${esc(label)}</span><strong>${esc(value)}</strong></div>`).join('')}</div>`,
    note: 'التحويلات بين محافظك مش مصروف ومش دخل، عشان كده مش داخلة في أي إجمالي فوق. السحوبات ليها رقمها لوحدها فوق، وبتخصم من محفظتك ومن التراكمي، بس مش بتتحسب مصروف الشهر ولا في الفئات.',
  }));

  /* 11) أكبر الحركات */
  if (topExpenses.length) {
    parts.push(panel({
      eyebrow: 'أكبر الحركات',
      title: 'أعلى ٥ مصاريف في الشهر',
      body: `<div class="ins-top-list">${topExpenses.map(row => `<div class="ins-top-row"><span class="category-emoji">${esc(row.icon)}</span><span class="ins-top-main"><strong>${esc(row.desc)}</strong><small>${esc(row.category)} · ${esc(dateLabel(row.date))}</small></span><strong class="ins-top-amount">${esc(money(row.amount))}</strong></div>`).join('')}</div>`,
    }));
  }

  return parts.join('');
}
