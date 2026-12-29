import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import {
  FX_CASH_CURRENCIES,
  fxCurrency,
  fxCurrencyCodes,
  fxCashPosition,
  isFxCashWallet,
  normalizeAutoRate,
  normalizeFxCross,
  normalizeRates,
  egpPerUnit,
  toEGP,
  walletEgpValue,
  calculateWealth,
  calculateEgpPosition,
} from '../src/finance.js';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const app = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
const extended = readFileSync(new URL('../src/extended.js', import.meta.url), 'utf8');
const source = readFileSync(new URL('../apps-script/Code.gs', import.meta.url), 'utf8');

const RATES = {
  USD: 50,
  auto: { USD: 50, at: '2026-12-28T08:00:00.000Z', source: 'open.er-api.com', sources: ['open.er-api.com'], cross: { SAR: 13.33, EUR: 54.5 } },
};

const WALLETS = [
  { key: 'cash', name: 'كاش', type: 'cash', currency: 'EGP', balance: 500 },
  { key: 'bank-usd', name: 'بنك مصر دولار', type: 'bank', currency: 'USD', balance: 1000 },
  { key: 'fx-sar', name: 'ريال كاش', type: 'cashfx', currency: 'SAR', balance: 300, icon: '🇸🇦' },
  { key: 'fx-eur', name: 'يورو كاش', type: 'cashfx', currency: 'EUR', balance: 100, icon: '🇪🇺' },
];

test('العملات المدعومة: ريال ويورو ودولار بس، وإضافة عملة تانية سطر واحد', () => {
  assert.deepEqual(fxCurrencyCodes(), ['SAR', 'EUR', 'USD']);
  assert.equal(fxCurrency('sar').name, 'ريال سعودي');
  assert.equal(fxCurrency('EUR').symbol, '€');
  assert.equal(fxCurrency('GBP'), null);
  assert.equal(FX_CASH_CURRENCIES.length, 3);
});

test('محفظة الكاش الأجنبي نوعها cashfx وبس', () => {
  assert.equal(isFxCashWallet({ type: 'cashfx' }), true);
  assert.equal(isFxCashWallet({ type: 'CashFX' }), true);
  assert.equal(isFxCashWallet({ type: 'cash' }), false);
  assert.equal(isFxCashWallet({ name: 'ريال كاش' }), false, 'الاسم لوحده مايعملش محفظة كاش أجنبي');
});

test('أسعار الريال واليورو بتتحفظ مع سعر الدولار، وأي رقم مش منطقي بيترفض', () => {
  const auto = normalizeAutoRate({ USD: 50, at: '2026-12-28T08:00:00.000Z', cross: { SAR: 13.33, EUR: 54.5, EGP: 1, USD: 50, XXX: -5, YYY: 9000, ZZZ: 'abc' } });
  assert.equal(auto.cross.SAR, 13.33);
  assert.equal(auto.cross.EUR, 54.5);
  assert.equal(auto.cross.EGP, undefined, 'الجنيه مش سعر تحويل');
  assert.equal(auto.cross.USD, undefined, 'الدولار ليه سعره هو');
  assert.equal(auto.cross.XXX, undefined);
  assert.equal(auto.cross.YYY, undefined);
  assert.equal(auto.cross.ZZZ, undefined);
  assert.deepEqual(normalizeFxCross(null), {});
});

test('التحويل بالجنيه: الريال واليورو من أسعارهم، والدولار من سعره المحفوظ', () => {
  assert.equal(egpPerUnit('EGP', RATES), 1);
  assert.equal(egpPerUnit('USD', RATES), 50);
  assert.equal(egpPerUnit('SAR', RATES), 13.33);
  assert.equal(egpPerUnit('EUR', RATES), 54.5);
  assert.equal(toEGP(300, 'SAR', RATES), 3999);
  assert.equal(toEGP(100, 'EUR', RATES), 5450);
  assert.equal(walletEgpValue(WALLETS[2], RATES), 3999);
  assert.equal(walletEgpValue(WALLETS[3], RATES), 5450);
});

