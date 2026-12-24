import test from 'node:test';
import assert from 'node:assert/strict';
import { monthGrid, monthLabel, shiftMonth } from '../src/datepicker.js';

const days = grid => grid.flat().filter(day => day !== null);

test('the calendar shows a full month, week starting Saturday', () => {
  const grid = monthGrid('2026-12');
  assert.equal(grid.length, 5, 'ديسمبر ٢٠٢٦ خمس أسابيع');
  for (const week of grid) assert.equal(week.length, 7, 'كل أسبوع ٧ خانات');
  assert.deepEqual(grid[0], [null, null, null, 1, 2, 3, 4], '١ ديسمبر ٢٠٢٦ التلاتا، فقبله تلات خانات فاضية');
  assert.equal(days(grid).length, 31, 'الشهر ٣١ يوم');
  assert.deepEqual(days(grid), Array.from({ length: 31 }, (unused, index) => index + 1));
});

test('February keeps its real length, leap year included', () => {
  assert.equal(days(monthGrid('2026-02')).length, 28);
  assert.equal(days(monthGrid('2028-02')).length, 29);
});

test('the last row is padded so the grid stays square', () => {
  const grid = monthGrid('2026-12');
  assert.deepEqual(grid.at(-1), [26, 27, 28, 29, 30, 31, null]);
});

test('moving a month lands on the right month across the year line', () => {
  assert.equal(shiftMonth('2026-12', 1), '2027-01');
  assert.equal(shiftMonth('2026-01', -1), '2025-12');
  assert.equal(shiftMonth('2026-12', -11), '2026-01');
  assert.equal(shiftMonth('2026-07', 0), '2026-07');
});

test('the month title is Arabic and names the right month', () => {
  assert.equal(monthLabel('2026-12'), 'ديسمبر ٢٠٢٦');
  assert.equal(monthLabel('nonsense'), '');
  assert.deepEqual(monthGrid('nonsense'), []);
});
