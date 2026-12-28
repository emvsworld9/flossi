import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  DEFAULT_SCALE,
  SLIDER_POSITIONS,
  amountForPosition,
  buildScale,
  collectAmounts,
  countLabel,
  positionForAmount,
  scaleForAmounts,
  scaleForCategory,
} from '../src/amount-slider.js';
import { scrollState } from '../src/scroll-strip.js';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const css = readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
const extended = readFileSync(new URL('../src/extended.js', import.meta.url), 'utf8');
const app = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
const module = readFileSync(new URL('../src/amount-slider.js', import.meta.url), 'utf8');

/* أرقامه هو من الشيت: مواصلات ٥–١٤٠، ومشتريات ٥–٢٠٥. */
const transportAmounts = [5, 5, 5, 6, 6, 7, 7, 7.5, 8, 8, 10, 10, 12, 12, 14, 14, 15, 15, 15, 17, 17, 17, 20, 20, 23, 24, 25, 25, 27, 30, 34, 50, 60, 60, 140];
const shoppingAmounts = [5, 5, 10, 15, 15, 20, 30, 30, 45, 50, 50, 60, 85, 120, 205];

const reachable = (amount, scale) => amountForPosition(positionForAmount(amount, scale), scale) === amount;

test('مدى البار في الفئة هو مدى أرقامه هو، مش ٥ لـ ١٠٬٠٠٠', () => {
  const transport = scaleForAmounts(transportAmounts);
  assert.equal(transport.min, 5, 'أصغر حركة مواصلات سجّلها');
  assert.equal(transport.max, 140, 'أكبر حركة مواصلات سجّلها');
  const shopping = scaleForAmounts(shoppingAmounts);
  assert.equal(shopping.min, 5);
  assert.equal(shopping.max, 205);
  assert.notDeepEqual(transport.bands, shopping.bands, 'كل فئة ليها سلم مختلف');
});

test('كل مبلغ سجّله في الفئة البار بيوصله بالظبط، مش قريب منه', () => {
  for (const amounts of [transportAmounts, shoppingAmounts]) {
    const scale = scaleForAmounts(amounts);
    for (const amount of new Set(amounts)) {
      if (!Number.isInteger(amount)) continue; // نص جنيه شاذ بيتكتب في الخانة زي ما هو
      assert.equal(reachable(amount, scale), true, `المبلغ ${amount} مش موجود على البار`);
    }
  }
  // الحركة الشاذة بنص جنيه: المقبض يقف على أقرب جنيه، والرقم المكتوب ما بيتغيّرش.
  const transport = scaleForAmounts(transportAmounts);
  assert.ok([7, 8].includes(amountForPosition(positionForAmount(7.5, transport), transport)));
});

test('الخطوات كلها بجنيه كامل، وأي كسر شاذ بيتكتب في الخانة زي ما هو', () => {
  const scale = scaleForAmounts([7, 7.5, 10, 12, 15, 20]);
  for (const band of scale.bands) assert.equal(Number.isInteger(band.step), true, 'مفيش خطوات بكسر في البار');
  assert.ok([7, 8].includes(amountForPosition(positionForAmount(7.5, scale), scale)));
  assert.ok([12, 13].includes(amountForPosition(positionForAmount(12.5, scale), scale)));
});

test('السلم ماشي في اتجاه واحد وطرفيه هما أرقامه', () => {
  const scale = scaleForAmounts(transportAmounts);
  assert.equal(amountForPosition(0, scale), scale.min);
  assert.equal(amountForPosition(scale.positions, scale), scale.max);
  let previous = 0;
  for (let position = 0; position <= scale.positions; position += 1) {
    const amount = amountForPosition(position, scale);
    assert.ok(amount >= previous, 'البار لازم يمشي في اتجاه واحد');
    previous = amount;
  }
  assert.ok(scale.positions >= 30, 'البار محتاج وقفات كفاية عشان الصباع يتحكم فيه');
});

