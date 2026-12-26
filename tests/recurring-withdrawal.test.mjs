import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  calculateMonthMetrics,
  calculateDailyRollover,
  categoryMonthSpent,
  categoryTotals,
  countsAsSpending,
  isWithdrawal,
  dailyExpectationSummary,
  planRecurringAsks,
  planRecurringReminders,
  recurringMonthState,
  withdrawalSummary,
} from '../src/finance.js';
import { monthFlow, ledgerTotals, dailyNet, categoryBreakdown } from '../src/insights.js';

const CATEGORIES = [
  { key: 'cat-gym', name: 'جيم', essential: true },
  { key: 'cat-clothes', name: 'لبس', essential: false },
];
const RATES = { USD: 49.15 };
const CORE = { 'cat-gym': 3000 };

// سحب متكرر posted زي ما التطبيق بيسجله: نوعه سحب، وله فئة، ومعلّم إنه بيتحسب مصروف.
const RECURRING_WITHDRAWAL = {
  id: 'tx-w1', desc: 'الجيم', amount: 400, currency: 'EGP', type: 'withdrawal',
  cat: 'cat-gym', catKey: 'cat-gym', wallet: 'w-cash', date: '2026-12-05',
  recurring: true, recurringId: 'rec-gym', recurringMonth: '2026-12', countsAsExpense: true,
};
// سحب واحد بإيده: من غير فئة محسوبة، ولازم يفضل بره المصروف زي ما هو.
const ONE_OFF_WITHDRAWAL = {
  id: 'tx-w2', desc: 'جزمة', amount: 900, currency: 'EGP', type: 'withdrawal',
  cat: 'cat-clothes', catKey: 'cat-clothes', wallet: 'w-cash', date: '2026-12-06',
};

const TEMPLATE = { id: 'rec-gym', desc: 'الجيم', amount: 400, day: 5, type: 'withdrawal', catKey: 'cat-gym', walletKey: 'w-cash', currency: 'EGP' };

test('السحب المتكرر بيتحسب مصروف، والسحب اللي بإيده لأ', () => {
  assert.equal(countsAsSpending(RECURRING_WITHDRAWAL), true);
  assert.equal(countsAsSpending(ONE_OFF_WITHDRAWAL), false, 'سحب واحد بإيده مش مصروف');
  assert.equal(countsAsSpending({ type: 'expense', amount: 10 }), true);
  assert.equal(countsAsSpending({ type: 'income', amount: 10 }), false);
  assert.equal(isWithdrawal(RECURRING_WITHDRAWAL), true, 'ولسه سحب في صفحة السحوبات');
});

test('مصروف الشهر والفئات بيشوفوا السحب المتكرر، والسحب العادي مش فيهم', () => {
  const transactions = [RECURRING_WITHDRAWAL, ONE_OFF_WITHDRAWAL];
  const metrics = calculateMonthMetrics({ transactions, monthKey: '2026-12', today: '2026-12-20', categories: CATEGORIES, coreBudget: CORE, rates: RATES });
  assert.equal(metrics.expenses, 1300, 'مصروف الشهر = المصروف المتكرر + السحب اللي بإيده، كل حركة مرة واحدة');
  assert.equal(categoryMonthSpent({ transactions, monthKey: '2026-12', key: 'cat-gym', categories: CATEGORIES, rates: RATES }), 400);
  assert.equal(categoryMonthSpent({ transactions, monthKey: '2026-12', key: 'cat-clothes', categories: CATEGORIES, rates: RATES }), 0, 'السحب العادي مش في الفئات');
  const totals = categoryTotals([RECURRING_WITHDRAWAL, ONE_OFF_WITHDRAWAL], '2026-12', CATEGORIES, RATES);
  assert.deepEqual(totals.map(row => row.key), ['cat-gym']);
});

test('السحب المتكرر في المصروف ككل النهارده، وبره صرف الأساسية حتى لو فئته أساسية (طلب أيمن، ٢٦ ديسمبر ٢٠٢٦)', () => {
  const transactions = [RECURRING_WITHDRAWAL];
  const rollover = calculateDailyRollover({ transactions, monthKey: '2026-12', today: '2026-12-05', categories: CATEGORIES, coreBudget: CORE, rates: RATES });
  assert.equal(rollover.essentialSpentToday, 0, 'مش داخل في صرف الأساسية المحتسب للحد اليومي');
  assert.equal(rollover.allSpentToday, 400, 'بس داخل في المصروف ككل النهارده');
  assert.equal(rollover.dailyAllowance, 3000 / 31, 'الحد اليومي زي ما هو، السحب مش بياخد منه');
  assert.equal(rollover.remainingToday, 3000 / 31, 'ومتبقي اليوم ما اتغيّرش');
  const metrics = calculateMonthMetrics({ transactions, monthKey: '2026-12', today: '2026-12-05', categories: CATEGORIES, coreBudget: CORE, rates: RATES });
  assert.equal(metrics.coreTodaySpent, 0, 'وصرف اليوم في حساب الميزانية برضه من غير السحب');
  assert.equal(metrics.dailyRemaining, 3000 / 31);
  // مصروف عادي في نفس اليوم لسه بيتحسب عادي، والسحب معاه في الرقم الكلي
  const withExpense = calculateDailyRollover({ transactions: [RECURRING_WITHDRAWAL, { type: 'expense', date: '2026-12-05', amount: 100, currency: 'EGP', catKey: 'cat-gym' }], monthKey: '2026-12', today: '2026-12-05', categories: CATEGORIES, coreBudget: CORE, rates: RATES });
  assert.equal(withExpense.essentialSpentToday, 100);
  assert.equal(withExpense.allSpentToday, 500);
  const expectation = dailyExpectationSummary({ transactions: [RECURRING_WITHDRAWAL, { type: 'expense', date: '2026-12-05', amount: 100, currency: 'EGP', catKey: 'cat-gym' }], expectations: { '2026-12-05': 80 }, today: '2026-12-05', rates: RATES });
  assert.equal(expectation.spent, 100, 'المتوقع بيتقارن بالمصروف بس');
});

