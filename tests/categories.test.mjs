import test from 'node:test';
import assert from 'node:assert/strict';
import {
  categoryEmoji,
  getCategories,
  isEmojiIcon,
  mergeCategoriesFromSheet,
  normalizeCategoryIcons,
  splitCategoriesForSheet,
} from '../src/finance.js';

// The categories Ayman really has in his sheet: 12 live ones with old Tabler icon names,
// plus the five built-ins he deleted (tombstones the app must keep hiding).
const HIS_SHEET_CATEGORIES = [
  { color: '#4f9cf9', essential: false, icon: 'ti-shopping-cart', key: 'مشتريات_1780298913313', name: 'مشتريات' },
  { color: '#22c55e', essential: true, icon: '🚗', key: 'مواصلات_1780298941192', name: 'مواصلات' },
  { color: '#f5a623', icon: 'ti-device-tv', key: 'خروج_1780298972753', name: 'خروج' },
  { color: '#ff4d6d', icon: 'ti-gift', key: 'هديه_1780298983636', name: 'هديه' },
  { color: '#a78bfa', icon: 'ti-device-tv', key: 'حجز_1780299011690', name: 'حجز' },
  { color: '#00d4b4', icon: 'ti-device-tv', key: 'سنيما_1780299025094', name: 'سنيما' },
  { color: '#ff4d6d', essential: true, icon: 'ti-heart', key: 'جيم_1780299049271', name: 'جيم' },
  { color: '#ff4d6d', essential: true, icon: 'ti-heart', key: 'دواء_1780299059080', name: 'دواء' },
  { color: '#4f9cf9', icon: 'ti-shopping-cart', key: 'اكل_1780299090370', name: 'اكل' },
  { color: '#4f9cf9', essential: true, icon: 'ti-phone', key: 'رصيد_1780299100608', name: 'رصيد' },
  { color: '#22d3ee', essential: true, icon: 'ti-device-tv', key: 'حلاق_1780327393151', name: 'حلاق' },
  { color: '#7a96c4', icon: 'ti-circle', key: 'خدمات_1780414197004', name: 'خدمات' },
  { color: '#70cdb8', essential: true, hidden: true, icon: '🚌', key: 'transport', name: 'المواصلات' },
  { color: '#9b8af4', essential: true, hidden: true, icon: '🏋️', key: 'gym', name: 'الجيم' },
  { color: '#e9b86e', essential: true, hidden: true, icon: '💈', key: 'barber', name: 'الحلاق' },
  { color: '#ee8b9d', essential: true, hidden: true, icon: '💊', key: 'medicine', name: 'الأدوية' },
  { color: '#72b6ed', essential: true, hidden: true, icon: '📱', key: 'credit', name: 'رصيد الهاتف' },
];

test('a stored emoji wins and an old icon name never shows as text', () => {
  assert.equal(isEmojiIcon('🚗'), true);
  assert.equal(isEmojiIcon('ti-heart'), false);
  assert.equal(categoryEmoji('🚗', 'مواصلات', 'مواصلات_1'), '🚗');
  assert.equal(categoryEmoji('ti-heart', 'جيم', 'جيم_1'), '🏋️');
  assert.equal(categoryEmoji('', 'غير معروف', 'x_1'), '🧾');
});

test('every one of his categories gets a fitting emoji', () => {
  const icons = Object.fromEntries(getCategories(HIS_SHEET_CATEGORIES).map(category => [category.name, category.icon]));
  assert.deepEqual(icons, {
    مشتريات: '🛍️',
    مواصلات: '🚗',
    خروج: '🎉',
    هديه: '🎁',
    حجز: '🎟️',
    سنيما: '🎬',
    جيم: '🏋️',
    دواء: '💊',
    اكل: '🍽️',
    رصيد: '📱',
    حلاق: '💈',
    خدمات: '🛠️',
  });
  for (const icon of Object.values(icons)) assert.equal(isEmojiIcon(icon), true);
});

test('an emoji changes the icon only, never a key or the category list', () => {
  const before = getCategories(HIS_SHEET_CATEGORIES).map(category => category.key);
  const after = getCategories(normalizeCategoryIcons(HIS_SHEET_CATEGORIES).categories).map(category => category.key);
  assert.deepEqual(after, before);
  assert.equal(after.length, 12, 'the five deleted built-ins stay out of the list');
});

test('icon names are replaced once, and an already-emoji icon is left alone', () => {
  const first = normalizeCategoryIcons(HIS_SHEET_CATEGORIES);
  assert.equal(first.changed, true);
  assert.equal(first.categories.find(item => item.key === 'جيم_1780299049271').icon, '🏋️');
  const second = normalizeCategoryIcons(first.categories);
  assert.equal(second.changed, false, 'a second pass is a no-op, so no sync loop');
});

test('deleted categories leave the sheet but stay known to the app', () => {
  const { live, deleted } = splitCategoriesForSheet(HIS_SHEET_CATEGORIES);
  assert.equal(live.length, 12);
  assert.equal(live.some(item => item.hidden), false, 'no tombstone is written to the sheet');
  assert.equal(deleted.length, 5);

  const merged = mergeCategoriesFromSheet(live, deleted);
  assert.equal(merged.length, 17, 'the tombstones come back on load');
  assert.equal(merged.filter(item => item.hidden).length, 5);
  assert.equal(getCategories(merged).length, 12, 'and they stay hidden');
  assert.equal(new Set(merged.map(item => item.key)).size, merged.length, 'nothing is duplicated');
});

test('a sheet that already carries tombstones does not duplicate them', () => {
  const merged = mergeCategoriesFromSheet(HIS_SHEET_CATEGORIES, HIS_SHEET_CATEGORIES.filter(item => item.hidden));
  assert.equal(merged.length, 17);
});

test('a stale copy of a deleted category cannot come back from the sheet', () => {
  const live = [
    { key: 'اكل_1', name: 'اكل' },
    { key: 'هديه_2', name: 'هديه' },
  ];
  const deleted = [
    { key: 'اكل_1', name: 'اكل' },
    { key: 'هديه_2', name: 'هديه' },
  ];
  const merged = mergeCategoriesFromSheet(live, deleted);
  assert.deepEqual(getCategories(merged), [], 'the deletion record wins over the stale live rows');
  assert.equal(merged.filter(item => item.hidden).length, 2);
  const split = splitCategoriesForSheet(merged);
  assert.equal(split.live.length, 0, 'and nothing live is written back to the sheet');
  assert.equal(split.deleted.length, 2);
});
