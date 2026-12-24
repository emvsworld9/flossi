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

test('a newer sheet copy on another device is offered, never applied over unsynced work', () => {
  const app = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
  assert.equal(html.includes('id="remoteNote"'), true, 'the "newer on another device" line ships with the page');
  assert.equal(html.includes('id="remoteNoteLoad"'), true, 'and it lets him choose to load it');
  assert.match(app, /REMOTE_POLL_MS = \d+/);
  assert.match(app, /if \(readOutbox\(\)\) \{ showRemoteNote\(true\); return; \}/, 'unsynced changes block the automatic pull');
  assert.match(app, /document\.visibilityState === 'hidden'/, 'no polling while the tab is hidden');
  assert.match(app, /remotePollDelay \* 2/, 'a failed poll backs off');
  assert.match(app, /syncQueue\?\.isRunning\(\) \|\| sheetLoadInFlight/, 'no poll while a sync or load is in flight');
});

test('every module import carries the build stamp so a cached module cannot pair with a new app.js', () => {
  for (const file of ['app.js', 'extended.js', 'finance.js', 'sync-queue.js', 'datepicker.js']) {
    const source = readFileSync(new URL(`../src/${file}`, import.meta.url), 'utf8');
    for (const match of source.matchAll(/from '(\.[^']+)'/g)) {
      assert.match(match[1], new RegExp(`\\.js\\?v=${version.build}$`), `${file} imports ${match[1]} without the current build stamp`);
    }
  }
});

test('the carry rules on the budget page describe what the app actually does', () => {
  const start = html.indexOf('<ul class="rollover-rules">');
  const end = html.indexOf('</ul>', start);
  assert.ok(start > -1 && end > start, 'the rules box ships with the page');
  const rules = html.slice(start, end);
  assert.equal(rules.includes('مفيش ترحيل من يوم ليوم'), true, 'the daily carry is gone and the box says so');
  assert.equal(rules.includes('مرحّل من أيام سابقة'), false, 'no line still promises a daily carry');
  assert.equal(rules.includes('بيتضاف لسقف الأسبوع اللي بعده'), true, 'the weekly carry stays');
  assert.equal(rules.includes('مفيش حاجة بتعدّي من شهر لشهر'), true, 'nothing crosses the month line');
  assert.equal(html.includes('id="budgetDailyCarry"'), false, 'the carry row is gone from the daily facts');
  assert.equal(html.includes('واللي مش بتصرفه بيتحول لبكرة'), false, 'the page intro no longer promises a daily carry');
  const explainer = html.slice(html.indexOf('budget-explainer'), html.indexOf('budget-layout'));
  assert.equal(explainer.includes('زايد اللي فضل من الأيام اللي فاتت'), false, 'the equation at the top does not add up earlier days');
  assert.equal(explainer.includes('ناقص اللي صرفته النهارده'), true, 'it says today is the allowance minus today');
});

test('every date field opens the month calendar and stays typeable', () => {
  const app = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
  const picker = readFileSync(new URL('../src/datepicker.js', import.meta.url), 'utf8');
  assert.equal(html.includes('id="quickDate" type="date"'), true, 'quick add keeps its date field');
  assert.equal(html.includes('id="txDate" type="date"'), true, 'the add form and the edit form share this field');
  assert.match(app, /mountDatePickers\(\{ today: getCairoDate \}\)/, 'init wires the calendar up');
  assert.match(picker, /querySelectorAll\('input\[type="date"\]'\)/, 'every date field on the page is picked up');
  assert.equal(picker.includes('readOnly'), false, 'the field is never locked, so he can still type the date');
});

test('the dashboard card mixes ميزانية اليوم with the النتيجة اليومية facts in one place', () => {
  const app = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
  const start = html.indexOf('<article class="daily-hero">');
  const end = html.indexOf('</article>', start);
  const hero = html.slice(start, end);
  assert.ok(start > -1 && end > start, 'the daily card ships with the page');
  assert.equal(hero.includes('ميزانية اليوم · النتيجة اليومية'), true, 'the card names both figures');
  assert.equal(hero.includes('id="dailyWeekLine"'), true, 'the weekly line that lived on the budget page is inside the dashboard card');
  for (const id of ['dailyRemaining', 'dailySpent', 'dailyLimit', 'dailyTotalSpent', 'dailyProgress']) {
    assert.equal(hero.includes(`id="${id}"`), true, `${id} stays in the merged card`);
  }
  assert.match(app, /const weekLine = byId\('dailyWeekLine'\);/, 'the weekly line is fed from the same weekly rollover the budget page uses');
  assert.match(app, /weekLine\.hidden = !\(todayWeek && todayWeek\.hasLimit\);/, 'no weekly cap means no weekly line, not a prompt to go elsewhere');
  assert.match(app, /const todayWeek = weeklyRollover\(month\)\.current;/, 'the dashboard reads the current week');
  assert.equal(html.includes('id="budgetDailyRemaining"'), true, 'the budget page keeps its own daily result');
});

test('الإجمالي الكلي sits directly under إجمالي الأساسية on the budget page', () => {
  const app = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
  const footerStart = html.indexOf('<div class="budget-footer">');
  const footerEnd = html.indexOf('id="saveCoreBudgetBtn"', footerStart);
  const footer = html.slice(footerStart, footerEnd);
  const essential = footer.indexOf('إجمالي الأساسية');
  const grand = footer.indexOf('الإجمالي الكلي');
  assert.ok(essential > -1 && grand > essential, 'the grand total comes after the essential total');
  assert.equal(footer.includes('id="coreBudgetTotal"'), true);
  assert.equal(footer.includes('id="allBudgetTotal"'), true);
  assert.equal(footer.indexOf('id="budgetDailyPreview"') > grand, true, 'the daily limit stays beside them');
  assert.match(app, /byId\('allBudgetTotal'\)\.textContent = money\(totalBudgetedCaps\(values\)\)/, 'the grand total is the sum of every cap');
});
