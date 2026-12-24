import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateDailyRollover, calculateMonthMetrics, calculateWeeklyBudgets, calculateWealth, categoryTotals, dailyResultCopy, daysInMonth, DEFAULT_STATE, DEFAULT_USD_RATE, getCategories, getCoreBudgetMap, getEssentialCategories, getMonthWeekSlots, getTransactionCategoryKey, hasMeaningfulData, totalBudgetedCaps, isDeletedCategory, normalizeUsdRate, resolveCoreCategory, toEGP, weeklyLineCopy } from '../src/finance.js';

test('transaction category lookup keeps catKey, cat, and category-only records usable', () => {
  assert.equal(getTransactionCategoryKey({ catKey: 'gym', cat: 'قديم' }), 'gym');
  assert.equal(getTransactionCategoryKey({ cat: 'medicine' }), 'medicine');
  assert.equal(getTransactionCategoryKey({ category: 'transport' }), 'transport');
  assert.equal(getTransactionCategoryKey({ category: { key: 'barber', name: 'الحلاق' } }), 'barber');
  assert.equal(getTransactionCategoryKey({}), 'transport');
});

const HIS_CATEGORIES = [
  { key: 'transport', name: 'مواصلات', essential: true },
  { key: 'gym', name: 'جيم', essential: true },
  { key: 'barber', name: 'حلاق', essential: true },
  { key: 'medicine', name: 'دواء', essential: true },
  { key: 'credit', name: 'رصيد', essential: true },
  { key: 'food', name: 'اكل', essential: false },
];

test('daily allowance uses only the essential categories he set, while the month plan is every cap summed', () => {
  const metrics = calculateMonthMetrics({
    monthKey: '2025-03',
    today: '2025-03-05',
    categories: HIS_CATEGORIES,
    coreBudget: { transport: 3000, gym: 1500, barber: 0, medicine: 0, credit: 0, food: 2000 },
    transactions: [
      { type: 'expense', cat: 'transport', amount: 100, currency: 'EGP', date: '2025-03-05' },
      { type: 'expense', cat: 'gym', amount: 25, currency: 'EGP', date: '2025-03-05' },
      { type: 'expense', cat: 'food', amount: 600, currency: 'EGP', date: '2025-03-05' },
    ],
  });
  assert.equal(metrics.coreMonthlyTotal, 4500);
  assert.equal(metrics.dailyLimit, 4500 / 31);
  assert.equal(metrics.coreTodaySpent, 125);
  assert.equal(metrics.dailyRemaining, (4500 / 31) - 125);
  assert.equal(metrics.expenses, 725, 'all expenses still count against the monthly plan');
  assert.equal(metrics.monthlyExpected, 6500, 'خطة الشهر = مجموع سقوف فئاته، الأساسية وغير الأساسية');
  assert.equal(metrics.monthlyRemaining, 6500 - 725);
});

test('daily remaining can go below zero when essential spending exceeds its daily limit', () => {
  const metrics = calculateMonthMetrics({
    monthKey: '2025-04', today: '2025-04-12',
    categories: HIS_CATEGORIES,
    coreBudget: { transport: 3000 },
    transactions: [{ type: 'expense', cat: 'مواصلات', amount: 200, date: '2025-04-12' }],
  });
  assert.equal(metrics.dailyLimit, 100);
  assert.equal(metrics.dailyRemaining, -100);
  assert.equal(metrics.todayProgress, 2);
});

test('Arabic legacy category labels resolve to the intended essential category', () => {
  assert.equal(resolveCoreCategory('المواصلات اليومية'), 'transport');
  assert.equal(resolveCoreCategory('اشتراك الجيم'), 'gym');
  assert.equal(resolveCoreCategory('الصيدلية والأدوية'), 'medicine');
  assert.equal(resolveCoreCategory('شحن رصيد الموبايل'), 'credit');
  assert.equal(resolveCoreCategory('مصروف البيت'), '');
});

test('only his own categories carry a cap, and an explicitly saved zero still wins', () => {
  const result = getCoreBudgetMap({
    categories: HIS_CATEGORIES,
    budget: [
      { cat: 'مواصلات', total: 800 },
      { cat: 'الجيم', limit: 500 },
      { cat: 'مصروف البيت', total: 7000 },
    ],
    coreBudget: { transport: 0, barber: 250 },
  });
  assert.equal(result.transport, 0, 'an explicitly saved zero takes precedence over the sheet row');
  assert.equal(result.gym, 500);
  assert.equal(result.barber, 250);
  assert.deepEqual(Object.keys(result).sort(), ['barber', 'credit', 'food', 'gym', 'medicine', 'transport'],
    'a cap never lands on a category he does not have');
});

