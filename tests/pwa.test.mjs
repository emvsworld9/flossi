import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const html = read('index.html');
const manifest = JSON.parse(read('manifest.json'));

/** عرض وطول صورة PNG من أول 24 بايت، من غير أي مكتبة. */
function pngSize(path) {
  const buffer = readFileSync(new URL(`../${path}`, import.meta.url));
  assert.equal(buffer.slice(1, 4).toString(), 'PNG', `${path} لازم يكون PNG`);
  return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
}

test('the manifest installs as a real app, in Arabic, standalone, from the app root', () => {
  assert.equal(manifest.name.startsWith('فلوسي'), true);
  assert.equal(manifest.short_name, 'فلوسي');
  assert.equal(manifest.dir, 'rtl');
  assert.equal(manifest.lang, 'ar');
  assert.equal(manifest.display, 'standalone');
  assert.equal(manifest.start_url, './?page=dashboard');
  assert.equal(manifest.scope, './');
  assert.match(manifest.theme_color, /^#[0-9a-f]{6}$/i);
  assert.match(manifest.background_color, /^#[0-9a-f]{6}$/i);
});

test('the icons are the sizes Android and iOS actually ask for', () => {
  const sizes = new Map(manifest.icons.map(icon => [icon.src, icon]));
  assert.equal(sizes.get('icons/icon-192.png').sizes, '192x192');
  assert.equal(sizes.get('icons/icon-512.png').sizes, '512x512');
  assert.equal(sizes.get('icons/icon-maskable-512.png').purpose, 'maskable', 'أندرويد بيفتح الأيقونة على شكل دائرة');
  for (const icon of manifest.icons) assert.equal(existsSync(new URL(`../${icon.src}`, import.meta.url)), true, `${icon.src} مش موجود`);
  assert.deepEqual(pngSize('icons/icon-192.png'), { width: 192, height: 192 });
  assert.deepEqual(pngSize('icons/icon-512.png'), { width: 512, height: 512 });
  assert.deepEqual(pngSize('icons/apple-touch-icon.png'), { width: 180, height: 180 });
  assert.deepEqual(pngSize('icons/icon-maskable-512.png'), { width: 512, height: 512 });
});

test('the page points at the manifest and the iOS icon', () => {
  assert.match(html, /<link rel="manifest" href="manifest\.json">/);
  assert.match(html, /<link rel="apple-touch-icon" href="icons\/apple-touch-icon\.png">/);
  assert.match(html, /<meta name="apple-mobile-web-app-capable" content="yes">/);
  assert.match(html, /<meta name="apple-mobile-web-app-title" content="فلوسي">/);
  const themeColor = html.match(/<meta name="theme-color" content="(#[0-9a-f]{6})">/i);
  assert.ok(themeColor, 'مفيش theme-color في الصفحة');
  assert.equal(themeColor[1], manifest.theme_color, 'لون شريط المتصفح لازم يطابق المانيفست');
});

test('the service worker never serves a stale page and never touches the sheet', () => {
  const sw = read('sw.js');
  assert.match(sw, /request\.mode === 'navigate'/, 'الصفحة بتتعامل لوحدها');
  const navigateBlock = sw.slice(sw.indexOf("request.mode === 'navigate' ||"), sw.indexOf('if (!cacheable(url))'));
  assert.match(navigateBlock, /await fetch\(request\)/, 'الصفحة من الشبكة الأول');
  assert.match(navigateBlock, /caches\.match\(request\)/, 'والكاش بس لو الشبكة فشلت');
  assert.match(sw, /url\.origin !== self\.location\.origin/, 'طلبات Apps Script مش بتلمس');
  assert.match(sw, /url\.searchParams\.has\('v'\)/, 'الأصول بتتخزن بمفتاح النسخة');
  assert.match(read('src/app.js'), /navigator\.serviceWorker\.register\('sw\.js'\)/);
});
