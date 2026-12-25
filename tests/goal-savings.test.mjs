import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  calculateWealth,
  goalLinkedSaved,
  goalsSavedAssets,
  planGoalWalletMove,
} from '../src/finance.js';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const app = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');

const rates = { USD: 50 };
const wallets = [
  { key: 'cash', name: 'كاش', currency: 'EGP', balance: 5000, type: 'cash' },
  { key: 'bank', name: 'بنك', currency: 'EGP', balance: 10000 },
  { key: 'usd', name: 'دولار', currency: 'USD', balance: 100 },
];

test('المدخر المربوط بمحفظة ميتعداش إجمالي المدخر', () => {
  assert.equal(goalLinkedSaved({ saved: 1000, linkedSaved: 1200 }), 1000);
  assert.equal(goalLinkedSaved({ saved: 1000 }), 0);
  assert.equal(goalLinkedSaved(null), 0);
});

test('هدف جديد بمبلغ مدخر بيتخصم كله من المحفظة', () => {
  const plan = planGoalWalletMove({ previous: null, saved: 1200, wallet: 'cash', wallets, rates });
  assert.equal(plan.error, null);
  assert.deepEqual(plan.moves, [{ wallet: 'cash', amountEGP: -1200 }]);
  assert.equal(plan.linkedSaved, 1200);
});

test('زيادة المدخر بتخصم الفرق بس، مش المبلغ كله تاني', () => {
  const previous = { saved: 1200, wallet: 'cash', linkedSaved: 1200 };
  const plan = planGoalWalletMove({ previous, saved: 2000, wallet: 'cash', wallets, rates });
  assert.deepEqual(plan.moves, [{ wallet: 'cash', amountEGP: -800 }]);
  assert.equal(plan.linkedSaved, 2000);
});

test('تقليل المدخر بيرجّع الفرق لنفس المحفظة', () => {
  const previous = { saved: 2000, wallet: 'cash', linkedSaved: 2000 };
  const plan = planGoalWalletMove({ previous, saved: 1500, wallet: 'cash', wallets, rates });
  assert.deepEqual(plan.moves, [{ wallet: 'cash', amountEGP: 500 }]);
  assert.equal(plan.linkedSaved, 1500);
});

test('تغيير المحفظة بيرجّع القديمة ويخصم الجديدة', () => {
  const previous = { saved: 1200, wallet: 'cash', linkedSaved: 1200 };
  const plan = planGoalWalletMove({ previous, saved: 1200, wallet: 'bank', wallets, rates });
  assert.deepEqual(plan.moves, [
    { wallet: 'cash', amountEGP: 1200 },
    { wallet: 'bank', amountEGP: -1200 },
  ]);
  assert.equal(plan.linkedSaved, 1200);
});

test('هدف من غير محفظة: مفيش خصم، واللي كان مخصوم بيرجع', () => {
  const fresh = planGoalWalletMove({ previous: null, saved: 700, wallet: '', wallets, rates });
  assert.deepEqual(fresh.moves, []);
  assert.equal(fresh.linkedSaved, 0);
  const previous = { saved: 1200, wallet: 'cash', linkedSaved: 1200 };
  const detached = planGoalWalletMove({ previous, saved: 1200, wallet: '', wallets, rates });
  assert.deepEqual(detached.moves, [{ wallet: 'cash', amountEGP: 1200 }]);
  assert.equal(detached.linkedSaved, 0);
});

test('رصيد مش كافي: مفيش أي حركة ومفيش خصم نص نص', () => {
  const plan = planGoalWalletMove({ previous: null, saved: 9000, wallet: 'cash', wallets, rates });
  assert.equal(plan.error, 'insufficient');
  assert.deepEqual(plan.moves, []);
  assert.equal(plan.linkedSaved, 0);
  const changed = planGoalWalletMove({
    previous: { saved: 1000, wallet: 'cash', linkedSaved: 1000 },
    saved: 12000, wallet: 'bank', wallets, rates,
  });
  assert.equal(changed.error, 'insufficient');
  assert.deepEqual(changed.moves, []);
});

test('المحفظة بالدولار بتتحسب بسعر الدولار', () => {
  const plan = planGoalWalletMove({ previous: null, saved: 1000, wallet: 'usd', wallets, rates });
  assert.equal(plan.error, null);
  assert.deepEqual(plan.moves, [{ wallet: 'usd', amountEGP: -1000 }]);
  const tooMuch = planGoalWalletMove({ previous: null, saved: 5001, wallet: 'usd', wallets, rates });
  assert.equal(tooMuch.error, 'insufficient');
});

test('الأصول بتحسب المدخر اللي خرج من المحافظ بس، من غير تحسب مرتين', () => {
  const goals = [{ saved: 1200, linkedSaved: 1200 }, { saved: 900 }];
  assert.equal(goalsSavedAssets(goals), 1200);
  const wealth = calculateWealth({ wallets, goals, rates });
  assert.equal(wealth.savedAssets, 1200);
  assert.equal(wealth.totalAssets, wealth.walletAssets + 1200);
  assert.equal(wealth.netWorth, wealth.totalAssets - wealth.liabilities);
  const noGoals = calculateWealth({ wallets, rates });
  assert.equal(noGoals.totalAssets, wealth.walletAssets, 'من غير أهداف مفيش أي زيادة');
});

test('الواجهة: اختيار المحفظة وزرار أضف مبلغ وحذف بيرجّع الفلوس', () => {
  assert.match(html, /id="goalWalletInput"/, 'خانة المحفظة في نموذج الهدف');
  assert.match(html, /id="goalSaveDialog"/, 'نافذة أضف مبلغ');
  assert.match(html, /id="goalSaveAmount"[^>]*inputmode="decimal"/, 'خانة المبلغ بكيبورد أرقام');
  assert.match(app, /function goalWalletOptions\(/, 'قايمة محافظ للهدف');
  assert.match(app, /planGoalWalletMove\(\{/, 'الحساب بيتم من دالة واحدة');
  assert.match(app, /case 'save-to-goal'/, 'زرار أضف مبلغ مربوط');
  assert.match(app, /alterWallet\(goal\.wallet, linked, 'EGP', 1\)/, 'حذف الهدف بيرجّع المبلغ للمحفظة');
  assert.match(app, /next\.linkedSaved = linkedSaved/, 'الجزء المخصوم بيتحفظ مع الهدف');
});

test('مبالغ الهدف المدورة بتتقبل زي 5000 و1500', () => {
  assert.match(html, /id="goalTargetInput" type="number" min="1" step="any"/, 'خطوة حرة عشان 5000 و1500 يعدوا');
  assert.match(html, /id="goalSavedInput" type="number" min="0" step="any"/, 'نفس الحكاية للمدخر');
});
