import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  DEFAULT_AIRTM_SPREAD,
  DEFAULT_USD_RATE,
  calculateEgpPosition,
  calculateWealth,
  convertAtRate,
  isAirtmWallet,
  normalizeAirtmSpread,
  transferConversion,
  transferCredit,
  walletEgpValue,
  walletUsdRate,
} from '../src/finance.js';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const app = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
const extended = readFileSync(new URL('../src/extended.js', import.meta.url), 'utf8');

const rates = { USD: 50, airtmSpread: 2 };
const airtm = { key: 'airtm', name: 'Airtm', type: 'airtm', currency: 'USD', balance: 100 };
const bank = { key: 'bank', name: 'البنك', type: 'bank', currency: 'EGP', balance: 5000 };
const dollarWallet = { key: 'payoneer', name: 'Payoneer', type: 'digital', currency: 'USD', balance: 200 };

test('سعر Airtm = سعر الدولار ناقص الفرق، والفرق افتراضي ٢', () => {
  assert.equal(DEFAULT_AIRTM_SPREAD, 2);
  assert.equal(normalizeAirtmSpread(undefined), 2);
  assert.equal(normalizeAirtmSpread('3.5'), 3.5);
  assert.equal(normalizeAirtmSpread(-1), 2);
  assert.equal(walletUsdRate(airtm, { USD: 50 }), 48);
  assert.equal(walletUsdRate(airtm, rates), 48);
  assert.equal(walletUsdRate(bank, rates), 50);
  assert.equal(walletUsdRate(airtm, { USD: 1, airtmSpread: 5 }), 0.01);
});

test('المحفظة اسمها Airtm بتتعامل زي نوعها', () => {
  assert.equal(isAirtmWallet({ name: 'Airtm', currency: 'USD' }), true);
  assert.equal(isAirtmWallet({ name: 'محفظة Airtm', type: 'digital' }), true);
  assert.equal(isAirtmWallet({ name: 'أيرتم' }), true);
  assert.equal(isAirtmWallet({ name: 'Payoneer' }), false);
  assert.equal(walletEgpValue(airtm, rates), 4800);
  assert.equal(walletEgpValue(bank, rates), 5000);
});

test('تحويل بسعر مكتوب بالإيد: المبلغ اللي وصل هو اللي بيتحسب', () => {
  const typed = transferConversion({ amount: 100, currency: 'USD', toCurrency: 'EGP', fxRate: 52.3, rates });
  assert.equal(typed.actual, true);
  assert.equal(typed.rate, 52.3);
  assert.equal(typed.received, 5230);
  assert.equal(typed.globalReceived, 5000);
  assert.equal(typed.difference, 230);
});

test('لو كتب المبلغ اللي وصل، السعر بيتحسب منه ويتعرض', () => {
  const fromReceived = transferConversion({ amount: 100, currency: 'USD', toCurrency: 'EGP', received: 5230, rates });
  assert.equal(fromReceived.actual, true);
  assert.equal(fromReceived.rate, 52.3);
  assert.equal(fromReceived.received, 5230);
  const reverse = transferConversion({ amount: 4800, currency: 'EGP', toCurrency: 'USD', received: 100, rates });
  assert.equal(reverse.actual, true);
  assert.equal(reverse.rate, 48);
  assert.equal(reverse.received, 100);
});

test('من غير رقم من عنده: التحويل بيمشي بسعر المحفظة اللي خرج منها', () => {
  const plain = transferConversion({ amount: 100, currency: 'USD', toCurrency: 'EGP', rates: { USD: 48 } });
  assert.equal(plain.actual, false);
  assert.equal(plain.rate, 48);
  assert.equal(plain.received, 4800);
  const same = transferConversion({ amount: 100, currency: 'EGP', toCurrency: 'EGP', rates });
  assert.equal(same.crossCurrency, false);
  assert.equal(same.received, 100);
});

test('transferCredit بيستخدم المبلغ المسجل قبل أي سعر', () => {
  assert.equal(transferCredit({ amount: 100, currency: 'USD', toCurrency: 'EGP', toAmount: 5230, rates }), 5230);
  assert.equal(transferCredit({ amount: 100, currency: 'USD', toCurrency: 'EGP', rates: { USD: 48 } }), 4800);
  assert.equal(convertAtRate(100, 'USD', 'EGP', 52.3), 5230);
});

test('Airtm بيدخل في الأصول بسعره، ومش مع محافظ الدولار', () => {
  const wealth = calculateWealth({ wallets: [airtm, bank, dollarWallet], rates });
  assert.equal(wealth.airtmCount, 1);
  assert.equal(wealth.airtmUsd, 100);
  assert.equal(wealth.airtmAssets, 4800);
  assert.equal(wealth.airtmRate, 48);
  assert.equal(wealth.dollarWalletCount, 1);
  // المحافظ: 4800 (Airtm بسعره) + 5000 + 10000 (Payoneer بسعر التطبيق)
  assert.equal(wealth.walletAssets, 19800);
  assert.equal(wealth.totalAssets, 19800);
  assert.equal(wealth.egpWalletAssets, 5000);
});

test('«أنا معايا كام» بيفصل Airtm عن محافظ الدولار', () => {
  const position = calculateEgpPosition({ wallets: [airtm, bank, dollarWallet], debts: { owe: [], lent: [] }, rates });
  assert.equal(position.walletsTotal, 5000);
  assert.equal(position.foreignWalletCount, 1);
  assert.equal(position.foreignWalletsTotal, 200);
  assert.equal(position.airtmCount, 1);
  assert.equal(position.airtmUsd, 100);
  assert.equal(position.airtmEgp, 4800);
  assert.equal(position.airtmRate, 48);
  assert.equal(position.net, 5000);
});

test('الواجهة فيها خانات السعر الفعلي وفرق Airtm', () => {
  for (const id of ['txFxRate', 'txFxReceived', 'txFxHint', 'quickFxRate', 'quickFxReceived', 'quickFxHint', 'airtmSpreadInput', 'saveAirtmSpreadBtn', 'airtmSpreadStatus']) {
    assert.match(html, new RegExp(`id="${id}"`), `index.html ناقص ${id}`);
  }
  assert.match(html, /<option value="airtm">Airtm<\/option>/);
  assert.match(html, /data-wallet-preset="airtm"/);
});

test('الحفظ بيخزن السعر على الحركة نفسها بس، ومابيلمسش سعر التطبيق', () => {
  assert.match(app, /record\.fxRate = fx\.rate;/);
  assert.match(app, /record\.toAmount = fx\.received;/);
  assert.doesNotMatch(app, /state\.rates\s*=\s*\{[^}]*fxRate/);
  assert.match(extended, /record\.fxRate = fx\.rate; record\.toAmount = fx\.received;/);
  assert.match(app, /alterWalletValue\(target\.key, transferCredit\(/);
  assert.match(extended, /transferCredit\(\{ amount: transaction\.amount/);
  assert.match(app, /airtmSpread: normalizeAirtmSpread\(value\)/);
});

test('سجل الحركات بيوضح التحويل وسعره', () => {
  assert.match(app, /function transferFxRowNote/);
  assert.match(app, /بسعرك الفعلي/);
  assert.match(app, /بسعر Airtm/);
  assert.match(app, /\$\{fxNote \? ` · \$\{escapeHTML\(fxNote\)\}` : ''\}/);
});
