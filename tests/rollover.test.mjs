import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateDailyRollover,
  calculateWeeklyRollover,
  getBudgetCategories,
  getCoreBudgetMap,
  getEssentialCategories,
} from '../src/finance.js';

// فئات من عند صاحب الحساب، زي اللي في الشيت بالظبط: خمسة أساسية وباقي الفئات مش أساسية،
// والخمس فئات القديمة بقت شواهد محذوفة (hidden) عشان كده مش بتظهر في أي مكان.
const CATEGORIES = [
  { key: 'transport', name: 'المواصلات', hidden: true, essential: true },
  { key: 'gym', name: 'الجيم', hidden: true, essential: true },
  { key: 'barber', name: 'الحلاق', hidden: true, essential: true },
  { key: 'medicine', name: 'الأدوية', hidden: true, essential: true },
  { key: 'credit', name: 'رصيد الهاتف', hidden: true, essential: true },
  { key: 'مواصلات_1', name: 'مواصلات', essential: true, icon: '🚗' },
  { key: 'مشتريات_2', name: 'مشتريات', essential: false, icon: '🛍️' },
  { key: 'جيم_3', name: 'جيم', essential: true, icon: '🏋️' },
  { key: 'خروج_4', name: 'خروج', icon: '🎉' },
];

const expense = (date, catKey, amount) => ({ type: 'expense', date, catKey, amount, currency: 'EGP' });

test('the budget page lists his own essential categories, not the five built-ins', () => {
  const budget = { coreBudget: { مواصلات_1: 1400, مشتريات_2: 1200, جيم_3: 400, خروج_4: 950 }, categories: CATEGORIES };
  const map = getCoreBudgetMap(budget);
  const listed = getBudgetCategories(CATEGORIES, map).map(category => category.name);
  assert.deepEqual(listed, ['مواصلات', 'مشتريات', 'جيم', 'خروج']);
  assert.deepEqual(getEssentialCategories(CATEGORIES).map(category => category.name), ['مواصلات', 'جيم']);
});

test('a category with an allocation but not marked essential is listed and kept out of the daily allowance', () => {
  const budget = { coreBudget: { مواصلات_1: 310, مشتريات_2: 500 }, categories: CATEGORIES };
  const rollover = calculateDailyRollover({ monthKey: '2026-12', today: '2026-12-01', categories: CATEGORIES, ...budget });
  assert.equal(rollover.monthlyTotal, 310, 'only the essential allocation builds the daily allowance');
  assert.equal(rollover.dailyAllowance, 10);
  const listed = getBudgetCategories(CATEGORIES, getCoreBudgetMap(budget)).map(category => category.name);
  assert.deepEqual(listed, ['مواصلات', 'مشتريات', 'جيم'], 'both essentials are listed even with a zero allocation, and so is the category with money set aside');
});

test('an unspent day carries into the next day', () => {
  const rollover = calculateDailyRollover({
    monthKey: '2026-12', today: '2026-12-03', categories: CATEGORIES,
    coreBudget: { مواصلات_1: 3100 }, // 100 في اليوم
    transactions: [expense('2026-12-01', 'مواصلات_1', 40), expense('2026-12-02', 'مواصلات_1', 0)],
  });
  assert.equal(rollover.dailyAllowance, 100);
  assert.equal(rollover.carry, 60 + 100, 'day one left 60, day two left the whole 100');
  assert.equal(rollover.availableToday, 260);
  assert.equal(rollover.remainingToday, 260);
});

test('today\'s essential spending comes off the available amount, and everything today is counted separately', () => {
  const rollover = calculateDailyRollover({
    monthKey: '2026-12', today: '2026-12-02', categories: CATEGORIES,
    coreBudget: { مواصلات_1: 3100 },
    transactions: [
      expense('2026-12-01', 'مواصلات_1', 100),
      expense('2026-12-02', 'مواصلات_1', 30),
      expense('2026-12-02', 'خروج_4', 250),
    ],
  });
  assert.equal(rollover.availableToday, 100, 'day one spent its whole allowance, so nothing carried');
  assert.equal(rollover.essentialSpentToday, 30);
  assert.equal(rollover.remainingToday, 70);
  assert.equal(rollover.allSpentToday, 280, 'كل الفئات');
});

