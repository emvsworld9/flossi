import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  SLIDER_BANDS,
  SLIDER_MAX,
  SLIDER_MIN,
  SLIDER_POSITIONS,
  amountForPosition,
  formatAmount,
  positionForAmount,
} from '../src/amount-slider.js';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const css = readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
const extended = readFileSync(new URL('../src/extended.js', import.meta.url), 'utf8');
const app = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
const module = readFileSync(new URL('../src/amount-slider.js', import.meta.url), 'utf8');

const allowedAmounts = () => {
  const values = [];
  for (const band of SLIDER_BANDS) {
    for (let amount = band.from; amount <= band.to; amount += band.step) values.push(amount);
  }
  return [...new Set(values)];
};

test('السلم بيغطي من ٥ لـ ١٠٬٠٠٠ من غير فجوات ولا تكرار', () => {
  assert.equal(amountForPosition(0), SLIDER_MIN);
  assert.equal(amountForPosition(SLIDER_POSITIONS), SLIDER_MAX);
  const steps = [];
  for (let position = 0; position <= SLIDER_POSITIONS; position += 1) steps.push(amountForPosition(position));
  assert.equal(steps.every((value, index) => index === 0 || value >= steps[index - 1]), true, 'البار لازم يمشي في اتجاه واحد بس');
  assert.equal(new Set(steps).size > 60, true, 'المبالغ اللي بيوصلها البار لازم تكون كتير كفاية');
});

test('كل مبلغ على السلم ليه موضع، والسحب بيرجع نفس الرقم بالظبط', () => {
  for (const amount of allowedAmounts()) {
    assert.equal(amountForPosition(positionForAmount(amount)), amount, `المبلغ ${amount} مش راجع زي ما هو`);
  }
});

test('اللي بيتحفظ هو رقم من السلم، والقيمة اللي بيكتبها بره النطاق بتتحط على الطرف', () => {
  for (let position = 0; position <= SLIDER_POSITIONS; position += 1) {
    const amount = amountForPosition(position);
    assert.equal(Number.isInteger(amount), true, `الموضع ${position} بيرجع كسر`);
    assert.equal(allowedAmounts().includes(amount), true, `الموضع ${position} بيرجع ${amount} مش من خطوات السلم`);
  }
  assert.equal(positionForAmount(0), 0);
  assert.equal(positionForAmount(-20), 0);
  assert.equal(positionForAmount(''), 0);
  assert.equal(positionForAmount(25000), SLIDER_POSITIONS);
  // الرقم اللي بيكتبه في الخانة بيفضل زي ما هو، والمقبض بس بيقرب منه.
  assert.equal(amountForPosition(positionForAmount(253)), 255);
  assert.equal(amountForPosition(positionForAmount(240)), 240);
  assert.equal(amountForPosition(positionForAmount(12.5)), 13);
});

test('المبلغ اللي بيتعرض وقت السحب مقروء', () => {
  assert.equal(formatAmount(250), '250');
  assert.equal(formatAmount(1000), '1,000');
  assert.equal(formatAmount(10000), '10,000');
  assert.equal(formatAmount(1234.5), '1,234.5');
  assert.equal(formatAmount(''), '0');
});

test('التسجيل السريع وفورم الحركة الاتنين فيهم شريط سحب مربوط بخانة المبلغ', () => {
  for (const [field, range, bubble, root] of [
    ['quickAmount', 'quickAmountRange', 'quickAmountBubble', 'quickAmountSlider'],
    ['txAmount', 'txAmountRange', 'txAmountBubble', 'txAmountSlider'],
  ]) {
    const start = html.indexOf(`id="${root}"`);
    assert.ok(start > -1, `${root} مش موجود في الصفحة`);
    const block = html.slice(start, html.indexOf('</div>\n      </div>', start));
    assert.match(block, new RegExp(`id="${range}" type="range"`), `${range} لازم يكون شريط سحب`);
    assert.match(block, new RegExp(`max="${SLIDER_POSITIONS}"`), 'أقصى موضع في البار لازم يطابق السلم');
    assert.match(block, new RegExp(`for="${range}"`), 'القيمة المعروضة مربوطة بالبار');
    assert.ok(html.indexOf(`id="${field}"`) > -1, `${field} خانة المبلغ لسه موجودة زي ما هي`);
  }
});

test('السحب بيكتب في خانة المبلغ نفسها، والخانة بتحرك المقبض', () => {
  assert.match(extended, /createAmountSlider\(\{[\s\S]{0,220}input: \$\('quickAmount'\)/, 'التسجيل السريع بيركّب الشريط');
  assert.match(app, /createAmountSlider\(\{[\s\S]{0,220}input: byId\('txAmount'\)/, 'فورم الحركة بيركّب الشريط');
  assert.match(module, /input\.value = next/, 'السحب بيكتب المبلغ المقرّب في الخانة');
  assert.equal(/const next = String\(amount\)/.test(module), true, 'المكتوب في الخانة هو نفس الرقم المقرّب اللي اتحسب');
  assert.match(module, /range\.value = String\(positionForAmount\(/, 'الكتابة في الخانة بتحرك المقبض');
});

test('السحب ما بيسحبش الصفحة معاه، والبار بيتحرك من اليمين للأكبر', () => {
  assert.match(css, /\.amount-slider-range \{[^}]*touch-action: none/, 'البار بيمسك اللمسة لنفسه');
  assert.match(css, /\.amount-slider-range \{[^}]*direction: rtl/, 'الأقل على اليمين في الواجهة العربية');
  assert.match(css, /\.amount-slider-fill \{[^}]*right: 0/, 'المتلوّن بيبدأ من اليمين');
  assert.match(css, /\.amount-slider-range::\-webkit-slider-thumb/, 'المقبض متظبط على الثيم');
});

test('الشيت بيتفتح والمقبض على المبلغ اللي فتح بيه', () => {
  assert.match(extended, /function syncQuickSliderScale\(\)[\s\S]{0,200}setScale\(/, 'التسجيل السريع بيظبط المدى والمقبض مع بعض');
  assert.match(extended, /syncQuickSliderScale\(\);[\s\S]{0,120}markQuickCategoryChip/, 'الشيت بيتفتح على مدى الفئة اللي اتفتح عليها');
  assert.match(app, /txAmountSlider\?\.syncFromInput\(\)/, 'فورم الحركة بيزامن المقبض مع المبلغ');
  assert.match(module, /function setScale\(next\)[\s\S]{0,900}syncFromInput\(\)/, 'تغيير المدى بيحرك المقبض على المبلغ المكتوب');
});

test('السحب ما بيزقّش الشيت من تحت الصباع، والتحذيرات بتستقر بعد ما يشيل إيده', () => {
  assert.match(module, /function freezeSheet\(\)/, 'الشيت بيتثبت على طوله مع بداية السحب');
  assert.match(module, /dialog\.style\.height = ''/, 'وطوله بيرجع طبيعي أول ما يسيب');
  assert.match(module, /function flush\(\)[\s\S]{0,200}onChange\?\./, 'التحديث التقيل بيتنادى مع الاستقرار');
  assert.equal(/function paint\(\)[\s\S]{0,400}onChange\?\./.test(module), false, 'الرسم نفسه ما بينادي أي حساب تقيل');
  assert.match(module, /addEventListener\('pointerup', onPointerUp\)/, 'سيب الصباع بيقفل السحب');
});
