/* منتقي يوم الشهر: أرقام ١..٣١ في شبكة بدل ما يكتب الرقم بإيده.
   نفس روح تقويم التاريخ (من اليمين للشمال، دوسة تختار وتقفل)، بس أرقام بس.
   أي زر عليه data-day-picker بيفتحه، والرقم بيتكتب في الخانة اللي في data-day-input.
   اللي مش في فورم (زي سؤال الشهر الناقص) بيستخدم open() ويستقبل اليوم في onPick. */

const MAX_DAY = 31;

const pad = value => String(value).padStart(2, '0');

/** أرقام الشبكة: من ١ لآخر يوم مسموح، وبحد أقصى ٣١. */
export function dayGrid(max = MAX_DAY) {
  const limit = Math.min(MAX_DAY, Math.max(1, Math.round(Number(max) || MAX_DAY)));
  return Array.from({ length: limit }, (_, index) => index + 1);
}

/** «يوم ٥» بالنص اللي بيتكتب في الزر. */
export function dayFieldLabel(day) {
  const numeric = Math.round(Number(day));
  return Number.isInteger(numeric) && numeric >= 1 && numeric <= MAX_DAY ? `يوم ${numeric}` : 'اختار اليوم';
}

export function mountDayPicker({ document: doc = globalThis.document } = {}) {
  let dialog = null;
  let options = { value: 1, max: MAX_DAY, title: 'يوم الشهر', hint: '', onPick: null };

  function build() {
    dialog = doc.createElement('dialog');
    dialog.className = 'modal modal-narrow day-picker';
    dialog.id = 'dayPickerDialog';
    dialog.dir = 'rtl';
    dialog.setAttribute('aria-label', 'اختيار يوم الشهر');
    dialog.innerHTML = '<div class="date-picker-head"><strong class="date-picker-title"></strong><span class="day-picker-hint"></span></div>' +
      '<div class="day-picker-grid"></div>' +
      '<div class="modal-actions"><button type="button" class="button button-quiet" data-day-close>إلغاء</button></div>';
    dialog.addEventListener('click', event => {
      if (event.target.closest('[data-day-close]')) { dialog.close(); return; }
      const day = event.target.closest('[data-day-day]');
      if (day) pick(Number(day.dataset.dayDay));
    });
    doc.body.appendChild(dialog);
  }

  function paint() {
    if (!dialog) return;
    const days = dayGrid(options.max);
    dialog.querySelector('.date-picker-title').textContent = options.title || 'يوم الشهر';
    const hint = dialog.querySelector('.day-picker-hint');
    hint.textContent = options.hint || (days.length < MAX_DAY ? `من ١ لـ ${days.length}` : 'من ١ لـ ٣١');
    const selected = Math.round(Number(options.value));
    dialog.querySelector('.day-picker-grid').innerHTML = days.map(day => {
      const classes = ['day-picker-day'];
      if (day === selected) classes.push('is-selected');
      return `<button type="button" class="${classes.join(' ')}" data-day-day="${day}" aria-label="يوم ${day}"${day === selected ? ' aria-current="true"' : ''}>${day}</button>`;
    }).join('');
  }

  function pick(day) {
    const numeric = Math.round(Number(day));
    if (!Number.isInteger(numeric) || numeric < 1 || numeric > Math.min(MAX_DAY, Math.max(1, Math.round(Number(options.max) || MAX_DAY)))) return;
    const handler = options.onPick;
    if (dialog?.open) dialog.close();
    if (typeof handler === 'function') handler(numeric);
  }

  function open({ value = 1, max = MAX_DAY, title = 'يوم الشهر', hint = '', onPick = null } = {}) {
    if (!dialog) build();
    options = { value, max, title, hint, onPick };
    paint();
    if (!dialog.open) dialog.showModal();
  }

  /** الزر بيعرض الرقم اللي في خانته، وبيتحدّث كل مرة الخانة تتغير. */
  function syncLabels(root = doc) {
    for (const trigger of root.querySelectorAll('[data-day-picker]')) {
      const input = doc.getElementById(trigger.dataset.dayInput || '');
      const label = trigger.querySelector('[data-day-label]');
      if (label) label.textContent = dayFieldLabel(input ? input.value : '');
    }
  }

  function wire(root = doc) {
    for (const trigger of root.querySelectorAll('[data-day-picker]')) {
      if (trigger.dataset.dayPickerWired === 'on') continue;
      trigger.dataset.dayPickerWired = 'on';
      trigger.addEventListener('click', () => {
        const input = doc.getElementById(trigger.dataset.dayInput || '');
        open({
          value: input ? input.value : 1,
          max: Number(trigger.dataset.dayMax) || MAX_DAY,
          title: trigger.dataset.dayTitle || 'يوم الشهر',
          onPick: day => {
            if (!input) return;
            input.value = String(day);
            // الخانة الأصلية بتسمع change، فبنبعته عشان أي حساب مربوط بيها يتحدّث على طول.
            input.dispatchEvent(new Event('input', { bubbles: true }));
            input.dispatchEvent(new Event('change', { bubbles: true }));
            syncLabels(doc);
          },
        });
      });
    }
    syncLabels(root);
  }

  wire(doc);
  return { open, wire, syncLabels, close: () => { if (dialog?.open) dialog.close(); } };
}

/** التاريخ كامل بالعربي لآخر الشهر، عشان السؤال يوري اليوم اللي هيتسجل فيه. */
export function dayInMonthLabel(monthKey, day) {
  if (!/^\d{4}-\d{2}$/.test(String(monthKey || ''))) return '';
  return new Intl.DateTimeFormat('ar-EG', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
    .format(new Date(`${monthKey}-${pad(day)}T12:00:00Z`));
}
