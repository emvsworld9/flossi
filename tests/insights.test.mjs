import test from 'node:test';
import assert from 'node:assert/strict';
import {
  barsWithCurveSVG, buildInsights, compactNumber, cumulativeReconciliation, cumulativeSince, dailyNet, dailySpending, donutSVG,
  groupedBarsSVG, ledgerTotals, lineChartSVG, monthFlow, monthRange, monthlyFlows, movingAverage,
  niceTicks, parkedMoney, renderInsightsPage, walletCash, weekdayProfile,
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
  assert.match(line, /class="ch-line/);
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
  assert.equal(analysis.spending, 220, 'مصروف الشهر = المصروف + السحوبات، كل حركة مرة واحدة');
  assert.equal(analysis.withdrawals.month, 70, 'والسحوبات لسه ليها رقمها لوحده كتفصيل');
  assert.equal(analysis.forecast, 682);
  assert.equal(analysis.allocation.liabilities, 500);
  assert.equal(analysis.allocation.netWorth, 1500);
});

test('شهر فاضي بيعرض رسالة بدل رسومات فاضية', () => {
  const analysis = buildInsights({ state: { transactions: [], rates: {} }, monthKey: '2026-12', today: '2026-12-10' });
  const html = renderInsightsPage(analysis, { money: value => `${Math.round(Number(value) || 0)} ج.م`, percent: value => `${Math.round(Number(value) || 0)}%`, monthLabel: () => 'ديسمبر 2026' });
  assert.match(html, /مفيش حركات مسجلة/);
  assert.equal(html.includes('undefined'), false);
});


