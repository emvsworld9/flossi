import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const version = JSON.parse(readFileSync(new URL('../version.json', import.meta.url), 'utf8'));

test('the mobile «المزيد» menu lives outside the fixed bottom bar so nothing can clip it', () => {
  const sidebarStart = html.indexOf('<aside class="sidebar"');
  const sidebarEnd = html.indexOf('</aside>');
  const menuStart = html.indexOf('id="mobileMoreMenu"');
  assert.ok(sidebarStart > -1 && sidebarEnd > -1 && sidebarEnd < menuStart, 'the menu must come after the sidebar closes');
  assert.equal(html.slice(sidebarStart, sidebarEnd).includes('id="mobileMoreMenu"'), false);
  assert.equal(html.includes('aria-controls="mobileMoreMenu"'), true, 'the toggle still points at the menu');
});

test('the page and its assets carry one build stamp so a cached copy cannot stick', () => {
  assert.match(html, new RegExp(`href="styles\\.css\\?v=${version.build}"`));
  assert.match(html, new RegExp(`src="src/app\\.js\\?v=${version.build}"`));
  assert.equal(html.includes(`var BUILD = '${version.build}'`), true, 'index.html checks version.json against the same build');
});

test('pull-to-refresh stays a touch gesture that only starts at the top of the page', () => {
  const app = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
  assert.equal(html.includes('id="pullRefresh"'), true, 'the indicator ships with the page');
  assert.equal(app.includes('initPullToRefresh();'), true, 'init wires the gesture up');
  assert.equal(app.includes("addEventListener('touchstart'"), true);
  assert.equal(app.includes("addEventListener('mousedown'"), false, 'desktop mouse never triggers it');
  assert.match(app, /atTop\(\)/, 'a pull only counts from the very top');
  assert.equal(html.includes('overscroll-behavior'), false);
  const css = readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
  assert.match(css, /overscroll-behavior-y: contain/, 'the browser\'s own overscroll is contained, not fought');
});
