import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  planRecurringAsks,
  planRecurringMissingDays,
  planRecurringReminders,
  pruneDayMoves,
  recurringDayResolution,
  recurringMonthState,
} from '../src/finance.js';
import { dayFieldLabel, dayGrid, dayInMonthLabel } from '../src/daypicker.js';

const CATEGORIES = [
  { key: 'جيم_1780299049271', name: 'جيم', essential: true },
  { key: 'رصيد_1780299100608', name: 'رصيد', essential: true },
];
const RATES = { USD: 49.15 };
const ids = list => list.map(item => item.id).sort();
const ITEM = { id: 'rec-late', desc: 'آخر الشهر', amount: 50, day: 30, catKey: 'جيم_1780299049271' };

test('يوم ٣٠ موجود في ديسمبر، ومش موجود في فبراير', () => {
  const december = recurringDayResolution(ITEM, '2026-12');
  assert.deepEqual([december.day, december.missing, december.moved], [30, false, false]);
  const february = recurringDayResolution(ITEM, '2027-02');
  assert.deepEqual([february.day, february.missing, february.lastDay], [null, true, 28]);
  assert.equal(february.requested, 30, 'السؤال بيقول اليوم المطلوب زي ما هو');
});

test('يوم ٣١ مش موجود في الشهور اللي ٣٠ يوم، وموجود في اللي ٣١', () => {
  const item = { ...ITEM, day: 31 };
  assert.equal(recurringDayResolution(item, '2027-04').missing, true, 'أبريل ٣٠ يوم');
  assert.equal(recurringDayResolution(item, '2027-04').lastDay, 30);
  assert.equal(recurringDayResolution(item, '2026-12').day, 31, 'ديسمبر ٣١ يوم');
});

test('فبراير في سنة كبيسة فيه ٢٩، فيوم ٢٩ بيتسجل وفبراير العادي بيسأل', () => {
  const item = { ...ITEM, day: 29 };
  assert.equal(recurringDayResolution(item, '2028-02').missing, false);
  assert.equal(recurringDayResolution(item, '2028-02').day, 29);
  assert.equal(recurringDayResolution(item, '2027-02').missing, true);
});

test('التحويل بيتطبق على الشهر اللي اتحوّل فيه بس، والقالب بيفضل على يومه', () => {
  const moved = { ...ITEM, dayMoves: { '2027-02': 26 } };
  const february = recurringDayResolution(moved, '2027-02');
  assert.deepEqual([february.day, february.moved, february.requested], [26, true, 30]);
  const march = recurringDayResolution(moved, '2027-03');
  assert.deepEqual([march.day, march.moved], [30, false], 'مارس ٣١ يوم فيرجع ليومه الأصلي');
  assert.equal(moved.day, 30, 'القالب نفسه ما اتغيّرش');
});

test('تحويل محفوظ بالغلط (يوم أكبر من الشهر) مابيتاخدش، بيسأل تاني', () => {
  const broken = { ...ITEM, dayMoves: { '2027-02': 30 } };
  assert.equal(recurringDayResolution(broken, '2027-02').missing, true);
});

test('planRecurringMissingDays بيطلع اللي محتاج قرار، ومعاه أرقام الشهر', () => {
  const waiting = planRecurringMissingDays({ recurring: [ITEM], transactions: [], monthKey: '2027-02', today: '2027-02-01', rates: RATES });
  assert.equal(waiting.length, 1);
  assert.deepEqual([waiting[0].id, waiting[0].requestedDay, waiting[0].lastDay], ['rec-late', 30, 28]);
});

test('مفيش سؤال لشهر مش الشهر الحالي، ولا لقالب متسجل، ولا لقالب من غير مبلغ', () => {
  const otherMonth = planRecurringMissingDays({ recurring: [ITEM], transactions: [], monthKey: '2027-02', today: '2027-03-01', rates: RATES });
  assert.deepEqual(otherMonth, [], 'الشهر اللي فات مش بنسأل عنه');
  const posted = planRecurringMissingDays({
    recurring: [ITEM],
    transactions: [{ id: 't1', type: 'expense', date: '2027-02-26', amount: 50, catKey: 'جيم_1780299049271', recurringId: 'rec-late', recurringMonth: '2027-02' }],
    monthKey: '2027-02', today: '2027-02-27', rates: RATES,
  });
  assert.deepEqual(posted, [], 'اتسجل خلاص، مفيش حاجة تتسأل');
  const zero = planRecurringMissingDays({ recurring: [{ ...ITEM, amount: 0 }], transactions: [], monthKey: '2027-02', today: '2027-02-01', rates: RATES });
  assert.deepEqual(zero, []);
});

test('فبراير ٢٠٢٧: مفيش سؤال دفع ولا تسجيل قبل ما يحدد اليوم', () => {
  for (const day of ['2027-02-01', '2027-02-26', '2027-02-27', '2027-02-28']) {
    const asks = planRecurringAsks({ recurring: [ITEM], transactions: [], monthKey: '2027-02', today: day, categories: CATEGORIES, rates: RATES });
    assert.deepEqual(asks, [], `${day}: سؤال اليوم هو الأول، مش سؤال الدفع`);
    const entry = recurringMonthState({ item: ITEM, transactions: [], monthKey: '2027-02', today: day, categories: CATEGORIES, rates: RATES });
    assert.equal(entry.state, 'waiting-day');
  }
});

