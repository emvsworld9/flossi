import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { getCategories, orderCategoryChoices } from '../src/finance.js';

// His sheet today: live categories, plus two he deleted whose old transactions still exist.
const SHEET = [
  { color: '#4f9cf9', icon: '🛍️', key: 'مشتريات_1780298913313', name: 'مشتريات' },
  { color: '#22c55e', essential: true, icon: '🚗', key: 'مواصلات_1780298941192', name: 'مواصلات' },
  { color: '#ff4d6d', essential: true, icon: '💊', key: 'دواء_1780299059080', name: 'دواء' },
  { color: '#4f9cf9', hidden: true, icon: '🍽️', key: 'اكل_1780299090370', name: 'اكل' },
  { color: '#7a96c4', hidden: true, icon: '🛠️', key: 'خدمات_1780414197004', name: 'خدمات' },
  // The five built-ins he deleted stay in the sheet as tombstones, so they never come back.
  { hidden: true, icon: '🚌', key: 'transport', name: 'المواصلات' },
  { hidden: true, icon: '🏋️', key: 'gym', name: 'الجيم' },
  { hidden: true, icon: '💈', key: 'barber', name: 'الحلاق' },
  { hidden: true, icon: '💊', key: 'medicine', name: 'الأدوية' },
  { hidden: true, icon: '📱', key: 'credit', name: 'رصيد الهاتف' },
];

// Mirrors what both pickers build: his categories, then whatever an older transaction still carries, then «أخرى».
function pickerEntries({ current = '', legacy = ['اكل_1780299090370', 'خدمات_1780414197004'] } = {}) {
  const choices = new Map(getCategories(SHEET).map(category => [String(category.key), `${category.icon} ${category.name}`]));
  for (const key of legacy) if (!choices.has(key)) choices.set(key, `🧾 ${key}`);
  if (current && !choices.has(current)) choices.set(current, current);
  if (!choices.has('other')) choices.set('other', '🧾 أخرى');
  return orderCategoryChoices([...choices].map(([key, label]) => ({ key, label })));
}

test('«أخرى» is the last choice even when old transactions still carry deleted categories', () => {
  const entries = pickerEntries();
  assert.equal(entries.at(-1).key, 'other');
  assert.equal(entries.at(-1).label, '🧾 أخرى');
  assert.deepEqual(entries.slice(0, -1).map(entry => entry.key), [
    'مشتريات_1780298913313', 'مواصلات_1780298941192', 'دواء_1780299059080',
    'اكل_1780299090370', 'خدمات_1780414197004',
  ], 'his own categories keep their order and the deleted ones sit just above «أخرى»');
});

test('an «أخرى» added before the other options is moved to the bottom, never dropped', () => {
  const entries = orderCategoryChoices([
    { key: 'other', label: '🧾 أخرى' },
    { key: 'جيم_1780299049271', label: '🏋️ جيم' },
    { key: 'حجز_1780299011690', label: '🎟️ حجز' },
  ]);
  assert.deepEqual(entries.map(entry => entry.key), ['جيم_1780299049271', 'حجز_1780299011690', 'other']);
  assert.equal(entries.at(-1).label, '🧾 أخرى');
});

test('picking «أخرى» keeps it selected as the last option', () => {
  const entries = pickerEntries({ current: 'other' });
  assert.equal(entries.at(-1).key, 'other');
  assert.equal(entries.filter(entry => entry.key === 'other').length, 1, 'it appears once, not twice');
});

test('both the full form and the quick form put their options through the shared order', () => {
  for (const file of ['app.js', 'extended.js']) {
    const source = readFileSync(new URL(`../src/${file}`, import.meta.url), 'utf8');
    assert.match(source, /const entries = orderCategoryChoices\(/, `${file} must order its category options`);
    assert.match(source, /entries\.map\(\(\{ key, label \}\) => `<option value=/, `${file} must render the ordered list`);
  }
});
