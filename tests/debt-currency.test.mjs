import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  buildDebtHistory,
  debtHistoryTotals,
  planDebtSettlement,
} from '../src/finance.js';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const extended = readFileSync(new URL('../src/extended.js', import.meta.url), 'utf8');

const rates = { USD: 53.88 };
const cashEgp = { key: 'cash', name: 'كاش', balance: 10000, currency: 'EGP', type: 'cash' };
const airtmUsd = { key: 'airtm', name: 'Airtm', balance: 200, currency: 'USD', type: 'airtm' };

test('دين بالدولار: المبلغ المسدد بيتحسب بالدولار، والمحفظة بالجنيه بسعر التطبيق', () => {
  const debt = { name: 'كريم', amount: 100, currency: 'USD', dir: 'owe' };
  const plan = planDebtSettlement({ dir: 'owe', debt, paid: 100, wallet: cashEgp, rates, date: '2026-12-29' });
  assert.equal(plan.ok, true);
  assert.equal(plan.walletAmount, 5388, '١٠٠ دولار × ٥٣٫٨٨');
  assert.equal(plan.balance, 4612);
  assert.equal(plan.transaction, null, 'سداد الدين مش مصروف');
});

test('الهيستري بتسجّل الدفعة بالدولار والفاضل بالدولار، ومعاها اللي اتحرك من المحفظة', () => {
  const debt = {
    name: 'كريم', amount: 60, originalAmount: 160, currency: 'USD', dir: 'owe', date: '2026-12-12',
    payments: [
      { date: '2026-12-20', amount: 60, currency: 'USD', dir: 'owe', wallet: 'cash', walletName: 'كاش', walletAmount: 3232.8, walletCurrency: 'EGP' },
      { date: '2026-12-26', amount: 40, currency: 'USD', dir: 'owe', wallet: 'cash', walletName: 'كاش', walletAmount: 2155.2, walletCurrency: 'EGP' },
    ],
  };
  const history = buildDebtHistory({ owe: [debt] });
  assert.equal(history.length, 3);
  const paid = history.filter(entry => entry.kind === 'paid');
  assert.deepEqual(paid.map(entry => [entry.amount, entry.currency, entry.left]), [[40, 'USD', 60], [60, 'USD', 100]]);
  assert.equal(paid[0].walletAmount, 2155.2);
  assert.equal(paid[0].walletCurrency, 'EGP');
  const created = history.find(entry => entry.kind === 'created');
  assert.equal(created.currency, 'USD');
  assert.equal(created.amount, 160, 'الدين الأصلي بالدولار');
});

test('إجمالي المدفوع في الملخص بيتحوّل للجنيه بدل ما يجمع دولار وجنيه كأرقام خام', () => {
  const entries = [
    { kind: 'paid', amount: 100, currency: 'USD' },
    { kind: 'paid', amount: 300, currency: 'EGP' },
    { kind: 'collected', amount: 20, currency: 'USD' },
  ];
  const totals = debtHistoryTotals(entries, rates);
  assert.equal(totals.paid, 5388 + 300, '١٠٠ دولار بقت ٥٣٨٨ جنيه قبل الجمع');
  assert.equal(totals.collected, 1077.6);
});

test('دفعة قديمة من غير walletCurrency بتاخد عملة المحفظة من المحفظة نفسها', () => {
  const debt = {
    name: 'قديم', amount: 0, originalAmount: 100, currency: 'USD', date: '2026-12-01',
    payments: [{ date: '2026-12-05', amount: 100, currency: 'USD', wallet: 'airtm', walletName: 'Airtm', walletAmount: 100 }],
  };
  const history = buildDebtHistory({ owe: [debt] });
  const paid = history.find(entry => entry.kind === 'paid');
  assert.equal(paid.wallet, 'airtm');
  assert.equal(paid.walletCurrency, '', 'الهيستري بتسيبها للمحفظة لو مش متسجلة');
  assert.match(extended, /paymentWalletCurrency\(entry, entry\.currency\)/, 'الواجهة بتكملها من المحفظة');
});

test('نافذة السداد بتقول العملة والتحويل والسعر، والدفعة بتتخزن بعملة الدين', () => {
  assert.match(html, /id="partialDebtAmountText"/);
  assert.match(html, /id="debtHistoryNote"/);
  assert.match(extended, /\$\('partialDebtAmountText'\)\.textContent = `\$\{collecting \? 'المبلغ اللي اتحصّل' : 'المبلغ المسدد'\} \(\$\{currencyWord\(debt\.currency \|\| 'EGP'\)\}\)`/, 'العملة جنب اسم المبلغ');
  assert.match(extended, /refreshPartialDebtHint/, 'سطر التحويل بيتحدّث مع الكتابة');
  assert.match(extended, /walletCurrency: wallet\?\.currency \|\| \(debt\.currency \|\| 'EGP'\)/, 'الدفعة بتسجّل عملة المحفظة');
  assert.match(extended, /currency: debt\.currency \|\| 'EGP', dir,/, 'الدفعة بعملة الدين');
  assert.match(extended, /debtHistoryTotals\(all, state\(\)\.rates\)/, 'الملخص بيتحوّل للجنيه');
  assert.match(extended, /dh-fx/, 'سطر تحويل المحفظة في الهيستري');
});
