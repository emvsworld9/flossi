/* ============================================================
   شريط سحب المبلغ — منطق خالص فوق، وربط بالـ DOM تحت.

   السلم مش خط واحد: المبالغ الصغيرة بتتحرك جنيه جنيه عشان يوصل
   لـ ١٥ أو ٢٢ بالظبط، وكل ما المبلغ يكبر الخطوة تكبر معاه، فالبار
   كله بيغطي من ٥ لـ ١٠٬٠٠٠ جنيه من غير ما يحتاج مسافة عرض ضخمة.
   اللي بيتحرك في البار رقم موضع (٠–٩٥٠)، والقيمة اللي بتتحفظ هي
   نفسها اللي بتتكتب في خانة المبلغ بالظبط.
   ============================================================ */

export const SLIDER_MIN = 5;
export const SLIDER_MAX = 10000;

/* كل نطاق: من كام لكام، خطوة التقريب، وكام موضع من البار بيمثلوه. */
export const SLIDER_BANDS = [
  { from: 5, to: 50, step: 1, span: 100 },
  { from: 50, to: 200, step: 5, span: 150 },
  { from: 200, to: 1000, step: 25, span: 200 },
  { from: 1000, to: 3000, step: 100, span: 250 },
  { from: 3000, to: 10000, step: 500, span: 250 },
];

export const SLIDER_POSITIONS = SLIDER_BANDS.reduce((total, band) => total + band.span, 0);

const amountFormat = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

export function formatAmount(value) {
  const numeric = Number(value);
  return amountFormat.format(Number.isFinite(numeric) ? numeric : 0);
}

/* موضع البار ← المبلغ. النتيجة دايمًا رقم مقرّب على خطوة نطاقه. */
export function amountForPosition(position) {
  const point = clamp(Number(position) || 0, 0, SLIDER_POSITIONS);
  if (point <= 0) return SLIDER_MIN;
  let start = 0;
  for (const band of SLIDER_BANDS) {
    if (point <= start + band.span) {
      const ratio = (point - start) / band.span;
      const raw = band.from + ratio * (band.to - band.from);
      const snapped = band.from + Math.round((raw - band.from) / band.step) * band.step;
      return clamp(snapped, band.from, band.to);
    }
    start += band.span;
  }
  return SLIDER_MAX;
}

/* المبلغ ← موضع البار. بنقرب على أقرب موضع بيطلع نفس الرقم أو أقرب واحد له،
   عشان اللي بيكتب ٢٥٠ يلاقي المقبض في مكانه بالظبط، واللي بيكتب ٢٥٣ يلاقيه
   جنبه من غير ما الرقم اللي كتبه يتغير. */
export function positionForAmount(amount) {
  const value = Number(amount);
  if (!Number.isFinite(value) || value <= SLIDER_MIN) return 0;
  if (value >= SLIDER_MAX) return SLIDER_POSITIONS;
  let low = 0;
  let high = SLIDER_POSITIONS;
  while (low < high) {
    const mid = Math.floor((low + high) / 2);
    if (amountForPosition(mid) >= value) high = mid; else low = mid + 1;
  }
  const below = Math.max(0, low - 1);
  const distance = Math.abs(amountForPosition(low) - value);
  const distanceBelow = Math.abs(amountForPosition(below) - value);
  return distanceBelow < distance ? below : low;
}

/* بيربط شريط السحب بخانة المبلغ في الاتجاهين:
   - سحب البار بيكتب المبلغ المقرّب في الخانة (الخانة هي مصدر الحقيقة للحفظ).
   - كتابة رقم في الخانة بتحرك المقبض من غير ما تلمس الرقم المكتوب.
   أثناء السحب بنحدّث الحاجة الشكلية بس (الرقم والمقبض)، والحسابات التقيلة
   (سقف الفئة والرصيد) بتستنى لما صباعه يتشال — كده الشيت ما بيرتعشش تحت
   إيده والشريط يفضل سموز، والقيمة اللي بتتحفظ هي آخر رقم ظاهر في الخانة. */