test('overspending a day takes the difference off the next day instead of vanishing', () => {
  const rollover = calculateDailyRollover({
    monthKey: '2026-12', today: '2026-12-02', categories: CATEGORIES,
    coreBudget: { مواصلات_1: 3100 },
    transactions: [expense('2026-12-01', 'مواصلات_1', 150)],
  });
  assert.equal(rollover.carry, -50);
  assert.equal(rollover.availableToday, 50);
  assert.equal(rollover.remainingToday, 50);
});

test('non-essential spending never touches the carry', () => {
  const rollover = calculateDailyRollover({
    monthKey: '2026-12', today: '2026-12-02', categories: CATEGORIES,
    coreBudget: { مواصلات_1: 3100 },
    transactions: [expense('2026-12-01', 'خروج_4', 900), expense('2026-12-01', 'مشتريات_2', 400)],
  });
  assert.equal(rollover.carry, 100);
  assert.equal(rollover.availableToday, 200);
  assert.equal(rollover.allSpentToday, 0);
});

test('a new month starts from zero: nothing carries across the month line', () => {
  const rollover = calculateDailyRollover({
    monthKey: '2027-01', today: '2027-01-02', categories: CATEGORIES,
    coreBudget: { مواصلات_1: 3100 },
    transactions: [expense('2026-12-30', 'مواصلات_1', 500), expense('2026-12-31', 'مواصلات_1', 500), expense('2027-01-01', 'مواصلات_1', 0)],
  });
  assert.equal(rollover.carry, 100, 'only January 1 counts, December days never carry across');
  assert.equal(rollover.availableToday, 200);
  assert.equal(rollover.monthDays, 31);
  const firstDay = calculateDailyRollover({
    monthKey: '2027-01', today: '2027-01-01', categories: CATEGORIES,
    coreBudget: { مواصلات_1: 3100 },
    transactions: [expense('2026-12-31', 'مواصلات_1', 500)],
  });
  assert.equal(firstDay.carry, 0);
});

test('the carry starts from the first day he recorded something in the month, not from the 1st', () => {
  const rollover = calculateDailyRollover({
    monthKey: '2026-12', today: '2026-12-24', categories: CATEGORIES,
    coreBudget: { مواصلات_1: 2600 }, // 2600 على 31 يوم = 83.87 في اليوم
    transactions: [expense('2026-12-14', 'مواصلات_1', 7), expense('2026-12-24', 'مواصلات_1', 57)],
  });
  assert.equal(rollover.carryStartDay, 14, '14 ديسمبر أول يوم فيه حركة، فمنه بدأ الترحيل');
  assert.equal(rollover.carryStartDate, '2026-12-14');
  const allowance = 2600 / 31;
  assert.ok(Math.abs(rollover.carry - (10 * allowance - 7)) < 1e-6, 'عشرة أيام من 14 لـ 23، ناقص اللي صرفه');
  assert.ok(Math.abs(rollover.availableToday - (11 * allowance - 7)) < 1e-6);
  assert.ok(Math.abs(rollover.remainingToday - (11 * allowance - 7 - 57)) < 1e-6);
});

test('a month with no records yet has nothing to carry over', () => {
  const rollover = calculateDailyRollover({
    monthKey: '2026-12', today: '2026-12-05', categories: CATEGORIES, coreBudget: { مواصلات_1: 3100 },
  });
  assert.equal(rollover.carryStartDay, 5, 'لسه مفيش حركة، فمفيش أيام تتحسب');
  assert.equal(rollover.carry, 0);
  assert.equal(rollover.availableToday, rollover.dailyAllowance);
});

