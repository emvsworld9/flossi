import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  calculateMonthMetrics,
  calculateWealth,
  investmentLinkedCost,
  planInvestmentWalletMove,
  toEGP,
} from '../src/finance.js';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const app = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
const ext = readFileSync(new URL('../src/extended.js', import.meta.url), 'utf8');
const version = JSON.parse(readFileSync(new URL('../version.json', import.meta.url), 'utf8'));

const rates = { USD: 50 };
const wallets = [
  { key: 'cash', name: 'كاش', currency: 'EGP', balance: 5000, type: 'cash' },
  { key: 'bank', name: 'بنك', currency: 'EGP', balance: 10000 },
  { key: 'usd', name: 'دولار', currency: 'USD', balance: 100 },
];

test('المبلغ المخصوم للاستثمار مبيبقاش سالب', () => {
  assert.equal(investmentLinkedCost({ linkedCost: 5000 }), 5000);
  assert.equal(investmentLinkedCost({ linkedCost: -20 }), 0);
  assert.equal(investmentLinkedCost({}), 0);
  assert.equal(investmentLinkedCost(null), 0);
});

test('استثمار جديد بيتخصم من المحفظة اللي اختارها بالمبلغ اللي دفعه', () => {
  const plan = planInvestmentWalletMove({ previous: null, costEGP: 5000, wallet: 'cash', wallets, rates });
  assert.equal(plan.error, null);
  assert.deepEqual(plan.moves, [{ wallet: 'cash', amountEGP: -5000 }]);
  assert.equal(plan.linkedCost, 5000);
});

test('استثمار من غير محفظة: مفيش خصم ومفيش أي حركة', () => {
  const plan = planInvestmentWalletMove({ previous: null, costEGP: 5000, wallet: '', wallets, rates });
  assert.deepEqual(plan.moves, []);
  assert.equal(plan.linkedCost, 0);
  assert.equal(plan.error, null);
});

test('زيادة التكلفة بتخصم الفرق بس، مش المبلغ كله تاني', () => {
  const previous = { wallet: 'cash', linkedCost: 5000 };
  const plan = planInvestmentWalletMove({ previous, costEGP: 6500, wallet: 'cash', wallets, rates });
  assert.deepEqual(plan.moves, [{ wallet: 'cash', amountEGP: -1500 }]);
  assert.equal(plan.linkedCost, 6500);
});

test('تعديل القيمة الحالية بس مبيحركش أي فلوس', () => {
  const previous = { wallet: 'cash', linkedCost: 5000, value: 5000, cost: 5000 };
  const plan = planInvestmentWalletMove({ previous, costEGP: 5000, wallet: 'cash', wallets, rates });
  assert.deepEqual(plan.moves, []);
  assert.equal(plan.linkedCost, 5000);
});

test('تقليل التكلفة بيرجّع الفرق لنفس المحفظة', () => {
  const previous = { wallet: 'cash', linkedCost: 5000 };
  const plan = planInvestmentWalletMove({ previous, costEGP: 4000, wallet: 'cash', wallets, rates });
  assert.deepEqual(plan.moves, [{ wallet: 'cash', amountEGP: 1000 }]);
  assert.equal(plan.linkedCost, 4000);
});

test('تغيير المحفظة بيرجّع القديمة ويخصم الجديدة', () => {
  const previous = { wallet: 'cash', linkedCost: 5000 };
  const plan = planInvestmentWalletMove({ previous, costEGP: 5000, wallet: 'bank', wallets, rates });
  assert.deepEqual(plan.moves, [
    { wallet: 'cash', amountEGP: 5000 },
    { wallet: 'bank', amountEGP: -5000 },
  ]);
  assert.equal(plan.linkedCost, 5000);
});

test('شيل المحفظة بيرجّع اللي اتخصم', () => {
  const previous = { wallet: 'cash', linkedCost: 5000 };
  const plan = planInvestmentWalletMove({ previous, costEGP: 5000, wallet: '', wallets, rates });
  assert.deepEqual(plan.moves, [{ wallet: 'cash', amountEGP: 5000 }]);
  assert.equal(plan.linkedCost, 0);
});

