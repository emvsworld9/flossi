import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { goalAnalytics, isOverdue, monthsUntil } from '../src/goal-analytics.js';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

test('الشهور الفاضلة بتحسب الشهر الحالي معاها، والموعد اللي فات بيبقى شهر واحد', () => {
  assert.equal(monthsUntil('2026-12-31', '2026-12-25'), 1);
  assert.equal(monthsUntil('2027-01-15', '2026-12-25'), 2);
  assert.equal(monthsUntil('2027-03-01', '2026-12-25'), 4);
  assert.equal(monthsUntil('2026-11-01', '2026-12-25'), 1);
  assert.equal(monthsUntil('', '2026-12-25'), null);
});

test('الموعد اللي عدّى بيتعلّم كمتأخر', () => {
  assert.equal(isOverdue('2026-12-24', '2026-12-25'), true);
  assert.equal(isOverdue('2026-12-25', '2026-12-25'), false);
  assert.equal(isOverdue('', '2026-12-25'), false);
});

const goals = [
  { name: 'مكملات الشهر', target: 1000, saved: 400, deadline: '2027-01-31', item: 'مكملات' },
  { name: 'مكملات الشهر الجاي', target: 600, saved: 100, deadline: '2027-02-28', item: 'مكملات' },
  { name: 'سماعة', target: 2000, saved: 2000, deadline: '2026-12-31' },
];

test('الإجمالي المطلوب والمطلوب شهرياً بيتحسبوا من الأهداف اللي لسه مخلصتش', () => {
  const analysis = goalAnalytics({ goals, today: '2026-12-25', month: '2026-12' });
  assert.equal(analysis.totals.target, 3600);
  assert.equal(analysis.totals.saved, 2500);
  assert.equal(analysis.totals.active, 2);
  assert.equal(analysis.totals.achieved, 1);
  // 600 متبقي على 2 شهر = 300، و500 متبقي على 3 شهور = 166.67
  assert.equal(analysis.totals.remaining, 1100);
  assert.equal(Math.round(analysis.totals.monthly), 467);
  assert.equal(analysis.totals.monthlyCount, 2);
});

test('كل هدف بيظهر بمتبقيه وبالمطلوب منه الشهر ده', () => {
  const analysis = goalAnalytics({ goals, today: '2026-12-25', month: '2026-12' });
  const [first, second, done] = analysis.rows;
  assert.equal(first.remaining, 600);
  assert.equal(first.months, 2);
  assert.equal(first.monthly, 300);
  assert.equal(second.months, 3);
  assert.equal(Math.round(second.monthly), 167);
  assert.equal(done.achieved, true);
  assert.equal(done.monthly, 0);
});

test('هدف موعده فات بيتعلّم متأخر والمتبقي كله مطلوب حالاً', () => {
  const analysis = goalAnalytics({
    goals: [{ name: 'حجز', target: 900, saved: 300, deadline: '2026-12-01' }],
    today: '2026-12-25',
    month: '2026-12',
  });
  assert.equal(analysis.rows[0].overdue, true);
  assert.equal(analysis.rows[0].monthly, 600);
  assert.equal(analysis.totals.overdue, 1);
});

test('أهداف نفس البند بتتجمع في صف واحد، والصرف بيتحسب من الفئة ومن الوصف', () => {
  const analysis = goalAnalytics({
    goals,
    transactions: [
      { desc: 'مكملات بروتين', category: 'مشتريات', amountEGP: 250, date: '2026-12-10' },
      { desc: 'فيتامينات', category: 'مكملات', amountEGP: 150, date: '2026-12-12' },
      { desc: 'مكملات', category: 'مشتريات', amountEGP: 100, date: '2026-11-03' },
      { desc: 'مكملات', category: 'مشتريات', amountEGP: 70, date: '2026-12-20' },
      { desc: 'بنزين', category: 'مواصلات', amountEGP: 90, date: '2026-12-21' },
    ],
    today: '2026-12-25',
    month: '2026-12',
  });
  const supplements = analysis.items.find(item => item.label === 'مكملات');
  assert.equal(supplements.goals, 2);
  assert.equal(supplements.saved, 500);
  assert.equal(supplements.remaining, 1100);
  assert.equal(Math.round(supplements.monthly), 467);
  assert.equal(supplements.spentMonth, 470);
  assert.equal(supplements.spentTotal, 570);
  assert.equal(supplements.difference, -70);
  assert.equal(analysis.items.some(item => item.label === 'مواصلات'), false);
});

test('الهدف اللي من غير بند بيتحسب تحت اسمه هو', () => {
  const analysis = goalAnalytics({
    goals: [{ name: 'لابتوب', target: 3000, saved: 500 }],
    transactions: [{ desc: 'لابتوب مستعمل', category: 'مشتريات', amountEGP: 1200, date: '2026-12-02' }],
    today: '2026-12-25',
    month: '2026-12',
  });
  const laptop = analysis.items[0];
  assert.equal(laptop.label, 'لابتوب');
  assert.equal(laptop.saved, 500);
  assert.equal(laptop.spentTotal, 1200);
  assert.equal(laptop.difference, -700);
});

test('التحليلات مربوطة بصفحة الأهداف: البند في النموذج والقسم في الصفحة', () => {
  assert.match(html, /id="goalAnalyticsPanel"/);
  assert.match(html, /id="goalAnalyticsStats"/);
  assert.match(html, /id="goalAnalyticsRows"/);
  assert.match(html, /id="goalAnalyticsItems"/);
  assert.match(html, /id="goalItemInput"/);
  assert.match(html, /id="goalItemOptions"/);
});

test('الأعداد بتتكتب بصيغة عربية طبيعية، مش «2 هدف»', () => {
  const app = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
  assert.match(app, /function goalCountText/);
  assert.match(app, /if \(n === 2\) return 'هدفين';/);
  assert.match(app, /function monthsText/);
  assert.doesNotMatch(app, /\$\{item\.goals\} هدف/);
  assert.doesNotMatch(app, /\$\{totals\.monthlyCount\} هدف بموعد/);
});
