import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  calculateDailyRollover,
  calculateMonthMetrics,
  countsInDailySpending,
  countsInMonthSpending,
  countsAsSpending,
  dailyExpectationSummary,
  isWithdrawal,
  reconcileRecurringPostings,
  withdrawalSummary,
} from '../src/finance.js';

/* أرقام أيمن الحقيقية يوم ٢٦ ديسمبر ٢٠٢٦: قالب الجيم اتعمل الأول كمصروف، فاتسجل الـ٤٠٠
   مصروف، وبعدها خلّى القالب «سحب متكرر» — فالحركة القديمة فضلت مصروف: صرف اليوم طلع ٤٠٨
   والـ٤٠٠ ما بانش في صفحة السحوبات. */
const CATEGORIES = [
  { key: 'gym', name: 'جيم', essential: false },
  { key: 'transport', name: 'مواصلات', essential: true },
  { key: 'purchases', name: 'مشتريات', essential: false },
];
const CORE = { transport: 2900 };
const MONTH = '2026-12';
const TODAY = '2026-12-26';
const RATES = {};

const GYM_TEMPLATE = {
  id: 'rec-gym', desc: 'gym', amount: 400, day: 26, type: 'withdrawal',
  catKey: 'purchases', walletKey: 'w-cash', currency: 'EGP',
};
// اللي اتسجل فعلًا: مصروف، وفئته «جيم»، ومن نفس القالب.
const POSTED_GYM = {
  id: 'tx-gym', desc: 'gym', amount: 400, currency: 'EGP', type: 'expense',
  cat: 'gym', catKey: 'gym', wallet: 'w-cash', date: TODAY,
  note: 'مصروف متكرر · اتسجل بعد ما أكّدت إنك دفعته',
  recurring: true, recurringId: 'rec-gym', recurringMonth: MONTH, recurringConfirmed: true,
};
const ESSENTIAL_8 = {
  id: 'tx-bus', desc: 'مواصلات', amount: 8, currency: 'EGP', type: 'expense',
  cat: 'transport', catKey: 'transport', wallet: 'w-cash', date: TODAY,
};
const SNAPSHOT = [ESSENTIAL_8, POSTED_GYM];

const day = transactions => calculateDailyRollover({ transactions, monthKey: MONTH, today: TODAY, categories: CATEGORIES, coreBudget: CORE, rates: RATES });
const month = transactions => calculateMonthMetrics({ transactions, monthKey: MONTH, today: TODAY, categories: CATEGORIES, coreBudget: CORE, rates: RATES });

test('قبل الإصلاح: السحب المتكرر المسجّل كمصروف بيزود صرف اليوم وبيغيب عن السحوبات', () => {
  const before = day(SNAPSHOT);
  assert.equal(before.essentialSpentToday, 8);
  assert.equal(before.allSpentToday, 408, 'الـ٤٠٠ لسه في صرف اليوم');
  const withdrawals = withdrawalSummary({ transactions: SNAPSHOT, monthKey: MONTH, rates: RATES });
  assert.equal(withdrawals.monthTotal, 0, 'ومش في صفحة السحوبات');
});

test('الحركة المسجّلة بتتبع نوع قالبها: سحب متكرر بقى سحب', () => {
  const aligned = reconcileRecurringPostings({ recurring: [GYM_TEMPLATE], transactions: SNAPSHOT, monthKey: MONTH });
  assert.equal(aligned.changed, 1);
  const record = aligned.transactions.find(tx => tx.id === 'tx-gym');
  assert.equal(record.type, 'withdrawal', 'بقت سحب');
  assert.equal(record.countsAsExpense, true, 'ولسه محسوبة في مصروف الشهر');
  assert.equal(isWithdrawal(record), true);
  assert.equal(countsAsSpending(record), true);
  assert.equal(countsInDailySpending(record), false, 'وبره المصروف اليومي');
  assert.equal(countsInMonthSpending(record), true);

  // صرف الأساسية اليومي نزل لـ٨، والحد اليومي والمتبقي زي ما هم، والـ٤٠٠ لسه في المصروف ككل.
  const after = day(aligned.transactions);
  assert.equal(after.essentialSpentToday, 8);
  assert.equal(after.allSpentToday, 408, 'المصروف ككل النهارده لسه فيه الـ٤٠٠');
  assert.equal(after.dailyAllowance, 2900 / 31, 'الحد اليومي ٩٤ بالتقريب');
  assert.equal(after.remainingToday, 2900 / 31 - 8);

  // مصروف الشهر ما اتغيّرش: ٨ + ٤٠٠ مرة واحدة.
  assert.equal(month(SNAPSHOT).expenses, 408);
  assert.equal(month(aligned.transactions).expenses, 408, 'مصروف الشهر زي ما هو، مش متعدّي مرتين');

  // وبان في السحوبات.
  const withdrawals = withdrawalSummary({ transactions: aligned.transactions, monthKey: MONTH, rates: RATES });
  assert.equal(withdrawals.monthTotal, 400);
  assert.equal(withdrawals.monthCount, 1);
});

