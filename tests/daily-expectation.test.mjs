import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DEFAULT_STATE, dailyExpectationCopy, dailyExpectationSummary } from '../src/finance.js';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const app = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
const css = readFileSync(new URL('../styles.css', import.meta.url), 'utf8');

const TODAY = '2026-12-25';

test('متوقع النهارده بيتقارن بالمصروفات بس من كل الفئات، والسحب لا يزود الصرف', () => {
  const summary = dailyExpectationSummary({
    expectations: { [TODAY]: 300 },
    today: TODAY,
    rates: { USD: 50 },
    transactions: [
      { type: 'expense', date: TODAY, amount: 120, currency: 'EGP', catKey: 'food' },
      { type: 'expense', date: TODAY, amount: 2, currency: 'USD', catKey: 'transport' },
      { type: 'income', date: TODAY, amount: 900, currency: 'EGP' },
      { type: 'expense', date: '2026-12-24', amount: 500, currency: 'EGP' },
      { type: 'withdrawal', date: TODAY, amount: 700, currency: 'EGP' },
      { type: 'withdrawal', date: TODAY, amount: 900, currency: 'EGP', countsAsExpense: true },
    ],
  });
  assert.equal(summary.hasExpectation, true);
  assert.equal(summary.expected, 300);
  assert.equal(summary.spent, 220, 'اليوم بس، مصروفات بس، والدولار بيتحول');
  assert.equal(summary.remaining, 80);
  assert.equal(Math.round(summary.ratio * 100) / 100, 0.73);
});

test('من غير متوقع، الرقم مش بيتخترع والصرف الفعلي بيفضل ظاهر', () => {
  const summary = dailyExpectationSummary({
    expectations: {},
    today: TODAY,
    transactions: [{ type: 'expense', date: TODAY, amount: 40, currency: 'EGP' }],
  });
  assert.equal(summary.hasExpectation, false);
  assert.equal(summary.expected, 0);
  assert.equal(summary.spent, 40);
  assert.equal(summary.remaining, -40);
  assert.match(dailyExpectationCopy(summary), /لسه ما حددتش متوقع النهاردة/);
  assert.match(dailyExpectationCopy(summary), /من صفحة الميزانية/);
});

test('متوقع يوم تاني مش بيأثر على النهارده، والصفر معناه مفيش متوقع', () => {
  const other = dailyExpectationSummary({ expectations: { '2026-12-24': 500 }, today: TODAY, transactions: [] });
  assert.equal(other.hasExpectation, false);
  const cleared = dailyExpectationSummary({ expectations: { [TODAY]: 0 }, today: TODAY, transactions: [] });
  assert.equal(cleared.hasExpectation, false);
});

test('الجملة بتقول فاضل كام، وبتقول الزيادة لما يتعدى المتوقع', () => {
  const under = dailyExpectationSummary({ expectations: { [TODAY]: 300 }, today: TODAY, transactions: [{ type: 'expense', date: TODAY, amount: 120, currency: 'EGP' }] });
  assert.match(dailyExpectationCopy(under, value => `${Math.round(value)}ج`), /فاضل 180ج من متوقعك النهارده/);
  const over = dailyExpectationSummary({ expectations: { [TODAY]: 100 }, today: TODAY, transactions: [{ type: 'expense', date: TODAY, amount: 160, currency: 'EGP' }] });
  assert.match(dailyExpectationCopy(over, value => `${Math.round(value)}ج`), /عدّيت متوقعك النهارده بـ 60ج/);
});

test('خانة متوقع النهارده في صفحة الميزانية، والمقارنة في الداشبورد', () => {
  const budgetStart = html.indexOf('id="page-budget"');
  const budgetEnd = html.indexOf('</section>', budgetStart);
  const budgetPage = html.slice(budgetStart, budgetEnd);
  assert.equal(budgetPage.includes('id="todayExpectInput"'), true, 'الخانة اتقالت لصفحة الميزانية');
  assert.equal(budgetPage.includes('id="saveTodayExpectBtn"'), true, 'وزرار الحفظ معاها');
  assert.equal(budgetPage.includes('id="budgetTodayExpectValue"'), true, 'والصفحة بتوري المحفوظ');
  const cardStart = html.indexOf('<article class="panel today-expect">');
  const cardEnd = html.indexOf('</article>', cardStart);
  const card = html.slice(cardStart, cardEnd);
  assert.ok(cardStart > -1 && cardEnd > cardStart, 'كارت تحليل اليوم فضل في الداشبورد');
  assert.equal(card.includes('id="todayExpectInput"'), false, 'مفيش خانة كتابة جوه كارت الداشبورد');
  for (const id of ['todayExpectValue', 'todaySpentValue', 'todayDiffValue', 'todayExpectProgress', 'todayExpectCopy']) {
    assert.equal(card.includes(`id="${id}"`), true, `العنصر ${id} لازم يكون في كارت الداشبورد`);
  }
  assert.match(html, /id="todayExpectInput" type="number"[^>]*inputmode="decimal"/, 'الخانة أرقام على الموبايل');
  assert.equal(css.includes('.today-expect-facts'), true, 'التحليل ليه ستايل زي باقي الكروت');
});

test('الرقم بيتحفظ مع بياناته ويمشي في نفس المزامنة', () => {
  assert.deepEqual(DEFAULT_STATE.dailyExpectations, {}, 'الحالة الافتراضية فيها مكان للمتوقع اليومي');
  assert.match(app, /state\.dailyExpectations\[today\] = Math\.round\(value \* 100\) \/ 100/);
  assert.match(app, /dailyExpectations: saved\.dailyExpectations/, 'بيرجع من التخزين المحلي');
  assert.match(app, /next\.dailyExpectations = data\.dailyExpectations/, 'وبيوصل مع نسخة الشيت');
  assert.match(app, /renderTodayExpectation\(\);/, 'الداشبورد بيرسمه مع كل تحديث');
});
