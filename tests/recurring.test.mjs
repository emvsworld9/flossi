import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  planRecurringAsks,
  planRecurringMonth,
  planRecurringReminders,
  recurringMonthState,
  recurringSnoozedUntil,
  pruneRecurringMarks,
  daysBetween,
  nextMonthKey,
} from '../src/finance.js';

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
const ids = list => list.map(entry => entry.id).sort();
const stateOf = (item, day, extra = {}) => recurringMonthState({
  item, transactions: extra.transactions || [], monthKey: '2026-12', today: day,
  categories: CATEGORIES, rates: RATES,
});
const asks = (day, extra = {}) => planRecurringAsks({
  recurring: extra.recurring || ITEMS, transactions: extra.transactions || [],
  monthKey: '2026-12', today: day, categories: CATEGORIES, rates: RATES, now: extra.now ?? Date.parse('2026-12-20T10:00:00Z'),
});

test('مفيش تسجيل لوحده: يومه جه ولسه مستني ردّه، والشهر بيتحسب «مستني» مش مدفوع', () => {
  const before = stateOf(ITEMS[0], '2026-12-04');
  assert.equal(before.state, 'upcoming', 'قبل يومه لسه مجاش');
  const onDay = stateOf(ITEMS[0], '2026-12-05');
  assert.equal(onDay.state, 'due', 'يومه جه ومحتاج سؤال');
  assert.equal(onDay.postedTx, null, 'مفيش حركة اتسجلت من وراه');
  const late = stateOf(ITEMS[0], '2026-12-24');
  assert.equal(late.state, 'due', 'ولو عدّى يومه لسه بيسأله، مش بيتسجل بداله');
});

test('السؤال بيطلع في يوم الاستحقاق بس، ومرتب بالأقدم', () => {
  assert.deepEqual(ids(asks('2026-12-04', { recurring: [ITEMS[0]] })), [], 'مفيش سؤال قبل يوم الاستحقاق');
  assert.deepEqual(ids(asks('2026-12-01')), ['rec-gym'], 'الجيم يوم ١');
  assert.deepEqual(ids(asks('2026-12-12')), ['rec-credit', 'rec-gym', 'rec-medicine']);
});

test('«دفعته» بيسجل حركة واحدة للشهر، وبعدها مفيش سؤال تاني', () => {
  const transactions = [{ id: 't1', type: 'expense', date: '2026-12-05', amount: 100, catKey: 'رصيد_1780299100608', recurringId: 'rec-credit', recurringMonth: '2026-12', recurringConfirmed: true }];
  assert.equal(stateOf(ITEMS[0], '2026-12-24', { transactions }).state, 'paid');
  assert.deepEqual(ids(asks('2026-12-24', { transactions })), ['rec-gym', 'rec-medicine'], 'مفيش سؤال مكرر عن اللي اتسجل');
  const lastMonth = [{ id: 't0', type: 'expense', date: '2026-11-05', amount: 100, catKey: 'رصيد_1780299100608', recurringId: 'rec-credit', recurringMonth: '2026-11' }];
  assert.equal(stateOf(ITEMS[0], '2026-12-24', { transactions: lastMonth }).state, 'due', 'تسجيل الشهر اللي فات مابيمنعش سؤال الشهر ده');
});

test('لو سجله بإيده بنفس الفئة والمبلغ، مابنسألوش تاني', () => {
  const byHand = [{ id: 'h1', type: 'expense', date: '2026-12-03', amount: 100, catKey: 'رصيد_1780299100608' }];
  const entry = stateOf(ITEMS[0], '2026-12-24', { transactions: byHand });
  assert.equal(entry.state, 'paid');
  assert.equal(entry.byHand?.id, 'h1');
  assert.deepEqual(ids(asks('2026-12-24', { transactions: byHand, recurring: [ITEMS[0]] })), [], 'مسجّل بإيده خلاص');
  const otherAmount = [{ id: 'h2', type: 'expense', date: '2026-12-03', amount: 40, catKey: 'رصيد_1780299100608' }];
  assert.equal(stateOf(ITEMS[0], '2026-12-24', { transactions: otherAmount }).state, 'due', 'مصروف تاني بنفس الفئة بمبلغ مختلف مش بديل للقالب');
});