export function createAmountSlider({ input, range, bubble, root, onChange, currency = 'ج.م' } = {}) {
  const empty = { syncFromInput() {}, sync() {}, flush() {}, destroy() {} };
  if (!input || !range || typeof window === 'undefined') return empty;

  const surface = root || range.parentElement;
  const dialog = surface?.closest?.('dialog') || null;
  let frame = 0;
  let dirty = false;
  let active = false;

  const position = () => clamp(Number(range.value) || 0, 0, SLIDER_POSITIONS);
  const fieldValue = () => {
    const raw = String(input.value ?? '').trim();
    return raw === '' ? null : Number(raw);
  };

  function paint() {
    frame = 0;
    const point = position();
    const amount = amountForPosition(point);
    surface?.style.setProperty('--pct', (point / SLIDER_POSITIONS).toFixed(4));
    range.setAttribute('aria-valuetext', `${formatAmount(amount)} ${currency}`);
    if (bubble) {
      const typed = fieldValue();
      bubble.textContent = formatAmount(typed === null ? amount : typed);
    }
  }

  function schedule() {
    if (frame) return;
    frame = typeof requestAnimationFrame === 'function' ? requestAnimationFrame(paint) : (paint(), 0);
  }

  /* اللي بيتنادى لما المبلغ يستقر: بعد ما يشيل صباعه أو يسيب زرار الكيبورد. */
  function flush() {
    if (!dirty) return;
    dirty = false;
    const amount = fieldValue();
    onChange?.(amount === null ? SLIDER_MIN : amount);
  }

  /* السحب: البار هو اللي بيحدد المبلغ، والخانة بتتكتب بالقيمة المقرّبة نفسها. */
  function fromSlider() {
    const amount = amountForPosition(position());
    const next = String(amount);
    if (input.value !== next) {
      input.value = next;
      dirty = true;
    }
    schedule();
  }

  /* الكتابة: المقبض بيتحرك للمكان الجديد، والرقم المكتوب بيفضل زي ما هو. */
  function syncFromInput() {
    const typed = fieldValue();
    range.value = String(positionForAmount(typed === null ? SLIDER_MIN : typed));
    dirty = false;
    schedule();
  }

  /* الشيت نفسه بيتثبت على طوله طول ما هو بيسحب، عشان أي تحذير يظهر أو يختفي
     ما يزقّش الشريط من تحت صباعه. */
  function freezeSheet() {
    if (!dialog || dialog.style.height) return;
    const height = Math.round(dialog.getBoundingClientRect().height);
    if (height > 0) {
      dialog.style.height = `${height}px`;
      dialog.classList.add('is-slider-dragging');
    }
  }
  function releaseSheet() {
    if (!dialog || !dialog.style.height) return;
    dialog.style.height = '';
    dialog.classList.remove('is-slider-dragging');
  }

  function setActive(next) {
    if (active === next) return;
    active = next;
    surface?.classList.toggle('is-active', active);
    if (active) {
      // كيبورد الأرقام بيتقفل مع بداية السحب عشان الشريط يبان كله تحت الإيد.
      try { input.blur(); } catch { /* مش مهم */ }
    }
  }

  /* التثبيت مع السحب بالإيد بس: الكيبورد محتاج الشيت يتحرك مع التحذيرات. */
  const onPointerDown = () => { setActive(true); freezeSheet(); };
  const onPointerUp = () => { setActive(false); releaseSheet(); flush(); };
  const onRangeInput = () => fromSlider();
  const onRangeChange = () => { fromSlider(); flush(); };
  const onFieldInput = () => syncFromInput();
  const onKeyUp = () => flush();
  const onFocus = () => setActive(true);
  const onBlur = () => { setActive(false); flush(); };

  range.addEventListener('pointerdown', onPointerDown);
  range.addEventListener('input', onRangeInput);
  range.addEventListener('change', onRangeChange);
  range.addEventListener('keyup', onKeyUp);
  range.addEventListener('focus', onFocus);
  range.addEventListener('blur', onBlur);
  document.addEventListener('pointerup', onPointerUp);
  document.addEventListener('pointercancel', onPointerUp);
  input.addEventListener('input', onFieldInput);

  return {
    syncFromInput,
    sync: syncFromInput,
    flush,
    destroy() {
      range.removeEventListener('pointerdown', onPointerDown);
      range.removeEventListener('input', onRangeInput);
      range.removeEventListener('change', onRangeChange);
      range.removeEventListener('keyup', onKeyUp);
      range.removeEventListener('focus', onFocus);
      range.removeEventListener('blur', onBlur);
      document.removeEventListener('pointerup', onPointerUp);
      document.removeEventListener('pointercancel', onPointerUp);
      input.removeEventListener('input', onFieldInput);
      releaseSheet();
      if (frame) cancelAnimationFrame(frame);
    },
  };
}