test('فئة سجلها قليل أو فاضي برضه ليها بار شغال', () => {
  const single = scaleForAmounts([100]);
  assert.ok(single.positions >= 10, 'فئة فيها حركة واحدة مش بار ميت');
  assert.ok(single.max > single.min);
  assert.equal(reachable(100, single), true);
  const empty = scaleForAmounts([]);
  assert.equal(empty.source, 'default');
  assert.equal(empty.min, DEFAULT_SCALE.min);
  assert.equal(empty.max, DEFAULT_SCALE.max);
  assert.ok(empty.positions > 100);
});

test('السلم بيتحسب من حركات الفئة، ولو مفيش يرجع لحركات النوع كله', () => {
  const transactions = [
    { type: 'expense', catKey: 'bus', amount: 7 },
    { type: 'expense', catKey: 'bus', amount: 15 },
    { type: 'expense', catKey: 'bus', amount: 20 },
    { type: 'expense', catKey: 'bus', amount: 17 },
    { type: 'expense', catKey: 'food', amount: 90 },
    { type: 'expense', catKey: 'food', amount: 120 },
    { type: 'income', catKey: 'bus', amount: 4000 },
  ];
  const bus = scaleForCategory({ transactions, type: 'expense', categoryKey: 'bus' });
  assert.equal(bus.source, 'category');
  assert.equal(bus.samples, 4);
  assert.equal(bus.min, 7);
  assert.equal(bus.max, 20);
  // فئة جديدة ملهاش حركات: المدى من حركات المصروف كلها، مش رقم مخترع.
  const fresh = scaleForCategory({ transactions, type: 'expense', categoryKey: 'new' });
  assert.equal(fresh.source, 'type');
  assert.equal(fresh.min, 7);
  assert.equal(fresh.max, 120);
  // الدخل بيتحسب من الدخل بس، حتى لو نفس الفئة.
  const income = scaleForCategory({ transactions, type: 'income', categoryKey: 'bus' });
  assert.ok(income.max >= 4000, 'مدى الدخل لازم يغطي الدخل اللي سجّله');
  assert.equal(reachable(4000, income), true);
  assert.equal(scaleForCategory({ transactions: [], type: 'expense', categoryKey: 'bus' }).source, 'default');
});

test('مبالغ الفئة بتتجمع بالنوع والمفتاح، والعملة بتتحول', () => {
  const transactions = [
    { type: 'expense', catKey: 'bus', amount: 10, currency: 'EGP' },
    { type: 'expense', catKey: 'bus', amount: 2, currency: 'USD' },
    { type: 'expense', cat: 'bus', amount: 30 },
    { type: 'expense', catKey: 'food', amount: 40 },
    { type: 'income', catKey: 'bus', amount: 50 },
  ];
  const convert = (amount, currency) => currency === 'USD' ? Number(amount) * 50 : Number(amount);
  assert.deepEqual(collectAmounts(transactions, { type: 'expense', categoryKey: 'bus', convert }), [10, 100, 30]);
  assert.deepEqual(collectAmounts(transactions, { type: 'expense', categoryKey: '', convert }), [10, 100, 30, 40]);
});

test('العدد بيتقرا بالعربي الصح', () => {
  assert.equal(countLabel(1), 'حركة واحدة');
  assert.equal(countLabel(2), 'حركتين');
  assert.equal(countLabel(5), '5 حركات');
  assert.equal(countLabel(175), '175 حركة');
});

test('كل بار في الصفحة معاه سطر بيقول المدى جه منين', () => {
  for (const [range, hint] of [['quickAmountRange', 'quickAmountHint'], ['txAmountRange', 'txAmountHint']]) {
    assert.ok(html.includes(`id="${hint}"`), `${hint} مش موجود في الصفحة`);
    assert.match(html, new RegExp(`id="${range}" type="range" min="0" max="${SLIDER_POSITIONS}"`), 'أقصى موضع في البار لازم يطابق السلم');
  }
  assert.match(module, /function setScale\(next\)[\s\S]{0,600}hint\.textContent/, 'السطر بيتحدّث مع المدى');
  assert.match(extended, /المدى من \$\{countLabel\(scale\.samples\)\} في «\$\{name\}»/, 'التسجيل السريع بيقول المدى من كام حركة في الفئة');
  assert.match(app, /function txSliderHint\(scale\)/, 'فورم الحركة بيقول نفس الحكاية');
});

