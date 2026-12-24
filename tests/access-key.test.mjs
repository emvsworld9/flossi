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

test('a device without a key asks for it once and stays locked until it is accepted', () => {
  assert.match(app, /if \(!hasAccessKey\(\)\) \{\n    openKeyGate\(\);\n    return;/, 'init stops before any sync attempt');
  assert.match(app, /async function probeAccessKey\(candidate\)/, 'the key is tested before it is saved');
  assert.match(app, /appendAction\(url, 'ping', \{ callback: '__floosi_cb__', key: candidate/, 'the probe uses the typed key, not the stored one');
  assert.match(app, /rememberAccessKey\(value\);/, 'only a key the server accepted is saved');
  assert.match(app, /function handleUnauthorized\(\)/, 'a refused key opens the gate again');
  assert.match(app, /forgetAccessKey\(\);/, 'the refused key is dropped');
  assert.match(app, /function resumeAfterKey\(\)/, 'work resumes after the key is saved');
  assert.equal(html.includes('id="keyGate"'), true);
  assert.equal(html.includes('id="keyGateInput"'), true);
  assert.equal(html.includes('id="keyGateForm"'), true);
  assert.equal(html.includes('id="keyGateStatus"'), true);
  assert.match(css, /\.key-gate \{ position: fixed; inset: 0; z-index: 130/, 'the gate covers the app');
  assert.match(css, /\.key-gate\[hidden\] \{ display: none; \}/);
});

test('settings shows the key state and lets him replace it without clearing storage', () => {
  assert.equal(html.includes('id="accessKeyStatus"'), true);
  assert.equal(html.includes('id="changeKeyBtn"'), true);
  assert.match(app, /changeKeyBtn\.addEventListener\('click', \(\) => openKeyGate\(/);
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