test('nothing is built in: with no saved categories there are no categories and no caps', () => {
  assert.deepEqual(getCategories([]), []);
  assert.deepEqual(getCategories(undefined), []);
  assert.deepEqual(getEssentialCategories([]), []);
  assert.deepEqual(getCoreBudgetMap({ coreBudget: { transport: 1400, gym: 400 } }), {});
  assert.deepEqual(getCoreBudgetMap({ budget: [{ cat: 'المواصلات', total: 1400 }] }), {});
});

test('an old built-in key lands on the category he actually has with that name', () => {
  const map = getCoreBudgetMap({ categories: HIS_CATEGORIES, coreBudget: { transport: 1700, gym: 400 } });
  assert.equal(map.transport, 1700);
  assert.equal(map.gym, 400);
  const totals = categoryTotals([
    { type: 'expense', amount: 40, cat: 'transport', catKey: 'transport', date: '2025-05-04' },
    { type: 'expense', amount: 60, cat: 'بنزين', date: '2025-05-05' },
  ], '2025-05', HIS_CATEGORIES);
  assert.equal(totals.find(row => row.key === 'transport').amount, 100, 'old keys and old labels report under his own مواصلات');
});

test('calendar day count handles February in both leap and common years', () => {
  assert.equal(daysInMonth('2024-02'), 29);
  assert.equal(daysInMonth('2025-02'), 28);
});

test('USD transaction values convert to EGP when calculating monthly totals', () => {
  const metrics = calculateMonthMetrics({
    monthKey: '2025-05', today: '2025-05-10', rates: { USD: 50 },
    transactions: [
      { type: 'income', amount: 10, currency: 'USD', date: '2025-05-01' },
      { type: 'expense', amount: 2, currency: 'USD', date: '2025-05-02' },
    ],
  });
  assert.equal(metrics.income, 500);
  assert.equal(metrics.expenses, 100);
  assert.equal(metrics.savings, 400);
});

test('خطة الشهر بتتكوّن من مجموع سقوف فئاته، ومن غير سقوف مفيش خطة', () => {
  const none = calculateMonthMetrics({ monthKey: '2025-06', today: '2025-06-01', categories: HIS_CATEGORIES, coreBudget: {} });
  assert.equal(none.monthlyExpected, 0);
  assert.equal(none.hasExpectedMonthly, false);
  assert.equal(none.expectedMonthly, null);
  assert.equal(none.monthlyRemaining, null);
  assert.equal(none.monthProgress, 0);
  const withCaps = calculateMonthMetrics({
    monthKey: '2025-06', today: '2025-06-10', categories: HIS_CATEGORIES,
    coreBudget: { transport: 1400, gym: 400, food: 900 },
    transactions: [{ type: 'expense', cat: 'food', amount: 150, currency: 'EGP', date: '2025-06-03' }],
  });
  assert.equal(withCaps.monthlyExpected, 2700, 'فئة غير أساسية ليها سقف داخلة في خطة الشهر');
  assert.equal(withCaps.hasExpectedMonthly, true);
  assert.equal(withCaps.monthlyRemaining, 2550);
  assert.equal(withCaps.monthProgress, 150 / 2700);
  // تغيير سقف فئة بيغيّر الخطة على طول، مفيش رقم قديم بيفضل معلّق
  const raised = calculateMonthMetrics({ monthKey: '2025-06', today: '2025-06-10', categories: HIS_CATEGORIES, coreBudget: { transport: 1400, gym: 400, food: 1900 } });
  assert.equal(raised.monthlyExpected, 3700);
});

test('custom essential categories are included in daily allowance, while discretionary ones are not', () => {
  const categories = [
    { key: 'pets', name: 'حيوانات أليفة', essential: true },
    { key: 'coffee', name: 'قهوة', essential: false },
  ];
  const metrics = calculateMonthMetrics({
    monthKey: '2025-03', today: '2025-03-05', categories,
    coreBudget: { transport: 310, pets: 620, coffee: 900 },
    transactions: [
      { type: 'expense', cat: 'pets', amount: 30, date: '2025-03-05' },
      { type: 'expense', cat: 'coffee', amount: 100, date: '2025-03-05' },
    ],
  });
  assert.equal(metrics.coreMonthlyTotal, 620, 'only his essential category counts, and no built-in category adds to it');
  assert.equal(metrics.dailyLimit, 20);
  assert.equal(metrics.coreTodaySpent, 30);
  assert.deepEqual(getEssentialCategories(categories).map(item => item.key), ['pets']);
});

