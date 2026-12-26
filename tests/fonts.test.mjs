import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

const cssUrl = new URL('../assets/fonts/fonts.css', import.meta.url);
const css = readFileSync(cssUrl, 'utf8');
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const themes = readFileSync(new URL('../themes.css', import.meta.url), 'utf8');
const version = JSON.parse(readFileSync(new URL('../version.json', import.meta.url), 'utf8'));

test('كل ملف خط مذكور في fonts.css موجود جنبه فعلًا', () => {
  const urls = [...css.matchAll(/url\(([^)]+)\)/g)].map(match => match[1].trim().replace(/['"]/g, ''));
  assert.ok(urls.length >= 8, `لازم نلاقي ملفات الخط كلها، لقينا ${urls.length}`);
  for (const url of urls) {
    assert.equal(url.startsWith('assets/'), false, `${url} بيكرر مجلد assets/fonts جوه نفسه`);
    assert.equal(existsSync(new URL(url, cssUrl)), true, `${url} مش موجود جانب fonts.css`);
  }
});

test('الخط العربي هو اللي بيتعرض، والـ CSS بتاعه بيتحمّل بنسخة البناء', () => {
  assert.match(css, /font-family: 'IBM Plex Sans Arabic'/);
  assert.match(themes, /--font-ui: 'IBM Plex Sans Arabic'/);
  assert.match(html, new RegExp(`href="assets/fonts/fonts\\.css\\?v=${version.build}"`), 'ملف الخط بياخد رقم البناء زي باقي الأصول');
});
