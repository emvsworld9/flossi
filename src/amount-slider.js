/* ============================================================
   شريط سحب المبلغ — منطق خالص فوق، وربط بالـ DOM تحت.

   السلم مش رقم واحد ثابت: كل فئة ليها مداها من حركاته هو.
   المواصلات اللي بيدفع فيها ٧ و١٥ و٢٠ بتبقى من أرخص رقم سجّله
   لأغلى رقم سجّله، مش من ٥ لـ ١٠٬٠٠٠. وجوّه المدى نفسه، المبالغ
   الصغيرة بتتحرك جنيه جنيه عشان يوصل لـ ١٧ بالظبط، وكل ما المبلغ
   يكبر الخطوة تكبر معاه فالبار يفضل عملي على شاشة موبايل.
   اللي بيتحرك في البار رقم موضع، والقيمة اللي بتتحفظ هي نفسها
   اللي بتتكتب في خانة المبلغ بالظبط.
   ============================================================ */

const amountFormat = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

export function formatAmount(value) {
  const numeric = Number(value);
  return amountFormat.format(Number.isFinite(numeric) ? numeric : 0);
}

/* نطاقات السلم: لحد كام، وبخطوة قد إيه. الأرقام الصغيرة جنيه جنيه،
   والكبيرة بتتدرّج عشان البار يفضل فيه مسافة معقولة للصبع. */
const TIERS = [
  { upto: 50, step: 1 },
  { upto: 300, step: 5 },
  { upto: 1500, step: 25 },
  { upto: 10000, step: 100 },
  { upto: Infinity, step: 500 },
];

/* أرقام مستديرة بيتقراها بالساهل: ١٥ و٢٥ و١٥٠ و٤٠٠ مش ٣٣ و٤١٧. */
const NICE = [1, 2, 5, 10, 15, 20, 25, 30, 50, 75, 100, 150, 200, 250, 300, 400, 500, 750,
  1000, 1500, 2000, 2500, 3000, 4000, 5000, 7500, 10000, 15000, 20000, 25000, 50000];

function niceCeil(value) {
  const numeric = Math.max(1, Number(value) || 1);
  return NICE.find(step => step >= numeric) ?? Math.ceil(numeric / 1000) * 1000;
}

function niceFloor(value) {
  const numeric = Math.max(1, Number(value) || 1);
  let found = 1;
  for (const step of NICE) {
    if (step > numeric) break;
    found = step;
  }
  return found;
}

/* سلم من رقمين: من كام لكام، ومقسّم نطاقات خطواتها بتكبر مع المبلغ.
   الخطوات كلها بجنيه كامل: البار بيتحرك بأرقام مقروءة، وأي كسر بيكتبه
   في الخانة بيفضل زي ما هو والمقبض بس بيقف على أقرب جنيه. */
export function buildScale(min, max) {
  let from = Math.max(1, Math.round(Number(min) || 1));
  let to = Math.round(Number(max) || 0);
  if (!Number.isFinite(to) || to <= from) to = from + 1;
  const bands = [];
  for (const tier of TIERS) {
    if (from >= to) break;
    if (tier.upto <= from) continue;
    const end = Math.min(to, tier.upto);
    const step = tier.step;
    const span = Math.floor((end - from) / step);
    if (span < 1) continue;
    const bandEnd = from + span * step;
    bands.push({ from, to: bandEnd, step, span });
    from = bandEnd;
  }
  /* أي باقي مش مضاعف لخطوة النطاق الأخير بيتغطى بخطوة ١، عشان آخر رقم
     في المدى (اللي هو أكبر حركة سجّلها) يبقى على البار بالظبط. */
  if (from < to) {
    const rest = to - from;
    const step = rest <= 20 ? 1 : niceCeil(rest / 20);
    const span = Math.floor(rest / step);
    if (span >= 1) {
      bands.push({ from, to: from + span * step, step, span });
      from += span * step;
    }
    if (from < to) bands.push({ from, to, step: 1, span: to - from });
  }
  const positions = bands.reduce((total, band) => total + band.span, 0);
  return { min: bands[0]?.from ?? Math.max(1, Math.round(Number(min) || 1)), max: bands[bands.length - 1]?.to ?? to, bands, positions };
}