test('عملة معاه من غير سعر: بنقول السعر مش موجود بدل ما نخمّن', () => {
  const bare = { USD: 50, auto: { USD: 50, at: '2026-12-28T08:00:00.000Z', cross: {} } };
  assert.equal(egpPerUnit('SAR', bare), null);
  const position = fxCashPosition({ wallets: WALLETS, rates: bare });
  assert.deepEqual(position.missingRates, ['SAR', 'EUR']);
  assert.equal(position.rows.find(row => row.code === 'SAR').hasRate, false);
  assert.equal(position.rows.find(row => row.code === 'SAR').egp, null);
  assert.equal(position.total, 0);
});

test('الكاش الأجنبي مش داخل في «الكاش اللي معايا» ولا في إجمالي الجنيه', () => {
  const wealth = calculateWealth({ wallets: WALLETS, rates: RATES });
  assert.equal(wealth.cashAssets, 500, 'الكاش بالجنيه بس');
  assert.equal(wealth.egpWalletAssets, 500);
  assert.equal(wealth.fxCashAssets, 3999 + 5450);
  assert.equal(wealth.fxCashCount, 2);
  assert.equal(wealth.dollarWalletCount, 1, 'محفظة بنك مصر الدولار لوحدها، من غير الكاش الأجنبي');
  assert.equal(wealth.totalAssets, 500 + 1000 * 50 + 3999 + 5450, 'الأصول فيها الكاش الأجنبي بقيمته');

  const position = calculateEgpPosition({ wallets: WALLETS, rates: RATES });
  assert.equal(position.walletsTotal, 500);
  assert.equal(position.net, 500);
  assert.equal(position.foreignWalletCount, 1, 'محافظ الدولار من غير كاش العملات الأجنبية');
  assert.equal(position.foreignWalletsTotal, 1000);
  assert.equal(position.fxCashCount, 2);
  assert.equal(position.fxCashEgp, 3999 + 5450);
});

test('سطور الكاش الأجنبي: كل عملة بمبلغها وسعرها وقيمتها، والإجمالي واحد', () => {
  const position = fxCashPosition({ wallets: WALLETS, rates: RATES });
  assert.equal(position.count, 2);
  assert.equal(position.rows[0].code, 'SAR');
  assert.equal(position.rows[0].amount, 300);
  assert.equal(position.rows[0].rate, 13.33);
  assert.equal(position.rows[0].egp, 3999);
  assert.equal(position.rows[0].label, 'ريال كاش');
  assert.equal(position.rows[1].egp, 5450);
  assert.equal(position.total, 9449);
  assert.deepEqual(position.missingRates, []);
  assert.equal(fxCashPosition({ wallets: [], rates: RATES }).count, 0);
});

