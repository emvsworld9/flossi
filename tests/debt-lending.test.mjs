import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  calculateMonthMetrics,
  countsAsSpending,
  countsInDailySpending,
  countsInMonthSpending,
  isWithdrawal,
  planDebtLending,
  planDebtLendingRefund,
  withdrawalSummary,
} from '../src/finance.js';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const extended = readFileSync(new URL('../src/extended.js', import.meta.url), 'utf8');

const rates = { USD: 49.15 };
const monthKey = '2026-12';
const today = '2026-12-27';
const cash = { key: 'cash', name: 'كاش', balance: 3000, currency: 'EGP', type: 'cash' };
const lent = { name: 'سارة', amount: 800, currency: 'EGP', dir: 'lent', date: '2026-12-27' };

test('سلفة جديدة بتتخصم من المحفظة ومبتسجلش أي حركة في المعاملات', () => {
  const plan = planDebtLending({ debt: lent, wallet: cash, rates });
  assert.equal(plan.ok, true);
  assert.equal(plan.walletAmount, 800);
  assert.equal(plan.balance, 2200, '٨٠٠ اتخصموا من رصيد المحفظة وقت تسجيل الدين');
});

test('السلفة ما بتتحسبش في مصروف اليوم ولا الشهر ولا السحوبات ولا أي فئة', () => {
  const plan = planDebtLending({ debt: lent, wallet: cash, rates });
  // الخطة مبترجّعش حركة خالص: مفيش حاجة تتسجل في المعاملات.
  assert.equal(plan.transaction, undefined);
  const rows = plan.transaction ? [plan.transaction] : [];
  assert.equal(rows.length, 0);
  for (const row of rows) {
    assert.equal(countsInMonthSpending(row), false);
    assert.equal(countsAsSpending(row), false);
    assert.equal(countsInDailySpending(row), false);
    assert.equal(isWithdrawal(row), false);
  }
  assert.equal(withdrawalSummary({ transactions: rows, monthKey, rates }).monthTotal, 0);
  const metrics = calculateMonthMetrics({ transactions: rows, monthKey, today, rates });
  assert.equal(metrics.expenses, 0);
  assert.equal(metrics.income, 0);
  assert.equal(metrics.coreTodaySpent, 0);
});

test('الدين بالدولار بيتخصم من محفظة بالجنيه بسعر الدولار اللي هو كاتبه', () => {
  const usdLent = { name: 'John', amount: 20, currency: 'USD', dir: 'lent' };
  const plan = planDebtLending({ debt: usdLent, wallet: cash, rates });
  assert.equal(plan.walletAmount, 983, '٢٠ دولار × ٤٩٫١٥');
  assert.equal(plan.balance, 2017);
});

test('لو رصيد المحفظة مش كافي السلفة بتترفض من غير ما الرصيد يتلمس', () => {
  const plan = planDebtLending({ debt: lent, wallet: { ...cash, balance: 100 }, rates });
  assert.equal(plan.ok, false);
  assert.equal(plan.error, 'insufficient');
  assert.equal(plan.balance, null);
});

test('من غير محفظة مختارة الدين بيتسجل على الدين بس — زي الأول', () => {
  const plan = planDebtLending({ debt: lent, wallet: null, rates });
  assert.equal(plan.ok, true);
  assert.equal(plan.balance, null);
});

test('حذف الدين اللي اتسجل من محفظة بيرجّع المتبقي لرصيدها', () => {
  const afterLend = planDebtLending({ debt: lent, wallet: cash, rates });
  const wallet = { ...cash, balance: afterLend.balance };
  const refund = planDebtLendingRefund({ debt: { ...lent, amount: 500 }, wallet, rates });
  assert.equal(refund.walletAmount, 500, 'المتبقي بس هو اللي بيرجع');
  assert.equal(refund.balance, 2700);
  const full = planDebtLendingRefund({ debt: lent, wallet, rates });
  assert.equal(full.balance, 3000, 'لو مفيش تحصيل، السلفة كلها بترجع');
});

test('نافذة الدين فيها اختيار المحفظة، والتسجيل بيمر على planDebtLending', () => {
  assert.match(html, /id="debtWallet"/, 'اختيار المحفظة في نافذة تسجيل الدين');
  assert.match(html, /id="debtWalletHint"/);
  assert.match(html, /id="debtWalletWrap"/);
  assert.match(extended, /planDebtLending\(\{ debt, wallet, rates: state\(\)\.rates \}\)/, 'الخصم وقت التسجيل');
  assert.match(extended, /dir !== 'lent' \|\| old/, 'الاختيار لسلفة جديدة بس');
  assert.match(extended, /debt\.lendWalletName/, 'المحفظة بتتحفظ على الدين');
  assert.match(extended, /planDebtLendingRefund/, 'الحذف بيرجّع المبلغ للمحفظة');
});
