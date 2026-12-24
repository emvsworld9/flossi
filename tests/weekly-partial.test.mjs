import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateWeeklyRollover, getMonthWeekSlots } from '../src/finance.js';

const expense = (date, amount) => ({ type: 'expense', amount, date });

test('the last slot of the month knows how many days it really has', () => {
  const slots = getMonthWeekSlots('2026-12');
  assert.deepEqual(slots.map(slot => slot.days), [7, 7, 7, 7, 3], 'ديسمبر ٣١ يوم: ٧+٧+٧+٧+٣');
  assert.equal(slots[4].start, '2026-12-29');
  assert.equal(slots[4].end, '2026-12-31');
  assert.deepEqual(getMonthWeekSlots('2026-02').map(slot => slot.days), [7, 7, 7, 7], 'فبراير ٢٨ يوم = أربع فترات كاملة');
});

test('a three-day slot no longer inherits a whole week’s cap', () => {
  const { weeks } = calculateWeeklyRollover({
    monthKey: '2026-12', today: '2026-12-29', rates: {},
    weeklyBudgets: [{ start: '2026-12-29', end: '2026-12-31', limit: 903 }],
    transactions: [],
  });
  const last = weeks.find(week => week.start === '2026-12-29');
  assert.equal(last.limit, 903, 'الرقم اللي كتبه لسه محفوظ زي ما هو');
  assert.equal(last.partial, true);
  assert.equal(last.effectiveLimit, 387, '903 × 3/7');
  assert.equal(last.dailyShare, 129, '٣٨٧ على ٣ أيام بدل ٣٠١ في اليوم');
});

test('full weeks keep their cap untouched', () => {
  const { weeks } = calculateWeeklyRollover({
    monthKey: '2026-12', today: '2026-12-24', rates: {},
    weeklyBudgets: [{ start: '2026-12-22', end: '2026-12-28', limit: 600 }],
    transactions: [expense('2026-12-24', 100)],
  });
  const week = weeks.find(item => item.start === '2026-12-22');
  assert.equal(week.partial, false);
  assert.equal(week.effectiveLimit, 600);
  assert.equal(week.cap, 600);
  assert.equal(week.dailyShare, 100, 'باقي ٥٠٠ على ٥ أيام');
});

test('the carry still lands on the shorter slot, on top of its prorated cap', () => {
  const { weeks } = calculateWeeklyRollover({
    monthKey: '2026-12', today: '2026-12-30', rates: {},
    weeklyBudgets: [
      { start: '2026-12-22', end: '2026-12-28', limit: 700 },
      { start: '2026-12-29', end: '2026-12-31', limit: 903 },
    ],
    transactions: [expense('2026-12-23', 200)],
  });
  const last = weeks.find(week => week.start === '2026-12-29');
  assert.equal(last.carriedIn, 500, 'فضل ٥٠٠ من الأسبوع اللي فات');
  assert.equal(last.cap, 887, '٣٨٧ سقف الفترة + ٥٠٠ مرحّل');
  assert.equal(last.remaining, 887);
});

test('clearing a week cap keeps the row with zero, so a merge cannot resurrect it', async () => {
  const { readFileSync } = await import('node:fs');
  const extended = readFileSync(new URL('../src/extended.js', import.meta.url), 'utf8');
  assert.match(extended, /if \(slot\) next\.push\(\{ start: slot\.start, end: slot\.end, limit \}\)/, 'الصف بيتحفظ بقيمة صفر بدل ما يختفي');
});
