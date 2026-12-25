import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const app = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const css = readFileSync(new URL('../styles.css', import.meta.url), 'utf8');

test('the key is kept on the device, and nothing in the code ships a key', () => {
  assert.match(app, /const ACCESS_KEY_STORAGE = 'floosi_access_key_v1'/);
  assert.match(app, /function storedAccessKey\(\)/);
  assert.match(app, /function rememberAccessKey\(value\)/);
  assert.match(app, /function forgetAccessKey\(\)/);
  assert.equal(/SHEETS_HARDCODED_URL\s*=\s*'[^']*key=/.test(app), false, 'the web app URL carries no key');
  assert.equal(/['"]key['"]\s*:\s*['"][A-Za-z0-9_-]{12,}['"]/.test(app), false, 'no literal key in the client');
});

test('every request the app makes carries the stored key', () => {
  const appendAction = app.slice(app.indexOf('function appendAction('), app.indexOf('function jsonp('));
  assert.match(appendAction, /target\.searchParams\.set\('key', key\)/, 'appendAction adds the key');
  assert.match(appendAction, /const key = storedAccessKey\(\)/, 'from this device');
  assert.match(app, /fetch\(appendAction\(url, 'sync'\)/, 'the sync POST goes through appendAction');
  assert.match(app, /sendBeacon\(appendAction\(state\.sheets\?\.url \|\| SHEETS_HARDCODED_URL, 'sync'\)/, 'and so does the beacon');
});

test('a device without a key opens the app anyway, and the key is only about sync', () => {
  assert.match(app, /if \(!hasAccessKey\(\)\) setConnection\('المزامنة محتاجة مفتاح الوصول/, 'a missing key is a sync status, not a wall');
  assert.equal(/openKeyGate\(\);\n    return;/.test(app), false, 'init never opens the gate by itself');
  assert.equal(/\n    openKeyGate\(\)/.test(app), false, 'nothing opens the gate on load');
  assert.match(app, /async function probeAccessKey\(candidate\)/, 'the key is tested before it is saved');
  assert.match(app, /appendAction\(url, 'ping', \{ callback: '__floosi_cb__', key: candidate/, 'the probe uses the typed key, not the stored one');
  assert.match(app, /rememberAccessKey\(value\);/, 'only a key the server accepted is saved');
  assert.match(app, /function handleUnauthorized\(\)/, 'a refused key opens the gate again');
  assert.match(app, /forgetAccessKey\(\);/, 'the refused key is dropped');
  assert.match(app, /function resumeAfterKey\(\)/, 'work resumes after the key is saved');
  assert.equal(html.includes('id="keyGate"'), true);
  assert.equal(html.includes('id="keyGateInput"'), true);
  assert.match(html, /id="keyGateInput" type="password" inputmode="numeric" pattern="\[0-9\]\*"/, 'iOS and Android are asked to show a numeric keypad');
  assert.equal(html.includes('id="keyGateForm"'), true);
  assert.equal(html.includes('id="keyGateStatus"'), true);
  assert.match(css, /\.key-gate \{ position: fixed; inset: 0; z-index: 130/, 'the gate covers the app');
  assert.match(css, /\.key-gate\[hidden\] \{ display: none; \}/);
});

test('settings shows the key state and lets him replace it without clearing storage', () => {
  assert.equal(html.includes('id="accessKeyStatus"'), true);
  assert.equal(html.includes('id="changeKeyBtn"'), true);
  assert.match(app, /changeKeyBtn\.addEventListener\('click', \(\) => \{\n    const hasKey = hasAccessKey\(\);/, 'the settings button opens the key page, in the right mode');
  assert.match(app, /\{ mode: hasKey \? 'update' : 'welcome' \}/, 'changing a key and setting one for the first time read differently');
  assert.match(app, /keyStatus\.textContent = hasAccessKey\(\)/);
});

test('a refused key is caught on every read path, not only on the first one', () => {
  for (const anchor of ['async function verifyRevision', 'async function runSheetLoad', 'async function checkRemoteChange']) {
    const start = app.indexOf(anchor);
    assert.ok(start > -1, `${anchor} must exist`);
    const body = app.slice(start, start + 2600);
    assert.match(body, /status === 'unauthorized'[\s\S]{0,120}handleUnauthorized\(\)/, `${anchor} must react to a refused key`);
  }
});

test('the gate is a welcome page, not a bare form', () => {
  const gate = html.slice(html.indexOf('<div class="key-gate"'), html.indexOf('class="toast-region"'));
  assert.match(gate, /class="key-gate-wordmark"><strong>فلوسي<\/strong>/, 'it carries the app identity');
  assert.equal(html.includes('id="keyGateEyebrow"'), true);
  assert.equal(html.includes('id="keyGateTitle"'), true);
  assert.equal(html.includes('id="keyGateLead"'), true, 'a short warm line');
  assert.match(html, /<h1 id="keyGateTitle">[^<]+<\/h1>/, 'the welcome headline is a real heading');
  assert.match(html, /id="keyGateReveal"[^>]*aria-pressed="false"/, 'the key can be revealed while typing');
  assert.match(html, /id="keyGateSubmit"[^>]*>ادخل على فلوسي</, 'the entry button speaks the app voice');
  assert.match(css, /\.key-gate-panel \{/, 'the page has its own centred layout');
  assert.match(css, /\.key-gate-cta \{/, 'a full-width primary button');
  assert.match(css, /\.key-gate\.is-refused \.key-gate-note \{/, 'a refused key is called out');
  assert.match(css, /\.key-gate-status\.is-bad \{/, 'a wrong key reads as an error');
});

test('the welcome page keeps the existing behaviour: test, then save, then resume', () => {
  assert.match(app, /function paintKeyGate\(\{ refused, mode \}\)/, 'welcome, re-key and the refused key share one layout');
  assert.match(app, /function setKeyGateStatus\(message, mode = ''\)/, 'the status line is set in one place');
  assert.match(app, /setKeyGateStatus\('بنتأكد من المفتاح…', 'checking'\)/);
  assert.match(app, /if \(!ok\) \{\n      setKeyGateStatus\('المفتاح مش مقبول/, 'a refused key is never saved');
  assert.match(app, /rememberAccessKey\(value\);\n    if \(input\) input\.value = '';/, 'only an accepted key is stored');
  assert.match(app, /keyGateReveal\.addEventListener\('click'/, 'the reveal button works');
  assert.match(app, /byId\('keyGateInput'\)\.addEventListener\('input', \(\) => setKeyGateStatus\(''\)\)/, 'typing clears the last refusal');
  assert.match(app, /input\.type = 'password';/, 'each opening starts hidden');
  assert.match(app, /if \(gate\.hidden\) return;[\s\S]{0,220}active === input \|\| \(active && gate\.contains\(active\)\)[\s\S]{0,160}input\.focus\(\{ preventScroll: true \}\)/, 'focuses the field without stealing focus from gate controls or scrolling');
});