test('كل عنصر في الرسومات شايل رقمه في data-tip عشان التلميح باللمس أو بالماوس', () => {
  const bars = groupedBarsSVG({ groups: [{ label: 'ديسمبر', values: [2000, 150] }], series: [{ label: 'دخل', color: '#79e2c0' }, { label: 'مصروف', color: '#f092a4' }] });
  assert.equal((bars.match(/data-tip="/g) || []).length, 2);
  assert.match(bars, /data-tip="ديسمبر · مصروف: 150"/);
  const line = lineChartSVG({
    series: [{ label: 'دخل', points: [{ x: 1, y: 100 }, { x: 2, y: 300 }], color: '#79e2c0' }],
    xMax: 2,
    xTicks: [{ x: 1, label: 'نوفمبر' }, { x: 2, label: 'ديسمبر' }],
  });
  assert.equal((line.match(/class="ch-hit"/g) || []).length, 2, 'لكل نقطة منطقة التقاط فوق الخط');
  assert.match(line, /data-tip="ديسمبر — دخل 300"/);
  const donut = donutSVG({ slices: [{ label: 'اكل', value: 60, color: '#79e2c0' }, { label: 'مواصلات', value: 40, color: '#78c9ef' }] });
  assert.equal((donut.match(/class="ch-slice-hit"/g) || []).length, 2, 'لكل قطاع حلقة التقاط أعرض من الحلقة');
  assert.match(donut, /اكل: 60 · 60%/);
  const daily = barsWithCurveSVG({ bars: [{ x: 1, value: 50, label: 'يوم 1: 50 ج.م' }], curve: [50], xMax: 2, xTicks: [] });
  assert.match(daily, /class="ch-hit"/);
  assert.match(daily, /يوم 1: 50 ج.م · متوسط ٧ أيام 50/);
});

test('المطابقة بتربط التراكمي بكاش المحافظ وتفهم المدخر والاستثمار', () => {
  const recon = cumulativeReconciliation({
    transactions: [
      { id: 1, date: '2026-11-01', type: 'income', amount: 3000, currency: 'EGP' },
      { id: 2, date: '2026-11-10', type: 'expense', amount: 500, currency: 'EGP' },
      { id: 3, date: '2026-12-01', type: 'withdrawal', amount: 200, currency: 'EGP' },
    ],
    wallets: [{ key: 'w1', name: 'كاش', balance: 1000, currency: 'EGP' }],
    goals: [{ saved: 800, linkedSaved: 800 }],
    investments: [{ linkedCost: 500, value: 700, currency: 'EGP' }],
  });
  assert.equal(recon.ledger.net, 2300);
  assert.equal(recon.parked.total, 1300);
  assert.equal(recon.expected, 1000);
  assert.equal(recon.cash, 1000);
  assert.equal(recon.gap, 0);
  assert.equal(recon.reconciled, true);
});

test('الفرق بين التراكمي والمحافظ بيطلع بالجنيه ومش بيتخفي', () => {
  const recon = cumulativeReconciliation({
    transactions: [{ date: '2026-12-01', type: 'income', amount: 500, currency: 'EGP' }],
    wallets: [{ balance: 700, currency: 'EGP' }],
  });
  assert.equal(recon.expected, 500);
  assert.equal(recon.cash, 700);
  assert.equal(recon.gap, 200);
  assert.equal(recon.reconciled, false);
  assert.equal(ledgerTotals({ transactions: [] }).monthCount, 0);
  assert.equal(parkedMoney({ goals: [{ saved: 100 }], investments: [] }).total, 0);
  assert.equal(walletCash({ wallets: [{ balance: 300, currency: 'USD' }], rates: { USD: 50 } }), 15000);
});

test('التراكمي بيبدأ من صفر من أول ديسمبر ومش بيبص على أي شهر قبله', () => {
  const analysis = buildInsights({
    state: {
      transactions,
      rates: {},
      wallets: [{ key: 'w1', name: 'كاش', balance: 700, currency: 'EGP' }],
      goals: [{ saved: 300, linkedSaved: 300 }],
      investments: [],
    },
    monthKey: '2026-12',
    today: '2026-12-10',
  });
  assert.equal(analysis.cumulativeEpoch, '2026-12');
  assert.equal(analysis.cumulative.startMonth, '2026-12');
  assert.equal(analysis.cumulative.beforeStart, false);
  // نوفمبر كله (١٠٠٠ دخل و٣٠٠ مصروف) بره الحساب خالص.
  assert.equal(analysis.cumulative.income, 2000);
  assert.equal(analysis.cumulative.expense, 150);
  assert.equal(analysis.cumulative.withdrawal, 70);
  assert.equal(analysis.cumulative.net, 1780);
  const html = renderInsightsPage(analysis, {
    money: value => `${Math.round(Number(value) || 0)} ج.م`,
    percent: value => `${Math.round(Number(value) || 0)}%`,
    monthLabel: () => 'ديسمبر 2026',
  });
  assert.match(html, /التراكمي من أول الشهر/);
  assert.match(html, /التراكمي يوم بيوم/);
  assert.match(html, /الحساب بيبدأ من صفر يوم 1 ديسمبر 2026/);
  assert.equal(html.includes('اللي فضل معاك شهر ورا شهر'), false, 'اللبس القديم اتشال');
});

test('شهر قبل التصفير بيقول إن التراكمي بيبدأ من ديسمبر بدل ما يعرض رقم', () => {
  const analysis = buildInsights({
    state: { transactions, rates: {} },
    monthKey: '2026-11',
    today: '2026-12-10',
  });
  assert.equal(analysis.cumulative.beforeStart, true);
  const html = renderInsightsPage(analysis, {
    money: value => `${Math.round(Number(value) || 0)} ج.م`,
    percent: value => `${Math.round(Number(value) || 0)}%`,
    monthLabel: () => 'نوفمبر 2026',
  });
  assert.match(html, /التراكمي اتصفّر من أول/);
});

test('صرف اليوم لوحده غير إجمالي الشهر، والسحوبات داخلة في الشهر بس مش في اليوم', () => {
  const analysis = buildInsights({
    state: { transactions, rates: {} },
    monthKey: '2026-12',
    today: '2026-12-05',
  });
  assert.equal(analysis.todayDay, 5);
  assert.equal(analysis.todaySpending, 50, 'يوم ٥ عليه ٥٠ بس');
  assert.equal(analysis.spending, 220, 'مصروف الشهر = المصروف + السحوبات');
  assert.equal(analysis.withdrawals.month, 70, 'السحوبات رقم منفصل كتفصيل، مش مضاف تاني');
  assert.equal(analysis.withdrawals.monthCount, 1);
  assert.equal(analysis.withdrawals.total, 70);
  const html = renderInsightsPage(analysis, {
    money: value => `${Math.round(Number(value) || 0)} ج.م`,
    percent: value => `${Math.round(Number(value) || 0)}%`,
    monthLabel: () => 'ديسمبر 2026',
  });
  assert.match(html, /صرفت يوم 5 لوحده/);
  assert.match(html, /إجمالي من 1 ديسمبر 2026 ليوم 5/);
  assert.match(html, /سحبت في ديسمبر 2026: 70 ج.م/, 'السحب بيبان برقمه');
  assert.match(html, /داخلة في مصروف الشهر مرة واحدة/, 'ومتحسب في الشهر مرة واحدة');
  assert.match(html, /ومش في المصروف اليومي ولا في الفئات/, 'وبره المصروف اليومي والفئات');
  assert.match(html, /وسحبت كمان 70 ج.م/, 'والخلاصة بتقولها في جملة لوحدها');
});

test('dailyNet بيراكم من صفر جوه الشهر وبيفصل الدخل عن الصرف', () => {
  const rows = dailyNet({ transactions, monthKey: '2026-12', rates: {} });
  assert.equal(rows.length, 31);
  assert.equal(rows[0].cumulative, 0);
  assert.equal(rows[1].net, -100);
  assert.equal(rows[4].net, -50);
  assert.equal(rows[4].cumulative, -150);
  assert.equal(rows[5].net, 2000);
  assert.equal(rows[30].cumulative, 1780);
});

test('cumulativeSince بيتجاهل أي شهر قبل شهر البداية', () => {
  const since = cumulativeSince({ transactions, rates: {}, startMonth: '2026-12', endMonth: '2026-12' });
  assert.equal(since.rows.length, 1);
  assert.equal(since.income, 2000);
  assert.equal(since.net, 1780);
  const all = cumulativeSince({ transactions, rates: {}, startMonth: '2026-11', endMonth: '2026-12' });
  assert.equal(all.net, 2480, 'لو بدأ من نوفمبر بيجمع الشهرين');
});

test('تلميح إيقاع الصرف بيوري إجمالي الصرف من أول الشهر، والسحب لوحده', () => {
  const analysis = buildInsights({ state: { transactions, rates: {} }, monthKey: '2026-12', today: '2026-12-07' });
  const html = renderInsightsPage(analysis, {
    money: value => `${Math.round(Number(value) || 0)} ج.م`,
    percent: value => `${Math.round(Number(value) || 0)}%`,
    monthLabel: () => 'ديسمبر 2026',
  });
  // يوم ٧ فيه سحب ٧٠، وإجمالي المصروف من أول الشهر ١٠٠ + ٥٠ = ١٥٠.
  assert.match(html, /يوم 7 · صرفت النهارده 0 ج.م · إجمالي من أول الشهر 150 ج.م/);
  // والتراكمي بيخصم السحب: ٢٠٠٠ دخل − ١٥٠ مصروف − ٧٠ سحب = ١٧٨٠.
  assert.match(html, /يوم 7 · التراكمي \+1780 ج.م · صرفت النهارده 0 ج.م · سحبت 70 ج.م/);
});