/* السلم الافتراضي: لو فئة جديدة لسه مفيش فيها أي حركة. */
export const DEFAULT_SCALE = buildScale(5, 10000);
export const SLIDER_MIN = DEFAULT_SCALE.min;
export const SLIDER_MAX = DEFAULT_SCALE.max;
export const SLIDER_BANDS = DEFAULT_SCALE.bands;
export const SLIDER_POSITIONS = DEFAULT_SCALE.positions;

/* موضع البار ← المبلغ. النتيجة دايمًا رقم مقرّب على خطوة نطاقه. */
export function amountForPosition(position, scale = DEFAULT_SCALE) {
  const active = scale?.bands?.length ? scale : DEFAULT_SCALE;
  const total = active.positions;
  const point = clamp(Math.round(Number(position) || 0), 0, total);
  if (point <= 0) return active.min;
  let start = 0;
  for (const band of active.bands) {
    if (point <= start + band.span) {
      const ratio = (point - start) / band.span;
      const raw = band.from + ratio * (band.to - band.from);
      const snapped = band.from + Math.round((raw - band.from) / band.step) * band.step;
      return clamp(snapped, band.from, band.to);
    }
    start += band.span;
  }
  return active.max;
}

/* المبلغ ← موضع البار. بنقرب على أقرب موضع بيطلع نفس الرقم أو أقرب واحد له،
   عشان اللي بيكتب ٢٥٠ يلاقي المقبض في مكانه بالظبط، واللي بيكتب ٢٥٣ يلاقيه
   جنبه من غير ما الرقم اللي كتبه يتغير. */
export function positionForAmount(amount, scale = DEFAULT_SCALE) {
  const active = scale?.bands?.length ? scale : DEFAULT_SCALE;
  const value = Number(amount);
  if (!Number.isFinite(value) || value <= active.min) return 0;
  if (value >= active.max) return active.positions;
  let low = 0;
  let high = active.positions;
  while (low < high) {
    const mid = Math.floor((low + high) / 2);
    if (amountForPosition(mid, active) >= value) high = mid; else low = mid + 1;
  }
  const below = Math.max(0, low - 1);
  const distance = Math.abs(amountForPosition(low, active) - value);
  const distanceBelow = Math.abs(amountForPosition(below, active) - value);
  return distanceBelow < distance ? below : low;
}

/* سلم من الأرقام اللي هو سجّلها فعلًا: من أصغر حركة لأكبر حركة.
   السجل القصير (أقل من ٤ حركات) بيتوسّع حوالي أرقامه بدل ما البار يبقى
   واقف على رقم واحد ومفيش فيه حاجة يتحرك فيها. */
export function scaleForAmounts(amounts = [], { fallback = DEFAULT_SCALE } = {}) {
  const values = (Array.isArray(amounts) ? amounts : [])
    .map(value => Number(value))
    .filter(value => Number.isFinite(value) && value > 0);
  if (!values.length) return { ...fallback, samples: 0, source: 'default' };
  const low = Math.min(...values);
  const high = Math.max(...values);
  const spread = high - low;
  const widen = values.length < 4 || spread < Math.max(2, low * 0.15);
  if (!widen) return { ...buildScale(low, high), samples: values.length, source: 'category' };
  /* سجل قصير: بنوسّع حوالي أرقامه (تحت بـ ٠٫٦ وفوق بـ ١٫٦) بأرقام مستديرة،
     عشان البار يبقى فيه مساحة يتحرك فيها من غير ما يبقى مفتوح للآخر. */
  const from = niceFloor(Math.max(1, low * 0.6));
  const to = niceCeil(high * 1.6);
  return { ...buildScale(from, Math.max(from + 1, to)), samples: values.length, source: 'category' };
}

/* مبالغ الحركات بنوعها وفئتها، محوّلة للجنيه. */
export function collectAmounts(transactions = [], { type = 'expense', categoryKey = '', convert = value => Number(value) || 0 } = {}) {
  const wantedType = String(type || '');
  const wantedKey = String(categoryKey || '');
  const amounts = [];
  for (const transaction of Array.isArray(transactions) ? transactions : []) {
    if (!transaction || String(transaction.type || '') !== wantedType) continue;
    if (wantedKey && String(transaction.catKey || transaction.cat || transaction.category || '') !== wantedKey) continue;
    const amount = Number(convert(transaction.amount, transaction.currency || 'EGP'));
    if (Number.isFinite(amount) && amount > 0) amounts.push(amount);
  }
  return amounts;
}

/* سلم الفئة: حركات الفئة دي الأول، ولو مفيش، حركات النوع كله،
   ولو مفيش خالص، السلم الافتراضي. */
