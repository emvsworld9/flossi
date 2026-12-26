import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dailyExpectationPromptDue, dailyExpectationSuggestions, getCairoHour } from '../src/finance.js';
import { buildInsights, renderInsightsPage } from '../src/insights.js';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const app = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');

// القاهرة في ديسمبر UTC+2: ٣:٥٩ UTC = ٥:٥٩ الصبح، و٤:٠٠ UTC = ٦:٠٠ بالظبط.
const beforeSix = new Date('2026-12-26T03:59:00Z');
const atSix = new Date('2026-12-26T04:00:00Z');
const later = new Date('2026-12-26T18:30:00Z'); // ٨:٣٠ مساءً

const TODAY = '2026-12-26';

test('الساعة بتتحسب بتوقيت القاهرة، مش بتوقيت الجهاز', () => {
  assert.equal(getCairoHour(beforeSix), 5);
  assert.equal(getCairoHour(atSix), 6);
  assert.equal(getCairoHour(later), 20);
});

test('السؤال بيبدأ بعد ٦ الصبح، وقبلها مفيش سؤال', () => {
  assert.equal(dailyExpectationPromptDue({ now: beforeSix, today: TODAY, expectations: {} }), false);
  assert.equal(dailyExpectationPromptDue({ now: atSix, today: TODAY, expectations: {} }), true);
  assert.equal(dailyExpectationPromptDue({ now: later, today: TODAY, expectations: {} }), true);
});

test('أول ما يجاوب، السؤال بيقف لليوم كله — والصفر مش إجابة', () => {
  assert.equal(dailyExpectationPromptDue({ now: later, today: TODAY, expectations: { [TODAY]: 300 } }), false);
  assert.equal(dailyExpectationPromptDue({ now: later, today: TODAY, expectations: { [TODAY]: 0 } }), true);
  assert.equal(dailyExpectationPromptDue({ now: later, today: TODAY, expectations: { '2026-12-25': 300 } }), true, 'متوقع يوم تاني مش بيقفل سؤال النهاردة');
});

test('الاقتراحات من أرقامه: إمبارح، ومتوسط الأسبوع، وحصة اليوم من الخطة', () => {
  const rows = dailyExpectationSuggestions({
    today: TODAY,
    monthlyPlan: 9000,
    transactions: [
      { type: 'expense', date: '2026-12-25', amount: 250, currency: 'EGP' },
      { type: 'expense', date: '2026-12-24', amount: 140, currency: 'EGP' },
      { type: 'expense', date: '2026-12-26', amount: 60, currency: 'EGP' },
      { type: 'income', date: '2026-12-25', amount: 5000, currency: 'EGP' },
      { type: 'withdrawal', date: '2026-12-25', amount: 900, currency: 'EGP' },
      { type: 'withdrawal', date: '2026-12-25', amount: 1200, currency: 'EGP', countsAsExpense: true },
      { type: 'withdrawal', date: '2026-12-26', amount: 700, currency: 'EGP' },
    ],
  });
  assert.deepEqual(rows.map(row => row.key), ['yesterday', 'week', 'plan']);
  assert.equal(rows[0].amount, 250, 'زي إمبارح = مصروف إمبارح بس');
  assert.equal(rows[1].amount, 60, 'متوسط ٧ أيام = ٣٩٠ ÷ ٧ متقرب لعشرة');
  assert.equal(rows[2].amount, 290, 'حصة اليوم = ٩٠٠٠ ÷ ٣١ متقرب لعشرة');
});

test('الاقتراح بيفضل دوسة واحدة: مفيش تكرار، ومفيش صفر', () => {
  const flat = ['2026-12-19', '2026-12-20', '2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25'];
  const rows = dailyExpectationSuggestions({
    today: TODAY,
    transactions: flat.map(date => ({ type: 'expense', date, amount: 300, currency: 'EGP' })),
  });
  assert.equal(rows.filter(row => row.amount === 300).length, 1, 'إمبارح ومتوسط الأسبوع نفس الرقم — اقتراح واحد');
  assert.equal(dailyExpectationSuggestions({ today: TODAY, transactions: [] }).length, 0, 'من غير أرقام مفيش اقتراحات');
});

test('الدولار بيتحول في الاقتراحات زي باقي التطبيق', () => {
  const rows = dailyExpectationSuggestions({
    today: TODAY,
    rates: { USD: 50 },
    transactions: [{ type: 'expense', date: '2026-12-25', amount: 5, currency: 'USD' }],
  });
  assert.equal(rows[0].amount, 250);
});