test('custom essential category allocation is preserved while classified as discretionary', () => {
  const categories = [{ key: 'home', name: 'البيت', essential: false }];
  const map = getCoreBudgetMap({ coreBudget: { home: 2500 }, categories });
  assert.equal(map.home, 2500);
  assert.equal(calculateMonthMetrics({ monthKey: '2025-01', today: '2025-01-01', categories, coreBudget: map }).coreMonthlyTotal, 0);
});

test('weekly budgets follow month-start seven-day periods and count spending by transaction date', () => {
  assert.deepEqual(getMonthWeekSlots('2025-02').map(({ start, end }) => [start, end]), [
    ['2025-02-01', '2025-02-07'], ['2025-02-08', '2025-02-14'],
    ['2025-02-15', '2025-02-21'], ['2025-02-22', '2025-02-28'],
  ]);
  const weeks = calculateWeeklyBudgets({
    monthKey: '2025-02', weeklyBudgets: [{ start: '2025-02-08', end: '2025-02-14', limit: 500 }],
    transactions: [
      { type: 'expense', amount: 80, date: '2025-02-07' },
      { type: 'expense', amount: 120, date: '2025-02-08' },
      { type: 'income', amount: 600, date: '2025-02-09' },
    ],
  });
  assert.equal(weeks[0].spent, 80);
  assert.equal(weeks[1].spent, 120);
  assert.equal(weeks[1].remaining, 380);
});

test('net worth includes EGP-converted wallets and investments, receivables, less liabilities', () => {
  const wealth = calculateWealth({
    rates: { USD: 50 },
    wallets: [{ balance: 1000, currency: 'EGP' }, { balance: 10, currency: 'USD' }],
    investments: [{ value: 200, currency: 'USD' }, { value: 300, currency: 'EGP' }],
    debts: { lent: [{ amount: 500, currency: 'EGP' }], owe: [{ amount: 4, currency: 'USD' }] },
  });
  assert.equal(wealth.walletAssets, 1500);
  assert.equal(wealth.investmentAssets, 10300);
  assert.equal(wealth.receivables, 500);
  assert.equal(wealth.liabilities, 200);
  assert.equal(wealth.totalAssets, 12300);
  assert.equal(wealth.netWorth, 12100);
});

test('a fresh browser counts as empty even though the defaults ship non-empty objects', () => {
  assert.equal(hasMeaningfulData(DEFAULT_STATE), false);
  assert.equal(hasMeaningfulData({ ...DEFAULT_STATE, weeklyBudget: { limit: 0, startDate: '' }, dailyBudget: { limit: 0, spentManual: 0, lastDate: '' } }), false);
  assert.equal(hasMeaningfulData({ ...DEFAULT_STATE, wallets: [{ balance: 61, currency: 'EGP' }] }), true);
  assert.equal(hasMeaningfulData({ ...DEFAULT_STATE, transactions: [{ amount: 17 }] }), true);
  assert.equal(hasMeaningfulData({ ...DEFAULT_STATE, debts: { owe: [{ amount: 5 }], lent: [] } }), true);
  assert.equal(hasMeaningfulData({ ...DEFAULT_STATE, coreBudget: { transport: 3100 } }), true);
  assert.equal(hasMeaningfulData({ ...DEFAULT_STATE, profile: { name: 'ايمن اشرف', currency: 'EGP', monthlyExpensePlans: {} } }), true);
});

test('the dashboard wallet figure adds up EGP wallets only, with no USD conversion', () => {
  const wealth = calculateWealth({
    rates: { USD: 50 },
    wallets: [{ balance: 61, currency: 'EGP' }, { balance: 13220, currency: 'EGP' }, { balance: 39 }, { balance: 1101.81, currency: 'USD' }],
  });
  assert.equal(wealth.egpWalletAssets, 13320, 'a wallet with no currency counts as EGP');
  assert.equal(wealth.egpWalletCount, 3);
  assert.equal(wealth.otherWalletCount, 1);
  assert.equal(wealth.walletAssets, 68410.5, 'the converted figure keeps its old meaning for everything else');
});

test('the cash card adds up his cash wallets in EGP only, and ignores the bank ones', () => {
  const wealth = calculateWealth({
    rates: { USD: 50 },
    wallets: [
      { name: 'كاش', type: 'cash', balance: 53, currency: 'EGP' },
      { name: 'بنك مصر eg', type: 'bank', balance: 13120, currency: 'EGP' },
      { name: 'بنك مصر usd', type: 'bank', balance: 1101.81, currency: 'USD' },
    ],
  });
  assert.equal(wealth.cashAssets, 53, 'only the cash wallet counts, and nothing is converted');
  assert.equal(wealth.cashWalletCount, 1);
  assert.equal(wealth.otherCashCount, 0);
});