test('تغيير الفئة أو النوع في الفورمين بيغيّر المدى', () => {
  assert.match(extended, /event\.target\.id === 'quickCategory'\) \{ syncQuickSliderScale\(\)/, 'التسجيل السريع بيتابع الفئة');
  assert.match(extended, /function setQuickType\(type\)[\s\S]{0,1200}syncQuickSliderScale\(\)/, 'ويتابع النوع');
  assert.match(app, /function toggleTransactionFields\(\)[\s\S]{0,900}syncTxSliderScale\(\)/, 'فورم الحركة بيتابع النوع');
  assert.match(app, /\['txCategory', 'txType'\]/, 'وفورم الحركة بيتابع الفئة');
});

/* ---- شريط الفئات: سحب في الاتجاهين ---- */

test('شريط الفئات بيتسحب بالعرض في الاتجاهين، ومش بيلزق على طرف', () => {
  assert.match(css, /\.quick-category-bar \{[\s\S]{0,900}overflow-x: auto/, 'الشريط بيتسحب بالعرض');
  assert.match(css, /\.quick-category-bar\.is-dragging \{[^}]*cursor: grabbing/, 'السحب بالإيد ليه مؤشر');
  assert.match(css, /\.quick-category-bar\.has-more-start \{[^}]*mask-image/, 'الطرف اللي فيه حاجة مخبية بيتلاشى');
  assert.match(css, /\.quick-category-bar\.has-more-end \{[^}]*mask-image/);
  // اللمس لازم يفضل سكرول طبيعي في الاتجاهين، مش محبوس على محور واحد.
  assert.equal(/\.quick-category-bar \{[^}]*touch-action: pan-x;/.test(css), false, 'touch-action: pan-x بيمنع سكرول الصفحة من فوق الشريط');
});

test('الشريط بيرجع زي ما كان بعد ما محتواه يتعاد رسمه', () => {
  assert.match(extended, /const scrollLeft = target\.scrollLeft;/, 'موضع الشريط بيتقفل قبل الرسم');
  assert.match(extended, /target\.scrollLeft = scrollLeft;/, 'وبيرجع بعد الرسم');
  assert.match(extended, /mountScrollStrip\(\$\('quickCategoryBar'\)\)/, 'الشريط بيتركّب مع سحب بالإيد');
});

test('حالة الشريط في RTL: البداية على اليمين والنهاية في السالب', () => {
  const start = scrollState({ scrollLeft: 0, scrollWidth: 600, clientWidth: 300, rtl: true });
  assert.equal(start.scrollable, true);
  assert.equal(start.atStart, true);
  assert.equal(start.atEnd, false);
  const middle = scrollState({ scrollLeft: -150, scrollWidth: 600, clientWidth: 300, rtl: true });
  assert.equal(middle.atStart, false);
  assert.equal(middle.atEnd, false);
  const end = scrollState({ scrollLeft: -300, scrollWidth: 600, clientWidth: 300, rtl: true });
  assert.equal(end.atEnd, true);
  assert.equal(end.atStart, false);
  const ltr = scrollState({ scrollLeft: 0, scrollWidth: 600, clientWidth: 300, rtl: false });
  assert.equal(ltr.atStart, true);
  const fits = scrollState({ scrollLeft: 0, scrollWidth: 280, clientWidth: 300, rtl: true });
  assert.equal(fits.scrollable, false);
  assert.equal(fits.atStart, true);
  assert.equal(fits.atEnd, true);
});

test('السحب لتحديث الصفحة مش بيمسك السحبة العرضية ولا يلزق الشريط', () => {
  assert.match(app, /insideHorizontalScroller/, 'السحب من فوق الشريط بيتسيب للمتصفح');
  assert.match(app, /sideways > Math\.abs\(delta\)/, 'السحبة العرضية مش بتتحسب سحب لتحديث');
  assert.match(app, /const startX = 0|let startX = 0/, 'بداية اللمسة بتتسجل بالعرض كمان');
});
