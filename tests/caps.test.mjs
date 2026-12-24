import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  CATEGORY_CAP_WARN_RATIO,
  calculateDailyRollover,
  calculateMonthMetrics,
  categoryCapOverview,
  categoryCapStatus,
  categoryMonthSpent,
  describeCategoryCap,
  getBudgetCategories,
  getCoreBudgetMap,
  previewCategoryCap,
} from '../src/finance.js';

// فئاته الحقيقية: الأساسية اللي بيستخدمها، وغير الأساسية اللي عايز يحط لها سقف.
const CATEGORIES = [
  { key: 'مواصلات_1780298941192', name: 'مواصلات', essential: true },
  { key: 'دواء_1780299059080', name: 'دواء', essential: true },
  { key: 'هديه_1780298983636', name: 'هديه' },
  { key: 'سنيما_1780299025094', name: 'سنيما' },
  { key: 'اكل_1780299090370', name: 'اكل' },
];
const RATES = { USD: 49.15 };
const plain = value => String(Math.round((Number(value) || 0) * 100) / 100);

const tx = (date, catKey, amount, extra = {}) => ({ id: extra.id || `${date}-${catKey}-${amount}`, type: 'expense', date, catKey, amount, currency: 'EGP', ...extra });

test('a cap is «close» from 80% used, and over the moment spend passes it', () => {
  assert.equal(CATEGORY_CAP_WARN_RATIO, 0.8);
  assert.equal(categoryCapStatus({ cap: 0, spent: 120 }).level, 'none');
  assert.equal(categoryCapStatus({ cap: 500, spent: 200 }).level, 'ok');
  assert.equal(categoryCapStatus({ cap: 500, spent: 399 }).level, 'ok');
  assert.equal(categoryCapStatus({ cap: 500, spent: 400 }).level, 'near');
  assert.equal(categoryCapStatus({ cap: 500, spent: 500 }).level, 'near');
  assert.equal(categoryCapStatus({ cap: 500, spent: 501 }).level, 'over');
  assert.equal(categoryCapStatus({ cap: 500, spent: 400 }).remaining, 100);
});

test('the warning follows the amount while he is typing it, not after saving', () => {
  // باقي ١٠٠ من سقف ٥٠٠، بيكتب ٤٠٠: الحركة دي هتعدّي السقف بـ ٣٠٠.
  const over = previewCategoryCap({ cap: 500, spent: 400, amount: 400 });
  assert.equal(over.level, 'over');
  assert.equal(over.remaining, 100);
  assert.equal(over.projectedRemaining, -300);
  // بيكتب ٢٠: لسه تحت الـ ٨٠٪.
  assert.equal(previewCategoryCap({ cap: 500, spent: 300, amount: 20 }).level, 'ok');
  // بيكتب ١٠٠: بقى ٤٠٠ من ٥٠٠ = ٨٠٪.
  assert.equal(previewCategoryCap({ cap: 500, spent: 300, amount: 100 }).level, 'near');
  // فئة من غير سقف ما بتحذّرش أبداً.
  assert.equal(previewCategoryCap({ cap: 0, spent: 900, amount: 500 }).level, 'none');
});

test('the sentence says how much is left, and turns into a warning near and over the cap', () => {
  const ok = describeCategoryCap({ name: 'هديه', cap: 500, spent: 100, amount: 50 }, plain);
  assert.equal(ok.level, 'ok');
  assert.match(ok.text, /باقي لك في هديه 350 بعد الحركة دي/);
  const near = describeCategoryCap({ name: 'هديه', cap: 500, spent: 320, amount: 100 }, plain);
  assert.equal(near.level, 'near');
  assert.match(near.text, /قربت من سقف هديه/);
  assert.match(near.text, /باقي لك 80/);
  const over = describeCategoryCap({ name: 'هديه', cap: 500, spent: 480, amount: 100 }, plain);
  assert.equal(over.level, 'over');
  assert.match(over.text, /هتعدّي سقف هديه/);
  assert.match(over.text, /باقي لك 20/);
  assert.match(over.text, /الزيادة 80/);
  const already = describeCategoryCap({ name: 'هديه', cap: 500, spent: 620 }, plain);
  assert.equal(already.level, 'over');
  assert.match(already.text, /عدّيت سقف هديه بـ 120/);
  assert.equal(describeCategoryCap({ name: 'اكل', cap: 0, spent: 90 }, plain).text, '');
});

test('category spend counts this month, this category only, and skips the record being edited', () => {
  const transactions = [
    tx('2026-12-03', 'هديه_1780298983636', 200),
    tx('2026-12-20', 'هديه_1780298983636', 150, { id: 'edit-me' }),
    tx('2026-11-28', 'هديه_1780298983636', 999),
    tx('2026-12-04', 'اكل_1780299090370', 70),
    { id: 'income-1', type: 'income', date: '2026-12-05', catKey: 'هديه_1780298983636', amount: 500 },
    { id: 'usd-1', type: 'expense', date: '2026-12-06', catKey: 'هديه_1780298983636', amount: 10, currency: 'USD' },
  ];
  const spent = categoryMonthSpent({ transactions, monthKey: '2026-12', key: 'هديه_1780298983636', categories: CATEGORIES, rates: RATES });
  assert.equal(Math.round(spent * 100) / 100, Math.round((200 + 150 + 491.5) * 100) / 100);
  const editing = categoryMonthSpent({ transactions, monthKey: '2026-12', key: 'هديه_1780298983636', categories: CATEGORIES, rates: RATES, excludeId: 'edit-me' });
  assert.equal(Math.round(editing * 100) / 100, Math.round((200 + 491.5) * 100) / 100);
});

