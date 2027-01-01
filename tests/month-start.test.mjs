import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { monthStartDue, suggestBudgetCaps } from '../src/finance.js';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const app = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
const extended = readFileSync(new URL('../src/extended.js', import.meta.url), 'utf8');

const categories = [
  { key: 'transport', name: 'مواصلات', icon: '🚌', essential: true },
  { key: 'food', name: 'أكل', icon: '🍽️', essential: true },
  { key: 'fun', name: 'خروج', icon: '🎉', essential: false },
];
const rates = { USD: 50 };

const tx = (date, amount, catKey) => ({ id: `${date}-${catKey}`, type: 'expense', amount, currency: 'EGP', date, catKey });

test('أول الشهر بيتفتح بعد ٦ الصبح مرة واحدة بس', () => {
  assert.equal(monthStartDue({ seen: '', today: '2027-01-01', hour: 5 }), false, 'قبل ٦ الصبح لسه ليلة الشهر اللي فات');
  assert.equal(monthStartDue({ seen: '', today: '2027-01-01', hour: 6 }), true);
  assert.equal(monthStartDue({ seen: '', today: '2027-01-01', hour: 9 }), true);
  assert.equal(monthStartDue({ seen: '2027-01', today: '2027-01-01', hour: 9 }), false, 'اتعرض الشهر ده خلاص');
  assert.equal(monthStartDue({ seen: '2026-12', today: '2027-01-01', hour: 9 }), true, 'شهر جديد');
  assert.equal(monthStartDue({ seen: '2027-01', today: '2027-02-01', hour: 9 }), true, 'شهر جديد تاني');
  assert.equal(monthStartDue({ today: '', hour: 9 }), false);
});

test('الاقتراح بيتحسب من متوسط صرف الشهور اللي فاتت', () => {
  const transactions = [
    tx('2026-10-04', 400, 'transport'), tx('2026-10-08', 300, 'food'),
    tx('2026-11-05', 500, 'transport'), tx('2026-11-09', 200, 'food'),
    tx('2026-12-03', 600, 'transport'), tx('2026-12-07', 100, 'fun'),
  ];
  const proposal = suggestBudgetCaps({ transactions, categories, monthKey: '2027-01', rates });
  assert.deepEqual(proposal.months, ['2026-12', '2026-11', '2026-10']);
  const byKey = Object.fromEntries(proposal.rows.map(row => [row.key, row]));
  assert.equal(byKey.transport.suggested, 500, 'متوسط ٤٠٠ و٥٠٠ و٦٠٠ = ٥٠٠');
  assert.equal(byKey.food.suggested, 175, 'متوسط ٣٠٠ و٢٠٠ و٠ = ١٦٧ مقرّب ١٧٥');
  assert.equal(byKey.fun.suggested, 30, '١٠٠ ÷ ٣ = ٣٣ مقرّب لأقرب ١٠ = ٣٠');
  assert.equal(byKey.transport.lastMonth, 600, 'صرف آخر شهر');
  assert.equal(proposal.total, byKey.transport.suggested + byKey.food.suggested + byKey.fun.suggested);
});

test('الشهور اللي مفتحش فيها التطبيق ماينزّلوش المتوسط', () => {
  const transactions = [tx('2026-11-05', 900, 'transport')];
  const proposal = suggestBudgetCaps({ transactions, categories, monthKey: '2027-01', rates });
  assert.deepEqual(proposal.months, ['2026-11']);
  assert.equal(proposal.rows.find(row => row.key === 'transport').suggested, 900);
  assert.equal(proposal.rows.find(row => row.key === 'food'), undefined, 'فئة مفيش لها صرف مش بتتقترح');
});

test('من غير صرف قديم مفيش صفوف — الصفحة بتقول كده بدل أرقام مخترعة', () => {
  const proposal = suggestBudgetCaps({ transactions: [], categories, monthKey: '2027-01', rates });
  assert.equal(proposal.rows.length, 0);
  assert.equal(proposal.total, 0);
});

test('الاقتراح مربوط بالواجهة: نافذة، تعديل، اعتماد، وزرار في صفحة الميزانية', () => {
  assert.match(html, /id="budgetProposalDialog"/);
  assert.match(html, /id="budgetProposalList"/);
  assert.match(html, /id="budgetProposalTotal"/);
  assert.match(html, /id="budgetProposalApply"/);
  assert.match(html, /data-action="suggest-budget"/);
  assert.match(app, /scheduleMonthStart\(\);/, 'الجدولة وقت فتح التطبيق');
  assert.match(app, /extended\?\.openWrapped\(\{ auto: true \}\)/, 'الـWrapped بيفتح لوحده');
  assert.match(app, /afterWrappedMonthFlow/, 'الاقتراح بعد الـWrapped');
  assert.match(app, /state\.budgetEditedAt = currentMonthKey\(\)/, 'الاعتماد بيتسجل كتعديل الشهر');
  assert.match(app, /state\.monthStartSeen = currentMonthKey\(\)/, 'مرة واحدة في الشهر');
  assert.match(extended, /function scheduleWrappedAuto/, 'اللقطات بتقلب لوحدها');
  assert.match(app, /if \(auto && state\.budgetEditedAt === month\) return;/, 'الاقتراح التلقائي مايلمسش ميزانية عدّلها هو');
  assert.match(app, /openBudgetProposal\(\{ auto: true \}\)/, 'الاقتراح التلقائي بعد الـWrapped');
  assert.match(app, /Intl\.NumberFormat\('ar-EG'/, 'أرقام عربية في كلام الاقتراح');
});
