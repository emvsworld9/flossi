import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DRAG_THRESHOLD, dragStartDecision, scrollState } from '../src/scroll-strip.js';

test('الضغطة بالماوس مش سحبة: أقل من العتبة بيستنى، وأكتر منها بس بيبدأ سحب', () => {
  assert.equal(dragStartDecision({ pointerType: 'mouse', button: 0, distance: 0 }), 'wait', 'ضغطة عادية');
  assert.equal(dragStartDecision({ pointerType: 'mouse', button: 0, distance: DRAG_THRESHOLD }), 'wait', 'حتى عند العتبة لسه ضغطة');
  assert.equal(dragStartDecision({ pointerType: 'mouse', button: 0, distance: DRAG_THRESHOLD + 1 }), 'drag');
  assert.equal(dragStartDecision({ pointerType: 'mouse', button: 0, distance: -20 }), 'drag', 'السحب في الاتجاهين');
  assert.equal(dragStartDecision({ pointerType: 'mouse', button: 2 }), 'none', 'زرار اليمين مش شغلنا');
  assert.equal(dragStartDecision({ pointerType: 'touch', button: 0, distance: 40 }), 'native', 'اللمس سكرول المتصفح زي ما هو');
});

test('الشريط مابيمسكش المؤشر وقت الضغط، عشان الفئة تتفتح بالماوس', () => {
  const source = readFileSync(new URL('../src/scroll-strip.js', import.meta.url), 'utf8');
  const down = source.slice(source.indexOf('function onPointerDown'), source.indexOf('function onPointerMove'));
  assert.equal(down.includes('setPointerCapture'), false, 'الكابشر وقت الضغط بيحوّل هدف الـ click للشريط ومابيخليش الفئة تتفتح');
  const move = source.slice(source.indexOf('function onPointerMove'), source.indexOf('function endDrag'));
  assert.match(move, /setPointerCapture\(pointerId\)/, 'الكابشر بيبدأ مع السحبة الحقيقية بس');
  assert.match(move, /if \(decision !== 'drag'\) return;/, 'مفيش سحب قبل العتبة');
  assert.match(source, /suppressClick = true;/, 'السحبة بتلغي الضغطة اللي بعدها');
});

test('حالات السكرول زي ما هي: البداية والنهاية في RTL', () => {
  assert.deepEqual(scrollState({ scrollLeft: 0, scrollWidth: 600, clientWidth: 300 }), { max: 300, scrollable: true, atStart: true, atEnd: false });
  assert.equal(scrollState({ scrollLeft: -300, scrollWidth: 600, clientWidth: 300 }).atEnd, true);
  assert.equal(scrollState({ scrollLeft: 0, scrollWidth: 200, clientWidth: 300 }).scrollable, false);
});