test('المصدر بيرجّع الريال واليورو مع الدولار، والسعر بيتحسب لكل عملة', () => {
  assert.match(app, /open\.er-api\.com\/v6\/latest\/USD', pick: data => \(\{ EGP: data\?\.rates\?\.EGP, EUR: data\?\.rates\?\.EUR, SAR: data\?\.rates\?\.SAR \}\)/);
  assert.match(app, /usd\.json', pick: data => \(\{ EGP: data\?\.usd\?\.egp, EUR: data\?\.usd\?\.eur, SAR: data\?\.usd\?\.sar \}\)/);
  assert.match(app, /crossFromUnits/);
  assert.match(app, /cross,/);
  assert.match(app, /function rateCrossMissing/);
});

test('كاش العملات الأجنبية مش بيختار كمحفظة حركة أو تحويل', () => {
  assert.match(extended, /list\(state\(\)\.wallets\)\.filter\(item => !isFxCashWallet\(item\)\)/);
  assert.match(app, /state\.wallets\.filter\(wallet => !isFxCashWallet\(wallet\)\)/);
});

test('صفحة المحافظ فيها بلوك للعملات الأجنبية والخيارات الجديدة', () => {
  assert.match(html, /id="fxCashBlock"/);
  assert.match(html, /<option value="cashfx">كاش عملات أجنبية<\/option>/);
  assert.match(html, /<option value="EUR">يورو<\/option>/);
  assert.match(html, /<option value="SAR">ريال سعودي<\/option>/);
  assert.match(html, /id="fxRatesStatus"/);
  assert.match(extended, /function renderFxCash/);
  assert.match(extended, /new-fx-cash/);
});

/** Code.gs في صندوق رملي، من غير شبكة ولا شيت. */
function appsScript(fetchImpl) {
  const context = {
    UrlFetchApp: { fetch: fetchImpl },
    Utilities: { formatDate: () => '2026-12-28' },
    Session: { getScriptTimeZone: () => 'Africa/Cairo' },
  };
  vm.createContext(context);
  vm.runInContext(source, context, { filename: 'Code.gs' });
  return context;
}

const reply = body => ({ getResponseCode: () => 200, getContentText: () => JSON.stringify(body) });

test('السكريبت بيجيب سعر الريال واليورو من نفس المصادر', () => {
  const context = appsScript(url => {
    if (url.includes('open.er-api.com')) return reply({ result: 'success', rates: { EGP: 53.88, EUR: 0.92, SAR: 3.75 } });
    if (url.includes('currency-api')) return reply({ date: '2026-12-27', usd: { egp: 53.87, eur: 0.92, sar: 3.75 } });
    return reply({ data: { rates: { EGP: 53.87, EUR: 0.92, SAR: 3.75 } } });
  });
  const fresh = context.fetchUsdEgp();
  assert.equal(fresh.USD, 53.87);
  assert.ok(fresh.cross.EUR > 50 && fresh.cross.EUR < 70, `EUR=${fresh.cross.EUR}`);
  assert.ok(fresh.cross.SAR > 13 && fresh.cross.SAR < 15, `SAR=${fresh.cross.SAR}`);
});

test('السكريبت بيحوّل الريال واليورو للجنيه، وبيحتفظ بأسعارهم في المزامنة', () => {
  const context = appsScript(() => { throw new Error('مفيش شبكة في الاختبار'); });
  const rates = { USD: 50, auto: { USD: 50, at: '2026-12-28T08:00:00.000Z', cross: { SAR: 13.33, EUR: 54.5 } } };
  assert.equal(context._egp(300, 'SAR', rates), 3999);
  assert.equal(context._egp(100, 'EUR', rates), 5450);
  assert.equal(context._egp(2, 'USD', rates), 100);
  assert.equal(context._egp(500, 'EGP', rates), 500);

  // جهاز قديم بيبعت سعر من غير أسعار العملات التانية: مايمسحش اللي على السيرفر.
  const merged = context._mergeRates(rates, { USD: 50, auto: { USD: 50, at: '2026-12-28T09:00:00.000Z', source: 'x' }, manual: null });
  assert.equal(merged.auto.cross.SAR, 13.33);
  assert.equal(merged.auto.cross.EUR, 54.5);
  const incoming = context._mergeRates(rates, { USD: 50, auto: { USD: 50, at: '2026-12-28T10:00:00.000Z', source: 'y', cross: { SAR: 13.5, EUR: 55 } }, manual: null });
  assert.equal(incoming.auto.cross.SAR, 13.5);
});

test('كاش العملات الأجنبية داخل في صافي الثروة، وبره الكاش وبره إجمالي الجنيه', () => {
  const rates = { USD: 50, airtmSpread: 2, auto: { cross: { SAR: 13.3, EUR: 54 } } };
  const wallets = [
    { key: 'cash', name: 'الكاش', type: 'cash', balance: 4200, currency: 'EGP' },
    { key: 'bank', name: 'البنك', type: 'bank', balance: 8000, currency: 'EGP' },
    { key: 'fxusd', name: 'دولار كاش', type: 'cashfx', balance: 100, currency: 'USD' },
    { key: 'fxsar', name: 'ريال كاش', type: 'cashfx', balance: 200, currency: 'SAR' },
  ];
  const wealth = calculateWealth({ wallets, rates });
  assert.equal(wealth.fxCashAssets, 5000 + 2660, 'قيمة كاش العملات الأجنبية بالجنيه');
  // صافي الثروة والإجمالي بيشملوها.
  assert.equal(wealth.netWorth, 4200 + 8000 + 5000 + 2660);
  assert.equal(wealth.totalAssets, wealth.netWorth);
  // وبره الكاش وبره إجمالي الجنيه.
  assert.equal(wealth.cashAssets, 4200);
  assert.equal(wealth.egpWalletAssets, 12200);
  // نفس الحكاية في «اللي في إيده بالجنيه»: لسه براها.
  const position = calculateEgpPosition({ wallets, debts: { owe: [], lent: [] }, rates });
  assert.equal(position.fxCashEgp, 7660);
  assert.ok(!JSON.stringify(position).includes('14560'));
});