test('the budget rows sent to the sheet keep every allocation when they come back', () => {
  const coreBudget = { مواصلات_1: 1400, مشتريات_2: 1200, جيم_3: 400, خروج_4: 950 };
  const values = getCoreBudgetMap({ coreBudget, categories: CATEGORIES });
  const rows = getBudgetCategories(CATEGORIES, values)
    .map(category => ({ catKey: category.key, cat: category.name, limit: values[category.key], total: values[category.key] }));
  assert.deepEqual(rows.map(row => [row.cat, row.limit]), [['مواصلات', 1400], ['مشتريات', 1200], ['جيم', 400], ['خروج', 950]]);
  assert.deepEqual(getCoreBudgetMap({ coreBudget, budget: rows, categories: CATEGORIES }), values, 'الرجوع من الشيت مبيغيّرش أي مخصص');
});

test('the first day of the month has no carry at all', () => {
  const rollover = calculateDailyRollover({
    monthKey: '2026-12', today: '2026-12-01', categories: CATEGORIES, coreBudget: { مواصلات_1: 3100 },
  });
  assert.equal(rollover.carry, 0);
  assert.equal(rollover.availableToday, 100);
});

test('an unspent week raises the next week\'s cap, and its daily share follows the days left', () => {
  const { weeks, current } = calculateWeeklyRollover({
    monthKey: '2026-12', today: '2026-12-24',
    weeklyBudgets: [{ start: '2026-12-22', end: '2026-12-28', limit: 600 }],
    transactions: [expense('2026-12-22', 'خروج_4', 300), expense('2026-12-24', 'خروج_4', 100)],
  });
  const week = weeks.find(item => item.start === '2026-12-22');
  assert.equal(week.cap, 600);
  assert.equal(week.remaining, 200);
  assert.equal(week.isCurrent, true);
  assert.equal(week.daysLeft, 5, '24 to 28 December inclusive');
  assert.equal(week.dailyShare, 40);
  assert.equal(current.start, '2026-12-22');
});

test('a week with no cap passes the carry through untouched', () => {
  const { weeks } = calculateWeeklyRollover({
    monthKey: '2026-12', today: '2026-12-20',
    weeklyBudgets: [
      { start: '2026-12-15', end: '2026-12-21', limit: 700 },
      { start: '2026-12-22', end: '2026-12-28', limit: 600 },
    ],
    transactions: [expense('2026-12-15', 'خروج_4', 200)],
  });
  const second = weeks.find(item => item.start === '2026-12-22');
  assert.equal(second.carriedIn, 500);
  assert.equal(second.cap, 1100);
  assert.equal(second.remaining, 1100);
});

test('overspending a week reduces the next week instead of resetting it', () => {
  const { weeks } = calculateWeeklyRollover({
    monthKey: '2026-12', today: '2026-12-24',
    weeklyBudgets: [
      { start: '2026-12-15', end: '2026-12-21', limit: 700 },
      { start: '2026-12-22', end: '2026-12-28', limit: 600 },
    ],
    transactions: [expense('2026-12-16', 'خروج_4', 900)],
  });
  const second = weeks.find(item => item.start === '2026-12-22');
  assert.equal(second.carriedIn, -200);
  assert.equal(second.cap, 400);
  assert.equal(second.remaining, 400);
});

test('the month total of allowances still equals the essential allocations', () => {
  const coreBudget = { مواصلات_1: 1400, جيم_3: 400 };
  const rollover = calculateDailyRollover({
    monthKey: '2026-12', today: '2026-12-31', categories: CATEGORIES, coreBudget,
    transactions: [expense('2026-12-10', 'مواصلات_1', 200)],
  });
  assert.ok(Math.abs(rollover.dailyAllowance * rollover.monthDays - 1800) < 1e-6);
  const allowance = 1800 / 31;
  // الترحيل بيبدأ من 10 ديسمبر (أول حركة)، فبيحسب 10 → 30 ناقص اللي صرفه، زايد allowance النهارده.
  assert.ok(Math.abs(rollover.availableToday - (22 * allowance - 200)) < 1e-6, 'allowance from his first day minus what was spent');
});