test('سؤال اليوم في الصفحة: رقم وكيبورد أرقام وزرار «مش دلوقتي»', () => {
  assert.equal(html.includes('id="dailyExpectDialog"'), true, 'الديلوج موجود في الصفحة');
  assert.match(html, /id="dailyExpectInput" type="number"[^>]*inputmode="decimal"/, 'خانة الرقم بطلب كيبورد الأرقام');
  assert.match(html, /id="dailyExpectSkipBtn"[^>]*>مش دلوقتي</, 'وفيه اختيار «مش دلوقتي»');
  assert.equal(html.includes('متوقع تصرف النهاردة قد إيه؟'), true, 'والسؤال بالحرف اللي طلبه');
  assert.match(html, /<dialog class="modal modal-narrow daily-expect-dialog"/, 'وبيتفتح كمودال زي باقي الشاشات');
});

test('السؤال بيرجع في كل فتحة لحد ما يجاوب، ومابيستناش الشيت للأبد', () => {
  assert.match(app, /const DAILY_EXPECT_MIN_HOUR = 6;/, 'بعد ٦ الصبح');
  assert.match(app, /function scheduleDailyExpectationPrompt\(\)/);
  assert.match(app, /Date\.now\(\) - startedAt < 3000/, 'مهلة قصيرة للتحميل الأول، وبعدها بيسأل بالإجابة المحلية');
  assert.match(app, /scheduleDailyExpectationPrompt\(\);/, 'وبيتشغّل مع فتح التطبيق');
  assert.match(app, /function skipDailyExpectationPrompt\(\)/, 'و«مش دلوقتي» بيقفل من غير ما يحفظ');
  assert.match(app, /if \(dailyPromptShownThisLoad\) return;/, 'مرة واحدة في الفتحة الواحدة');
  assert.match(app, /state\.dailyExpectations\[today\] = Math\.round\(value \* 100\) \/ 100/, 'والإجابة بتتحفظ في نفس بياناته');
});

test('متوقع النهاردة بيظهر في تحليلاتي جنب اللي اتصرف فعلاً', () => {
  const transactions = [{ id: 1, date: '2026-12-05', type: 'expense', amount: 120, currency: 'EGP', cat: 'food' }];
  const analysis = buildInsights({
    state: { transactions, rates: {}, dailyExpectations: { '2026-12-05': 300 } },
    monthKey: '2026-12',
    today: '2026-12-05',
  });
  assert.equal(analysis.dailyExpectation.hasExpectation, true);
  assert.equal(analysis.dailyExpectation.expected, 300);
  assert.equal(analysis.dailyExpectation.spent, 120);
  const page = renderInsightsPage(analysis, {
    money: value => `${Math.round(Number(value) || 0)} ج.م`,
    percent: value => `${Math.round(Number(value) || 0)}%`,
    monthLabel: () => 'ديسمبر 2026',
    dateLabel: value => String(value || ''),
  });
  assert.match(page, /متوقع النهاردة مقابل اللي اتصرف/);
  assert.match(page, /فاضل 180 ج.م من متوقعك النهارده/);
});

test('لما يتعدى المتوقع، الفرق بيبقى بالنبيتي وبيبان في الخلاصة', () => {
  const transactions = [{ id: 1, date: '2026-12-05', type: 'expense', amount: 160, currency: 'EGP', cat: 'food' }];
  const analysis = buildInsights({
    state: { transactions, rates: {}, dailyExpectations: { '2026-12-05': 100 } },
    monthKey: '2026-12',
    today: '2026-12-05',
  });
  const page = renderInsightsPage(analysis, {
    money: value => `${Math.round(Number(value) || 0)} ج.م`,
    percent: value => `${Math.round(Number(value) || 0)}%`,
    monthLabel: () => 'ديسمبر 2026',
    dateLabel: value => String(value || ''),
  });
  assert.match(page, /عدّيت متوقعك النهارده بـ 60 ج.م/);
  assert.match(page, /background:var\(--danger\)/, 'شريط التقدم بيبقى نبيتي');
  assert.match(page, /ins-fact is-negative/, 'والرقم السالب كمان');
});

test('من غير متوقع، تحليلاتي بتديله زرار يحدده — والشهر القديم مالوش كارت', () => {
  const transactions = [{ id: 1, date: '2026-12-05', type: 'expense', amount: 120, currency: 'EGP', cat: 'food' }];
  const current = buildInsights({ state: { transactions, rates: {} }, monthKey: '2026-12', today: '2026-12-05' });
  const page = renderInsightsPage(current, { money: value => `${Math.round(Number(value) || 0)} ج.م` });
  assert.match(page, /لسه ما حددتش متوقع النهاردة/);
  assert.match(page, /data-action="daily-expect"/, 'وزرار بيفتح نفس السؤال');
  const past = buildInsights({ state: { transactions, rates: {} }, monthKey: '2026-11', today: '2026-12-10' });
  const pastPage = renderInsightsPage(past, { money: value => `${Math.round(Number(value) || 0)} ج.م` });
  assert.equal(pastPage.includes('متوقع النهاردة مقابل اللي اتصرف'), false, 'الشهور القديمة مالهاش كارت يوم');
});
