import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  calculateDailyRollover,
  calculateMonthMetrics,
  calculateWeeklyRollover,
  categoryMonthSpent,
  categoryTotals,
  withdrawalSummary,
} from '../src/finance.js';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const app = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
const extended = readFileSync(new URL('../src/extended.js', import.meta.url), 'utf8');

const categories = [
  { key: 'clothes', name: 'لبس', essential: false },
  { key: 'supps', name: 'مكملات', essential: false },
  { key: 'transport', name: 'مواصلات', essential: true },
];
const monthKey = '2026-12';
const withdrawal = (over = {}) => ({
  id: 'w1', date: '2026-12-20', type: 'withdrawal', amount: 500, currency: 'EGP',
  cat: 'clothes', catKey: 'clothes', wallet: 'cash', desc: 'هدوم', ...over,
});
const expense = (over = {}) => ({
  id: 'e1', date: '2026-12-20', type: 'expense', amount: 100, currency: 'EGP',
  cat: 'transport', catKey: 'transport', wallet: 'cash', desc: 'مشاوير', ...over,
});

test('ملخص السحوبات يجمع الشهر والإجمالي وكل شهر لوحده', () => {
  const summary = withdrawalSummary({
    transactions: [
      withdrawal({ id: 'a', amount: 500 }),
      withdrawal({ id: 'b', amount: 300, date: '2026-12-02' }),
      withdrawal({ id: 'c', amount: 200, date: '2026-11-11' }),
      expense(),
    ],
    monthKey,
  });
  assert.equal(summary.monthTotal, 800);
  assert.equal(summary.monthCount, 2);
  assert.equal(summary.total, 1000);
  assert.equal(summary.count, 3);
  assert.deepEqual(summary.months.map(item => item.monthKey), ['2026-12', '2026-11']);
});

test('السحب داخل في مصروف الشهر وفي «المصروف ككل النهارده»، وبره صرف الأساسية', () => {
  const transactions = [withdrawal({ amount: 700 }), expense({ amount: 100 })];
  const metrics = calculateMonthMetrics({ transactions, monthKey, today: '2026-12-20', categories, rates: {} });
  assert.equal(metrics.expenses, 800, 'مصروف الشهر = المصروفات + السحوبات، كل حركة مرة واحدة');
  const daily = calculateDailyRollover({ transactions, monthKey, today: '2026-12-20', categories, coreBudget: { transport: 3100 }, rates: {} });
  assert.equal(daily.allSpentToday, 800, 'المصروف ككل النهارده = المصروف + السحب');
  assert.equal(daily.essentialSpentToday, 100, 'والسحب مش داخل في صرف الفئات الأساسية');
});

test('سحب في فئة أساسية برضه مش بياخد من حد اليوم ولا من صرف الأساسية', () => {
  const transactions = [withdrawal({ amount: 500, cat: 'transport', catKey: 'transport' }), expense({ amount: 100 })];
  const daily = calculateDailyRollover({ transactions, monthKey, today: '2026-12-20', categories, coreBudget: { transport: 3100 }, rates: {} });
  assert.equal(daily.dailyAllowance, 100, 'الحد اليومي من مخصصات الفئات الأساسية بس');
  assert.equal(daily.essentialSpentToday, 100, 'السحب مش داخل في صرف الأساسية اليومي حتى لو فئته أساسية');
  assert.equal(daily.allSpentToday, 600, 'لكن داخل في المصروف ككل النهارده');
  assert.equal(daily.remainingToday, 0);
  const metrics = calculateMonthMetrics({ transactions, monthKey, today: '2026-12-20', categories, coreBudget: { transport: 3100 }, rates: {} });
  assert.equal(metrics.coreTodaySpent, 100, 'ونفس الحكاية في حساب الميزانية');
});

test('السحب مش بياخد من سقف أي فئة ولا من سقف الأسبوع', () => {
  const transactions = [withdrawal({ amount: 900 }), expense({ amount: 50 })];
  assert.equal(categoryMonthSpent({ transactions, monthKey, key: 'clothes', categories, rates: {} }), 0);
  assert.equal(categoryTotals(transactions, monthKey, categories, {}).reduce((sum, row) => sum + row.amount, 0), 50);
  const weekly = calculateWeeklyRollover({
    transactions, monthKey, today: '2026-12-20',
    weeklyBudgets: [{ start: '2026-12-15', end: '2026-12-21', limit: 1000 }],
  });
  const week = weekly.weeks.find(item => item.start === '2026-12-15');
  assert.equal(week.spent, 50, 'مصروف الأسبوع من المصروفات بس');
  assert.equal(week.remaining, 950);
});

test('السحب بيقل من رصيد المحفظة زي المصروف', () => {
  assert.match(app, /if \(!\[ 'expense', 'transfer', 'withdrawal' \]|if \(!\['expense', 'transfer', 'withdrawal'\]\.includes\(transaction\.type\)/);
  assert.match(app, /transaction\.type === 'expense' \|\| transaction\.type === 'withdrawal'\) alterWallet/);
  assert.match(extended, /transaction\.type === 'expense' \|\| transaction\.type === 'withdrawal'\) && source/);
});

test('صفحة السحوبات موجودة في القائمة وفي شريط المزيد وفي شاشة الحركة', () => {
  assert.match(html, /id="page-withdrawals" data-view="withdrawals"/);
  assert.match(html, /data-page="withdrawals"/);
  assert.match(html, /<option value="withdrawal">سحب \(بره المصروف اليومي\)<\/option>/);
  assert.match(html, /<button type="button" data-quick-type="withdrawal">سحب<\/button>/);
  assert.match(html, /<option value="withdrawal">سحوبات<\/option>/);
  assert.match(html, /data-action="new-withdrawal"/);
  assert.match(app, /withdrawals: \['السحوبات'/);
  assert.match(app, /case 'new-withdrawal': extended\?\.openQuickAdd\(\{ type: 'withdrawal' \}\)/);
  assert.match(extended, /\['expense', 'income', 'transfer', 'withdrawal'\]\.includes\(type\)/);
});

test('السحب بيبدأ على «أخرى» مش على فئة المصروف الافتراضية', () => {
  assert.match(extended, /if \(preset\.type === 'withdrawal' && !preset\.category\) \$\('quickCategory'\)\.value = 'other'/);
});