test('رصيد مش كافي: مفيش حركة ومفيش خصم نص نص', () => {
  const fresh = planInvestmentWalletMove({ previous: null, costEGP: 9000, wallet: 'cash', wallets, rates });
  assert.equal(fresh.error, 'insufficient');
  assert.deepEqual(fresh.moves, []);
  assert.equal(fresh.linkedCost, 0);
  const changed = planInvestmentWalletMove({
    previous: { wallet: 'cash', linkedCost: 5000 }, costEGP: 5000, wallet: 'bank', wallets, rates: { USD: 50 },
  });
  assert.equal(changed.error, null, 'بنك فيه 10,000 فالتغيير ليه مسموح');
  const tooMuch = planInvestmentWalletMove({ previous: null, costEGP: 20000, wallet: 'bank', wallets, rates });
  assert.equal(tooMuch.error, 'insufficient');
});

test('المحفظة بالدولار بتتحسب بسعر الدولار', () => {
  // استثمار بالدولار: 100 دولار = 5,000 جنيه، والمحفظة فيها 100 دولار.
  const costEGP = toEGP(100, 'USD', rates);
  assert.equal(costEGP, 5000);
  const plan = planInvestmentWalletMove({ previous: null, costEGP, wallet: 'usd', wallets, rates });
  assert.deepEqual(plan.moves, [{ wallet: 'usd', amountEGP: -5000 }]);
  assert.equal(plan.linkedCost, 5000);
  const tooMuch = planInvestmentWalletMove({ previous: null, costEGP: toEGP(150, 'USD', rates), wallet: 'usd', wallets, rates });
  assert.equal(tooMuch.error, 'insufficient');
});

test('الفلوس بتتنقل مش بتضيع: صافي الثروة زي ما هو بعد الخصم', () => {
  const before = calculateWealth({ wallets, investments: [], rates });
  const after = calculateWealth({
    wallets: [{ ...wallets[0], balance: 0 }, wallets[1], wallets[2]],
    investments: [{ name: 'ذهب', currency: 'EGP', value: 5000, cost: 5000, wallet: 'cash', linkedCost: 5000 }],
    rates,
  });
  assert.equal(after.totalAssets, before.totalAssets, 'المحفظة نقصت والاستثمار زاد بنفس المبلغ');
  assert.equal(after.netWorth, before.netWorth);
  assert.equal(after.investmentAssets, 5000);
});

test('الاستثمار مش بيتحسب في مصروف الشهر ولا مصروف اليوم', () => {
  const transactions = [
    { id: 't1', type: 'expense', amount: 64, currency: 'EGP', catKey: 'transport', date: '2026-12-25', wallet: 'cash' },
  ];
  const categories = [{ key: 'transport', name: 'مواصلات', essential: true }];
  const metrics = calculateMonthMetrics({ transactions, monthKey: '2026-12', today: '2026-12-25', categories, coreBudget: { transport: 1700 }, rates });
  assert.equal(metrics.expenses, 64);
  assert.equal(metrics.coreTodaySpent, 64);
  // حركة الاستثمار مش transaction، فمفيش أي حاجة تتحسب في المصروف.
  const save = ext.slice(ext.indexOf('  function saveInvestment(event) {'), ext.indexOf('  function deleteInvestment(index) {'));
  assert.doesNotMatch(save, /transactions/, 'تسجيل الاستثمار مش بيضيف حركة في السجل');
});

test('الواجهة: خانة المحفظة في نموذج الاستثمار، والخصم والرجوع مربوطين', () => {
  assert.match(html, /id="investmentWallet"/, 'خانة المحفظة في نموذج الاستثمار');
  assert.match(html, /id="investmentWalletHint"/, 'توضيح تحت الخانة');
  assert.match(ext, /بدون محفظة \(مفيش خصم من رصيد\)/, 'اختيار من غير خصم');
  assert.match(ext, /function investmentWalletOptions\(/, 'قايمة محافظ للاستثمار');
  assert.match(ext, /planInvestmentWalletMove\(\{/, 'الحساب بيتم من دالة واحدة');
  assert.match(ext, /investment\.linkedCost = linkedCost/, 'الجزء المخصوم بيتحفظ مع الاستثمار');
  assert.match(ext, /moveWalletMoney\(investment\.wallet, linked\)/, 'حذف الاستثمار بيرجّع المبلغ للمحفظة');
  assert.match(ext, /investment-wallet-note/, 'الاستثمار بيوضح المحفظة اللي طلع منها');
  assert.match(html, new RegExp(`src/app\\.js\\?v=${version.build}`), 'index.html بيحمّل نفس نسخة version.json');
  assert.match(ext, new RegExp(`finance\\.js\\?v=${version.build}`), 'الموديولات بتقرا نفس النسخة');
});
