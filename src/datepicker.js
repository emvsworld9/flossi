/* تقويم التاريخ: أي خانة تاريخ في التطبيق بتفتح شهر كامل بالعربي من اليمين للشمال،
   فيه النهارده محدد وتنقّل بين الشهور، والقيمة اللي بتتكتب هي نفسها yyyy-mm-dd
   اللي الخانة الأصلية بتخزنها بالظبط، من غير أي تحويل توقيت.
   الخانة نفسها بتفضل type="date" زي ما هي، فلو حبّ يكتب التاريخ بإيده يقدر. */

const WEEK_START = 6; // الأسبوع في مصر بيبدأ السبت (getUTCDay: 6 = السبت)
const WEEKDAYS = ['سبت', 'حد', 'اتنين', 'تلاتا', 'أربعا', 'خميس', 'جمعة'];
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

const pad = value => String(value).padStart(2, '0');
const dateKeyOf = (year, month, day) => `${year}-${pad(month)}-${pad(day)}`;
const isDateKey = value => ISO_DATE.test(String(value || ''));

/** شبكة الشهر: أسابيع من ٧ خانات، كل خانة يوم رقم أو null لو مكان فاضي. */
export function monthGrid(monthKey) {
  const [year, month] = String(monthKey || '').split('-').map(Number);
  if (!year || !month || month < 1 || month > 12) return [];
  const days = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const offset = (new Date(Date.UTC(year, month - 1, 1)).getUTCDay() - WEEK_START + 7) % 7;
  const cells = Array.from({ length: offset }, () => null);
  for (let day = 1; day <= days; day += 1) cells.push(day);
  while (cells.length % 7 !== 0) cells.push(null);
  const weeks = [];
  for (let index = 0; index < cells.length; index += 7) weeks.push(cells.slice(index, index + 7));
  return weeks;
}

export function shiftMonth(monthKey, step) {
  const [year, month] = String(monthKey || '').split('-').map(Number);
  if (!year || !month) return String(monthKey || '');
  const date = new Date(Date.UTC(year, month - 1 + step, 1));
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}`;
}

export function monthLabel(monthKey) {
  if (!/^\d{4}-\d{2}$/.test(String(monthKey || ''))) return '';
  return new Intl.DateTimeFormat('ar-EG', { month: 'long', year: 'numeric', timeZone: 'UTC' })
    .format(new Date(`${monthKey}-01T12:00:00Z`));
}

export function mountDatePickers({ today = () => new Date().toISOString().slice(0, 10) } = {}) {
  const todayKey = () => (isDateKey(today()) ? today() : new Date().toISOString().slice(0, 10));
  let dialog = null;
  let target = null;
  let viewMonth = '';

  function build() {
    dialog = document.createElement('dialog');
    dialog.className = 'modal modal-narrow date-picker';
    dialog.dir = 'rtl';
    dialog.setAttribute('aria-label', 'اختيار التاريخ');
    // الأسهم SVG مش حروف: الحروف زي «›» بتنعكس في النص العربي، فاللي بيشاور لليمين بيتعرض شمال.
    const arrow = path => `<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="${path}" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
    dialog.innerHTML = `<div class="date-picker-head"><button type="button" class="date-picker-nav" data-date-step="-1" aria-label="الشهر اللي فات">${arrow('m9 5 7 7-7 7')}</button><strong class="date-picker-title"></strong><button type="button" class="date-picker-nav" data-date-step="1" aria-label="الشهر الجاي">${arrow('m15 5-7 7 7 7')}</button></div><div class="date-picker-weekdays">` +
      WEEKDAYS.map(name => `<span>${name}</span>`).join('') +
      '</div><div class="date-picker-grid"></div><div class="modal-actions"><button type="button" class="button button-quiet" data-date-close>إلغاء</button><button type="button" class="button button-outline" data-date-today>النهارده</button></div>';
    dialog.addEventListener('click', event => {
      const step = event.target.closest('[data-date-step]');
      if (step) {
        viewMonth = shiftMonth(viewMonth, Number(step.dataset.dateStep) || 0);
        paint();
        return;
      }
      if (event.target.closest('[data-date-close]')) { dialog.close(); return; }
      if (event.target.closest('[data-date-today]')) { pick(todayKey()); return; }
      const day = event.target.closest('[data-date-day]');
      if (day) pick(day.dataset.dateDay);
    });
    document.body.appendChild(dialog);
  }

  function paint() {
    if (!dialog) return;
    dialog.querySelector('.date-picker-title').textContent = monthLabel(viewMonth);
    const selected = isDateKey(target?.value) ? target.value : '';
    const todayValue = todayKey();
    const grid = dialog.querySelector('.date-picker-grid');
    grid.innerHTML = monthGrid(viewMonth).map(week => week.map(day => {
      if (!day) return '<span class="date-picker-blank"></span>';
      const value = `${viewMonth}-${pad(day)}`;
      const classes = ['date-picker-day'];
      if (value === todayValue) classes.push('is-today');
      if (value === selected) classes.push('is-selected');
      const label = value === todayValue ? `${day} — النهارده` : String(day);
      return `<button type="button" class="${classes.join(' ')}" data-date-day="${value}" aria-label="${label}"${value === selected ? ' aria-current="date"' : ''}>${day}</button>`;
    }).join('')).join('');
  }

  function pick(value) {
    if (!target || !isDateKey(value)) return;
    target.value = value;
    // الخانة الأصلية بتسمع change، فبنبعته عشان أي حساب مربوط بالتاريخ يتحدّث على طول.
    target.dispatchEvent(new Event('input', { bubbles: true }));
    target.dispatchEvent(new Event('change', { bubbles: true }));
    if (dialog?.open) dialog.close();
  }

  function open(input) {
    if (!dialog) build();
    target = input;
    const current = isDateKey(input.value) ? input.value : todayKey();
    viewMonth = current.slice(0, 7);
    paint();
    if (!dialog.open) dialog.showModal();
  }

  function enhance(input) {
    if (!input || input.dataset.datePicker === 'on') return;
    input.dataset.datePicker = 'on';
    const wrap = document.createElement('span');
    wrap.className = 'date-field';
    input.parentNode.insertBefore(wrap, input);
    wrap.appendChild(input);
    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'date-field-btn';
    trigger.setAttribute('aria-label', 'افتح التقويم');
    trigger.innerHTML = '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="3.5" y="5.5" width="17" height="15" rx="3" stroke="currentColor" stroke-width="1.6"/><path d="M3.5 10h17M8 3.5v3.5M16 3.5v3.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';
    wrap.appendChild(trigger);
    // دوسة على الخانة أو على أيقونة التقويم بتفتح الشهر بدل ما تفتح منتقي المتصفح.
    const openFrom = event => { event.preventDefault(); open(input); };
    trigger.addEventListener('click', openFrom);
    input.addEventListener('click', openFrom);
  }

  for (const input of document.querySelectorAll('input[type="date"]')) enhance(input);
  return { open: id => { const input = document.getElementById(id); if (input) open(input); } };
}