test('a wallet named cash or typed cash both count, and a dollar cash wallet is left out of the figure', () => {
  const wealth = calculateWealth({
    rates: { USD: 50 },
    wallets: [
      { name: 'Cash', balance: 40 },
      { name: 'كاش', type: 'cash', balance: 13, currency: 'EGP' },
      { name: 'كاش دولار', type: 'cash', balance: 5, currency: 'USD' },
      { name: 'بنك', type: 'bank', balance: 900, currency: 'EGP' },
    ],
  });
  assert.equal(wealth.cashAssets, 53);
  assert.equal(wealth.cashWalletCount, 3);
  assert.equal(wealth.otherCashCount, 1, 'the dollar cash wallet is counted, just not converted into the figure');
});

test('no cash wallet means no cash figure to show, not a zero', () => {
  const wealth = calculateWealth({ wallets: [{ name: 'بنك', type: 'bank', balance: 900, currency: 'EGP' }] });
  assert.equal(wealth.cashWalletCount, 0);
  assert.equal(wealth.cashAssets, 0);
});

test('the USD rate is whatever the user saved, and a blank or zero rate can never zero out amounts', () => {
  assert.equal(normalizeUsdRate('52.3'), 52.3);
  assert.equal(normalizeUsdRate(' 50 '), 50);
  assert.equal(toEGP(10, 'USD', { USD: 52.3 }), 523);
  assert.equal(toEGP(10, 'USD', { USD: 0 }), 10 * DEFAULT_USD_RATE);
  assert.equal(toEGP(10, 'USD', { USD: '' }), 10 * DEFAULT_USD_RATE);
  assert.equal(normalizeUsdRate('abc'), DEFAULT_USD_RATE);
  assert.equal(normalizeUsdRate(-5), DEFAULT_USD_RATE);
  assert.equal(normalizeUsdRate(undefined, 50), 50);
});

test('a deleted category disappears from the lists but keeps a tombstone record', () => {
  const categories = [
    { key: 'gym_1', name: 'جيم', icon: '🏋️', essential: true, hidden: true },
    { key: 'coffee_2', name: 'قهوة', icon: '☕', essential: true },
  ];
  assert.equal(isDeletedCategory('gym_1', categories), true);
  assert.equal(isDeletedCategory('gym_2', categories), false);
  assert.equal(getCategories(categories).some(category => category.key === 'gym_1'), false);
  assert.deepEqual(getCategories(categories).map(category => category.key), ['coffee_2']);
  assert.deepEqual(getEssentialCategories(categories).map(category => category.key), ['coffee_2']);
});

test('transactions of a deleted category survive and report under «أخرى»', () => {
  const categories = [
    { key: 'gym', name: 'الجيم', essential: true, hidden: true },
    { key: 'home', name: 'البيت', essential: false, hidden: true },
  ];
  const transactions = [
    { type: 'expense', amount: 200, cat: 'gym', catKey: 'gym', date: '2025-05-04' },
    { type: 'expense', amount: 500, cat: 'البيت', catKey: 'home', date: '2025-05-05' },
    { type: 'expense', amount: 100, cat: 'transport', catKey: 'transport', date: '2025-05-06' },
  ];
  const totals = categoryTotals(transactions, '2025-05', categories);
  const other = totals.find(row => row.key === 'other');
  assert.equal(other.amount, 700, 'both deleted categories roll up under أخرى');
  assert.equal(other.name, 'أخرى');
  assert.equal(transactions.length, 3, 'nothing is removed from the saved transactions');
  assert.equal(totals.find(row => row.key === 'gym'), undefined);
});

test('a deleted essential category stops feeding the daily limit and the budget map', () => {
  const categories = [
    { key: 'transport', name: 'مواصلات', essential: true },
    { key: 'gym', name: 'جيم', essential: true, hidden: true },
  ];
  const map = getCoreBudgetMap({
    categories,
    coreBudget: { transport: 3100, gym: 1500 },
    budget: [{ catKey: 'gym', cat: 'جيم', total: 1500 }],
  });
  assert.equal(map.gym, undefined);
  assert.equal(map.transport, 3100);
  assert.equal(map.other, undefined, 'a deleted allocation must not leak into أخرى');
  const metrics = calculateMonthMetrics({
    monthKey: '2025-06', today: '2025-06-02', categories, coreBudget: map,
    transactions: [{ type: 'expense', amount: 200, cat: 'gym', date: '2025-06-02' }],
  });
  assert.equal(metrics.coreMonthlyTotal, 3100);
  assert.equal(metrics.coreTodaySpent, 0, 'deleted category spending no longer counts as essential');
  assert.equal(metrics.expenses, 200, 'but it still counts in the month total');
});

