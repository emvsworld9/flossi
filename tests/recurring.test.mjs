import test from 'node:test';
import assert from 'node:assert/strict';
import { planRecurringDue } from '../src/finance.js';

// قوالبه الحقيقية: الرصيد والجيم والدوا والحلاق.
const ITEMS = [
  { id: 'rec-credit', desc: 'رصيد الموبايل', amount: 100, day: 5, catKey: 'رصيد_1780299100608' },
  { id: 'rec-gym', desc: 'الجيم', amount: 400, day: 1, catKey: 'جيم_1780299049271' },
  { id: 'rec-medicine', desc: 'الدواء', amount: 300, day: 12, catKey: 'دواء_1780299059080' },
];
const CATEGORIES = [
  { key: 'رصيد_1780299100608', name: 'رصيد', essential: true },
  { key: 'جيم_1780299049271', name: 'جيم', essential: true },
  { key: 'دواء_1780299059080', name: 'دواء', essential: true },
];
const RATES = { USD: 49.15 };
const ids = list => list.map(item => item.id).sort();

test('an item posts on its day, and a day that has not come yet waits', () => {
  const onDay = planRecurringDue({ recurring: ITEMS, transactions: [], monthKey: '2026-12', today: '2026-12-12', categories: CATEGORIES, rates: RATES });
  assert.deepEqual(ids(onDay), ['rec-credit', 'rec-gym', 'rec-medicine']);
  const early = planRecurringDue({ recurring: ITEMS, transactions: [], monthKey: '2026-12', today: '2026-12-11', categories: CATEGORIES, rates: RATES });
  assert.deepEqual(ids(early), ['rec-credit', 'rec-gym'], 'الدواء يومه ١٢ لسه مجاش');
});

test('a day that passed this month still posts, but a month that passed never does', () => {
  const late = planRecurringDue({ recurring: ITEMS, transactions: [], monthKey: '2026-12', today: '2026-12-24', categories: CATEGORIES, rates: RATES });
  assert.equal(late.length, 3, 'كل اللي يومه عدّى في الشهر ده بيتسجل بتاريخه');
  const pastMonth = planRecurringDue({ recurring: ITEMS, transactions: [], monthKey: '2026-11', today: '2026-12-24', categories: CATEGORIES, rates: RATES });
  assert.deepEqual(pastMonth, [], 'مفيش تسجيل لشهر عدّى');
});

test('nothing posts twice in the same month', () => {
  const transactions = [{ id: 't1', type: 'expense', date: '2026-12-05', amount: 100, catKey: 'رصيد_1780299100608', recurringId: 'rec-credit', recurringMonth: '2026-12', auto: true }];
  const due = planRecurringDue({ recurring: ITEMS, transactions, monthKey: '2026-12', today: '2026-12-24', categories: CATEGORIES, rates: RATES });
  assert.deepEqual(ids(due), ['rec-gym', 'rec-medicine']);
  const again = planRecurringDue({
    recurring: ITEMS,
    transactions: [...transactions, { id: 't2', type: 'expense', date: '2026-12-01', amount: 400, catKey: 'جيم_1780299049271', recurringId: 'rec-gym' }],
    monthKey: '2026-12', today: '2026-12-24', categories: CATEGORIES, rates: RATES,
  });
  assert.deepEqual(ids(again), ['rec-medicine']);
});

test('last month’s record does not block this month', () => {
  const transactions = [{ id: 't1', type: 'expense', date: '2026-11-05', amount: 100, catKey: 'رصيد_1780299100608', recurringId: 'rec-credit', recurringMonth: '2026-11' }];
  const due = planRecurringDue({ recurring: [ITEMS[0]], transactions, monthKey: '2026-12', today: '2026-12-24', categories: CATEGORIES, rates: RATES });
  assert.deepEqual(ids(due), ['rec-credit']);
});

test('a matching expense he recorded by hand stops the automatic one', () => {
  const byHand = [{ id: 'h1', type: 'expense', date: '2026-12-03', amount: 100, catKey: 'رصيد_1780299100608' }];
  const due = planRecurringDue({ recurring: [ITEMS[0]], transactions: byHand, monthKey: '2026-12', today: '2026-12-24', categories: CATEGORIES, rates: RATES });
  assert.deepEqual(due, [], 'سجله بإيده، فمفيش تسجيل تاني');
  const otherAmount = [{ id: 'h2', type: 'expense', date: '2026-12-03', amount: 40, catKey: 'رصيد_1780299100608' }];
  const stillDue = planRecurringDue({ recurring: [ITEMS[0]], transactions: otherAmount, monthKey: '2026-12', today: '2026-12-24', categories: CATEGORIES, rates: RATES });
  assert.deepEqual(ids(stillDue), ['rec-credit'], 'مصروف تاني بنفس الفئة بمبلغ مختلف مش بديل للقالب');
});

test('a template with no usable amount or no id never posts', () => {
  const due = planRecurringDue({
    recurring: [{ id: 'rec-zero', desc: 'صفر', amount: 0, day: 1, catKey: 'جيم_1780299049271' }, { desc: 'قديم من غير معرف', amount: 50, day: 1, catKey: 'جيم_1780299049271' }],
    transactions: [], monthKey: '2026-12', today: '2026-12-24', categories: CATEGORIES, rates: RATES,
  });
  assert.deepEqual(due, []);
});

test('day 31 in a 30-day month is never clamped behind his back', () => {
  const item = { id: 'rec-late', desc: 'آخر الشهر', amount: 50, day: 31, catKey: 'جيم_1780299049271' };
  // نوفمبر ٣٠ يوم: مفيش ٣١، فمش بيتسجل لوحده ولا بيتحوّل لآخر يوم من غير سؤاله.
  const inThirty = planRecurringDue({ recurring: [item], transactions: [], monthKey: '2026-11', today: '2026-11-30', categories: CATEGORIES, rates: RATES });
  assert.deepEqual(inThirty, [], 'مفيش تسجيل في يوم مش موجود');
  // ديسمبر ٣١ يوم: بيتسجل في يومه عادي.
  const inThirtyOne = planRecurringDue({ recurring: [item], transactions: [], monthKey: '2026-12', today: '2026-12-31', categories: CATEGORIES, rates: RATES });
  assert.deepEqual(ids(inThirtyOne), ['rec-late']);
  const before = planRecurringDue({ recurring: [item], transactions: [], monthKey: '2026-12', today: '2026-12-30', categories: CATEGORIES, rates: RATES });
  assert.deepEqual(before, []);
});

test('the app posts on open, tags the record, and offers an undo', async () => {
  const { readFileSync } = await import('node:fs');
  const app = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
  const extended = readFileSync(new URL('../src/extended.js', import.meta.url), 'utf8');
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(app, /extended\?\.postDueRecurring\(\)/, 'the app posts due items when it opens and after a sheet load');
  assert.match(extended, /auto: true/, 'the record says it was automatic');
  assert.match(extended, /undo-recurring-auto/, 'the recurring page can undo it');
  assert.match(html, /بيتسجل لوحده في يومه/, 'the page says it records itself');
});
