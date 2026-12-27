import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  calculateMonthMetrics,
  countsAsSpending,
  countsInDailySpending,
  countsInMonthSpending,
  isWithdrawal,
  planDebtSettlement,
  walletAmountIn,
  withdrawalSummary,
} from '../src/finance.js';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const extended = readFileSync(new URL('../src/extended.js', import.meta.url), 'utf8');

const rates = { USD: 49.15 };
const monthKey = '2026-12';
const today = '2026-12-27';
const cash = { key: 'cash', name: 'كاش', balance: 3000, currency: 'EGP', type: 'cash' };
const owe = { name: 'محمود', amount: 1200, currency: 'EGP', dir: 'owe', date: '2026-12-01' };
const lent = { name: 'سارة', amount: 800, currency: 'EGP', dir: 'lent', date: '2026-12-02' };

test('سداد الدين بيخصم من المحفظة ومبيسجلش أي حركة في المعاملات', () => {
  const plan = planDebtSettlement({ dir: 'owe', debt: owe, paid: 500, wallet: cash, rates, date: today });
  assert.equal(plan.ok, true);
  assert.equal(plan.balance, 2500, '٥٠٠ اتخصموا من رصيد المحفظة');
  assert.equal(plan.transaction, null, 'مفيش حركة معاملات للسداد — عشان مايتحسبش في أي حاجة');
  const metrics = calculateMonthMetrics({ transactions: [], monthKey, today, rates });
  assert.equal(metrics.expenses, 0);
  assert.equal(metrics.income, 0);
});

test('السداد مايتحسبش في مصروف اليوم ولا الشهر ولا السحوبات', () => {
  const plan = planDebtSettlement({ dir: 'owe', debt: owe, paid: 500, wallet: cash, rates, date: today });
  const rows = plan.transaction ? [plan.transaction] : [];
  assert.equal(rows.length, 0);
  for (const row of rows) {
    assert.equal(countsInMonthSpending(row), false);
    assert.equal(countsAsSpending(row), false);
    assert.equal(countsInDailySpending(row), false);
    assert.equal(isWithdrawal(row), false);
  }
  const summary = withdrawalSummary({ transactions: rows, monthKey, rates });
  assert.equal(summary.monthTotal, 0, 'صفحة السحوبات ماوصلها حاجة');
  const metrics = calculateMonthMetrics({ transactions: rows, monthKey, today, rates });
  assert.equal(metrics.coreTodaySpent, 0);
  assert.equal(metrics.expenses, 0);
});

test('الدين بالدولار بيتخصم من محفظة بالجنيه بسعر الدولار اللي هو كاتبه', () => {
  const usdOwe = { name: 'John', amount: 20, currency: 'USD', dir: 'owe' };
  const plan = planDebtSettlement({ dir: 'owe', debt: usdOwe, paid: 10, wallet: cash, rates, date: today });
  assert.equal(plan.walletAmount, 491.5, '١٠ دولار × ٤٩٫١٥');
  assert.equal(plan.balance, 2508.5);
  assert.equal(walletAmountIn(10, 'USD', 'EGP', rates), 491.5);
});

test('لو رصيد المحفظة مش كافي السداد بيترفض من غير ما يتلمس الدين', () => {
  const plan = planDebtSettlement({ dir: 'owe', debt: owe, paid: 500, wallet: { ...cash, balance: 100 }, rates, date: today });
  assert.equal(plan.ok, false);
  assert.equal(plan.error, 'insufficient');
  assert.equal(plan.balance, null);
});

test('التحصيل بيزوّد المحفظة وبيعمل حركة دخل بتتحسب دخل ومش مصروف', () => {
  const plan = planDebtSettlement({ dir: 'lent', debt: lent, paid: 300, wallet: cash, rates, date: today });
  assert.equal(plan.ok, true);
  assert.equal(plan.balance, 3300, '٣٠٠ زادوا في المحفظة');
  assert.equal(plan.transaction.type, 'income');
  assert.equal(plan.transaction.wallet, 'cash');
  assert.equal(plan.transaction.amount, 300);
  assert.match(plan.transaction.desc, /سارة/);
  const row = { ...plan.transaction, id: 'tx-1' };
  assert.equal(countsInMonthSpending(row), false);
  assert.equal(countsInDailySpending(row), false);
  assert.equal(isWithdrawal(row), false);
  const metrics = calculateMonthMetrics({ transactions: [row], monthKey, today, rates });
  assert.equal(metrics.income, 300);
  assert.equal(metrics.expenses, 0);
  assert.equal(metrics.coreTodaySpent, 0);
});

test('من غير محافظ الدين بيتسجل على الدين بس — مفيش رصيد بيتحرك ومفيش حركة', () => {
  const plan = planDebtSettlement({ dir: 'owe', debt: owe, paid: 500, wallet: null, rates, date: today });
  assert.equal(plan.ok, true);
  assert.equal(plan.balance, null);
  assert.equal(plan.transaction, null);
});

test('النافذة فيها اختيار المحفظة، والصفحة بتعرض آخر سداد وتحصيل', () => {
  assert.match(html, /id="partialDebtWallet"/, 'اختيار المحفظة في نافذة السداد');
  assert.match(html, /id="partialDebtWalletHint"/);
  assert.match(html, /id="partialDebtAmountText"/);
  assert.match(extended, /planDebtSettlement\(\{ dir, debt, paid, wallet, rates: state\(\)\.rates, date \}\)/);
  assert.match(extended, /debt\.payments = \[\.\.\.list\(debt\.payments\)/, 'كل سداد بيتحفظ على الدين');
  assert.match(extended, /debt-payment-note/, 'آخر حركة بتبان في صف الدين');
});