test('«مش هدفعه الشهر ده» بيتحسب متخطّى، ويفضل باين، ويرجع بالتراجع', () => {
  const skipped = { ...ITEMS[0], skips: { '2026-12': { at: '2026-12-05T09:00:00.000Z', dueDate: '2026-12-05' } } };
  const entry = stateOf(skipped, '2026-12-24');
  assert.equal(entry.state, 'skipped');
  assert.equal(entry.skip.dueDate, '2026-12-05');
  assert.deepEqual(ids(asks('2026-12-24', { recurring: [skipped] })), [], 'مفيش سؤال على اللي اتخطّى');
  const back = { ...ITEMS[0], skips: {} };
  assert.deepEqual(ids(asks('2026-12-24', { recurring: [back] })), ['rec-credit'], 'لما يترجع يرجع السؤال');
  const nextMonth = recurringMonthState({ item: skipped, transactions: [], monthKey: '2027-01', today: '2027-01-05', categories: CATEGORIES, rates: RATES });
  assert.equal(nextMonth.state, 'due', 'التخطّي للشهر اللي اتخطّى بس');
});

test('«بعدين» بيأجّل السؤال ويرجّعه بعد ما التأجيل يخلص', () => {
  const now = Date.parse('2026-12-05T09:00:00Z');
  const snoozed = { ...ITEMS[0], snoozes: { '2026-12': '2026-12-05T13:00:00.000Z' } };
  assert.equal(recurringSnoozedUntil(snoozed, '2026-12'), Date.parse('2026-12-05T13:00:00.000Z'));
  assert.deepEqual(ids(asks('2026-12-05', { recurring: [snoozed], now })), [], 'لسه في وقت التأجيل');
  const later = Date.parse('2026-12-05T14:00:00Z');
  assert.deepEqual(ids(asks('2026-12-05', { recurring: [snoozed], now: later })), ['rec-credit'], 'بعد التأجيل السؤال بيرجع');
  assert.deepEqual(ids(asks('2026-12-06', { recurring: [snoozed], now: Date.parse('2026-12-06T09:00:00Z') })), ['rec-credit'], 'وأول فتحة بعد كده');
});

test('شهر عدّى ما بيسألش عنه، وقوالب من غير مبلغ ما بتتسألش', () => {
  const pastMonth = planRecurringAsks({ recurring: ITEMS, transactions: [], monthKey: '2026-11', today: '2026-12-24', categories: CATEGORIES, rates: RATES });
  assert.deepEqual(pastMonth, [], 'مفيش سؤال عن شهر عدّى');
  assert.deepEqual(ids(asks('2026-12-24', { recurring: [{ ...ITEMS[0], amount: 0 }] })), []);
});

test('التنبيه بييجي قبل الدفع بيومين بالظبط، واليوم بيتحسب لكل شهر لوحده', () => {
  const twoBefore = planRecurringReminders({ recurring: [ITEMS[0]], transactions: [], monthKey: '2026-12', today: '2026-12-03', categories: CATEGORIES, rates: RATES });
  assert.equal(twoBefore.length, 1);
  assert.deepEqual([twoBefore[0].daysAway, twoBefore[0].dueDate], [2, '2026-12-05']);
  const oneBefore = planRecurringReminders({ recurring: [ITEMS[0]], transactions: [], monthKey: '2026-12', today: '2026-12-04', categories: CATEGORIES, rates: RATES });
  assert.deepEqual([oneBefore.length, oneBefore[0].daysAway], [1, 1], 'لو ما فتحش في يوم التنبيه، باقي يوم');
  assert.deepEqual(planRecurringReminders({ recurring: [ITEMS[0]], transactions: [], monthKey: '2026-12', today: '2026-12-02', categories: CATEGORIES, rates: RATES }), [], 'تلات أيام بدري مش تنبيه');
  assert.deepEqual(planRecurringReminders({ recurring: [ITEMS[0]], transactions: [], monthKey: '2026-12', today: '2026-12-05', categories: CATEGORIES, rates: RATES }), [], 'يوم الدفع نفسه سؤال مش تنبيه');
});