test('بعد ما قال «حوّله ليوم ٢٦»: بيسأله يوم ٢٦، ومفيش تكرار', () => {
  const moved = { ...ITEM, dayMoves: { '2027-02': 26 } };
  const early = planRecurringAsks({ recurring: [moved], transactions: [], monthKey: '2027-02', today: '2027-02-25', categories: CATEGORIES, rates: RATES });
  assert.deepEqual(early, [], 'لسه يوم ٢٦ مجاش');
  const onDay = planRecurringAsks({ recurring: [moved], transactions: [], monthKey: '2027-02', today: '2027-02-26', categories: CATEGORIES, rates: RATES });
  assert.deepEqual(ids(onDay), ['rec-late']);
  const after = planRecurringAsks({
    recurring: [moved],
    transactions: [{ id: 't1', type: 'expense', date: '2027-02-26', amount: 50, catKey: 'جيم_1780299049271', recurringId: 'rec-late', recurringMonth: '2027-02' }],
    monthKey: '2027-02', today: '2027-02-27', categories: CATEGORIES, rates: RATES,
  });
  assert.deepEqual(after, [], 'مرة واحدة بس في الشهر');
  const march = planRecurringAsks({ recurring: [moved], transactions: [], monthKey: '2027-03', today: '2027-03-30', categories: CATEGORIES, rates: RATES });
  assert.deepEqual(ids(march), ['rec-late'], 'مارس بيرجع ليوم ٣٠ الأصلي');
  const reminder = planRecurringReminders({ recurring: [moved], transactions: [], monthKey: '2027-02', today: '2027-02-24', categories: CATEGORIES, rates: RATES });
  assert.equal(reminder[0].dueDate, '2027-02-26', 'والتنبيه بيوم ٢٦ كمان');
});

test('يوم ٣١ في شهر ٣٠ يوم بيتسأل عليه في اليوم اللي اختاره', () => {
  const item = { ...ITEM, day: 31, dayMoves: { '2027-04': 30 } };
  const asks = planRecurringAsks({ recurring: [item], transactions: [], monthKey: '2027-04', today: '2027-04-30', categories: CATEGORIES, rates: RATES });
  assert.deepEqual(ids(asks), ['rec-late']);
  assert.equal(recurringDayResolution(item, '2027-04').day, 30);
});

test('pruneDayMoves بيمسح التحويلات القديمة ويسيب الشهر الحالي', () => {
  const kept = pruneDayMoves({ '2025-01': 28, '2026-12': 26, '2027-02': 27 }, '2027-02');
  assert.deepEqual(Object.keys(kept).sort(), ['2026-12', '2027-02']);
  assert.deepEqual(pruneDayMoves(null, '2027-02'), {});
});

test('شبكة الأيام: من ١ لآخر يوم في الشهر، وبحد أقصى ٣١', () => {
  assert.equal(dayGrid(28).length, 28);
  assert.equal(dayGrid(28).at(-1), 28);
  assert.equal(dayGrid(31).length, 31);
  assert.equal(dayGrid(99).length, 31);
  assert.equal(dayGrid(0).length, 31);
  assert.equal(dayFieldLabel(5), 'يوم 5');
  assert.equal(dayFieldLabel(''), 'اختار اليوم');
  assert.match(dayInMonthLabel('2027-02', 26), /٢٦/, 'التاريخ بيتكتب بالعربي');
});

test('فورم المصروف المتكرر بيفتح منتقي أرقام بدل خانة كتابة', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const app = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
  const picker = readFileSync(new URL('../src/daypicker.js', import.meta.url), 'utf8');
  const form = html.slice(html.indexOf('id="recurringDialog"'), html.indexOf('</dialog>', html.indexOf('id="recurringDialog"')));
  assert.equal(form.includes('id="recurringDay" type="number"'), false, 'مفيش خانة رقم مكتوبة بالإيد');
  assert.match(form, /data-day-picker data-day-input="recurringDay"/, 'يوم الشهر بقى زر بيفتح الشبكة');
  assert.match(picker, /querySelectorAll\('\[data-day-picker\]'\)/, 'المنتقي بيربط كل زر عليه data-day-picker');
  assert.match(picker, /data-day-day/, 'كل رقم في الشبكة زر بيتاخد منه اليوم');
  assert.match(app, /mountDayPicker\(\);/, 'التطبيق بيركّب المنتقي مع بداية التشغيل');
});

test('سؤال الشهر الناقص موجود في الصفحة وبيظهر أول ما يفتح التطبيق', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const extended = readFileSync(new URL('../src/extended.js', import.meta.url), 'utf8');
  assert.equal(html.includes('id="recurringMoveDialog"'), true, 'سؤال اليوم الناقص بيجي مع الصفحة');
  assert.equal(html.includes('id="recurringMoveGrid"'), true, 'وفيه شبكة الأيام اللي بيختار منها');
  assert.match(extended, /runRecurringQuestions\(/, 'بيسأل أول ما يفتح التطبيق، سؤال واحد في المرة');
  assert.match(extended, /planRecurringMissingDays\(\{/, 'السؤال مبني على نفس قاعدة اليوم الناقص');
  assert.match(extended, /recurringMovedFrom/, 'الحركة بتوري إنها متحوّلة من يوم كام');
  assert.match(extended, /pruneDayMoves\(/, 'التحويلات القديمة بتتشال');
  assert.equal(html.includes('يوم ٣٠ في فبراير'), true, 'الصفحة بتشرح اللي بيحصل');
});