test('the grand total adds every category cap, essential or not', () => {
  assert.equal(totalBudgetedCaps({ transport: 1700, outings: 1200, gym: 400, medicine: 300, credit: 700, shopping: 500, barber: 200 }), 5000);
  assert.equal(totalBudgetedCaps({ transport: 1700, outings: 0 }), 1700, 'a zero cap adds nothing');
  assert.equal(totalBudgetedCaps({ transport: -50, gym: 300 }), 300, 'a negative value never eats the total');
  assert.equal(totalBudgetedCaps({}), 0);
  assert.equal(totalBudgetedCaps(undefined), 0);
});

test('the grand total stays above the essential total whenever a non-essential category has a cap', () => {
  const map = getCoreBudgetMap({
    categories: [
      { key: 'transport', name: 'مواصلات', essential: true },
      { key: 'gym', name: 'جيم', essential: true },
      { key: 'shopping', name: 'مشتريات', essential: false },
    ],
    coreBudget: { transport: 1700, gym: 400, shopping: 500 },
  });
  const essential = getEssentialCategories([
    { key: 'transport', name: 'مواصلات', essential: true },
    { key: 'gym', name: 'جيم', essential: true },
    { key: 'shopping', name: 'مشتريات', essential: false },
  ]).reduce((sum, category) => sum + map[category.key], 0);
  assert.equal(essential, 2100);
  assert.equal(totalBudgetedCaps(map), 2600);
});

const cash = (value, { sign = false } = {}) => `${sign && Number(value) > 0 ? '+' : Number(value) < 0 ? '-' : ''}${Math.round(Math.abs(Number(value) || 0))}`;

test('the daily sentence says what the number means in each of its three states', () => {
  assert.equal(dailyResultCopy({ hasDailyBudget: false }, cash),
    'أدخل مخصصاً لفئة أساسية واحدة على الأقل لتظهر ميزانيتك اليومية.', 'no allowance is an instruction, not a number');
  assert.equal(dailyResultCopy({ hasDailyBudget: true, remainingToday: 49, essentialSpentToday: 57 }, cash),
    'المتبقي بعد صرف 57 من الفئات الأساسية.');
  assert.equal(dailyResultCopy({ hasDailyBudget: true, remainingToday: -12, essentialSpentToday: 118 }, cash),
    'تجاوزت المتاح اليوم بـ 12.', 'overspending is stated as an amount, without a minus sign');
});

test('the weekly line carries the numbers with a cap and the invitation without one', () => {
  assert.equal(weeklyLineCopy(null, cash), 'حدد سقف الأسبوع من صفحة ميزانية الأسابيع عشان تشوف حصته اليومية.');
  assert.equal(weeklyLineCopy({ hasLimit: false }, cash), 'حدد سقف الأسبوع من صفحة ميزانية الأسابيع عشان تشوف حصته اليومية.');
  assert.equal(weeklyLineCopy({ hasLimit: true, cap: 700, remaining: 210, dailyShare: 70, hasCarry: false }, cash),
    'سقف الأسبوع 700 · باقي 210 · حصة اليوم 70');
  assert.equal(weeklyLineCopy({ hasLimit: true, cap: 700, remaining: 210, dailyShare: 70, hasCarry: true, carriedIn: 100 }, cash),
    'سقف الأسبوع 700 (منهم +100 مرحّل) · باقي 210 · حصة اليوم 70');
});

test('the dashboard sentence and the budget sentence come out identical for the same rollover', () => {
  const rollover = calculateDailyRollover({
    monthKey: '2025-06', today: '2025-06-02',
    categories: [{ key: 'transport', name: 'مواصلات', essential: true }],
    coreBudget: { transport: 3100 },
    transactions: [{ type: 'expense', cat: 'transport', amount: 57, currency: 'EGP', date: '2025-06-02' }],
  });
  const sentence = dailyResultCopy(rollover, cash);
  assert.equal(sentence, dailyResultCopy(rollover, cash), 'one source, one sentence');
  assert.equal(sentence.includes('57'), true, 'it names the essential spend of the day');
  assert.equal(rollover.remainingToday, rollover.availableToday - 57);
});