test('a cap on هديه، سنيما، اكل or خدمات never touches the daily number', () => {
  const transactions = [tx('2026-12-10', 'اكل_1780299090370', 120), tx('2026-12-23', 'اكل_1780299090370', 90), tx('2026-12-23', 'مواصلات_1780298941192', 40)];
  const base = { transactions, monthKey: '2026-12', today: '2026-12-24', categories: CATEGORIES, rates: RATES };
  const essentialOnly = { مواصلات_1780298941192: 1400, دواء_1780299059080: 300 };
  const withExtraCaps = { ...essentialOnly, هديه_1780298983636: 500, سنيما_1780299025094: 200, اكل_1780299090370: 600 };

  const before = calculateDailyRollover({ ...base, coreBudget: essentialOnly });
  const after = calculateDailyRollover({ ...base, coreBudget: withExtraCaps });
  assert.equal(after.dailyAllowance, before.dailyAllowance);
  assert.equal(after.availableToday, before.availableToday);
  assert.equal(after.remainingToday, before.remainingToday);
  assert.equal(after.availableToday, after.dailyAllowance, 'ميزانية اليوم هي الحد اليومي بالظبط');
  assert.equal(after.essentialSpentToday, before.essentialSpentToday);
  assert.equal(after.monthlyTotal, 1700, 'the monthly total stays the essential caps only');
  // الصرف اليومي ككل بيفضل شامل كل الفئات زي ما هو.
  assert.equal(after.allSpentToday, before.allSpentToday);

  const metricsBefore = calculateMonthMetrics({ ...base, coreBudget: essentialOnly });
  const metricsAfter = calculateMonthMetrics({ ...base, coreBudget: withExtraCaps });
  assert.equal(metricsAfter.coreMonthlyTotal, metricsBefore.coreMonthlyTotal);
  assert.equal(metricsAfter.dailyLimit, metricsBefore.dailyLimit);
  assert.equal(metricsAfter.expenses, metricsBefore.expenses);
});

test('every category keeps its cap, and only capped or essential ones reach the sheet budget rows', () => {
  const values = getCoreBudgetMap({
    coreBudget: { هديه_1780298983636: 500, اكل_1780299090370: 600 },
    budget: [{ catKey: 'سنيما_1780299025094', total: 200 }],
    categories: CATEGORIES,
  });
  assert.equal(values['هديه_1780298983636'], 500);
  assert.equal(values['اكل_1780299090370'], 600);
  assert.equal(values['سنيما_1780299025094'], 200);
  const listed = getBudgetCategories(CATEGORIES, values).map(category => category.name);
  assert.ok(listed.includes('هديه') && listed.includes('اكل') && listed.includes('سنيما'));
  assert.ok(listed.includes('مواصلات'), 'essential categories always show');
});

test('the dashboard strip only carries the categories near or over their cap', () => {
  const transactions = [
    tx('2026-12-02', 'هديه_1780298983636', 450),
    tx('2026-12-05', 'سنيما_1780299025094', 150),
    tx('2026-12-06', 'اكل_1780299090370', 40),
  ];
  const items = categoryCapOverview({
    transactions, monthKey: '2026-12', categories: CATEGORIES, rates: RATES,
    coreBudget: { هديه_1780298983636: 500, سنيما_1780299025094: 200, اكل_1780299090370: 600 },
  });
  const byName = Object.fromEntries(items.map(item => [item.name, item]));
  assert.equal(byName['هديه'].level, 'near', '450 من 500 = ٩٠٪');
  assert.equal(byName['سنيما'].level, 'ok', '150 من 200 = ٧٥٪، لسه تحت الـ ٨٠٪');
  assert.equal(byName['اكل'].level, 'ok');
  assert.equal(byName['مواصلات'], undefined, 'a category with no cap is not listed');
  assert.deepEqual(items.filter(item => item.level !== 'ok').map(item => item.name), ['هديه']);
});

test('both forms and the dashboard ship the cap warning hooks', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  for (const id of ['txCapWarning', 'quickCapWarning', 'dashboardCaps', 'budgetCapNote']) {
    assert.equal(html.includes(`id="${id}"`), true, `${id} must be in the page`);
  }
  const app = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
  const extended = readFileSync(new URL('../src/extended.js', import.meta.url), 'utf8');
  assert.match(app, /renderTxCapWarning\(\)/, 'the full form repaints its warning');
  assert.match(extended, /refreshQuickCap\(\)/, 'the quick add repaints its warning');
});
