import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { goalAnalytics } from '../src/goal-analytics.js';

const app = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');

const today = '2026-12-30';
const month = '2026-12';

test('الهدف اللي خلص واتحفظ في المكتمل بيفضل في التحليلات كسجل', () => {
  const analysis = goalAnalytics({
    goals: [
      { name: 'لابتوب', target: 5000, saved: 5000, done: true, archived: true, doneAt: '2026-12-30' },
      { name: 'موبايل', target: 3000, saved: 1000, deadline: '2027-02-01' },
    ],
    today, month,
  });
  assert.equal(analysis.rows.length, 2, 'الهدف المقفول لسه في السطور');
  const done = analysis.rows.find(row => row.name === 'لابتوب');
  assert.equal(done.done, true);
  assert.equal(done.achieved, true);
  assert.equal(done.remaining, 0);
  assert.equal(done.monthly, 0, 'مايتحسبش عليه تحويش شهري');
  assert.equal(done.doneAt, '2026-12-30');
  assert.equal(analysis.totals.done, 1);
  assert.equal(analysis.totals.achieved, 1);
  assert.equal(analysis.totals.active, 1);
  assert.equal(analysis.totals.remaining, 2000, 'المتبقي من الأهداف المفتوحة بس');
  assert.equal(analysis.totals.saved, 6000, 'المدخر الكلي بيشمل اللي خلص');
  assert.equal(analysis.totals.target, 8000);
});

test('لما كل الأهداف تخلص، التحليلات بتفضل مليانة مش فاضية', () => {
  const analysis = goalAnalytics({
    goals: [
      { name: 'لابتوب', target: 5000, saved: 5000, done: true, archived: true, doneAt: '2026-12-30' },
      { name: 'سماعات', target: 900, saved: 900, archived: true, bought: true },
    ],
    today, month,
  });
  assert.equal(analysis.rows.length, 2);
  assert.equal(analysis.items.length, 2);
  assert.equal(analysis.totals.active, 0);
  assert.equal(analysis.totals.remaining, 0);
  assert.equal(analysis.totals.done, 2);
  assert.equal(analysis.totals.saved, 5900);
});

test('هدف من غير موعد مايكسرش التحليل ولا بيفضّي الصفوف', () => {
  const analysis = goalAnalytics({
    goals: [
      { name: 'من غير موعد', target: 1200, saved: 300 },
      { name: 'بموعد', target: 600, saved: 600, deadline: '2026-12-01' },
    ],
    today, month,
  });
  assert.equal(analysis.rows.length, 2);
  const noDate = analysis.rows.find(row => row.name === 'من غير موعد');
  assert.equal(noDate.deadline, '');
  assert.equal(noDate.months, null);
  assert.equal(noDate.monthly, 0);
  assert.equal(noDate.remaining, 900);
  assert.equal(analysis.totals.active, 1);
  assert.equal(analysis.totals.remaining, 900);
});

test('التحليلات بتاخد كل الأهداف من الحالة، والصفوف المقفولة ليها شكلها', () => {
  assert.match(app, /goals: \(state\.goals \|\| \[\]\),/, 'مفيش فلتر بيشيل المكتمل');
  assert.doesNotMatch(app, /goals: \(state\.goals \|\| \[\]\)\.filter\(goal => !goal\.archived\)/, 'الفلتر القديم اتشال');
  assert.match(app, /row\.done\s*\?\s*`خلص الهدف/, 'سطر الهدف اللي خلص');
  assert.match(app, /goal-analytics-row\$\{row\.overdue \? ' is-overdue' : ''\}\$\{row\.done \? ' is-done' : ''\}/);
  assert.match(app, /مفيش أهداف مفتوحة/, 'الملخص لما كل الأهداف تخلص');
});
