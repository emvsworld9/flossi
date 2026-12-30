import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { markGoalBought, shouldAskGoalBought } from '../src/finance.js';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const app = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');

const goal = { name: 'لابتوب', target: 5000, saved: 5000, wallet: 'cash', linkedSaved: 5000 };

test('لما الهدف يوصل للمبلغ كله بيسأل، وقبل كده لأ', () => {
  assert.equal(shouldAskGoalBought({ ...goal, saved: 4000 }), false, 'لسه ماوصلش');
  assert.equal(shouldAskGoalBought({ ...goal, saved: 5000 }), true, 'وصل بالظبط');
  assert.equal(shouldAskGoalBought({ ...goal, saved: 5500 }), true, 'عدّى المبلغ');
  assert.equal(shouldAskGoalBought({ ...goal, target: 0, saved: 0 }), false, 'من غير مبلغ مستهدف');
  assert.equal(shouldAskGoalBought(null), false);
});

test('«لسه مشتريتوش» بيمنع السؤال المتكرر على نفس المبلغ، وأي مبلغ جديد يرجّعه', () => {
  assert.equal(shouldAskGoalBought({ ...goal, buySkippedAt: 5000 }), false, 'اتسأل وقال لسه — مايفضلش يسأل');
  assert.equal(shouldAskGoalBought({ ...goal, saved: 6000, buySkippedAt: 5000 }), true, 'زوّد مبلغ تاني فالسؤال يرجع');
  assert.equal(shouldAskGoalBought({ ...goal, saved: 5000, buySkippedAt: 0 }), true, 'اتسأل على مبلغ قديم');
});

test('الهدف المقفول أو المؤرشف مايتسألش تاني', () => {
  assert.equal(shouldAskGoalBought({ ...goal, archived: true }), false);
  assert.equal(shouldAskGoalBought({ ...goal, done: true }), false);
});

test('«أيوه اشتريته» بيقفل الهدف ويحفظه في المكتمل من غير ما يلمس المدخر', () => {
  const done = markGoalBought(goal, '2026-12-30');
  assert.equal(done.done, true);
  assert.equal(done.archived, true);
  assert.equal(done.achieved, true);
  assert.equal(done.doneAt, '2026-12-30');
  assert.equal(done.saved, 5000, 'المبلغ المدخر زي ما هو');
  assert.equal(done.linkedSaved, 5000, 'مفيش مبلغ بيرجع للمحفظة بعد الشراء');
  assert.equal(done.target, 5000);
  assert.equal(done.name, 'لابتوب');
});

test('النافذة والأزرار موجودة، والسؤال بيتبعت بعد الادخار وبعد تعديل الهدف', () => {
  assert.match(html, /id="goalBoughtDialog"/);
  assert.match(html, /id="goalBoughtYes"/);
  assert.match(html, /id="goalBoughtLater"/);
  assert.match(html, /id="goalBoughtIndex"/);
  assert.match(app, /maybeAskGoalBought\(index\);\n}/, 'بعد «ادخر في الهدف»');
  assert.match(app, /maybeAskGoalBought\(index >= 0 \? index : 0\);/, 'بعد تعديل/إضافة هدف');
  assert.match(app, /case 'ask-goal-bought'/, 'زرار السؤال على كارت الهدف');
  assert.match(app, /buySkippedAt: Number\(goal\.saved\) \|\| 0/, '«لسه» بيتسجل على المبلغ الحالي');
  assert.match(app, /goal-section-heading/, 'المكتمل في قسم لوحده');
  assert.match(app, /is-done/, 'شكل الهدف اللي خلص');
});