test('إجمالي السحوبات في صفحة السحوبات فيه السحب المتكرر كمان', () => {
  const summary = withdrawalSummary({ transactions: [RECURRING_WITHDRAWAL, ONE_OFF_WITHDRAWAL], monthKey: '2026-12', rates: RATES });
  assert.equal(summary.monthTotal, 1300);
  assert.equal(summary.count, 2);
});

test('تحليلاتي بتحسبه مرة واحدة: مصروف، مش مصروف وسحب مع بعض', () => {
  const transactions = [RECURRING_WITHDRAWAL, ONE_OFF_WITHDRAWAL];
  const flow = monthFlow({ transactions, monthKey: '2026-12', rates: RATES });
  assert.equal(flow.expense, 400, 'المصروف فيه السحب المتكرر');
  assert.equal(flow.withdrawal, 900, 'والسحوبات فيها السحب العادي بس');
  assert.equal(flow.spending, 1300, 'اللي خرج من المحفظة مرة واحدة');
  assert.equal(flow.net, -1300);
  const ledger = ledgerTotals({ transactions, rates: RATES });
  assert.equal(ledger.net, -1300, 'التراكمي مش بيتخصم منه مرتين');
  const day = dailyNet({ transactions, monthKey: '2026-12', rates: RATES }).find(row => row.day === 5);
  assert.deepEqual([day.expense, day.withdrawal, day.spending], [400, 0, 400]);
  const breakdown = categoryBreakdown({ transactions, monthKey: '2026-12', categories: CATEGORIES, rates: RATES });
  assert.equal(breakdown.total, 400, 'الفئة بتشوف السحب المتكرر');
});

test('القالب بيعرف إنه سحب، والسؤال والتنبيه بيشتغلوا عليه زي المصروف', () => {
  const due = recurringMonthState({ item: TEMPLATE, transactions: [], monthKey: '2026-12', today: '2026-12-05', categories: CATEGORIES, rates: RATES });
  assert.equal(due.state, 'due');
  const asks = planRecurringAsks({ recurring: [TEMPLATE], transactions: [], monthKey: '2026-12', today: '2026-12-05', categories: CATEGORIES, rates: RATES });
  assert.equal(asks.length, 1, 'بنسأله قبل ما يتسجل');
  const reminders = planRecurringReminders({ recurring: [TEMPLATE], transactions: [], monthKey: '2026-12', today: '2026-12-03', categories: CATEGORIES, rates: RATES });
  assert.equal(reminders.length, 1, 'وقبلها بيومين بننبهه');
  assert.equal(reminders[0].dueDate, '2026-12-05');
});

test('بعد ما يتسجل، الشهر بيتقفل: مفيش سؤال تاني ولا تنبيه', () => {
  const posted = [RECURRING_WITHDRAWAL];
  assert.equal(recurringMonthState({ item: TEMPLATE, transactions: posted, monthKey: '2026-12', today: '2026-12-06', categories: CATEGORIES, rates: RATES }).state, 'paid');
  assert.deepEqual(planRecurringAsks({ recurring: [TEMPLATE], transactions: posted, monthKey: '2026-12', today: '2026-12-06', categories: CATEGORIES, rates: RATES }), []);
  assert.deepEqual(planRecurringReminders({ recurring: [TEMPLATE], transactions: posted, monthKey: '2026-12', today: '2026-12-03', categories: CATEGORIES, rates: RATES }), []);
});

test('الفورم فيه اختيار النوع وفئة للسحب، والتسجيل بيعلّم الحركة إنها محسوبة مصروف', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const extended = readFileSync(new URL('../src/extended.js', import.meta.url), 'utf8');
  assert.match(html, /data-recurring-type="withdrawal"/, 'فيه زر «سحب متكرر» في الفورم');
  assert.match(html, /id="recurringCategoryLabel"/, 'عنوان الفئة بيتغيّر لـ«بيتحسب من فئة»');
  assert.match(html, /id="recurringTypeNote"/, 'وفي شرح تحت الاختيار');
  assert.match(html, /data-action="new-recurring-withdrawal"/, 'وفي زر مباشر «سحب متكرر» في الصفحة');
  assert.match(extended, /record\.countsAsExpense = true/, 'الحركة المتسجلة معلّمة إنها بتتحسب مصروف');
  assert.match(extended, /type: withdrawal \? 'withdrawal' : 'expense'/, 'ونوعها سحب');
  assert.match(extended, /اختار الفئة اللي السحب المتكرر بيتحسب منها/, 'والفئة مطلوبة للسحب');
});