test('المتوقع اليومي بيتقارن بالمصروف بس، فالسحب ما بيزودش الفعلي', () => {
  const aligned = reconcileRecurringPostings({ recurring: [GYM_TEMPLATE], transactions: SNAPSHOT, monthKey: MONTH });
  const summary = dailyExpectationSummary({ transactions: aligned.transactions, expectations: { [TODAY]: 80 }, today: TODAY, rates: RATES });
  assert.equal(summary.expected, 80);
  assert.equal(summary.spent, 8, 'الفعلي ٨ مش ٤٠٨');
  assert.equal(summary.remaining, 72);
});

test('القالب لو رجع مصروف، الحركة بترجع مصروف وعلامة «محسوب» بتتشال', () => {
  const asWithdrawal = { ...POSTED_GYM, type: 'withdrawal', countsAsExpense: true };
  const aligned = reconcileRecurringPostings({
    recurring: [{ ...GYM_TEMPLATE, type: 'expense' }],
    transactions: [ESSENTIAL_8, asWithdrawal],
    monthKey: MONTH,
  });
  assert.equal(aligned.changed, 1);
  const record = aligned.transactions.find(tx => tx.id === 'tx-gym');
  assert.equal(record.type, 'expense');
  assert.equal('countsAsExpense' in record, false, 'مفيش علامة سحب على مصروف');
  assert.equal(month(aligned.transactions).expenses, 408, 'ومصروف الشهر برضه مرة واحدة');
  assert.equal(day(aligned.transactions).allSpentToday, 408);
});

test('مفيش تغيير لما النوعين متطابقين، والحركة بتفضل هي هي', () => {
  const matching = { ...POSTED_GYM, type: 'withdrawal', countsAsExpense: true };
  const aligned = reconcileRecurringPostings({ recurring: [GYM_TEMPLATE], transactions: [ESSENTIAL_8, matching], monthKey: MONTH });
  assert.equal(aligned.changed, 0);
  assert.equal(aligned.transactions[1], matching, 'نفس العنصر من غير نسخة جديدة');
});

test('شهر فات وحركة مش من القالب ما بيتلمسوش', () => {
  const lastMonth = { ...POSTED_GYM, id: 'tx-gym-old', date: '2026-11-26', recurringMonth: '2026-11' };
  const manual = { ...POSTED_GYM, id: 'tx-manual', recurring: false };
  const aligned = reconcileRecurringPostings({ recurring: [GYM_TEMPLATE], transactions: [lastMonth, manual], monthKey: MONTH });
  assert.equal(aligned.changed, 0, 'تاريخ الشهور اللي فاتت ما بيتغيّرش');
  assert.equal(aligned.transactions[0], lastMonth);
  assert.equal(aligned.transactions[1], manual);
});

test('من غير قوالب أو بحركة قالبها مش موجود، مفيش أي تغيير', () => {
  assert.equal(reconcileRecurringPostings({ recurring: [], transactions: SNAPSHOT, monthKey: MONTH }).changed, 0);
  const orphan = reconcileRecurringPostings({ recurring: [{ ...GYM_TEMPLATE, id: 'rec-other' }], transactions: SNAPSHOT, monthKey: MONTH });
  assert.equal(orphan.changed, 0);
  assert.equal(orphan.transactions, SNAPSHOT, 'المصفوفة نفسها بترجع زي ما هي');
});

test('الظبط شغال في التطبيق: عند التحميل، مع الشيت، وعند تعديل القالب', () => {
  const app = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
  const extended = readFileSync(new URL('../src/extended.js', import.meta.url), 'utf8');
  assert.match(app, /reconcileRecurringPostings\(\{ recurring: next\.recurring, transactions: next\.transactions, monthKey: currentMonthKey\(\) \}\)/, 'بيتظبط مع بيانات الجهاز وبيانات الشيت');
  assert.match(app, /recurringAlignedOnLoad\) commitChanges/, 'وبيتحفظ ويتزامن بعد الفتح');
  assert.match(app, /\|\| recurringAlign\.changed\) queueSync\(\)/, 'والشيت بياخد التصحيح');
  assert.match(extended, /reconcileRecurringPostings\(\{ recurring: list\(state\(\)\.recurring\), transactions: list\(state\(\)\.transactions\), monthKey: currentMonthKey\(\) \}\)/, 'وتعديل القالب بيظبط الحركة المسجّلة على طول');
});
