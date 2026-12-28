import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { calculateEgpPosition } from '../src/finance.js';

const WALLETS = [
  { key: 'cash', name: 'كاش', currency: 'EGP', type: 'cash', balance: 242 },
  { key: 'bank', name: 'بنك مصر eg', currency: 'EGP', type: 'bank', balance: 12050 },
  { key: 'usd', name: 'بنك مصر usd', currency: 'USD', type: 'bank', balance: 1101.81 },
];

test('أنا معايا كام = محافظ الجنيه بس، من غير أي تحويل دولار', () => {
  const position = calculateEgpPosition({ wallets: WALLETS });
  assert.equal(position.walletsTotal, 12292);
  assert.equal(position.egpWalletCount, 2);
  assert.equal(position.foreignWalletCount, 1);
  assert.equal(position.foreignWalletsTotal, 1101.81);
  assert.equal(position.net, 12292, 'الدولار مايزودش الرقم ولا يتحول بسعر');
});

test('الديون اللي عليه بالجنيه بتتخصم، والديون بالدولار مش داخلة في الرقم', () => {
  const position = calculateEgpPosition({
    wallets: WALLETS,
    debts: [
      { name: 'اشرف عطا', amount: 1050, currency: 'USD', dir: 'owe' },
      { name: 'اشرف عطا', amount: 12300, currency: 'EGP', dir: 'owe' },
    ],
  });
  assert.equal(position.debtsTotal, 12300);
  assert.equal(position.debtCount, 1);
  assert.equal(position.foreignDebtCount, 1);
  assert.equal(position.foreignDebtsTotal, 1050);
  assert.equal(position.net, -8, '١٢٢٩٢ − ١٢٣٠٠ = −٨، والناقص يبان بالسالب مش بصفر');
});

test('الدين اللي خلص خلاص مش بيتخصم تاني', () => {
  const position = calculateEgpPosition({
    wallets: [{ currency: 'EGP', balance: 500 }],
    debts: [
      { amount: 0, currency: 'EGP', dir: 'owe', status: 'paid' },
      { amount: 200, currency: 'EGP', dir: 'owe' },
    ],
  });
  assert.equal(position.debtCount, 1);
  assert.equal(position.debtsTotal, 200);
  assert.equal(position.net, 300);
});

test('فلوس الناس اللي عنده بتتعد لوحدها ومش بتزود الصافي', () => {
  const position = calculateEgpPosition({
    wallets: [{ currency: 'EGP', balance: 1000 }],
    debts: [
      { amount: 400, currency: 'EGP', dir: 'lent' },
      { amount: 90, currency: 'USD', dir: 'lent' },
      { amount: 250, currency: 'EGP', dir: 'owe' },
    ],
  });
  assert.equal(position.owedToMe, 400, 'المستحق بالجنيه بس، من غير تحويل');
  assert.equal(position.owedCount, 1);
  assert.equal(position.net, 750, 'الصافي = المحافظ ناقص اللي عليه، مش زائد اللي ليه');
});

test('شكل الديون القديم ({owe, lent}) وشكلها الجديد (مصفوفة) بيدّوا نفس الرقم', () => {
  const wallets = [{ currency: 'EGP', balance: 2000 }];
  const asObject = calculateEgpPosition({ wallets, debts: { owe: [{ amount: 700, currency: 'EGP' }], lent: [{ amount: 300, currency: 'EGP' }] } });
  const asArray = calculateEgpPosition({ wallets, debts: [{ amount: 700, currency: 'EGP', dir: 'owe' }, { amount: 300, currency: 'EGP', dir: 'lent' }] });
  assert.equal(asObject.net, 1300);
  assert.equal(asArray.net, 1300);
  assert.equal(asObject.owedToMe, asArray.owedToMe);
});

test('محفظة من غير عملة بتتحسب جنيه، والبيانات الفاضية بتطلع صفر مش NaN', () => {
  assert.equal(calculateEgpPosition({ wallets: [{ balance: 450 }] }).net, 450);
  const empty = calculateEgpPosition();
  assert.equal(empty.net, 0);
  assert.equal(empty.egpWalletCount, 0);
  assert.equal(empty.debtCount, 0);
});

test('الكارت موجود في الداشبورد والرسم مربوط بيه', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const app = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
  assert.equal(html.includes('>أنا معايا كام<'), true, 'الكارت بيظهر بعنوانه');
  assert.equal(html.includes('id="myMoneyNet"'), true);
  assert.equal(html.includes('id="myMoneyParts"'), true);
  assert.match(app, /renderMyMoney\(\)/, 'الداشبورد بينده على رسم الكارت');
  assert.match(app, /calculateEgpPosition\(\{ wallets: state\.wallets, debts: state\.debts, rates: state\.rates \}\)/);
});
