import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { migrateCartToGoals } from '../src/finance.js';
import { goalAnalytics } from '../src/goal-analytics.js';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const app = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');

const cart = [
  { id: 'shopping_1', name: 'سماعة', price: 1200, date: '2027-01-15', note: 'اللون الأسود', bought: false },
  { id: 'shopping_2', name: 'مكملات', price: 350, date: '', note: '', bought: false },
];

test('كل حاجة في السلة بتبقى هدف بنفس الاسم والسعر والموعد والملاحظة', () => {
  const merged = migrateCartToGoals({ goals: [], shoppingList: cart });
  assert.equal(merged.migrated, 2);
  assert.equal(merged.goals.length, 2);
  const [earbuds, supplements] = merged.goals;
  assert.equal(earbuds.name, 'سماعة');
  assert.equal(earbuds.target, 1200, 'السعر المتوقع هو المبلغ المستهدف');
  assert.equal(earbuds.saved, 0, 'الحاجة اللي لسه ما اتشريتش مش مدخرة');
  assert.equal(earbuds.deadline, '2027-01-15');
  assert.equal(earbuds.note, 'اللون الأسود');
  assert.equal(earbuds.fromCart, true);
  assert.equal(earbuds.cartId, 'shopping_1');
  assert.equal(earbuds.archived, undefined, 'الحاجة اللي لسه ما اتشريتش هدف شغال');
  assert.equal(supplements.target, 350);
  assert.equal(supplements.deadline, '');
});

test('الحاجة اللي اتشريت بتتحفظ مؤرشف من غير ما تزوّد المدخر ولا تلمس محفظة', () => {
  const merged = migrateCartToGoals({ goals: [], shoppingList: [{ id: 's3', name: 'جزمة', price: 900, bought: true, boughtAt: '2026-12-20', transactionId: 'tx_9' }] });
  const goal = merged.goals[0];
  assert.equal(goal.archived, true);
  assert.equal(goal.bought, true);
  assert.equal(goal.saved, 0, 'مفيش مبلغ بيظهر كأنه متدخر');
  assert.equal(goal.linkedSaved, 0, 'ومفيش خصم من أي محفظة');
  assert.equal(goal.target, 900, 'السعر بيفضل معروف');
  assert.equal(goal.transactionId, 'tx_9');
});

test('التشغيل التاني مش بينسخ نفس العنصر مرتين', () => {
  const first = migrateCartToGoals({ goals: [], shoppingList: cart });
  const second = migrateCartToGoals({ goals: first.goals, shoppingList: cart });
  assert.equal(second.migrated, 0, 'نفس عناصر السلة مش بتتكرر');
  assert.equal(second.goals.length, 2);
  const third = migrateCartToGoals({ goals: second.goals, shoppingList: [] });
  assert.equal(third.goals.length, 2, 'من غير سلة الأهداف زي ما هي');
});

test('السلة بتتفضى بعد النقل عشان مايتنقلش نفس الشيء تاني', () => {
  const merged = migrateCartToGoals({ goals: [], shoppingList: cart });
  assert.deepEqual(merged.shoppingList, []);
  const withGoals = migrateCartToGoals({ goals: [{ name: 'هدف تجربة', target: 5000, saved: 1500 }], shoppingList: cart });
  assert.equal(withGoals.goals.length, 3, 'الأهداف القديمة بتفضل مكانها');
  assert.equal(withGoals.goals[0].name, 'هدف تجربة');
});

test('هدف من غير مبلغ مستهدف (حاجة من السلة من غير سعر) مش بيتحسب خلص', () => {
  const merged = migrateCartToGoals({ goals: [], shoppingList: [{ id: 's4', name: 'حاجة من غير سعر', price: 0 }] });
  const analysis = goalAnalytics({ goals: merged.goals, today: '2026-12-26', month: '2026-12' });
  assert.equal(analysis.rows[0].achieved, false);
  assert.equal(analysis.totals.achieved, 0);
  assert.equal(analysis.totals.active, 1, 'الهدف لسه شغال لحد ما يتحدد له مبلغ');
});

test('صفحة السلة اتشالت من التطبيق والرابط القديم بيفتح الأهداف', () => {
  assert.equal(html.includes('page-shopping'), false, 'مفيش صفحة سلة في الصفحة');
  assert.equal(html.includes('data-page="shopping"'), false, 'مفيش رابط سلة في التنقل');
  assert.equal(html.includes('id="shoppingDialog"'), false, 'مفيش نافذة سلة');
  assert.match(app, /if \(page === 'shopping'\) page = 'goals';/, 'الرابط القديم بيتحوّل لأهداف الادخار');
  assert.match(app, /if \(value === 'shopping'\) return 'goals';/, 'وفتح التطبيق على ?page=shopping بيوصل للأهداف');
  assert.equal(html.includes('id="goalNoteInput"'), true, 'خانة الملاحظة اللي كانت في السلة بقت في الهدف');
});
