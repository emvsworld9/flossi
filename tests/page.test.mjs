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
  for (const file of ['app.js', 'extended.js', 'finance.js', 'sync-queue.js', 'datepicker.js', 'insights.js']) {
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

test('every item of النتيجة اليومية is inside the dashboard card, word for word', () => {
  const app = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
  const start = html.indexOf('<article class="daily-hero">');
  const end = html.indexOf('</article>', start);
  const hero = html.slice(start, end);
  assert.ok(start > -1 && end > start, 'the daily card ships with the page');
  assert.equal(hero.includes('ميزانية اليوم · النتيجة اليومية'), true, 'the card names both figures');
  // كل عنصر في لوحة النتيجة اليومية له نفس العنصر جوه الكارت
  const pairs = [
    ['budgetDailyRemaining', 'dailyRemaining'], ['budgetDailyDetail', 'dailyDetail'],
    ['budgetDailyAllowance', 'dailyLimit'], ['budgetDailySpentToday', 'dailySpent'],
    ['budgetDailyAllToday', 'dailyTotalSpent'], ['budgetTodayProgress', 'dailyProgress'],
    ['budgetWeekLine', 'dailyWeekLine'],
  ];
  for (const [budget, dashboard] of pairs) {
    assert.equal(html.includes(`id="${budget}"`), true, `${budget} stays on the budget page`);
    assert.equal(hero.includes(`id="${dashboard}"`), true, `${dashboard} carries ${budget} into the card`);
  }
  assert.equal(hero.includes('hidden'), false, 'nothing in the card is hidden by default');
  // نفس الجملة بالحرف: الكارت وصفحة الميزانية بياخدوها من نفس الدالة
  assert.match(app, /byId\('dailyDetail'\)\.textContent = dailyResultCopy\(rollover, money\);/, 'the card takes the daily sentence from the shared helper');
  assert.match(app, /byId\('budgetDailyDetail'\)\.textContent = dailyResultCopy\(rollover, money\);/, 'and the budget page takes the same sentence from it');
  assert.match(app, /weekLine\.textContent = weeklyLineCopy\(todayWeek, money\);/, 'the card takes the weekly line from the shared helper too');
  assert.match(app, /byId\('budgetWeekLine'\)\.textContent = weeklyLineCopy\(week, money\);/, 'so does the budget page');
  assert.equal(app.includes('weekLine.hidden = !'), false, 'the card no longer drops the weekly line when there is no cap');
  assert.match(app, /const todayWeek = weeklyRollover\(month\)\.current;/, 'the dashboard reads the current week');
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

test('خطة الشهر بقت مجموع سقوف الفئات، ومفيش خانة متوقع شهري في أي صفحة', () => {
  const app = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
  const finance = readFileSync(new URL('../src/finance.js', import.meta.url), 'utf8');
  for (const id of ['monthlyPlanInput', 'saveMonthlyPlanBtn', 'budgetMonthlyPlanInput', 'saveBudgetMonthlyPlanBtn']) {
    assert.equal(html.includes(`id="${id}"`), false, `${id} اتشالت من الصفحة`);
  }
  assert.equal(app.includes('saveMonthlyPlan'), false, 'ومفيش دالة بتحفظ خطة مكتوبة');
  const heroStart = html.indexOf('<article class="monthly-hero">');
  const heroEnd = html.indexOf('</article>', heroStart);
  const hero = html.slice(heroStart, heroEnd);
  assert.ok(heroStart > -1 && heroEnd > heroStart, 'كارت خطة الشهر فضل في الداشبورد');
  assert.equal(hero.includes('<input'), false, 'ومفيش خانة كتابة جواه');
  assert.equal(hero.includes('id="monthlyPlanTotal"'), true, 'وبيوري الخطة المحسوبة');
  assert.match(finance, /const monthlyExpected = totalBudgetedCaps\(budgetMap\)/, 'الخطة = مجموع سقوف فئاته');
  assert.match(finance, /hasExpectedMonthly = monthlyExpected > 0/, 'ومن غير سقوف مفيش خطة');
  const budgetPanel = html.slice(html.indexOf('id="budgetMonthlyPlan"'), html.indexOf('id="budgetMonthlyRemaining"'));
  assert.equal(budgetPanel.includes('<input'), false, 'صفحة الميزانية بتعرض الخطة المحسوبة من غير خانة');
});

test('tapping the screen on a phone never zooms the page in and leaves it there', () => {
  const css = readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
  const viewport = html.match(/<meta name="viewport" content="([^"]+)"/)[1];
  assert.equal(/maximum-scale|user-scalable/.test(viewport), false, 'زوم الإصبعين لازم يفضل شغال، فمفيش قفل للمقياس');
  assert.equal(viewport.includes('width=device-width'), true);

  const touchBlock = css.slice(css.indexOf('@media (max-width: 700px), (pointer: coarse)'));
  assert.ok(touchBlock.length > 0, 'في قاعدة مخصوصة للشاشات اللمس');
  assert.match(touchBlock, /font-size: 16px !important/, 'iOS بيعمل زوم لو خط الخانة أصغر من 16px');
  assert.match(touchBlock, /input:not\(\[type="hidden"\]\)/, 'كل الخانات داخلة');
  assert.match(touchBlock, /select,/, 'والقوايم كمان');
  assert.match(touchBlock, /textarea/, 'والملاحظات');
  assert.equal(touchBlock.includes('#quickAmount'), true, 'خانة المبلغ الكبيرة مستثناة لأن خطها 32px أصلاً');
  assert.match(css, /html \{ touch-action: manipulation; \}/, 'الضغط المزدوج ما يعملش زوم، والإصبعين بيفضل شغال');
  assert.match(css, /body \{ touch-action: manipulation;/, 'ونفس الحاجة على الصفحة');
});


test('ترتيب التنقل: تحليلاتي بعد النظرة العامة على طول، والمعاملات قبل الإعدادات في الآخر', () => {
  const navStart = html.indexOf('<nav class="primary-nav">');
  const navEnd = html.indexOf('</nav>', navStart);
  const nav = html.slice(navStart, navEnd);
  const order = [...nav.matchAll(/data-page="([a-z]+)"/g)].map(match => match[1]);
  assert.equal(order[0], 'dashboard');
  assert.equal(order[1], 'insights', 'تحليلاتي لازقة في النظرة العامة');
  assert.deepEqual(order.slice(-2), ['transactions', 'settings'], 'المعاملات قبل الإعدادات في الآخر');
  const menuStart = html.indexOf('id="mobileMoreMenu"');
  const menu = html.slice(menuStart, html.indexOf('</div>', menuStart));
  const menuOrder = [...menu.matchAll(/data-page="([a-z]+)"/g)].map(match => match[1]);
  assert.deepEqual(menuOrder.slice(-2), ['transactions', 'settings']);
});

test('كل رسم بياني بيرد على الوقوف واللمس برقم المكان', () => {
  const app = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
  const insights = readFileSync(new URL('../src/insights.js', import.meta.url), 'utf8');
  assert.equal(app.includes('initChartTooltips();'), true, 'التلميح بيتركب مع التطبيق');
  assert.match(app, /closest\('\[data-tip\]'\)/, 'الحدث بيتلقف من أي عنصر عليه رقم');
  assert.match(app, /'pointerdown'/, 'الإصبع بيعرض الرقم كمان مش الماوس بس');
  assert.match(insights, /class="ch-hit"/, 'مناطق التقاط على المنحنيات');
  assert.match(insights, /class="ch-slice-hit"/, 'مناطق التقاط على قطاعات الدونات');
  const css = readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
  assert.match(css, /\.chart-tip \{/);
});
