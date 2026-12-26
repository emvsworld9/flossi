import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildInsights, compactNumber, dailySpending, donutSVG, groupedBarsSVG, lineChartSVG, monthFlow,
  monthRange, monthlyFlows, movingAverage, niceTicks, renderInsightsPage, weekdayProfile,
} from '../src/insights.js';

const transactions = [
  { id: 1, date: '2026-11-03', type: 'expense', amount: 300, currency: 'EGP', cat: 'transport', desc: 'مواصلات' },
  { id: 2, date: '2026-11-20', type: 'income', amount: 1000, currency: 'EGP', desc: 'راتب' },
  { id: 3, date: '2026-12-02', type: 'expense', amount: 100, currency: 'EGP', cat: 'food', desc: 'اكل' },
  { id: 4, date: '2026-12-05', type: 'expense', amount: 50, currency: 'EGP', cat: 'transport', desc: 'مشوار' },
  { id: 5, date: '2026-12-06', type: 'income', amount: 2000, currency: 'EGP', desc: 'مصروفي' },
  { id: 6, date: '2026-12-07', type: 'withdrawal', amount: 70, currency: 'EGP', desc: 'سحب' },
  { id: 7, date: '2026-12-08', type: 'transfer', amount: 500, currency: 'EGP', desc: 'تحويل' },
];

test('الشهر بيجمع المصروف والدخل والسحب، والتحويل بين محافظك مش مصروف', () => {
  const flow = monthFlow({ transactions, monthKey: '2026-12', rates: {} });
  assert.equal(flow.expense, 150);
  assert.equal(flow.income, 2000);
  assert.equal(flow.withdrawal, 70);
  assert.equal(flow.net, 1780);
  assert.equal(flow.count, 5);
});

test('الصرف اليومي بيراكم من أول الشهر', () => {
  const days = dailySpending({ transactions, monthKey: '2026-12', rates: {} });
  assert.equal(days.length, 31);
  assert.equal(days[1].amount, 100);
  assert.equal(days[4].amount, 50);
  assert.equal(days[4].cumulative, 150);
  assert.equal(days[30].cumulative, 150);
});

test('المتوسط المتحرك ما بيظهرش قبل ما النافذة تكتمل', () => {
  assert.deepEqual(movingAverage([1, 2, 3, 4], 3), [null, null, 2, 3]);
  assert.deepEqual(movingAverage([10, 20], 1), [10, 20]);
});

test('مدى الشهور بيملأ الشهور الفاضية بدل ما ينطها', () => {
  assert.deepEqual(monthRange({ transactions, endMonth: '2027-01' }), ['2026-11', '2026-12', '2027-01']);
  const rows = monthlyFlows({ transactions, endMonth: '2026-12' });
  assert.deepEqual(rows.map(row => row.month), ['2026-11', '2026-12']);
  assert.equal(rows[0].net, 700);
  assert.equal(rows[1].cumulative, 2480);
});

test('تدريج المحور بخطوات مستديرة', () => {
  assert.deepEqual(niceTicks(0, 4986).ticks, [0, 1000, 2000, 3000, 4000, 5000]);
  assert.equal(niceTicks(0, 40).step, 10);
  assert.equal(compactNumber(4986), '5 ألف');
  assert.equal(compactNumber(1500), '1.5 ألف');
  assert.equal(compactNumber(-1200), '−1.2 ألف');
});

test('أيام الأسبوع بتجمع صرف الشهر على اليوم الصح', () => {
  // 2 ديسمبر 2026 يوم أربع
  const profile = weekdayProfile({ transactions, monthKey: '2026-12', rates: {} });
  assert.equal(profile.total, 150);
  assert.equal(profile.days[3].amount, 100);
  assert.equal(profile.days[6].amount, 50);
});

test('الرسومات بتطلع SVG بمحاور وأرقام، والدونات بتتعامل مع الشهر الفاضي', () => {
  const bars = groupedBarsSVG({ groups: [{ label: 'ديسمبر', values: [2000, 150], net: 1780 }], series: [{ label: 'دخل', color: '#79e2c0' }, { label: 'مصروف', color: '#f092a4' }] });
  assert.match(bars, /<svg class="ch-svg"/);
  assert.match(bars, /<text class="ch-tick"/);
  assert.match(bars, /<rect class="ch-bar"/);
  const line = lineChartSVG({ series: [{ points: [{ x: 1, y: 0 }, { x: 10, y: 500 }], color: '#79e2c0', area: true }], xMax: 10, xTicks: [{ x: 1, label: '1' }], yMax: 500 });
  assert.match(line, /<path class="ch-area"/);
  assert.match(line, /<path class="ch-line"/);
  assert.match(donutSVG({ slices: [] }), /ch-empty/);
  assert.match(donutSVG({ slices: [{ label: 'اكل', value: 10, color: '#79e2c0' }], centerValue: '10' }), /ch-ring/);
});

test('الصفحة كلها بتترسم بأرقام الشهر من غير undefined ولا NaN', () => {
  const analysis = buildInsights({
    state: {
      transactions, rates: {}, coreBudget: { transport: 500, food: 300 }, categories: [],
      wallets: [{ key: 'w1', name: 'كاش', balance: 2000, currency: 'EGP' }], goals: [], investments: [],
      debts: { owe: [{ amount: 500, currency: 'EGP', name: 'حد' }], lent: [] },
    },
    monthKey: '2026-12',
    today: '2026-12-10',
    categoryName: key => ({ transport: 'مواصلات', food: 'اكل' }[key] || 'أخرى'),
    categoryIcon: () => '🧾',
  });
  const html = renderInsightsPage(analysis, {
    money: value => `${Math.round(Number(value) || 0)} ج.م`,
    percent: value => `${Math.round(Number(value) || 0)}%`,
    monthLabel: () => 'ديسمبر 2026',
    dateLabel: value => value,
  });
  assert.equal(html.includes('undefined'), false);
  assert.equal(html.includes('NaN'), false);
  assert.match(html, /فلوسك رايحة فين/);
  assert.match(html, /فلوسك جاية منين/);
  assert.match(html, /فلوسك واقفة فين/);
  assert.match(html, /الدخل والمصروف شهر بشهر/);
  assert.equal(analysis.categories.rows[0].name, 'اكل');
  assert.equal(analysis.budget, 800);
  assert.equal(analysis.forecast, 465);
  assert.equal(analysis.allocation.liabilities, 500);
  assert.equal(analysis.allocation.netWorth, 1500);
});

test('شهر فاضي بيعرض رسالة بدل رسومات فاضية', () => {
  const analysis = buildInsights({ state: { transactions: [], rates: {} }, monthKey: '2026-12', today: '2026-12-10' });
  const html = renderInsightsPage(analysis, { money: value => `${Math.round(Number(value) || 0)} ج.م`, percent: value => `${Math.round(Number(value) || 0)}%`, monthLabel: () => 'ديسمبر 2026' });
  assert.match(html, /مفيش حركات مسجلة/);
  assert.equal(html.includes('undefined'), false);
});