test('التنبيه بيحترم تحويل اليوم، وبيمسك أول الشهر الجاي', () => {
  // يوم ٣٠ مش موجود في فبراير ٢٧، فاتحوّل ليوم ٢٦: التنبيه يوم ٢٤.
  const moved = { ...ITEMS[0], day: 30, dayMoves: { '2027-02': 26 } };
  const reminder = planRecurringReminders({ recurring: [moved], transactions: [], monthKey: '2027-02', today: '2027-02-24', categories: CATEGORIES, rates: RATES });
  assert.equal(reminder.length, 1);
  assert.equal(reminder[0].dueDate, '2027-02-26', 'التنبيه على اليوم اللي اختاره، مش آخر الشهر');
  assert.equal(reminder[0].dueDay, 26);
  // قالب يومه ١ في يناير: تنبيهه يوم ٣٠ ديسمبر.
  const firstOfNext = planRecurringReminders({ recurring: [ITEMS[1]], transactions: [], monthKey: '2026-12', today: '2026-12-30', categories: CATEGORIES, rates: RATES });
  assert.equal(firstOfNext.length, 1);
  assert.deepEqual([firstOfNext[0].dueDate, firstOfNext[0].monthKey, firstOfNext[0].daysAway], ['2027-01-01', '2027-01', 2]);
});

test('التنبيه مابيطلعش لقالب متسجل أو متخطّى', () => {
  const transactions = [{ id: 't1', type: 'expense', date: '2026-12-05', amount: 100, catKey: 'رصيد_1780299100608', recurringId: 'rec-credit', recurringMonth: '2026-12' }];
  assert.deepEqual(planRecurringReminders({ recurring: [ITEMS[0]], transactions, monthKey: '2026-12', today: '2026-12-03', categories: CATEGORIES, rates: RATES }), []);
  const skipped = { ...ITEMS[0], skips: { '2026-12': { at: '2026-12-01T00:00:00.000Z', dueDate: '2026-12-05' } } };
  assert.deepEqual(planRecurringReminders({ recurring: [skipped], transactions: [], monthKey: '2026-12', today: '2026-12-03', categories: CATEGORIES, rates: RATES }), []);
});

test('planRecurringMonth بيرجع كل القوالب بترتيبها، وبحالتها', () => {
  const rows = planRecurringMonth({ recurring: ITEMS, transactions: [], monthKey: '2026-12', today: '2026-12-12', categories: CATEGORIES, rates: RATES });
  assert.deepEqual(rows.map(row => row.id), ['rec-credit', 'rec-gym', 'rec-medicine'], 'بنفس ترتيبه');
  assert.deepEqual(rows.map(row => row.state), ['due', 'due', 'due']);
});

test('خرائط التخطّي والتأجيل بتتشال بعد سنة، زي تحويلات الشهور', () => {
  const kept = pruneRecurringMarks({ '2025-01': 'x', '2026-12': 'y', '2027-01': 'z' }, '2027-01');
  assert.deepEqual(Object.keys(kept).sort(), ['2026-12', '2027-01']);
  assert.deepEqual(pruneRecurringMarks(null, '2027-01'), {});
  assert.equal(nextMonthKey('2026-12'), '2027-01');
  assert.equal(daysBetween('2026-12-30', '2027-01-01'), 2);
});

test('التطبيق مابيسجلش متكرر لوحده، وبيسأل بدل ما يسجل', async () => {
  const app = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
  const extended = readFileSync(new URL('../src/extended.js', import.meta.url), 'utf8');
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.equal(/postDueRecurring/.test(app + extended), false, 'مفيش تسجيل تلقائي في أي مكان');
  assert.match(app, /extended\?\.askRecurringDue\(\)/, 'أول ما يفتح التطبيق بيسأل');
  assert.match(extended, /function openRecurringPay\(/, 'فيه سؤال «هتدفع النهاردة؟»');
  assert.match(html, /id="recurringPayDialog"/, 'السؤال موجود في الصفحة');
  assert.match(html, /data-action="answer-recurring-paid"|id="recurringPayYes"/, 'وفيه زر «دفعته»');
  assert.match(html, /id="recurringPaySkip"/, 'وزر «مش هدفعه الشهر ده»');
  assert.match(html, /id="recurringPayLater"/, 'وزر «بعدين»');
  assert.match(html, /id="recurringReminder"/, 'وفي تنبيه قبل الدفع بيومين في النظرة العامة');
  assert.match(extended, /planRecurringReminders\(\{/, 'التنبيه مبني على يوم الاستحقاق الفعلي');
  assert.match(extended, /setAppBadge/, 'الأيقونة بتاخد رقم');
  assert.match(extended, /showNotification/, 'وفي إشعار من عامل الخدمة');
  assert.equal(/بيتسجل لوحده/.test(html), false, 'الصفحة مابقتش تقول إنه بيتسجل لوحده');
});
