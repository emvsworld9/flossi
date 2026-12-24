import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { categoryPickerChoices } from '../src/finance.js';

// His sheet today: seven live categories, plus the tombstones of the ones he deleted.
const SHEET = [
  { color: '#4f9cf9', icon: '🛍️', key: 'مشتريات_1780298913313', name: 'مشتريات' },
  { color: '#22c55e', essential: true, icon: '🚗', key: 'مواصلات_1780298941192', name: 'مواصلات' },
  { color: '#f5a623', icon: '🎉', key: 'خروج_1780298972753', name: 'خروج' },
  { color: '#ff4d6d', essential: true, icon: '🏋️', key: 'جيم_1780299049271', name: 'جيم' },
  { color: '#ff4d6d', essential: true, icon: '💊', key: 'دواء_1780299059080', name: 'دواء' },
  { color: '#4f9cf9', essential: true, icon: '📱', key: 'رصيد_1780299100608', name: 'رصيد' },
  { color: '#22d3ee', essential: true, icon: '💈', key: 'حلاق_1780327393151', name: 'حلاق' },
  { hidden: true, icon: '🎁', key: 'هديه_1780298983636', name: 'هديه' },
  { hidden: true, icon: '🎟️', key: 'حجز_1780299011690', name: 'حجز' },
  { hidden: true, icon: '🎬', key: 'سنيما_1780299025094', name: 'سنيما' },
  { hidden: true, icon: '🍽️', key: 'اكل_1780299090370', name: 'اكل' },
  { hidden: true, icon: '🛠️', key: 'خدمات_1780414197004', name: 'خدمات' },
  { hidden: true, icon: '🚌', key: 'transport', name: 'المواصلات' },
  { hidden: true, icon: '🏋️', key: 'gym', name: 'الجيم' },
  { hidden: true, icon: '💈', key: 'barber', name: 'الحلاق' },
  { hidden: true, icon: '💊', key: 'medicine', name: 'الأدوية' },
  { hidden: true, icon: '📱', key: 'credit', name: 'رصيد الهاتف' },
];

test('the picker lists his seven categories and «أخرى» once, at the bottom', () => {
  const entries = categoryPickerChoices({ categories: SHEET });
  assert.deepEqual(entries.map(entry => entry.key), [
    'مشتريات_1780298913313', 'مواصلات_1780298941192', 'خروج_1780298972753', 'جيم_1780299049271',
    'دواء_1780299059080', 'رصيد_1780299100608', 'حلاق_1780327393151', 'other',
  ]);
  assert.equal(entries.at(-1).label, '🧾 أخرى');
  assert.equal(entries.filter(entry => entry.label === '🧾 أخرى').length, 1, 'one «أخرى», not one per deleted category');
  assert.equal(entries.every(entry => !entry.hidden), true, 'every option he can pick is visible');
});

test('a transaction from a deleted category does not add a second «أخرى» row', () => {
  // Before, every old transaction of a deleted category added its own «أخرى»-looking option.
  const entries = categoryPickerChoices({ categories: SHEET, current: 'اكل_1780299090370' });
  assert.equal(entries.filter(entry => !entry.hidden).length, 8, 'the visible list stays seven categories plus «أخرى»');
  assert.equal(entries.at(-1).key, 'اكل_1780299090370', 'the old key comes back as a hidden option');
  assert.equal(entries.at(-1).hidden, true);
  assert.equal(entries.at(-1).label, '🧾 أخرى', 'so the field still reads «أخرى»');
});

test('a category that still exists is selected as itself, with no hidden extra', () => {
  const entries = categoryPickerChoices({ categories: SHEET, current: 'جيم_1780299049271' });
  assert.equal(entries.filter(entry => entry.hidden).length, 0);
  assert.equal(entries.some(entry => entry.key === 'جيم_1780299049271'), true);
});

test('both pickers build their options from the shared list, hidden flag included', () => {
  for (const file of ['app.js', 'extended.js']) {
    const source = readFileSync(new URL(`../src/${file}`, import.meta.url), 'utf8');
    assert.match(source, /categoryPickerChoices\(\{ categories: [\w.()]+, current[\s:}]/, `${file} must use the shared picker list`);
    assert.match(source, /entry\.hidden \? ' hidden' : ''/, `${file} must render the hidden current option`);
  }
});
