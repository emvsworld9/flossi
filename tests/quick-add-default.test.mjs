import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { defaultQuickAddCategory } from '../src/finance.js';

const extended = readFileSync(new URL('../src/extended.js', import.meta.url), 'utf8');

test('الإضافة السريعة تختار فئة المواصلات الموجودة بمفتاحها الحقيقي', () => {
  const categories = [
    { key: 'transport_user_42', name: 'مواصلات', essential: true },
    { key: 'gym_user_42', name: 'جيم', essential: true },
  ];
  assert.equal(defaultQuickAddCategory(categories), 'transport_user_42');
});

test('الإضافة السريعة لا ترجع فئة مواصلات محذوفة، وتستخدم أخرى لو مش موجودة', () => {
  assert.equal(defaultQuickAddCategory([{ key: 'old_transport', name: 'مواصلات', hidden: true }]), 'other');
  assert.equal(defaultQuickAddCategory([{ key: 'gym_user_42', name: 'جيم' }]), 'other');
});

test('الفئة الصريحة من شريحة التسجيل السريع تفضل هي المختارة', () => {
  assert.match(extended, /\$\('quickCategory'\)\.value = preset\.category \|\| defaultQuickAddCategory\(state\(\)\.categories\)/);
});
