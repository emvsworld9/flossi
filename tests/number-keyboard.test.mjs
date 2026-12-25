import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const app = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
const extended = readFileSync(new URL('../src/extended.js', import.meta.url), 'utf8');

const numberInputs = [...html.matchAll(/<input[^>]*type="number"[^>]*>/g)].map(match => match[0]);

test('كل خانة أرقام في الصفحة بتطلب كيبورد الأرقام من الموبايل', () => {
  assert.ok(numberInputs.length >= 14, `لازم نلاقي خانات الأرقام كلها، لقينا ${numberInputs.length}`);
  for (const tag of numberInputs) {
    const id = (tag.match(/id="([^"]+)"/) || [])[1] || tag;
    assert.match(tag, /inputmode="(decimal|numeric)"/, `الخانة ${id} من غير inputmode`);
  }
});

test('خانة المبلغ في التسجيل السريع: كيبورد أرقام، وفتح تلقائي، والدوسة على الصف كله بتركّز عليها', () => {
  const wrap = html.match(/<label class="quick-amount-wrap"[^>]*>[\s\S]*?<\/label>/);
  assert.ok(wrap, 'صف المبلغ نفسه لازم يكون label مربوط بالخانة، عشان أي دوسة عليه تفتح الكيبورد');
  assert.match(wrap[0], /for="quickAmount"/);
  assert.match(wrap[0], /id="quickAmount" type="number"[^>]*inputmode="decimal"/);
  assert.match(wrap[0], /autofocus/, 'الشيت بيفتح على خانة المبلغ');
});

test('التسجيل السريع بيفتح الكيبورد في نفس اللمسة من غير تأجيل', () => {
  assert.match(extended, /show\('quickAddDialog', 'quickAmount'\)/, 'الفتح بيركّز على المبلغ');
  assert.equal(/setTimeout\(\(\) => \$\('quickAmount'\)\.focus\(\)/.test(extended), false, 'أي تأجيل بيلغي إيماءة iOS فالكيبورد ما يفتحش');
});

test('فورم الحركة الكامل بيركّز على المبلغ في نفس اللمسة', () => {
  assert.match(app, /byId\('transactionDialog'\)\.showModal\(\);\n[\s\S]{0,200}byId\('txAmount'\)\.focus\(\{ preventScroll: true \}\)/);
  assert.equal(/setTimeout\(\(\) => byId\('txAmount'\)\.focus\(\)/.test(app), false);
});
