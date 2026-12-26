import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

const app = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const css = readFileSync(new URL('../styles.css', import.meta.url), 'utf8');

test('the app opens with nothing in front of it: no Face ID, no key screen', () => {
  assert.equal(html.includes('id="faceLock"'), false, 'the lock screen is gone from the page');
  assert.equal(html.includes('id="faceIdCard"'), false, 'and so is its settings card');
  assert.equal(app.includes('faceid.js'), false, 'the app imports no biometric module');
  assert.equal(existsSync(new URL('../src/faceid.js', import.meta.url)), false, 'and the module is gone');
  assert.equal(css.includes('.face-lock'), false, 'no lock styles are left behind');
  assert.equal(html.includes('modulepreload" href="src/faceid.js'), false, 'nothing preloads it');
  assert.match(app, /function dropStaleFaceIdRecord\(\) \{\n  try \{ localStorage\.removeItem\('floosi_faceid_v1'\); \}/, 'a record left on the device is cleaned up');
  assert.match(app, /async function init\(\) \{\n  initServiceWorker\(\);\n  dropStaleFaceIdRecord\(\);/, 'and the cleanup runs on every open');
});

test('nothing opens a password screen on load, and a refused key never walls him off', () => {
  const init = app.slice(app.indexOf('async function init()'), app.indexOf('init();', app.indexOf('async function init()')));
  assert.equal(init.includes('openKeyGate'), false, 'init opens no gate');
  assert.equal(init.includes('waitForFaceId'), false, 'and waits for no biometric');
  assert.match(init, /renderAll\(\);/, 'it renders straight away');
  const unauthorized = app.slice(app.indexOf('function handleUnauthorized()'), app.indexOf('function handleUnauthorized()') + 600);
  assert.equal(unauthorized.includes('openKeyGate'), false, 'a refused key does not put a screen in his way');
  assert.match(unauthorized, /setConnection\('السكريبت رفض المفتاح/, 'the status line says what happened');
  assert.match(unauthorized, /toast\('المزامنة واقفة/, 'and a toast points him at the settings');
});

test('the top of the app stays clear of the Dynamic Island', () => {
  assert.match(css, /--safe-top: env\(safe-area-inset-top, 0px\);/, 'the real top inset is read once');
  assert.match(css, /--safe-bottom: env\(safe-area-inset-bottom, 0px\);/, 'and so is the bottom one');
  assert.match(css, /\.topbar \{[^}]*min-height: calc\(78px \+ var\(--safe-top\)\)[^}]*padding: calc\(13px \+ var\(--safe-top\)\)/, 'the header grows by the inset instead of sliding under it');
  assert.match(css, /\.topbar \{ min-height: calc\(64px \+ var\(--safe-top\)\); padding: calc\(10px \+ var\(--safe-top\)\) calc\(15px \+ var\(--safe-inline\)\) 10px;/, 'the phone header does the same');
  assert.match(css, /\.pull-refresh \{[^}]*top: var\(--safe-top\);/, 'the pull-to-refresh pill clears the island too');
});

test('the quick category bar sticks under the header, not over it', () => {
  assert.match(css, /\.quick-category-bar \{\n  position: sticky;\n  top: calc\(78px \+ var\(--safe-top\)\);/, 'on desktop it parks below the header');
  assert.match(css, /\.quick-category-bar \{ top: calc\(64px \+ var\(--safe-top\)\); padding: 7px calc\(16px \+ var\(--safe-inline\)\); gap: 7px; \}/, 'and on the phone below the shorter header');
  assert.equal(/\.quick-category-bar \{\n  position: sticky;\n  top: 0;/.test(css), false, 'it never covers the header again');
});

test('the phone layout uses the full height of a big iPhone', () => {
  assert.match(css, /\.app-shell \{ display: block; min-height: 100dvh; \}/, 'the shell fills the tall screen');
  assert.match(css, /\.sidebar \{ position: fixed; z-index: 30; inset: auto 0 0;[\s\S]{0,220}env\(safe-area-inset-bottom, 0px\)/, 'the bottom bar keeps clear of the home indicator');
  assert.match(css, /\.main-area \{ padding-bottom: calc\(69px \+ env\(safe-area-inset-bottom, 0px\)\); \}/, 'and the content above it is not hidden behind the bar');
});