export function scaleForCategory({ transactions = [], type = 'expense', categoryKey = '', convert } = {}) {
  const own = categoryKey ? collectAmounts(transactions, { type, categoryKey, convert }) : [];
  if (own.length) return scaleForAmounts(own);
  const typeWide = collectAmounts(transactions, { type, convert });
  if (typeWide.length) return { ...scaleForAmounts(typeWide), source: 'type' };
  return { ...DEFAULT_SCALE, samples: 0, source: 'default' };
}

/* «١٧٥ حركة» بتتقرا صح: حركة واحدة، حركتين، ٣–١٠ حركات، وبعد كده حركة. */
export function countLabel(count) {
  const numeric = Math.max(0, Math.round(Number(count) || 0));
  if (numeric === 1) return 'حركة واحدة';
  if (numeric === 2) return 'حركتين';
  if (numeric <= 10) return `${numeric} حركات`;
  return `${numeric} حركة`;
}

/* بيربط شريط السحب بخانة المبلغ في الاتجاهين:
   - سحب البار بيكتب المبلغ المقرّب في الخانة (الخانة هي مصدر الحقيقة للحفظ).
   - كتابة رقم في الخانة بتحرك المقبض من غير ما تلمس الرقم المكتوب.
   أثناء السحب بنحدّث الحاجة الشكلية بس (الرقم والمقبض)، والحسابات التقيلة
   (سقف الفئة والرصيد) بتستنى لما صباعه يتشال — كده الشيت ما بيرتعشش تحت
   إيده والشريط يفضل سموز، والقيمة اللي بتتحفظ هي آخر رقم ظاهر في الخانة.
   setScale بيغيّر مدى البار (كل فئة ليها مداها) من غير ما يلمس المبلغ المكتوب. */
export function createAmountSlider({ input, range, bubble, hint, root, onChange, onInput, currency = 'ج.م', scale = DEFAULT_SCALE, describe } = {}) {
  const empty = { syncFromInput() {}, sync() {}, flush() {}, setScale() {}, scale: () => scale, destroy() {} };
  if (!input || !range || typeof window === 'undefined') return empty;

  const surface = root || range.parentElement;
  const dialog = surface?.closest?.('dialog') || null;
  let current = scale?.bands?.length ? scale : DEFAULT_SCALE;
  let frame = 0;
  let dirty = false;
  let active = false;

  const position = () => clamp(Number(range.value) || 0, 0, current.positions);
  const fieldValue = () => {
    const raw = String(input.value ?? '').trim();
    return raw === '' ? null : Number(raw);
  };

  function paint() {
    frame = 0;
    const point = position();
    // حاجة خفيفة بتتحدّث مع كل حركة (زي رصيد المحفظة) من غير الحسابات التقيلة.
    onInput?.();
    const amount = amountForPosition(point, current);
    surface?.style.setProperty('--pct', current.positions ? (point / current.positions).toFixed(4) : '0');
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
    onChange?.(amount === null ? current.min : amount);
  }

  /* السحب: البار هو اللي بيحدد المبلغ، والخانة بتتكتب بالقيمة المقرّبة نفسها. */
  function fromSlider() {
    const amount = amountForPosition(position(), current);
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
    range.value = String(positionForAmount(typed === null ? current.min : typed, current));
    dirty = false;
    schedule();
  }

  /* مدى جديد للبار: طرفي السلم بيتكتبوا بأرقامه هو، والمقبض بيتظبط على
     المبلغ المكتوب من غير ما يتغيّر، والشرح تحت البار بيتحدّث معاه. */
  function setScale(next) {
    current = next?.bands?.length ? next : DEFAULT_SCALE;
    range.max = String(current.positions);
    range.setAttribute('aria-label', `شريط سحب المبلغ — من ${formatAmount(current.min)} لـ ${formatAmount(current.max)} ${currency}`);
    const labels = surface?.querySelectorAll?.('.amount-slider-scale span') || [];
    if (labels[0]) labels[0].textContent = formatAmount(current.min);
    if (labels[1]) labels[1].textContent = formatAmount(current.max);
    if (hint) {
      const text = typeof describe === 'function' ? String(describe(current) || '') : '';
      hint.textContent = text;
      hint.hidden = !text;
    }
    syncFromInput();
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

  setScale(current);

  return {
    syncFromInput,
    sync: syncFromInput,
    flush,
    setScale,
    scale: () => current,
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
