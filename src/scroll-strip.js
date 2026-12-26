/* ============================================================
   شريط بيتسحب بالعرض — شريط الفئات في التسجيل السريع.

   المشكلة الأصلية: الشريط كان بيتحرك مع لمسة الموبايل بس، وأول ما يوصل
   لآخره على اليمين كان بيلزق ومفيش طريقة ترجع منه، والماوس على اللابتوب
   مكانش بيحركه خالص. هنا بقى:
   - سحب بالإيد (ماوس أو قلم) في الاتجاهين، واللمس بيفضل سكرول طبيعي بسموث.
   - موضع الشريط بيفضل زي ما هو لما محتواه يتعاد رسمه (مش بيرجع لأوله).
   - طرف الشريط اللي فيه حاجة مخبية بيتلاشى شوية، فتعرف إن فيه كمان.
   ============================================================ */

/* حالة الشريط: هو محتاج سكرول؟ وهو واقف على أوله ولا آخره؟
   في RTL السكرول بيمشي في السالب، عشان كده الاتجاه بيفرق في الحساب. */
export function scrollState({ scrollLeft = 0, scrollWidth = 0, clientWidth = 0, rtl = true } = {}) {
  const max = Math.max(0, Number(scrollWidth) - Number(clientWidth));
  const left = Number(scrollLeft) || 0;
  const scrollable = max > 1;
  const atStart = !scrollable || (rtl ? left >= -1 : left <= 1);
  const atEnd = !scrollable || (rtl ? left <= -max + 1 : left >= max - 1);
  return { max, scrollable, atStart, atEnd };
}

/* الشريط بيلبس كلاسات الطرفين عشان التلاشي يبان في الناحية الصح. */
export function mountScrollStrip(element) {
  if (!element || typeof window === 'undefined') return { refresh() {}, scrollChipIntoView() {}, destroy() {} };

  const style = window.getComputedStyle?.(element);
  const rtl = (style?.direction || 'rtl') === 'rtl';
  let dragging = false;
  let dragStart = 0;
  let dragLast = 0;
  let dragMoved = 0;
  let suppressClick = false;
  let frame = 0;

  function paintEdges() {
    frame = 0;
    const state = scrollState({
      scrollLeft: element.scrollLeft, scrollWidth: element.scrollWidth,
      clientWidth: element.clientWidth, rtl,
    });
    /* التلاشي بيظهر بس لو فيه حاجة مخبية بجد. لو الفرق كام بكسل بس،
       التلاشي بيدّي إحساس إن آخر فئة مقطوعة من غير داعي. */
    const meaningful = state.max > 24;
    element.classList.toggle('is-scrollable', state.scrollable);
    element.classList.toggle('has-more-start', meaningful && !state.atStart);
    element.classList.toggle('has-more-end', meaningful && !state.atEnd);
  }

  function refresh() {
    if (frame) return;
    frame = typeof requestAnimationFrame === 'function' ? requestAnimationFrame(paintEdges) : (paintEdges(), 0);
  }

  /* السحب بالماوس/القلم بس. اللمس بيفضل سكرول المتصفح عشان السموث والزخم. */
  function onPointerDown(event) {
    if (event.pointerType === 'touch' || event.button !== 0) return;
    dragging = true;
    dragStart = dragLast = event.clientX;
    dragMoved = 0;
    suppressClick = false;
    try { element.setPointerCapture(event.pointerId); } catch { /* مش مهم */ }
    element.classList.add('is-dragging');
  }

  function onPointerMove(event) {
    if (!dragging) return;
    const dx = event.clientX - dragLast;
    dragLast = event.clientX;
    dragMoved = Math.max(dragMoved, Math.abs(event.clientX - dragStart));
    if (!dx) return;
    event.preventDefault();
    // سحب المحتوى لليمين بيرجّع للبداية، وده معناه إشارة مختلفة في RTL.
    element.scrollBy({ left: rtl ? dx : -dx, behavior: 'auto' });
    refresh();
  }

  function endDrag(event) {
    if (!dragging) return;
    dragging = false;
    suppressClick = dragMoved > 6;
    element.classList.remove('is-dragging');
    try { if (event?.pointerId !== undefined) element.releasePointerCapture(event.pointerId); } catch { /* مش مهم */ }
    refresh();
  }

  /* بعد سحبة مش ضغطة: الضغطة اللي بتيجي في آخر السحب مش بتفتح الفئة. */
  function onClick(event) {
    if (!suppressClick) return;
    suppressClick = false;
    event.preventDefault();
    event.stopPropagation();
  }

  /* الفئة اللي بيتسجل عليها تتحرك لوحدها جوه الشريط لو كانت برّه. */
  function scrollChipIntoView(chip) {
    if (!chip || typeof chip.scrollIntoView !== 'function') return;
    const left = chip.offsetLeft;
    const right = left + chip.offsetWidth;
    const visibleStart = element.scrollLeft + (rtl ? -element.clientWidth : 0);
    const visibleEnd = visibleStart + element.clientWidth;
    if (left < visibleStart || right > visibleEnd) {
      chip.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' });
    }
    refresh();
  }

  element.addEventListener('pointerdown', onPointerDown);
  element.addEventListener('pointermove', onPointerMove);
  element.addEventListener('pointerup', endDrag);
  element.addEventListener('pointercancel', endDrag);
  element.addEventListener('click', onClick, true);
  element.addEventListener('scroll', refresh, { passive: true });
  window.addEventListener('resize', refresh);
  refresh();

  return {
    refresh,
    scrollChipIntoView,
    destroy() {
      element.removeEventListener('pointerdown', onPointerDown);
      element.removeEventListener('pointermove', onPointerMove);
      element.removeEventListener('pointerup', endDrag);
      element.removeEventListener('pointercancel', endDrag);
      element.removeEventListener('click', onClick, true);
      element.removeEventListener('scroll', refresh);
      window.removeEventListener('resize', refresh);
      if (frame) cancelAnimationFrame(frame);
    },
  };
}
