import {
  calculateWeeklyRollover,
  calculateWealth,
  categoryMonthSpent,
  categoryPickerChoices,
  defaultQuickAddCategory,
  currentMonthKey,
  describeCategoryCap,
  getCairoDate,
  getCategories,
  getCategory,
  getCoreBudgetMap,
  getMonthWeekSlots,
  getTransactionCategoryKey,
  investmentLinkedCost,
  planInvestmentWalletMove,
  planRecurringAsks,
  planRecurringMissingDays,
  planRecurringMonth,
  planRecurringReminders,
  pruneDayMoves,
  pruneRecurringMarks,
  reconcileRecurringPostings,
  daysBetween,
  recurringDayResolution,
  normalizeUsdRate,
  convertAtRate,
  transferConversion,
  transferCredit,
  isAirtmWallet,
  isFxCashWallet,
  fxCashPosition,
  fxCurrency,
  FX_CASH_CURRENCIES,
  walletUsdRate,
  walletEgpValue,
  planDebtSettlement,
  planDebtLending,
  buildDebtHistory,
  debtHistoryTotals,
  planDebtLendingRefund,
  toEGP,
} from './finance.js?v=20270101a';
import { countLabel, createAmountSlider, scaleForCategory } from './amount-slider.js?v=20270101a';
import { mountScrollStrip } from './scroll-strip.js?v=20270101a';
import { dayGrid, dayFieldLabel } from './daypicker.js?v=20270101a';

const $ = id => document.getElementById(id);
const list = value => Array.isArray(value) ? value : [];
const today = () => getCairoDate();
const safeDate = value => /^\d{4}-\d{2}-\d{2}$/.test(String(value || '')) ? value : today();
const escapeHTML = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
const uid = prefix => `${prefix}-${globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`}`;
const round2 = value => Math.round((Number(value) || 0) * 100) / 100;

export function assignLegacyRecurringIds(items, createId = () => uid('recurring')) {
  let changed = false;
  const next = (Array.isArray(items) ? items : []).map(item => {
    if (!item || (item.id !== undefined && item.id !== null && item.id !== '')) return item;
    changed = true;
    return { ...item, id: createId(item) };
  });
  return { items: next, changed };
}

function dateOffset(dateKey, offset) {
  const date = new Date(`${dateKey}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + offset);
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}`;
}

function previousMonthKey(monthKey) {
  const [year, month] = monthKey.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 2, 1));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
}

export function mountExtendedFeatures({ getState, commitChanges, notify, money, formatDate, formatMonth, preciseFormat }) {
  let summaryDetailsOpen = false;
  let recurringIdCommitScheduled = false;
  let quickCategoryStrip = null;
  let quickAmountSlider = null;
  let debtHistoryFilter = 'all';

  const state = () => getState();
  const toast = (text, kind = 'success') => notify(text, kind);
  /* الفتح والتركيز في نفس اللمسة: iOS بيفتح كيبورد الأرقام من الإيماءة نفسها بس،
     فأي تأجيل (setTimeout أو rAF) بيخلّي الكيبورد ما يفتحش لوحده. */
  const focusNow = field => {
    if (!field || document.activeElement === field) return;
    try { field.focus({ preventScroll: true }); } catch { field.focus(); }
  };
  const convertToEGP = (amount, currency) => toEGP(Number(amount) || 0, currency, state().rates);

  /* مدى البار في التسجيل السريع: من حركاته هو في الفئة دي. */
  function quickSliderScale() {
    const type = $('quickType').value || 'expense';
    const categoryKey = (type === 'transfer' || type === 'income') ? '' : ($('quickCategory').value || '');
    return scaleForCategory({ transactions: list(state().transactions), type, categoryKey, convert: convertToEGP });
  }

  /* السطر اللي تحت البار: بيقول المدى جه منين، بأرقامه هو. */
  function quickSliderHint(scale) {
    const type = $('quickType').value || 'expense';
    const categoryKey = (type === 'transfer' || type === 'income') ? '' : ($('quickCategory').value || '');
    const name = getCategory(categoryKey, state().categories)?.name || '';
    const typeLabel = { expense: 'المصروف', income: 'الدخل', transfer: 'التحويلات', withdrawal: 'السحب' }[type] || 'المصروف';
    if (scale.source === 'category' && name) return `المدى من ${countLabel(scale.samples)} في «${name}»`;
    if (scale.source === 'type') {
      if (name) return `لسه مفيش حركات في «${name}» — المدى من ${typeLabel}`;
      if (type === 'income') return `المدى من ${countLabel(scale.samples)} دخل`;
      return `المدى من ${countLabel(scale.samples)} ${typeLabel}`;
    }
    return 'مدى مبدئي — أول ما تسجل حركات في الفئة دي هيتظبط على أرقامك';
  }

  function syncQuickSliderScale() {
    if (!quickAmountSlider?.setScale) return;
    quickAmountSlider.setScale(quickSliderScale());
    // الوصف بيقترح الفئة اللي هو واقف عليها، مش مثال ثابت.
    const type = $('quickType').value || 'expense';
    const field = $('quickDesc');
    // الدخل مالوش فئة، فمثال الوصف ميجيش من الفئة أبداً.
    if (field && type === 'expense') {
      const name = getCategory($('quickCategory').value, state().categories)?.name;
      if (name) field.placeholder = `مثال: ${name}`;
    }
  }

  const show = (id, focusId = '') => {
    const dialog = $(id);
    if (dialog && !dialog.open) dialog.showModal();
    if (focusId) focusNow($(focusId));
  };
  const close = id => { const dialog = $(id); if (dialog?.open) dialog.close(); };
  const fmtMoney = (value, currency = 'EGP') => `${money(toEGP(value, currency, state().rates))}`;
  const nativeMoney = (value, currency = 'EGP') => `${preciseFormat.format(Number(value) || 0)} ${currency}`;
  const walletFor = key => list(state().wallets).find(wallet => String(wallet.key) === String(key));
  /* عملة الدين مش لازم تكون عملة المحفظة: دين بالدولار بيتسدد من محفظة بالجنيه،
     والتحويل بسعر التطبيق. الكلمة دي بتظهر في نافذة السداد والهيستري. */
  const currencyWord = currency => {
    const code = String(currency || 'EGP').toUpperCase();
    return code === 'USD' ? 'دولار' : code === 'EGP' ? 'جنيه' : code;
  };
  const paymentWalletCurrency = (payment, fallback = 'EGP') =>
    String(payment?.walletCurrency || walletFor(payment?.wallet)?.currency || fallback || 'EGP');
  /* المحفظة الافتراضية دايمًا «الكاش» (طلب أيمن): الاسم الأول، وبعده النوع، وبعده أول محفظة.
     مش آخر محفظة اتستخدمت — هو بيغيّرها بإيده لو الحركة على محفظة تانية. */
  const walletNameOf = wallet => String(wallet?.name || '').trim();
  const defaultCashWallet = () =>
    list(state().wallets).find(wallet => !isFxCashWallet(wallet) && /كاش/.test(walletNameOf(wallet)))
    || list(state().wallets).find(wallet => !isFxCashWallet(wallet) && /^cash$/i.test(walletNameOf(wallet)))
    || list(state().wallets).find(wallet => !isFxCashWallet(wallet) && String(wallet.type || '').toLowerCase() === 'cash')
    || list(state().wallets).find(wallet => !isFxCashWallet(wallet))
    || list(state().wallets)[0]
    || null;
  const debtList = dir => dir === 'owe' ? list(state().debts?.owe) : list(state().debts?.lent);
  const categoryList = () => getCategories(state().categories);

  function ensureRecurringIds() {
    const result = assignLegacyRecurringIds(state().recurring);
    if (!result.changed) return false;
    state().recurring = result.items;
    if (!recurringIdCommitScheduled) {
      recurringIdCommitScheduled = true;
      queueMicrotask(() => {
        recurringIdCommitScheduled = false;
        commitChanges('تم تثبيت معرفات المصروفات المتكررة القديمة على جهازك.');
      });
    }
    return true;
  }

  /* الشريط بيتعاد رسمه مع كل تحديث للبيانات، ولو سبنا الموضع على حاله بيرجع
     لأوله في وسط ما هو بيسحب. بنقفل موضعه قبل الرسم ونرجّعه بعده. */
  function renderQuickCategoryBar() {
    const target = $('quickCategoryBar');
    if (!target) return;
    const scrollLeft = target.scrollLeft;
    const categories = categoryList().filter(category => category.essential === true);
    if (!categories.length) {
      target.innerHTML = '<span class="quick-category-label">تسجيل سريع</span><span class="quick-category-empty">علّم فئة كأساسية عشان تظهر هنا.</span>';
      quickCategoryStrip?.refresh();
      return;
    }
    const current = $('quickAddDialog')?.open ? $('quickCategory')?.value : '';
    target.innerHTML = `<span class="quick-category-label">سجّل بسرعة</span>${categories.map(category => {
      const active = current && String(category.key) === String(current) ? ' is-active' : '';
      return `<button class="quick-category-chip${active}" type="button" data-action="quick-category" data-category="${escapeHTML(category.key)}" aria-label="إضافة مصروف لفئة ${escapeHTML(category.name)}"><span aria-hidden="true">${escapeHTML(category.icon || '🧾')}</span><span>${escapeHTML(category.name)}</span></button>`;
    }).join('')}`;
    target.scrollLeft = scrollLeft;
    quickCategoryStrip?.refresh();
  }

  /* الفئة المختارة في الشيت بتتعلّم في الشريط، وبتتزحلق جوه الشريط لو كانت برّه. */
  function markQuickCategoryChip(categoryKey = '') {
    const target = $('quickCategoryBar');
    if (!target) return;
    let selected = null;
    target.querySelectorAll('.quick-category-chip').forEach(chip => {
      const active = Boolean(categoryKey) && String(chip.dataset.category) === String(categoryKey);
      chip.classList.toggle('is-active', active);
      if (active) selected = chip;
    });
    if (selected) quickCategoryStrip?.scrollChipIntoView(selected);
  }

  function converted(amount, fromCurrency, toCurrency, egpPerUsd = state().rates?.USD) {
    return convertAtRate(amount, fromCurrency, toCurrency, egpPerUsd);
  }

  function categoryOptions(selected = '') {
    return categoryPickerChoices({ categories: state().categories, current: selected })
      .map(entry => `<option value="${escapeHTML(entry.key)}"${entry.hidden ? ' hidden' : ''}>${escapeHTML(entry.label)}</option>`)
      .join('');
  }

  function walletOptions(selected = '', { blank = true } = {}) {
    const options = blank ? ['<option value="">اختار محفظة</option>'] : [];
    // كاش العملات الأجنبية متجمّد: مش بيتختار كمصدر حركة أو تحويل.
    for (const wallet of list(state().wallets).filter(item => !isFxCashWallet(item))) {
      const balance = nativeMoney(wallet.balance, wallet.currency || 'EGP');
      options.push(`<option value="${escapeHTML(wallet.key)}"${String(wallet.key) === String(selected) ? ' selected' : ''}>${escapeHTML(wallet.icon || '🏦')} ${escapeHTML(wallet.name || 'محفظة')} · ${escapeHTML(balance)}</option>`);
    }
    return options.join('');
  }

  function refreshQuickSelectors() {
    const currentCategory = $('quickCategory').value;
    $('quickCategory').innerHTML = categoryOptions(currentCategory || categoryList()[0]?.key || '');
    if (currentCategory) $('quickCategory').value = currentCategory;
    const selected = $('quickWallet').value;
    const from = $('quickFromWallet').value;
    const to = $('quickToWallet').value;
    $('quickWallet').innerHTML = walletOptions(selected);
    $('quickFromWallet').innerHTML = walletOptions(from);
    $('quickToWallet').innerHTML = walletOptions(to);
  }

  /* سطر التحويل: بيبان بس لما المبلغ بعملة غير عملة المحفظة، وبينوّر الرقم اللي هيدخل
     أو هيخرج فعلاً بالسعر المستخدم (سعر التطبيق، أو سعر المحفظة لو Airtm). */
  function paintQuickConversion({ amount = 0, currency = 'EGP', wallet, needed = 0, type = 'expense' } = {}) {
    const note = $('quickConversionNote');
    if (!note) return;
    const walletCurrency = String(wallet?.currency || 'EGP').toUpperCase();
    const from = String(currency || 'EGP').toUpperCase();
    const value = Number(amount) || 0;
    if (!wallet || value <= 0 || from === walletCurrency) {
      note.classList.add('is-hidden');
      note.textContent = '';
      return;
    }
    const rate = walletUsdRate(wallet, state().rates);
    const incoming = type === 'income';
    const amountText = from === 'USD' ? nativeMoney(value, 'USD') : money(value);
    const landedText = walletCurrency === 'USD' ? nativeMoney(needed, 'USD') : money(needed);
    note.textContent = `${amountText} ${incoming ? 'تدخل' : 'تخرج من'} ${wallet.name || 'المحفظة'} بـ ${landedText} · بسعر ${preciseFormat.format(rate)} ج.م للدولار`;
    note.classList.remove('is-hidden');
  }

  function refreshQuickBalance({ skipCap = false } = {}) {
    if (!skipCap) refreshQuickCap();
    const type = $('quickType').value;
    const key = type === 'transfer' ? $('quickFromWallet').value : $('quickWallet').value;
    const wallet = walletFor(key);
    const warning = $('quickWalletWarning');
    if (!wallet) {
      $('quickWalletBalance').textContent = list(state().wallets).length ? 'اختار محفظة لعرض الرصيد' : 'أضف محفظة الأول عشان تسجل الحركة';
      $('quickBalanceEg').textContent = '';
      warning.textContent = '';
      warning.classList.add('is-hidden');
      return;
    }
    const balance = Number(wallet.balance) || 0;
    $('quickWalletBalance').textContent = `في ${wallet.name || 'المحفظة'}: ${nativeMoney(balance, wallet.currency || 'EGP')}`;
    // القيمة بالجنيه بسعر المحفظة نفسها: Airtm بسعره الأقل، مش سعر التطبيق العام.
    const egpValue = walletEgpValue(wallet, state().rates);
    $('quickBalanceEg').textContent = `≈ ${money(egpValue)}${isAirtmWallet(wallet) ? ` · بسعر Airtm ${preciseFormat.format(walletUsdRate(wallet, state().rates))}` : ''}`;
    const amount = Number($('quickAmount').value) || 0;
    const currency = $('quickCurrency').value || 'EGP';
    const needed = converted(amount, currency, wallet.currency || 'EGP');
    paintQuickConversion({ amount, currency, wallet, needed, type });
    const isDebit = type === 'expense' || type === 'transfer' || type === 'withdrawal';
    const short = isDebit && amount > 0 && balance + 0.0001 < needed;
    warning.classList.toggle('is-hidden', !short);
    warning.textContent = short ? `الرصيد مش كفاية — ناقص ${nativeMoney(Math.max(0, needed - balance), wallet.currency || 'EGP')}.` : '';
  }

  /* سقف الفئة في الفورم السريع: بيتحدّث مع كل رقم بيكتبه، عشان يعرف الباقي قبل ما يحفظ. */
  /* سعر التحويل الفعلي في الشيت السريع: يظهر بس لو التحويل بين محفظتين مختلفتين في العملة. */
  function quickFxContext() {
    if ($('quickType').value !== 'transfer') return null;
    const source = walletFor($('quickFromWallet').value);
    const target = walletFor($('quickToWallet').value);
    if (!source || !target || String(source.key) === String(target.key)) return null;
    const currency = String($('quickCurrency').value || 'EGP').toUpperCase();
    const toCurrency = String(target.currency || 'EGP').toUpperCase();
    if (currency === toCurrency) return null;
    return {
      source, target, currency, toCurrency,
      amount: Number($('quickAmount').value) || 0,
      fxRate: Number($('quickFxRate').value) || null,
      received: Number($('quickFxReceived').value) || null,
      baseRate: walletUsdRate(source, state().rates),
      rateLabel: isAirtmWallet(source) ? 'سعر Airtm' : 'سعر التطبيق',
    };
  }

  function quickFxWord(code) { return String(code || 'EGP').toUpperCase() === 'USD' ? 'دولار' : 'ج.م'; }

  function syncQuickFx({ from = '' } = {}) {
    const wrap = $('quickFxWrap');
    if (!wrap) return;
    const ctx = quickFxContext();
    wrap.classList.toggle('is-hidden', !ctx);
    if (!ctx) return;
    $('quickFxCurrencyLabel').textContent = quickFxWord(ctx.toCurrency);
    if (from === 'rate') {
      const conversion = transferConversion({ ...ctx, received: null, rates: { USD: ctx.baseRate } });
      if (conversion.actual) $('quickFxReceived').value = String(conversion.received);
    } else if (from === 'received') {
      const conversion = transferConversion({ ...ctx, fxRate: null, rates: { USD: ctx.baseRate } });
      if (conversion.actual) $('quickFxRate').value = String(conversion.rate);
    }
    const conversion = transferConversion({ ...ctx, rates: { USD: ctx.baseRate } });
    const sign = ctx.currency === 'USD' ? '×' : '÷';
    const line = ctx.amount > 0
      ? `${preciseFormat.format(ctx.amount)} ${quickFxWord(ctx.currency)} ${sign} ${preciseFormat.format(conversion.rate)} = ${preciseFormat.format(conversion.received)} ${quickFxWord(ctx.toCurrency)}`
      : '';
    const tail = conversion.actual
      ? 'بسعرك ده على التحويل ده بس'
      : `بـ${ctx.rateLabel} (${preciseFormat.format(conversion.globalRate)})`;
    $('quickFxHint').textContent = line ? `${line} · ${tail}` : `اكتب السعر أو المبلغ اللي وصل. من غيرهم هيتحسب بـ${ctx.rateLabel} (${preciseFormat.format(conversion.globalRate)}).`;
  }

  function quickCapNotice(categoryKey, amount, { excludeId = null, monthKey = '' } = {}) {
    const caps = getCoreBudgetMap({ coreBudget: state().coreBudget, budget: state().budget, categories: state().categories });
    const cap = Number(caps[categoryKey]) || 0;
    if (!cap) return null;
    const category = getCategory(categoryKey, state().categories);
    const spent = categoryMonthSpent({
      transactions: list(state().transactions), key: categoryKey, categories: state().categories, rates: state().rates,
      monthKey: monthKey || currentMonthKey(), excludeId,
    });
    const described = describeCategoryCap({ name: category?.name || categoryKey, cap, spent, amount }, money);
    return described.text ? described : null;
  }

  function refreshQuickCap() {
    const target = $('quickCapWarning');
    if (!target) return;
    const isExpense = $('quickType').value === 'expense';
    const monthKey = String(safeDate($('quickDate').value)).slice(0, 7);
    const described = isExpense
      ? quickCapNotice($('quickCategory').value, Number($('quickAmount').value) || 0, { monthKey })
      : null;
    const text = described?.text || '';
    target.textContent = text;
    target.hidden = !text;
    target.className = text ? `cap-warning is-${described.level}` : 'cap-warning';
  }

  function setQuickType(type) {
    if (!['expense', 'income', 'transfer', 'withdrawal'].includes(type)) return;
    $('quickType').value = type;
    const amountCurrency = $('quickAmountCurrency');
    if (amountCurrency) amountCurrency.textContent = String($('quickCurrency').value || 'EGP').toUpperCase() === 'USD' ? '$' : 'ج.م';
    document.querySelectorAll('[data-quick-type]').forEach(button => button.classList.toggle('is-active', button.dataset.quickType === type));
    $('quickCategoryRow').classList.toggle('is-hidden', type === 'transfer');
    $('quickTransferRow').classList.toggle('is-hidden', type !== 'transfer');
    $('saveQuickBtn').textContent = type === 'transfer' ? 'تنفيذ التحويل' : type === 'income' ? 'حفظ الدخل' : type === 'withdrawal' ? 'حفظ السحب' : 'حفظ المصروف';
    const categoryLabel = $('quickCategoryLabelText');
    if (categoryLabel) categoryLabel.textContent = type === 'withdrawal' ? 'نوع السحب' : 'الفئة';
    const descField = $('quickDesc');
    if (descField) descField.placeholder = type === 'withdrawal' ? 'مثال: هدوم أو مكملات' : type === 'income' ? 'مثال: مرتب الشهر' : 'مثال: مواصلات الشغل';
    syncQuickSliderScale();
    syncQuickFx();
    // الدخل من غير فئة: الفئة للمصروف بس، والمحفظة والعملة بيفضلوا ظاهرين عشان يعرف
    // الفلوس داخلة فين وبأنهي عملة (طلب أيمن). التحويل بياخد عملته من محفظته لوحده.
    $('quickCategoryLabel').classList.toggle('is-hidden', type === 'income');
    $('quickCategoryRow').classList.toggle('is-single', type === 'income');
    if ($('quickCurrencyRow')) $('quickCurrencyRow').classList.toggle('is-hidden', type === 'transfer');
    // الدخل بيبدأ بعملة المحفظة اللي هيدخل عليها، ويقدر يغيّرها لو الفلوس جالها بعملة تانية.
    if (type === 'income' && !(Number($('quickAmount').value) > 0)) {
      const wallet = walletFor($('quickWallet').value);
      if (wallet) {
        $('quickCurrency').value = String(wallet.currency || 'EGP').toUpperCase() === 'USD' ? 'USD' : 'EGP';
        if (amountCurrency) amountCurrency.textContent = $('quickCurrency').value === 'USD' ? '$' : 'ج.م';
      }
    }
    refreshQuickBalance();
  }

  function openQuickAdd(preset = {}) {
    $('quickAddForm').reset();
    $('quickDate').value = today();
    $('quickCurrency').value = 'EGP';
    $('quickType').value = 'expense';
    $('quickDesc').value = preset.desc || '';
    $('quickAmount').value = preset.amount ?? '';
    $('quickNote').value = '';
    const defaultWalletKey = preset.wallet || defaultCashWallet()?.key || '';
    $('quickWallet').value = defaultWalletKey;
    $('quickFromWallet').value = defaultWalletKey;
    $('quickToWallet').value = list(state().wallets).find(wallet => String(wallet.key) !== String(defaultWalletKey))?.key || '';
    refreshQuickSelectors();
    if (defaultWalletKey) {
      $('quickWallet').value = defaultWalletKey;
      $('quickFromWallet').value = defaultWalletKey;
      if ($('quickToWallet').value === defaultWalletKey) $('quickToWallet').value = '';
    }
    $('quickCategory').value = preset.category || defaultQuickAddCategory(state().categories);
    $('quickFxRate').value = '';
    $('quickFxReceived').value = '';
    setQuickType(preset.type || 'expense');
    // السحب مالوش فئة شهرية طبيعية، فبيبدأ على «أخرى» بدل ما ياخد فئة المصروف الافتراضية بالغلط.
    if (preset.type === 'withdrawal' && !preset.category) $('quickCategory').value = 'other';
    refreshQuickCap();
    // مدى البار بيتظبط على الفئة اللي فتح عليها، والمقبض على المبلغ اللي الشيت فتح بيه.
    syncQuickSliderScale();
    markQuickCategoryChip($('quickCategory').value);    // كيبورد الأرقام يفتح لوحده مع شيت التسجيل السريع، من غير دوسة زيادة على خانة المبلغ.
    show('quickAddDialog', 'quickAmount');
    focusNow($('quickAmount'));
  }

  function saveQuickAdd(event) {
    event.preventDefault();
    const type = $('quickType').value;
    const amount = Number($('quickAmount').value);
    if (!Number.isFinite(amount) || amount <= 0) { toast('اكتب مبلغ أكبر من صفر.', 'error'); return; }
    if (!list(state().wallets).length) { toast('أضف محفظة قبل تسجيل الحركة السريعة.', 'warning'); return; }
    const currency = $('quickCurrency').value || 'EGP';
    const walletKey = type === 'transfer' ? $('quickFromWallet').value : $('quickWallet').value;
    const toWallet = type === 'transfer' ? $('quickToWallet').value : '';
    if (!walletFor(walletKey)) { toast('اختار المحفظة الأول.', 'error'); return; }
    if (type === 'transfer' && (!walletFor(toWallet) || walletKey === toWallet)) { toast('اختار محفظتين مختلفتين للتحويل.', 'error'); return; }
    const record = {
      id: uid('tx'), desc: $('quickDesc').value.trim() || (type === 'income' ? 'دخل' : type === 'transfer' ? 'تحويل بين محافظ' : $('quickCategory').selectedOptions[0]?.textContent?.replace(/^\S+\s/, '') || 'مصروف'),
      amount, currency, type,
      cat: (type === 'transfer' || type === 'income') ? '' : $('quickCategory').value,
      catKey: (type === 'transfer' || type === 'income') ? '' : $('quickCategory').value,
      wallet: walletKey, toWallet, date: safeDate($('quickDate').value), note: $('quickNote').value.trim(),
    };
    // التحويل بسعر مكتوب بالإيد: بيتحفظ على الحركة دي بس، ومايلمسش سعر التطبيق العام.
    const fxCtx = quickFxContext();
    const fx = fxCtx ? transferConversion({ ...fxCtx, rates: { USD: fxCtx.baseRate } }) : null;
    if (fx?.actual) { record.fxRate = fx.rate; record.toAmount = fx.received; }
    if ((type === 'expense' || type === 'transfer' || type === 'withdrawal') && !hasEnough(walletFor(walletKey), amount, currency)) {
      refreshQuickBalance(); toast('رصيد المحفظة غير كافٍ — راجع الرصيد الظاهر قبل الحفظ.', 'error'); return;
    }
    applyWalletEffect(record);
    list(state().transactions).unshift(record);
    const capAfterSave = type === 'expense' ? quickCapNotice(record.catKey, 0, { monthKey: String(record.date || '').slice(0, 7) }) : null;
    close('quickAddDialog');
    commitChanges(capAfterSave?.text || (type === 'transfer' ? 'تم التحويل بين المحافظ.' : 'اتحفظت الحركة السريعة على الجهاز.'));
  }

  function hasEnough(wallet, amount, currency) {
    return Number(wallet?.balance) >= converted(amount, currency, wallet?.currency || 'EGP') - 0.0001;
  }

  function applyWalletEffect(transaction, reverse = false) {
    const direction = reverse ? -1 : 1;
    const source = walletFor(transaction.wallet);
    const target = walletFor(transaction.toWallet);
    if ((transaction.type === 'expense' || transaction.type === 'withdrawal') && source) source.balance = round2(Number(source.balance || 0) - direction * converted(transaction.amount, transaction.currency, source.currency || 'EGP'));
    if (transaction.type === 'income' && source) source.balance = round2(Number(source.balance || 0) + direction * converted(transaction.amount, transaction.currency, source.currency || 'EGP'));
    if (transaction.type === 'transfer') {
      if (source) source.balance = round2(Number(source.balance || 0) - direction * converted(transaction.amount, transaction.currency, source.currency || 'EGP'));
      // المحفظة اللي وصلها التحويل: بسعره الفعلي لو اتسجل، وإلا بسعر المحفظة اللي خرج منها (Airtm بسعره).
      if (target) target.balance = round2(Number(target.balance || 0) + direction * transferCredit({ amount: transaction.amount, currency: transaction.currency, toCurrency: target.currency, toAmount: transaction.toAmount, rates: { USD: walletUsdRate(source, state().rates) } }));
    }
  }

  function currentWealth() {
    return calculateWealth({ wallets: state().wallets, debts: state().debts, investments: state().investments, goals: state().goals, rates: state().rates });
  }

  function wealthMarkup({ compact = false, egpWalletsOnly = false } = {}) {
    const wealth = currentWealth();
    // كارت الداشبورد = مجموع المحافظ بالجنيه بس، من غير ما يتحسب أو يتحول أي دولار.
    // باقي الكروت (الاستثمارات، المستحقات، الديون، صافي الثروة) زي ما هي.
    const showsLiquidity = Math.abs(wealth.totalAssets - wealth.walletAssets) >= 0.01;
    const assetsCard = egpWalletsOnly
      ? ['مجموع المحافظ بالجنيه', wealth.egpWalletAssets, 'assets', wealth.dollarWalletCount > 0 ? 'من غير محافظ الدولار' : '']
      : ['إجمالي الأصول', wealth.totalAssets, 'assets', showsLiquidity ? `السيولة في المحافظ ${money(wealth.walletAssets)}` : ''];
    // Airtm: سطر لوحده بسعره، مش مدموج في محافظ الدولار.
    const airtmCard = wealth.airtmCount > 0
      ? ['Airtm بالجنيه', wealth.airtmAssets, 'airtm', `${preciseFormat.format(wealth.airtmUsd)} $ × ${preciseFormat.format(wealth.airtmRate)} — بسعره، لوحده`]
      : null;
    // كارت الكاش: فلوسه السائلة اللي في إيده، محافظ الكاش بالجنيه بس من غير تحويل.
    const cashCard = wealth.cashWalletCount > 0
      ? ['كاش معايا', wealth.cashAssets, 'cash', wealth.otherCashCount > 0 ? 'من غير الكاش بالدولار' : '']
      : null;
    const cards = [
      assetsCard,
      ...(airtmCard ? [airtmCard] : []),
      ...(cashCard ? [cashCard] : []),
      // كاش العملات الأجنبية: قيمته بالجنيه لوحده، مش في الكاش ولا في إجمالي الجنيه.
      ...(wealth.fxCashCount > 0 ? [['كاش عملات أجنبية', wealth.fxCashAssets, 'fxcash', 'محسوب في صافي الثروة · مش في الكاش']] : []),
      ...(wealth.savedAssets > 0 ? [['مدخرات الأهداف', wealth.savedAssets, 'saved', 'خرجت من المحافظ ولسه في أصولك']] : []),
      ['قيمة الاستثمارات', wealth.investmentAssets, 'invest', ''],
      ['فلوس مستحقة ليا', wealth.receivables, 'receivable', ''],
      ['ديون عليّ', wealth.liabilities, 'liability', ''],
      ['صافي الثروة', wealth.netWorth, 'net', ''],
    ];
    return `<div class="wealth-cards${compact ? ' is-compact' : ''}">${cards.map(([label, value, kind, note]) => `<div class="wealth-card wealth-${kind}"><span>${escapeHTML(label)}</span><strong>${escapeHTML(money(value))}</strong>${note ? `<small class="wealth-note">${escapeHTML(note)}</small>` : ''}</div>`).join('')}</div>`;
  }

  /**
   * محفظة العملات الأجنبية الكاش (طلب أيمن، ٢٨ ديسمبر ٢٠٢٦): بلوك لوحده في صفحة المحافظ،
   * كل عملة برصيدها وسعرها وقيمتها بالجنيه. مش محسوبة في السيولة ولا في الكاش اللي معاه.
   */
  function renderFxCash(fxCash) {
    const block = $('fxCashBlock');
    if (!block) return;
    block.hidden = false;
    const rows = fxCash.rows.map(row => {
      const priceLine = row.hasRate
        ? `1 ${escapeHTML(row.short)} = ${escapeHTML(money(row.rate, { precise: true }))}`
        : 'السعر لسه ما وصلش — اضغط «جيب السعر دلوقتي» في الإعدادات';
      const valueLine = row.hasRate ? money(row.egp) : '—';
      return `<article class="fx-cash-row${row.hasRate ? '' : ' is-warning'}"><span class="fx-cash-flag" aria-hidden="true">${escapeHTML(row.flag)}</span><div class="fx-cash-copy"><strong>${escapeHTML(row.label)}</strong><small>${escapeHTML(`${preciseFormat.format(row.amount)} ${row.code}`)} · ${priceLine}</small></div><div class="fx-cash-value"><strong>${escapeHTML(valueLine)}</strong><span class="row-actions"><button class="tx-action" type="button" data-action="edit-wallet" data-key="${escapeHTML(row.key)}" aria-label="تعديل ${escapeHTML(row.label)}">✎</button><button class="tx-action danger" type="button" data-action="delete-wallet" data-key="${escapeHTML(row.key)}" aria-label="حذف ${escapeHTML(row.label)}">×</button></span></div></article>`;
    }).join('');
    const head = `<div class="fx-cash-head"><div><p class="eyebrow">متجمّدة، مش مفكوكة</p><h3>كاش العملات الأجنبية</h3><p class="muted small-copy">كل عملة برصيدها وسعرها من نفس مصدر سعر الدولار. الإجمالي ده محسوب في صافي الثروة، وبره «الكاش اللي معايا» وبره إجمالي الجنيه.</p></div><button class="button button-outline" type="button" data-action="new-fx-cash">أضف عملة</button></div>`;
    // البلوك ظاهر دايمًا: لو لسه مفيش عملة، بيعرض منين يضيف بدل ما يختفي ويحتار يدوّر عليه.
    block.innerHTML = fxCash.count
      ? `${head}<div class="fx-cash-rows">${rows}</div><div class="fx-cash-total"><span>إجمالي العملات الأجنبية</span><strong>${escapeHTML(money(fxCash.total))}</strong></div>`
      : `${head}<div class="empty-state">لسه مفيش عملات أجنبية كاش. اضغط «أضف عملة» واكتب معاك منها قد إيه — سعرها بييجي لوحده.</div>`;
  }

  function renderWallets() {
    const all = list(state().wallets);
    // كاش العملات الأجنبية ليه بلوكه لوحده: مش مع المحافظ التانية، ومش في إجمالي السيولة.
    const fxCash = fxCashPosition({ wallets: all, rates: state().rates });
    const wallets = all.filter(wallet => !isFxCashWallet(wallet));
    const total = wallets.reduce((sum, wallet) => sum + walletEgpValue(wallet, state().rates), 0);
    const summary = $('walletSummary');
    if (summary) {
      const airtm = wallets.filter(isAirtmWallet);
      const airtmLine = airtm.length
        ? `<div class="summary-stat"><span>Airtm (بسعره)</span><strong>${escapeHTML(money(airtm.reduce((sum, wallet) => sum + walletEgpValue(wallet, state().rates), 0)))}</strong></div>`
        : '';
      const fxLine = fxCash.count
        ? `<div class="summary-stat"><span>عملات أجنبية كاش</span><strong>${escapeHTML(money(fxCash.total))}</strong></div>`
        : '';
      summary.innerHTML = `<div class="summary-stat"><span>إجمالي السيولة (EGP)</span><strong>${escapeHTML(money(total))}</strong></div><div class="summary-stat"><span>عدد المحافظ</span><strong>${wallets.length}</strong></div><div class="summary-stat"><span>سعر الدولار المستخدم</span><strong>${escapeHTML(money(normalizeUsdRate(state().rates?.USD), { precise: true }))} / USD</strong></div>${airtmLine}${fxLine}`;
    }
    renderFxCash(fxCash);
    const container = $('walletList');
    if (!container) return;
    if (!wallets.length) { container.innerHTML = '<div class="empty-state">لسه مفيش محافظ. أضف حساب البنك أو الكاش عشان تبدأ تسجيل الحركة.</div>'; return; }
    const labels = { bank: 'بنك', cash: 'كاش', mobile: 'محفظة موبايل', digital: 'رقمية', airtm: 'Airtm', crypto: 'كريبتو', cashfx: 'كاش عملات أجنبية', other: 'أخرى' };
    container.innerHTML = wallets.map(wallet => `<article class="wallet-card-new"><div class="wallet-card-head"><span class="wallet-emoji">${escapeHTML(wallet.icon || '🏦')}</span><span class="row-actions"><button class="tx-action" type="button" data-action="edit-wallet" data-key="${escapeHTML(wallet.key)}" aria-label="تعديل المحفظة">✎</button><button class="tx-action danger" type="button" data-action="delete-wallet" data-key="${escapeHTML(wallet.key)}" aria-label="حذف المحفظة">×</button></span></div><p class="wallet-type">${escapeHTML(labels[wallet.type] || 'محفظة')}</p><h3>${escapeHTML(wallet.name || 'محفظة')}</h3><strong class="wallet-balance">${escapeHTML(nativeMoney(wallet.balance, wallet.currency || 'EGP'))}</strong><p class="wallet-egp">≈ ${escapeHTML(money(walletEgpValue(wallet, state().rates)))}${isAirtmWallet(wallet) ? escapeHTML(` · بسعر Airtm ${preciseFormat.format(walletUsdRate(wallet, state().rates))}`) : ''}</p><small>${escapeHTML(list(state().transactions).filter(tx => String(tx.wallet) === String(wallet.key) || String(tx.toWallet) === String(wallet.key)).length)} حركة مرتبطة</small></article>`).join('');
  }

  function openWallet(wallet = null, preset = {}) {
    $('walletForm').reset();
    const firstFx = FX_CASH_CURRENCIES[0];
    const type = wallet?.type || preset.type || 'bank';
    const isFx = type === 'cashfx';
    $('walletEditKey').value = wallet?.key || '';
    $('walletDialogTitle').textContent = wallet ? 'تعديل المحفظة' : isFx ? 'عملة أجنبية كاش' : 'محفظة جديدة';
    $('walletName').value = wallet?.name || (isFx ? `${firstFx.short} كاش` : '');
    $('walletBalance').value = wallet?.balance ?? 0;
    $('walletCurrency').value = wallet?.currency || (isFx ? firstFx.code : 'EGP');
    $('walletType').value = type;
    $('walletIcon').value = wallet?.icon || (isFx ? firstFx.flag : '🏦');
    show('walletDialog');
  }

  function saveWallet(event) {
    event.preventDefault();
    const key = $('walletEditKey').value;
    const balance = Number($('walletBalance').value);
    if (!Number.isFinite(balance)) { toast('اكتب رصيد صحيح.', 'error'); return; }
    const old = walletFor(key);
    const type = $('walletType').value;
    let currency = $('walletCurrency').value;
    // كاش عملات أجنبية بالجنيه مش معنى — نوديه لأول عملة أجنبية بدل ما نرفض الحفظ.
    if (type === 'cashfx' && currency === 'EGP') currency = FX_CASH_CURRENCIES[0].code;
    const wallet = { ...(old || {}), key: old?.key || uid('wallet'), name: $('walletName').value.trim(), balance, currency, type, icon: $('walletIcon').value.trim() || '🏦' };
    if (!wallet.name) { toast('اكتب اسم المحفظة.', 'error'); return; }
    if (old) state().wallets[state().wallets.indexOf(old)] = wallet; else state().wallets.unshift(wallet);
    close('walletDialog'); commitChanges(old ? 'تم تعديل بيانات المحفظة.' : 'تمت إضافة المحفظة.');
  }

  function deleteWallet(key) {
    const wallet = walletFor(key); if (!wallet) return;
    if (!confirm(`حذف محفظة «${wallet.name}»؟ الحركات القديمة هتفضل محفوظة، لكن رصيد المحفظة مش هيظهر ضمن السيولة.`)) return;
    state().wallets = list(state().wallets).filter(item => String(item.key) !== String(key));
    commitChanges('تم حذف المحفظة مع الاحتفاظ بتاريخ الحركات.');
  }

  function renderDebtList(targetId, dir) {
    const target = $(targetId); if (!target) return;
    const debts = debtList(dir);
    if (!debts.length) { target.innerHTML = '<div class="empty-state">مفيش ديون مسجلة هنا.</div>'; return; }
    target.innerHTML = debts.map((debt, index) => {
      const amount = Number(debt.amount) || 0;
      const due = debt.dueDate ? `الاستحقاق ${escapeHTML(formatDate(debt.dueDate))}` : `بدأ ${escapeHTML(formatDate(debt.date))}`;
      const status = debt.status === 'late' ? 'متأخر' : debt.status === 'soon' ? 'قريب' : debt.status === 'paid' || amount <= 0 ? 'اتسدد' : 'منتظم';
      const statusClass = debt.status === 'late' ? 'is-danger' : debt.status === 'soon' ? 'is-warning' : debt.status === 'paid' || amount <= 0 ? 'is-good' : '';
      // سلفة اتسجلت من محفظة: بيفتكر سلف منين بكام، والمبلغ ده اتخصم من الرصيد وقت التسجيل.
      const lendLine = dir === 'lent' && debt.lendWalletName
        ? `<small class="debt-payment-note">سلفت من «${escapeHTML(debt.lendWalletName)}»${Number(debt.lendWalletAmount) > 0 ? ` · ${escapeHTML(nativeMoney(debt.lendWalletAmount, debt.lendWalletCurrency || 'EGP'))} اتخصمت من الرصيد` : ''}</small>`
        : '';
      // آخر سداد/تحصيل: المبلغ والمحفظة اللي اتحرك منها أو ليها، عشان يفتكر الحركة من غير ما يدوّر.
      const payments = list(debt.payments);
      const lastPayment = payments[payments.length - 1];
      const lastCurrency = lastPayment?.currency || debt.currency || 'EGP';
      const lastWalletCurrency = lastPayment ? paymentWalletCurrency(lastPayment, lastCurrency) : '';
      const lastMoved = lastPayment && Number(lastPayment.walletAmount) > 0 && lastWalletCurrency !== lastCurrency
        ? ` (${escapeHTML(nativeMoney(lastPayment.walletAmount, lastWalletCurrency))})` : '';
      const settlementLine = lastPayment
        ? `<small class="debt-payment-note">${dir === 'owe' ? 'آخر سداد' : 'آخر تحصيل'} ${escapeHTML(nativeMoney(lastPayment.amount, lastCurrency))}${lastPayment.walletName ? ` · ${dir === 'owe' ? 'من' : 'في'} «${escapeHTML(lastPayment.walletName)}»${lastMoved}` : ''}</small>`
        : '';
      return `<article class="debt-item-new"><div class="debt-avatar-new">${escapeHTML((debt.name || '؟').trim().slice(0, 1))}</div><div class="debt-copy"><strong>${escapeHTML(debt.name || 'بدون اسم')}</strong><small>${escapeHTML(debt.reason || debt.note || 'بدون ملاحظة')} · ${due}</small>${lendLine}${settlementLine}<span class="debt-status ${statusClass}">${status}</span></div><div class="debt-amount-copy"><strong>${escapeHTML(nativeMoney(amount, debt.currency || 'EGP'))}</strong><div class="row-actions"><button type="button" class="tx-action" data-action="partial-debt" data-dir="${dir}" data-index="${index}" aria-label="تسجيل سداد">↙</button><button type="button" class="tx-action" data-action="edit-debt" data-dir="${dir}" data-index="${index}" aria-label="تعديل">✎</button><button type="button" class="tx-action danger" data-action="delete-debt" data-dir="${dir}" data-index="${index}" aria-label="حذف">×</button></div></div></article>`;
    }).join('');
  }

  function renderDebts() {
    const owe = debtList('owe').reduce((sum, debt) => sum + toEGP(debt.amount, debt.currency, state().rates), 0);
    const lent = debtList('lent').reduce((sum, debt) => sum + toEGP(debt.amount, debt.currency, state().rates), 0);
    const summary = $('debtSummary');
    if (summary) summary.innerHTML = `<div class="summary-stat"><span>عليّ</span><strong class="negative-value">${escapeHTML(money(owe))}</strong></div><div class="summary-stat"><span>ليا عند ناس</span><strong>${escapeHTML(money(lent))}</strong></div><div class="summary-stat"><span>صافي الديون</span><strong>${escapeHTML(money(lent - owe))}</strong></div>`;
    renderDebtList('oweDebtList', 'owe'); renderDebtList('lentDebtList', 'lent');
  }

  /* هيستري الديون: كل دين وكل دفعة عليه في سجل واحد — التاريخ والمبلغ
     والمحفظة اللي اتحرك منها أو ليها، والفاضل بعد كل حركة. السجل بيتبني من
     اللي متخزن على الدين نفسه، فمفيش أي حاجة جديدة بتتكتب في الحالة ولا الشيت. */
  function renderDebtHistory() {
    const target = $('debtHistoryList'); if (!target) return;
    const all = buildDebtHistory({ owe: list(state().debts?.owe), lent: list(state().debts?.lent) });
    const entries = debtHistoryFilter === 'all' ? all : all.filter(entry => entry.dir === debtHistoryFilter);
    document.querySelectorAll('[data-action="debt-history-filter"]').forEach(chip => {
      const on = (chip.dataset.filter || 'all') === debtHistoryFilter;
      chip.classList.toggle('is-active', on);
      chip.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    const totals = debtHistoryTotals(all, state().rates);
    const owedNow = list(state().debts?.owe).reduce((sum, debt) => sum + toEGP(debt.amount, debt.currency, state().rates), 0);
    const lentNow = list(state().debts?.lent).reduce((sum, debt) => sum + toEGP(debt.amount, debt.currency, state().rates), 0);
    const summary = $('debtHistorySummary');
    if (summary) summary.innerHTML = `<div><span>اتدفع من ديوني</span><strong>${escapeHTML(money(totals.paid))}</strong></div><div><span>اتحصّل من فلوسي</span><strong class="is-good">${escapeHTML(money(totals.collected))}</strong></div><div><span>فاضل عليّ</span><strong class="negative-value">${escapeHTML(money(owedNow))}</strong></div><div><span>فاضل ليا</span><strong>${escapeHTML(money(lentNow))}</strong></div>`;
    if (!entries.length) {
      target.innerHTML = `<div class="empty-state">${debtHistoryFilter === 'all'
        ? 'لسه مفيش حركات على الديون. أول ما تسجّل دين أو دفعة، هتظهر هنا بالتاريخ والمبلغ والمحفظة والفاضل.'
        : 'مفيش حركات في الجزء ده من الهيستري.'}</div>`;
      return;
    }
    let html = ''; let month = '';
    for (const entry of entries) {
      const key = String(entry.date || '').slice(0, 7);
      if (key !== month) { month = key; html += `<div class="dh-month">${escapeHTML(formatMonth(key))}</div>`; }
      const label = entry.kind === 'created'
        ? (entry.dir === 'owe' ? 'دين عليّ' : 'سلفة لحد')
        : entry.kind === 'paid' ? 'سداد' : 'تحصيل';
      const where = entry.kind === 'created'
        ? (entry.walletName ? ` · خرج من «${entry.walletName}»` : entry.dir === 'owe' ? ' · الدين اتسجل' : ' · من غير ما يتحرك رصيد')
        : (entry.walletName ? ` · ${entry.kind === 'paid' ? 'من' : 'في'} «${entry.walletName}»` : ' · من غير محفظة');
      const dateText = entry.date ? formatDate(entry.date) : 'من غير تاريخ';
      // تحويل العملة: الدين بالدولار والمحفظة بالجنيه (أو العكس) — بنقول المبلغ
      // اللي اتحرك فعلاً من/إلى المحفظة وبأي سعر، والحركة نفسها بعملة الدين.
      const walletCurrency = entry.kind === 'created' ? '' : paymentWalletCurrency(entry, entry.currency);
      // السعر دايمًا «كام جنيه للدولار» مهما كان اتجاه التحويل.
      const fxRate = entry.currency === 'USD' && walletCurrency === 'EGP' && entry.amount > 0
        ? entry.walletAmount / entry.amount
        : entry.currency === 'EGP' && walletCurrency === 'USD' && entry.walletAmount > 0
          ? entry.amount / entry.walletAmount : 0;
      const fxLine = entry.kind !== 'created' && Number(entry.walletAmount) > 0 && walletCurrency !== entry.currency
        ? `<small class="dh-fx">${entry.kind === 'paid' ? 'المحفظة نقصت' : 'المحفظة زادت'} ${escapeHTML(nativeMoney(entry.walletAmount, walletCurrency))}${fxRate > 0 ? ` · بسعر ${escapeHTML(preciseFormat.format(fxRate))} للدولار` : ''}</small>`
        : '';
      const amountText = nativeMoney(entry.amount, entry.currency);
      const signed = entry.kind === 'created' ? amountText : `${entry.kind === 'paid' ? '−' : '+'}${amountText}`;
      const amountClass = entry.kind === 'paid' ? 'is-out' : entry.kind === 'collected' ? 'is-in' : 'is-new';
      // التسجيل بياخد أول حرف من الاسم زي أفاتار الدين في القايمة، والدفعات سهم داخل/خارج.
      const mark = entry.kind === 'created'
        ? escapeHTML((entry.name || '؟').trim().slice(0, 1) || '؟')
        : entry.kind === 'paid' ? '↙' : '↗';
      const tag = entry.kind === 'created' ? 'الدين كله' : entry.kind === 'paid' ? 'اتدفع' : 'اتحصّل';
      const left = entry.kind === 'created'
        ? `الفاضل <b>${escapeHTML(nativeMoney(entry.left, entry.currency))}</b>`
        : `الفاضل <b>${escapeHTML(nativeMoney(entry.left, entry.currency))}</b> من ${escapeHTML(nativeMoney(entry.total, entry.currency))}`;
      html += `<article class="dh-row"><span class="dh-mark ${amountClass}" aria-hidden="true">${mark}</span><div class="dh-copy"><strong>${escapeHTML(label)}${entry.name ? ` · ${escapeHTML(entry.name)}` : ''}</strong><small>${escapeHTML(dateText)}${escapeHTML(where)}</small>${fxLine}<span class="dh-left">${left}</span></div><div class="dh-amount"><strong class="${amountClass}">${escapeHTML(signed)}</strong><span>${tag}</span></div></article>`;
    }
    target.innerHTML = html;
  }

  function openDebt(dir, index = null) {
    const old = index === null ? null : debtList(dir)[index];
    $('debtForm').reset(); $('debtDir').value = dir; $('debtEditIndex').value = index === null ? '' : String(index);
    $('debtDialogTitle').textContent = old ? 'تعديل الدين' : dir === 'owe' ? 'دين جديد عليّ' : 'فلوس ليا عند حد';
    $('debtName').value = old?.name || ''; $('debtAmount').value = old?.amount ?? '';
    $('debtCurrency').value = old?.currency || 'EGP'; $('debtDate').value = old?.date || today();
    $('debtDueDate').value = old?.dueDate || ''; $('debtStatus').value = old?.status || 'ok'; $('debtNote').value = old?.reason || old?.note || '';
    syncDebtWalletPicker(dir, old);
    show('debtDialog');
  }

  /**
   * اختيار المحفظة اللي سلفت منها، بيظهر بس وقت تسجيل «فلوس ليا عند الناس» جديد.
   * «دين عليّ» فلوس داخلة مش خارجة، والدين القديم بيتعدل من غير ما يلمس أي رصيد.
   */
  function syncDebtWalletPicker(dir, old) {
    const wrap = $('debtWalletWrap'), hint = $('debtWalletHint'), select = $('debtWallet');
    if (!wrap || !hint || !select) return;
    const wallets = list(state().wallets).filter(item => !isFxCashWallet(item));
    if (dir !== 'lent' || old) {
      select.innerHTML = '';
      wrap.classList.add('is-hidden');
      const from = old?.lendWalletName ? `المبلغ ده اتخصم من «${old.lendWalletName}» وقت ما سجلته.` : '';
      hint.textContent = from;
      hint.classList.toggle('is-hidden', !from);
      return;
    }
    if (!wallets.length) {
      select.innerHTML = '';
      wrap.classList.add('is-hidden');
      hint.textContent = 'مفيش محافظ مسجلة — الدين هيتسجل من غير ما يتحرك أي رصيد. أضف محفظة عشان المبلغ يتخصم منها.';
      hint.classList.remove('is-hidden');
      return;
    }
    select.innerHTML = wallets.map(wallet => `<option value="${escapeHTML(wallet.key)}">${escapeHTML(wallet.icon || '🏦')} ${escapeHTML(wallet.name || 'محفظة')} · ${escapeHTML(nativeMoney(wallet.balance, wallet.currency || 'EGP'))}</option>`).join('');
    select.value = String(defaultCashWallet()?.key || wallets[0].key);
    wrap.classList.remove('is-hidden');
    hint.textContent = 'المبلغ هيتخصم من المحفظة دي وقت التسجيل، ومش هيتحسب في مصروف اليوم ولا الشهر ولا السحوبات — لأنه دين مش مصروف.';
    hint.classList.remove('is-hidden');
  }

  function saveDebt(event) {
    event.preventDefault();
    const dir = $('debtDir').value === 'owe' ? 'owe' : 'lent';
    const indexText = $('debtEditIndex').value; const index = indexText === '' ? -1 : Number(indexText);
    const collection = debtList(dir); const old = index >= 0 ? collection[index] : null;
    const amount = Number($('debtAmount').value);
    if (!Number.isFinite(amount) || amount < 0) { toast('اكتب مبلغاً صحيحاً للدين.', 'error'); return; }
    const note = $('debtNote').value.trim();
    const debt = { ...(old || {}), name: $('debtName').value.trim(), amount, originalAmount: old?.originalAmount ?? amount, currency: $('debtCurrency').value, dir, date: safeDate($('debtDate').value), dueDate: $('debtDueDate').value, reason: note, note, status: amount <= 0 ? 'paid' : $('debtStatus').value };
    if (!debt.name) { toast('اكتب اسم الشخص أو الجهة.', 'error'); return; }
    // سلفة جديدة: المبلغ بيتخصم من المحفظة اللي اختارها من غير أي حركة معاملات.
    let lentWallet = null;
    if (!old && dir === 'lent') {
      const wallets = list(state().wallets);
      const wallet = wallets.length ? walletFor($('debtWallet').value) : null;
      if (wallets.length && !wallet) { toast('اختار المحفظة اللي سلفت منها.', 'error'); return; }
      if (wallet) {
        const plan = planDebtLending({ debt, wallet, rates: state().rates });
        if (!plan.ok) { toast(`رصيد «${wallet.name || 'المحفظة'}» مش كافي للمبلغ ده — راجع الرصيد أو قلّل المبلغ.`, 'error'); return; }
        wallet.balance = plan.balance;
        lentWallet = wallet;
        debt.lendWallet = wallet.key; debt.lendWalletName = wallet.name || '';
        debt.lendWalletAmount = plan.walletAmount; debt.lendWalletCurrency = wallet.currency || 'EGP';
        debt.lendDate = debt.date;
      }
    }
    if (old) collection[index] = debt; else collection.unshift(debt);
    close('debtDialog');
    commitChanges(old
      ? 'تم تحديث الدين.'
      : lentWallet
        ? `اتسجل الدين — المبلغ اتخصم من «${lentWallet.name || 'المحفظة'}» ومش محسوب في مصروف ولا سحوبات.`
        : 'تم تسجيل الدين.');
  }

  /**
   * سطر النافذة اللي بيقول المبلغ اللي هيتحرك فعلاً من/إلى المحفظة.
   * لما الدين والمحفظة بعملتين مختلفتين، بيوضّح التحويل والسعر قبل التأكيد،
   * عشان مايتفاجئش برقم مختلف في رصيد المحفظة.
   */
  function refreshPartialDebtHint() {
    const hint = $('partialDebtWalletHint'); if (!hint) return;
    const dir = $('partialDebtDir').value === 'lent' ? 'lent' : 'owe';
    const debt = debtList(dir)[Number($('partialDebtIndex').value)];
    if (!debt) return;
    const collecting = dir === 'lent';
    const debtCurrency = debt.currency || 'EGP';
    const wallet = list(state().wallets).length ? walletFor($('partialDebtWallet').value) : null;
    const paid = Number($('partialDebtAmount').value);
    const lines = [];
    if (!wallet) {
      hint.textContent = 'مفيش محافظ مسجلة — الحركة هتتسجل على الدين بس. أضف محفظة عشان المبلغ يتحرك من رصيدها.';
      return;
    }
    const walletCurrency = wallet.currency || 'EGP';
    if (paid > 0) {
      const plan = planDebtSettlement({ dir, debt, paid, wallet, rates: state().rates, date: today() });
      const moved = nativeMoney(plan.walletAmount, walletCurrency);
      if (walletCurrency !== debtCurrency) {
        const rate = (walletCurrency === 'EGP' && debtCurrency === 'USD') || (walletCurrency === 'USD' && debtCurrency === 'EGP')
          ? normalizeUsdRate(state().rates?.USD) : null;
        const rateText = rate ? ` بسعر ${preciseFormat.format(rate)} جنيه للدولار` : '';
        lines.push(`${collecting ? 'هيزيد' : 'هيتخصم'} ${moved} ${collecting ? 'في' : 'من'} «${wallet.name || 'المحفظة'}»${rateText} — الدين بال${currencyWord(debtCurrency)}.`);
      } else {
        lines.push(`${collecting ? 'هيزيد' : 'هيتخصم'} ${moved} ${collecting ? 'في' : 'من'} «${wallet.name || 'المحفظة'}».`);
      }
      if (!plan.ok) lines.push('رصيد المحفظة مش كافي للمبلغ ده — قلّل المبلغ أو اختار محفظة تانية.');
    } else {
      lines.push(`الدين بال${currencyWord(debtCurrency)} — اكتب المبلغ بنفس عملة الدين.`);
    }
    lines.push(collecting ? 'والمبلغ هيتحسب دخل في الشهر.' : 'ومش هيتحسب في مصروف اليوم ولا الشهر ولا السحوبات، لأنه دين.');
    hint.textContent = lines.join(' ');
  }

  /**
   * نافذة السداد/التحصيل. الاتجاه بيغيّر الكلام والمحفظة:
   * «ديون عليّ» = فلوس طالعة من محفظة (مش مصروف)، و«فلوس ليا» = فلوس داخلة محفظة (دخل).
   */
  function openPartialDebt(dir, index) {
    const debt = debtList(dir)[index]; if (!debt || Number(debt.amount) <= 0) return;
    $('partialDebtForm').reset(); $('partialDebtIndex').value = String(index); $('partialDebtDir').value = dir;
    const collecting = dir === 'lent';
    const wallets = list(state().wallets);
    $('partialDebtEyebrow').textContent = collecting ? 'حد رجّعلك فلوس' : 'دفعت لحد';
    $('partialDebtTitle').textContent = collecting ? 'تحصيل دين' : 'سداد دين';
    // العملة جنب اسم المبلغ، عشان مايتكتبش ١٠٠ دولار وهو فاكرها جنيه.
    $('partialDebtAmountText').textContent = `${collecting ? 'المبلغ اللي اتحصّل' : 'المبلغ المسدد'} (${currencyWord(debt.currency || 'EGP')})`;
    $('partialDebtAmount').placeholder = `بال${currencyWord(debt.currency || 'EGP')}`;
    $('partialDebtSubmit').textContent = collecting ? 'تأكيد التحصيل' : 'تأكيد السداد';
    $('partialDebtWalletWrap').firstChild.textContent = collecting ? 'على محفظة' : 'من محفظة';
    $('partialDebtRemaining').textContent = `المتبقي حالياً ${nativeMoney(debt.amount, debt.currency || 'EGP')}`;
    $('partialDebtAmount').max = String(debt.amount); $('partialDebtAmount').value = '';
    const select = $('partialDebtWallet');
    if (wallets.length) {
      select.innerHTML = wallets.map(wallet => `<option value="${escapeHTML(wallet.key)}">${escapeHTML(wallet.icon || '🏦')} ${escapeHTML(wallet.name || 'محفظة')} · ${escapeHTML(nativeMoney(wallet.balance, wallet.currency || 'EGP'))}</option>`).join('');
      select.value = String(defaultCashWallet()?.key || wallets[0].key);
      $('partialDebtWalletWrap').classList.remove('is-hidden');
    } else {
      select.innerHTML = '';
      $('partialDebtWalletWrap').classList.add('is-hidden');
    }
    refreshPartialDebtHint();
    show('partialDebtDialog');
  }

  /**
   * السداد من محفظة: خصم من الرصيد من غير أي حركة في المعاملات (فمايتحسبش في أي مصروف).
   * التحصيل في محفظة: زيادة في الرصيد + حركة دخل عادية. الحساب كله في planDebtSettlement.
   */
  function payDebt(event) {
    event.preventDefault();
    const dir = $('partialDebtDir').value === 'lent' ? 'lent' : 'owe';
    const index = Number($('partialDebtIndex').value); const debt = debtList(dir)[index];
    const paid = Number($('partialDebtAmount').value);
    if (!debt || !Number.isFinite(paid) || paid <= 0 || paid > Number(debt.amount) + 0.0001) { toast('مبلغ السداد لازم يكون أكبر من صفر ومايزيدش عن المتبقي.', 'error'); return; }
    const wallets = list(state().wallets);
    const wallet = wallets.length ? walletFor($('partialDebtWallet').value) : null;
    if (wallets.length && !wallet) { toast('اختار المحفظة اللي اتحرك منها المبلغ.', 'error'); return; }
    const date = today();
    const plan = planDebtSettlement({ dir, debt, paid, wallet, rates: state().rates, date });
    if (!plan.ok) { toast('رصيد المحفظة مش كافي للمبلغ ده — راجع الرصيد أو قلّل المبلغ.', 'error'); return; }
    if (wallet && plan.balance !== null) wallet.balance = plan.balance;
    debt.payments = [...list(debt.payments), {
      date, amount: round2(paid), currency: debt.currency || 'EGP', dir,
      wallet: wallet?.key || '', walletName: wallet?.name || '', walletAmount: plan.walletAmount,
      walletCurrency: wallet?.currency || (debt.currency || 'EGP'),
    }];
    if (plan.transaction) list(state().transactions).unshift({ ...plan.transaction, id: uid('tx') });
    debt.amount = round2(Number(debt.amount) - paid);
    debt.status = debt.amount <= .005 ? 'paid' : (debt.dueDate && debt.dueDate < today() ? 'late' : debt.status);
    close('partialDebtDialog');
    const walletName = wallet?.name ? `«${wallet.name}»` : '';
    const done = debt.amount <= 0 ? (dir === 'lent' ? 'اتحصّل الدين كله' : 'اتسدد الدين كله') : (dir === 'lent' ? 'اتسجل التحصيل' : 'اتسجل السداد');
    const where = !wallet ? '' : dir === 'lent' ? ` في ${walletName} واتحسب دخل.` : ` من ${walletName} — مش محسوب في المصروف ولا السحوبات.`;
    commitChanges(`${done}${where || '.'}`);
  }

  function deleteDebt(dir, index) {
    const debts = debtList(dir); const debt = debts[index]; if (!debt) return;
    // الدين اللي اتسجل من محفظة: المتبقي منه بيرجع لرصيدها، عشان المسح مايسيبش فلوس ناقصة.
    const wallet = debt.lendWallet ? walletFor(debt.lendWallet) : null;
    const refund = wallet && Number(debt.amount) > 0 ? planDebtLendingRefund({ debt, wallet, rates: state().rates }) : null;
    const refundLine = refund ? `\nالمتبقي (${nativeMoney(refund.walletAmount, wallet.currency || 'EGP')}) هيرجع لرصيد «${wallet.name || 'المحفظة'}».` : '';
    if (!confirm(`حذف الدين المسجل باسم «${debt.name || 'بدون اسم'}»؟${refundLine}`)) return;
    if (refund) wallet.balance = refund.balance;
    debts.splice(index, 1);
    commitChanges(refund
      ? `اتحذف الدين ورجع ${nativeMoney(refund.walletAmount, wallet.currency || 'EGP')} لرصيد «${wallet.name || 'المحفظة'}».`
      : 'تم حذف الدين.');
  }

  function renderInvestments() {
    const investments = list(state().investments);
    const current = investments.reduce((sum, item) => sum + toEGP(item.value, item.currency, state().rates), 0);
    const cost = investments.reduce((sum, item) => sum + toEGP(item.cost ?? item.originalAmount ?? item.value, item.currency, state().rates), 0);
    const profit = current - cost;
    const summary = $('investmentSummary');
    if (summary) summary.innerHTML = `<div class="summary-stat"><span>القيمة الحالية (EGP)</span><strong>${escapeHTML(money(current))}</strong></div><div class="summary-stat"><span>إجمالي التكلفة</span><strong>${escapeHTML(money(cost))}</strong></div><div class="summary-stat"><span>ربح / خسارة</span><strong class="${profit >= 0 ? '' : 'negative-value'}">${escapeHTML(money(profit, { sign: true }))}</strong></div>`;
    const container = $('investmentList'); if (!container) return;
    if (!investments.length) { container.innerHTML = '<div class="empty-state">مفيش استثمارات مسجلة. أضف الأصل وقيمته الحالية عشان يدخل في صافي الثروة.</div>'; return; }
    const typeLabels = { thundr: 'Thndr', stocks: 'أسهم', gold: 'ذهب', crypto: 'كريبتو', cert: 'شهادات', real: 'عقارات', other: 'أخرى' };
    container.innerHTML = investments.map((item, index) => {
      const itemCost = Number(item.cost ?? item.originalAmount ?? item.value) || 0;
      const gain = (Number(item.value) || 0) - itemCost;
      const gainPct = item.returnPct ?? (itemCost ? gain / itemCost * 100 : 0);
      const wallet = item.wallet ? walletFor(item.wallet) : null;
      const linked = investmentLinkedCost(item);
      const walletNote = wallet
        ? `<p class="investment-wallet-note">المبلغ طلع من «${escapeHTML(wallet.name || 'محفظتك')}»${linked > 0 ? ` · ${escapeHTML(money(linked))} مخصومة من رصيدها` : ''}</p>`
        : '';
      return `<article class="investment-card-new"><div class="investment-card-top"><span class="investment-icon">${escapeHTML(item.type === 'gold' ? '🥇' : item.type === 'crypto' ? '₿' : item.type === 'real' ? '🏠' : '📈')}</span><span class="row-actions"><button class="tx-action" type="button" data-action="edit-investment" data-index="${index}" aria-label="تعديل">✎</button><button class="tx-action danger" type="button" data-action="delete-investment" data-index="${index}" aria-label="حذف">×</button></span></div><small>${escapeHTML(typeLabels[item.type] || item.type || 'استثمار')}</small><h3>${escapeHTML(item.name || 'استثمار')}</h3><strong class="investment-value">${escapeHTML(nativeMoney(item.value, item.currency || 'EGP'))}</strong><div class="investment-foot"><span>الأصل ${escapeHTML(nativeMoney(itemCost, item.currency || 'EGP'))}</span><strong class="${gain >= 0 ? 'is-good' : 'is-danger'}">${escapeHTML(money(toEGP(gain, item.currency, state().rates), { sign: true }))} · ${escapeHTML(`${Number(gainPct).toFixed(1)}%`)}</strong></div>${walletNote}</article>`;
    }).join('');
  }

  /** اختيار المحفظة اللي المبلغ طلع منها: بالرصيد، عشان يعرف قبل ما يتخصم. */
  function investmentWalletOptions(selected = '') {
    const options = ['<option value="">بدون محفظة (مفيش خصم من رصيد)</option>'];
    for (const wallet of list(state().wallets)) {
      const balance = nativeMoney(wallet.balance, wallet.currency || 'EGP');
      options.push(`<option value="${escapeHTML(wallet.key)}"${String(wallet.key) === String(selected) ? ' selected' : ''}>${escapeHTML(wallet.icon || '🏦')} ${escapeHTML(wallet.name || 'محفظة')} · ${escapeHTML(balance)}</option>`);
    }
    return options.join('');
  }

  /** تحريك رصيد محفظة بالمبلغ بالجنيه: موجب = رجوع للمحفظة، سالب = خصم منها. */
  function moveWalletMoney(key, amountEGP) {
    const wallet = walletFor(key);
    if (!wallet || !amountEGP) return;
    wallet.balance = round2(Number(wallet.balance || 0) + converted(amountEGP, 'EGP', wallet.currency || 'EGP'));
  }

  /**
   * بتنفّذ حركة فلوس الاستثمار على المحافظ. بترجّع linkedCost الجديد، أو null لو المحفظة مش مكفية.
   * المبلغ اللي بيتخصم هو التكلفة (اللي دفعه) بالجنيه — مش القيمة الحالية.
   */
  function applyInvestmentWalletMove(previous, next) {
    const costEGP = toEGP(next.cost, next.currency || 'EGP', state().rates);
    const plan = planInvestmentWalletMove({ previous, costEGP, wallet: next.wallet, wallets: state().wallets, rates: state().rates });
    if (plan.error === 'insufficient') { toast('رصيد المحفظة مش كافي للمبلغ ده.', 'error'); return null; }
    if (plan.error === 'wallet-missing') { toast('المحفظة اللي اختارتها مش موجودة.', 'error'); return null; }
    plan.moves.forEach(move => moveWalletMoney(move.wallet, move.amountEGP));
    return plan.linkedCost;
  }

  function openInvestment(index = null) {
    const old = index === null ? null : list(state().investments)[index];
    $('investmentForm').reset(); $('investmentEditIndex').value = index === null ? '' : String(index);
    $('investmentDialogTitle').textContent = old ? 'تعديل الاستثمار' : 'استثمار جديد';
    $('investmentName').value = old?.name || ''; $('investmentType').value = old?.type || 'stocks'; $('investmentCurrency').value = old?.currency || 'EGP';
    $('investmentValue').value = old?.value ?? ''; $('investmentCost').value = old?.cost ?? old?.originalAmount ?? '';
    $('investmentShares').value = old?.shares ?? ''; $('investmentPrice').value = old?.pricePerShare ?? '';
    $('investmentNote').value = old?.note || '';
    $('investmentWallet').innerHTML = investmentWalletOptions(old?.wallet || '');
    $('investmentWallet').value = old?.wallet || '';
    const linked = investmentLinkedCost(old);
    $('investmentWalletHint').textContent = linked > 0
      ? `مخصوم من محفظتك لحد دلوقتي ${money(linked)}. لو زوّدت التكلفة، الفرق بس هو اللي هيتخصم.`
      : 'المبلغ اللي دفعته هيتخصم من المحفظة اللي تختارها، ومش هيتحسب في مصروف اليوم ولا الشهر.';
    show('investmentDialog');
  }

  function saveInvestment(event) {
    event.preventDefault();
    const indexText = $('investmentEditIndex').value; const index = indexText === '' ? -1 : Number(indexText);
    const previous = index >= 0 ? state().investments[index] : null;
    const value = Number($('investmentValue').value); const costValue = $('investmentCost').value === '' ? value : Number($('investmentCost').value);
    if (!Number.isFinite(value) || value < 0 || !Number.isFinite(costValue) || costValue < 0) { toast('راجع القيمة الحالية والتكلفة.', 'error'); return; }
    const shares = Number($('investmentShares').value) || 0; const price = Number($('investmentPrice').value) || (shares > 0 ? value / shares : 0);
    const cost = costValue;
    const wallet = $('investmentWallet').value || '';
    const investment = { ...(previous || {}), name: $('investmentName').value.trim(), type: $('investmentType').value, currency: $('investmentCurrency').value, value, cost, shares, pricePerShare: price, returnPct: cost ? (value - cost) / cost * 100 : 0, note: $('investmentNote').value.trim(), wallet };
    if (!investment.name) { toast('اكتب اسم الاستثمار.', 'error'); return; }
    const linkedCost = applyInvestmentWalletMove(previous, investment);
    if (linkedCost === null) return;
    investment.linkedCost = linkedCost;
    if (previous) state().investments[index] = investment; else state().investments.unshift(investment);
    const moved = linkedCost - investmentLinkedCost(previous);
    close('investmentDialog');
    commitChanges(moved > 0
      ? `${previous ? 'تم تحديث الاستثمار' : 'تم تسجيل الاستثمار'}، وخصمنا ${money(moved)} من محفظتك.`
      : moved < 0 ? `تم تحديث الاستثمار، ورجّعنا ${money(-moved)} لمحفظتك.`
        : previous ? 'تم تحديث الاستثمار.' : 'تم تسجيل الاستثمار.');
  }

  function deleteInvestment(index) {
    const investment = state().investments[index]; if (!investment) return;
    const linked = investmentLinkedCost(investment);
    const wallet = linked > 0 ? walletFor(investment.wallet) : null;
    const refundNote = wallet ? `\n${money(linked)} هيرجعوا لرصيد محفظة «${wallet.name || 'محفظتك'}».` : '';
    if (!confirm(`حذف الاستثمار «${investment.name || 'بدون اسم'}»؟${refundNote}`)) return;
    if (wallet) moveWalletMoney(investment.wallet, linked);
    state().investments.splice(index, 1);
    commitChanges(wallet ? 'تم حذف الاستثمار ورجّعنا المبلغ للمحفظة.' : 'تم حذف الاستثمار.');
  }

  function renderCategories() {
    const target = $('managedCategoryList'); if (!target) return;
    const categories = categoryList();
    target.innerHTML = categories.map(category => `<div class="managed-category-row"><span class="category-color-dot" style="--category-color:${escapeHTML(category.color || '#7ce0b3')}">${escapeHTML(category.icon || '🧾')}</span><div class="managed-category-copy"><strong>${escapeHTML(category.name)}</strong><small>${category.essential ? 'أساسية — تدخل في حد اليوم' : 'ترفيهية / أخرى — لا تدخل في حد اليوم'}</small></div><label class="category-essential-inline"><input type="checkbox" data-action="toggle-category-essential" data-key="${escapeHTML(category.key)}"${category.essential ? ' checked' : ''}><span>أساسية</span></label><span class="row-actions"><button class="tx-action" type="button" data-action="edit-category" data-key="${escapeHTML(category.key)}" aria-label="تعديل الفئة">✎</button><button class="tx-action danger" type="button" data-action="delete-category" data-key="${escapeHTML(category.key)}" aria-label="حذف الفئة">×</button></span></div>`).join('');
  }

  function openCategory(category = null) {
    $('categoryForm').reset(); $('categoryEditKey').value = category?.key || '';
    $('categoryDialogTitle').textContent = category ? 'تعديل الفئة' : 'فئة جديدة';
    $('categoryName').value = category?.name || ''; $('categoryIcon').value = category?.icon || '🧾'; $('categoryColor').value = category?.color || '#7ce0b3'; $('categoryEssential').checked = category?.essential === true;
    show('categoryDialog');
  }

  function saveCategory(event) {
    event.preventDefault();
    const keyExisting = $('categoryEditKey').value; const old = keyExisting ? state().categories.find(item => String(item.key) === keyExisting) : null;
    const core = keyExisting ? categoryList().find(item => item.key === keyExisting && item.isCore) : null;
    const category = { ...(old || {}), key: keyExisting || uid('category'), name: $('categoryName').value.trim(), icon: $('categoryIcon').value.trim() || '🧾', color: $('categoryColor').value || '#7ce0b3', essential: $('categoryEssential').checked };
    if (!category.name) { toast('اكتب اسم الفئة.', 'error'); return; }
    if (old) state().categories[state().categories.indexOf(old)] = category;
    else if (core) state().categories.push(category);
    else state().categories.unshift(category);
    close('categoryDialog'); commitChanges(core ? 'تم تحديث تصنيف الفئة الأساسية.' : old ? 'تم تعديل الفئة.' : 'تمت إضافة الفئة.');
  }

  function toggleCategory(key, essential) {
    const meta = categoryList().find(item => item.key === key); if (!meta) return;
    const old = state().categories.find(item => String(item.key) === String(key));
    const record = { ...(old || meta), key, name: old?.name || meta.name, icon: old?.icon || meta.icon, color: old?.color || meta.color, essential };
    if (old) state().categories[state().categories.indexOf(old)] = record; else state().categories.push(record);
    commitChanges(essential ? 'الفئة بقت أساسية وتدخل في حد اليوم.' : 'الفئة بقت ترفيهية، ومخصصها محفوظ لو رجعتها أساسية.');
  }

  /** Deleting any category keeps its transactions: they stay saved and show under «أخرى». */
  function deleteCategory(key) {
    const category = categoryList().find(item => item.key === String(key));
    if (!category) return;
    const related = list(state().transactions)
      .filter(tx => getCategory(getTransactionCategoryKey(tx, ''), state().categories)?.key === String(key)).length;
    const note = related ? ` ${related} حركة مرتبطة بيها هتفضل محفوظة وتظهر تحت «أخرى».` : '';
    if (!confirm(`حذف الفئة «${category.name}»؟${note}`)) return;
    const old = list(state().categories).find(item => String(item.key) === String(key));
    const record = { ...(old || {}), key: String(key), name: old?.name || category.name, icon: old?.icon || category.icon, color: old?.color || category.color, essential: old?.essential ?? category.essential, hidden: true };
    if (old) state().categories[state().categories.indexOf(old)] = record;
    else state().categories.push(record);
    commitChanges('تم حذف الفئة. الحركات المرتبطة بيها لسه محفوظة وبتظهر تحت «أخرى».');
  }

  function renderWeekly() {
    const input = $('weeklyMonthPicker'); if (!input) return;
    if (!input.value) input.value = currentMonthKey();
    const month = input.value || currentMonthKey();
    const { weeks } = calculateWeeklyRollover({ transactions: state().transactions, weeklyBudgets: state().weeklyBudgets, monthKey: month, today: today(), rates: state().rates });
    const target = $('weeklyBudgetList'); if (!target) return;
    target.innerHTML = weeks.map(week => {
      const carryNote = week.hasCarry
        ? `<small class="weekly-carry">${week.carriedIn > 0 ? 'مرحّل من الأسبوع اللي فات' : 'عليك من الأسبوع اللي فات'} ${escapeHTML(money(Math.abs(week.carriedIn)))}</small>`
        : '';
      const shareNote = week.isCurrent && week.hasLimit
        ? `<small class="weekly-share">حصة اليوم من الأسبوع ${escapeHTML(money(week.dailyShare))}</small>`
        : '';
      const partialNote = week.partial && week.hasLimit
        ? `<small class="weekly-carry">آخر ${Number(week.days) || 0} أيام في الشهر، فالسقف محسوب ${Number(week.days) || 0}/٧ من سقف الأسبوع: ${escapeHTML(money(week.effectiveLimit))}</small>`
        : '';
      return `<article class="weekly-card${week.isCurrent ? ' is-current' : ''}"><div class="weekly-card-heading"><span>الأسبوع ${week.index}</span><small>${escapeHTML(formatDate(week.start))} – ${escapeHTML(formatDate(week.end))}</small></div><div class="weekly-stats"><div><small>السقف</small><strong>${week.hasLimit ? escapeHTML(money(week.cap)) : '—'}</strong></div><div><small>المصروف الفعلي</small><strong>${escapeHTML(money(week.spent))}</strong></div><div><small>المتبقي</small><strong class="${week.remaining < 0 ? 'is-danger' : ''}">${week.hasLimit ? escapeHTML(money(week.remaining, { sign: week.remaining < 0 })) : 'حدد السقف'}</strong></div></div>${carryNote}${partialNote}${shareNote}<label class="weekly-limit-field">سقف الأسبوع (ج.م)<input type="number" min="0" step="50" inputmode="decimal" data-week-start="${week.start}" data-week-end="${week.end}" value="${week.limit || ''}" placeholder="المبلغ المتوقع"></label></article>`;
    }).join('');
    renderWeeklyComparison(weeks);
    const total = weeks.reduce((sum, week) => sum + week.limit, 0);
    $('weeklyBudgetTotal').textContent = `إجمالي السقوف المدخلة: ${money(total)}`;
  }
  function renderWeeklyComparison(weeks) {
    const target = $('weeklyComparison');
    if (!target) return;
    if (!weeks.length) { target.innerHTML = '<div class="weekly-compare-empty">مفيش أسابيع للمقارنة في الشهر ده.</div>'; return; }
    const max = Math.max(1, ...weeks.flatMap(week => [Number(week.effectiveLimit) || 0, Number(week.spent) || 0]));
    const currentDate = today();
    const width = value => Math.max(0, Math.min(100, (Number(value) || 0) / max * 100));
    target.innerHTML = weeks.map(week => {
      const current = currentDate >= week.start && currentDate <= week.end;
      const over = week.hasLimit && week.remaining < 0;
      const remaining = !week.hasLimit ? 'من غير سقف' : over ? `زيادة ${money(Math.abs(week.remaining))}` : `متبقي ${money(week.remaining)}`;
      return `<div class="weekly-compare-item${current ? ' is-current' : ''}${over ? ' is-over' : ''}" role="listitem"><div class="weekly-compare-copy"><span class="weekly-compare-title">الأسبوع ${week.index}${current ? '<span class="weekly-current-tag">الحالي</span>' : ''}</span><small>${escapeHTML(formatDate(week.start))} – ${escapeHTML(formatDate(week.end))}</small><span class="weekly-compare-remaining${over ? ' is-danger' : ''}">${escapeHTML(remaining)}</span></div><div class="weekly-compare-bars"><div class="weekly-bar-row"><small>السقف</small><span class="weekly-bar-track"><span class="weekly-bar-fill is-limit" style="width:${width(week.effectiveLimit)}%"></span></span><strong>${week.hasLimit ? escapeHTML(money(week.effectiveLimit)) : '—'}</strong></div><div class="weekly-bar-row"><small>المصروف</small><span class="weekly-bar-track"><span class="weekly-bar-fill is-spent" style="width:${width(week.spent)}%"></span></span><strong>${escapeHTML(money(week.spent))}</strong></div></div></div>`;
    }).join('');
  }

  function saveWeekly() {
    const month = $('weeklyMonthPicker').value || currentMonthKey();
    const slots = getMonthWeekSlots(month);
    const entered = [...document.querySelectorAll('[data-week-start][data-week-end]')];
    const current = list(state().weeklyBudgets);
    const next = current.filter(item => !slots.some(slot => slot.start === item.start && slot.end === item.end));
    for (const field of entered) {
      const limit = field.value === '' ? 0 : Number(field.value);
      if (!Number.isFinite(limit) || limit < 0) { toast('اكتب سقفاً صحيحاً لكل أسبوع أو اتركه فارغاً.', 'error'); return; }
      const slot = slots.find(item => item.start === field.dataset.weekStart && item.end === field.dataset.weekEnd);
      // بنحفظ الصف حتى لو السقف صفر: كده مسح السقف بيبان للشيت كقيمة صفر بدل ما الصف يختفي،
      // ودمج الشيت بيفهم إن ده مسح مقصود مش جهاز ناقصه بيانات.
      if (slot) next.push({ start: slot.start, end: slot.end, limit });
    }
    state().weeklyBudgets = next;
    const currentSlot = slots.find(slot => today() >= slot.start && today() <= slot.end);
    if (month === currentMonthKey() && currentSlot) {
      const saved = next.find(item => item.start === currentSlot.start && item.end === currentSlot.end);
      state().weeklyBudget = { ...(state().weeklyBudget || {}), startDate: currentSlot.start, start: currentSlot.start, end: currentSlot.end, limit: saved?.limit || 0 };
    }
    commitChanges('اتحفظت ميزانيات الأسابيع.');
  }

  /* ===== المصروف المتكرر: مفيش تسجيل من غير ردّه =====
     في يوم الاستحقاق مابيتسجلش أي حاجة لوحده. التطبيق بيسأله «هتدفع النهاردة؟»
     وبيعمل حساب الشهر على رده:
     - «دفعته» → بيتسجل حركة حقيقية بتاريخ يوم الدفع.
     - «مش هدفعه الشهر ده» → الشهر بيتحسب متخطّى، ويفضل باين في السطر، وتقدر ترجّعه.
     - «بعدين» → السؤال يرجع بعد شوية وأول ما يفتح التطبيق، والشهر لسه مستني ردّه.
     وقبل يوم الدفع بيومين بيوصله تنبيه بالاسم والمبلغ واليوم. */

  const RECURRING_SNOOZE_HOURS = 4;
  const RECURRING_SEEN_KEY = 'floosi_recurring_seen';
  const RECURRING_NOTIFIED_KEY = 'floosi_recurring_notified';

  /* خرائط على الجهاز نفسه (مش في الشيت): اللي شاف التنبيه النهاردة، واللي اتبعتله إشعار. */
  function deviceMap(key) {
    try {
      const raw = JSON.parse(localStorage.getItem(key) || '{}');
      return raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
    } catch { return {}; }
  }
  function saveDeviceMap(key, map) {
    try { localStorage.setItem(key, JSON.stringify(map)); } catch { /* التخزين المحلي مش متاح */ }
  }

  /* قراية حالة كل قالب في الشهر الحالي — من غير أي كتابة. */
  function recurringRows(month = currentMonthKey()) {
    return planRecurringMonth({
      recurring: list(state().recurring), transactions: list(state().transactions),
      monthKey: month, today: today(), categories: state().categories, rates: state().rates,
    });
  }

  /* «بعد يومين» مش «بعد 2 يوم»: العربي بيلف على الأرقام دي. */
  function daysAwayLabel(days) {
    const count = Math.round(Number(days) || 0);
    if (count <= 0) return 'النهاردة';
    if (count === 1) return 'بكرة';
    if (count === 2) return 'بعد يومين';
    if (count <= 10) return `بعد ${count} أيام`;
    return `بعد ${count} يوم`;
  }

  function recurringDaysLine(entry) {
    if (entry.state === 'waiting-day') return `يوم ${entry.requestedDay} من الشهر · الشهر ده مفيهوش يوم ${entry.requestedDay}`;
    if (entry.moved) return `يوم ${entry.requestedDay} من الشهر · الشهر ده يوم ${entry.dueDay}`;
    return `يوم ${entry.requestedDay} من الشهر`;
  }

  /* السطر بيقول الشهر ده إيه بالظبط: مستني ردّه، أو دفع، أو متخطّى، أو لسه مجاش. */
  function recurringStatusMarkup(entry, index) {
    const name = entry.item.desc || 'مصروف متكرر';
    const safeName = escapeHTML(name);
    if (entry.state === 'paid') {
      const day = entry.postedTx ? String(entry.postedTx.date || '').slice(8, 10) : '';
      const movedNote = entry.postedTx?.recurringMovedFrom
        ? ` · متحوّل من يوم ${entry.postedTx.recurringMovedFrom}`
        : '';
      const tag = entry.postedTx
        ? `<span class="subtle-tag is-paid">اتسجل يوم ${escapeHTML(day)}${escapeHTML(movedNote)}</span>`
        : `<span class="subtle-tag is-paid">مسجّل بإيدك يوم ${escapeHTML(String(entry.byHand?.date || '').slice(8, 10))}</span>`;
      const undo = entry.postedTx
        ? `<button class="tx-action" type="button" data-action="undo-recurring-post" data-id="${escapeHTML(entry.postedTx.id)}" aria-label="تراجع عن تسجيل «${safeName}»">↺</button>`
        : '';
      return { tag, action: undo };
    }
    if (entry.state === 'skipped') {
      const when = entry.skip?.dueDate ? ` · كان يوم ${escapeHTML(String(entry.skip.dueDate).slice(8, 10))}` : '';
      return {
        tag: `<span class="subtle-tag is-skipped">متخطّى الشهر ده${when}</span>`,
        action: `<button class="button button-quiet button-small" type="button" data-action="unskip-recurring" data-index="${index}">لسه هدفعه</button>`,
      };
    }
    if (entry.state === 'due') {
      const snoozed = entry.snoozedUntil > Date.now();
      return {
        tag: `<span class="subtle-tag is-waiting">${snoozed ? 'أجّلت السؤال' : 'مستني ردك'}</span>`,
        action: `<button class="button button-mint button-small is-pending" type="button" data-action="open-recurring-pay" data-index="${index}">هتدفع النهاردة؟</button>`,
      };
    }
    if (entry.state === 'waiting-day') {
      return {
        tag: '<span class="subtle-tag is-waiting">محتاج تحدد اليوم</span>',
        action: `<button class="button button-mint button-small is-pending" type="button" data-action="move-recurring-day" data-index="${index}">حدّد اليوم</button>`,
      };
    }
    const daysAway = daysBetween(today(), entry.dueDate);
    const soon = daysAwayLabel(daysAway);
    return {
      tag: `<span class="subtle-tag">${escapeHTML(soon)}</span>`,
      action: `<button class="button button-quiet button-small" type="button" data-action="apply-one-recurring" data-index="${index}">سجّله بدري</button>`,
    };
  }

  function renderRecurring() {
    const target = $('recurringList'); if (!target) return;
    ensureRecurringIds();
    const rows = recurringRows();
    if (!rows.length) { target.innerHTML = '<div class="empty-state">مفيش مصروفات متكررة لسه. أضف القوالب اللي بتحتاج تفتكرها كل شهر.</div>'; return; }
    target.innerHTML = rows.map((entry, index) => {
      const item = entry.item;
      const category = getCategory(item.catKey || item.cat, state().categories)?.name || item.catKey || 'أخرى';
      const wallet = walletFor(item.walletKey || item.wallet)?.name || 'بدون محفظة';
      const status = recurringStatusMarkup(entry, index);
      const pending = entry.state === 'due' || entry.state === 'waiting-day';
      const kind = item.type === 'withdrawal' ? 'سحب متكرر' : '';
      const metaLine = [kind, category, wallet, recurringDaysLine(entry)].filter(Boolean).join(' · ');
      return `<article class="recurring-row${pending ? ' is-pending' : ''}${entry.state === 'skipped' ? ' is-skipped' : ''}${item.type === 'withdrawal' ? ' is-withdrawal' : ''}"><span class="recurring-icon">${item.type === 'withdrawal' ? '↗' : '↻'}</span><div class="recurring-copy"><strong>${escapeHTML(item.desc || (item.type === 'withdrawal' ? 'سحب متكرر' : 'مصروف متكرر'))}</strong><small class="recurring-days">${escapeHTML(metaLine)}</small></div><strong>${escapeHTML(money(entry.amount))}</strong><span class="row-actions">${status.tag}${status.action}<button class="tx-action" type="button" data-action="edit-recurring" data-index="${index}" aria-label="تعديل">✎</button><button class="tx-action danger" type="button" data-action="delete-recurring" data-index="${index}" aria-label="حذف">×</button></span></article>`;
    }).join('');
    renderRecurringNotifyButton();
  }

  function renderRecurringNotifyButton() {
    const button = $('recurringNotifyBtn');
    if (!button) return;
    const supported = 'Notification' in window && 'serviceWorker' in navigator;
    const granted = supported && Notification.permission === 'granted';
    button.classList.toggle('is-hidden', granted);
    button.textContent = !supported
      ? 'التنبيه جوه التطبيق بس'
      : Notification.permission === 'denied'
        ? 'التنبيه مقفول من المتصفح'
        : 'فعّل التنبيه على الشاشة';
    button.disabled = !supported || Notification.permission === 'denied';
  }

  function openRecurring(index = null, { type = '' } = {}) {
    const old = index === null ? null : state().recurring[index];
    $('recurringForm').reset(); $('recurringEditIndex').value = index === null ? '' : String(index);
    $('recurringDesc').value = old?.desc || ''; $('recurringAmount').value = old?.amount ?? '';
    $('recurringDay').value = old?.day || 1; $('recurringCategory').innerHTML = categoryOptions(old?.catKey || old?.cat || 'other');
    $('recurringWallet').innerHTML = walletOptions(old?.walletKey || old?.wallet || '');
    setRecurringType(old?.type === 'withdrawal' ? 'withdrawal' : (type === 'withdrawal' ? 'withdrawal' : 'expense'));
    const label = $('recurringDayLabel'); if (label) label.textContent = dayFieldLabel($('recurringDay').value);
    show('recurringDialog');
  }

  /* نوع القالب: مصروف، أو سحب. السحب المتكرر بياخد فئة وبيتحسب مصروف فيها،
     وبيبان كمان في إجمالي السحوبات. */
  function setRecurringType(type) {
    const value = type === 'withdrawal' ? 'withdrawal' : 'expense';
    if ($('recurringType')) $('recurringType').value = value;
    document.querySelectorAll('[data-recurring-type]').forEach(button => {
      const active = button.dataset.recurringType === value;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
    if ($('recurringDialogTitle')) $('recurringDialogTitle').textContent = value === 'withdrawal' ? 'سحب متكرر' : 'مصروف متكرر';
    if ($('recurringCategoryLabel')) $('recurringCategoryLabel').textContent = value === 'withdrawal' ? 'بيتحسب من فئة' : 'الفئة';
    if ($('recurringTypeNote')) {
      $('recurringTypeNote').textContent = value === 'withdrawal'
        ? 'السحب المتكرر بيتحسب مصروف في الفئة اللي تختارها، وبيبان كمان في إجمالي السحوبات. وفي يومه بنسألك قبل ما يتسجل، وقبلها بيومين بننبهك.'
        : 'المصروف المتكرر مابيتسجلش لوحده: في يومه بنسألك «هتدفع النهاردة؟»، وقبلها بيومين بننبهك.';
    }
  }

  function saveRecurring(event) {
    event.preventDefault();
    const indexText = $('recurringEditIndex').value; const index = indexText === '' ? -1 : Number(indexText);
    const old = index >= 0 ? state().recurring[index] : null;
    const amount = Number($('recurringAmount').value); const day = Number($('recurringDay').value);
    if (!Number.isFinite(amount) || amount <= 0 || !Number.isInteger(day) || day < 1 || day > 31) { toast('راجع المبلغ ويوم الشهر.', 'error'); return; }
    const type = $('recurringType')?.value === 'withdrawal' ? 'withdrawal' : 'expense';
    const catKey = $('recurringCategory').value;
    // السحب المتكرر لازم فئة، عشان يتحسب في مصروفها.
    if (type === 'withdrawal' && !catKey) { toast('اختار الفئة اللي السحب المتكرر بيتحسب منها.', 'error'); return; }
    const record = { ...(old || {}), id: old?.id || uid('recurring'), desc: $('recurringDesc').value.trim(), amount, type, catKey, walletKey: $('recurringWallet').value, day, currency: 'EGP' };
    if (!record.desc) { toast('اكتب وصف المصروف.', 'error'); return; }
    if (old) state().recurring[index] = record; else state().recurring.unshift(record);
    // نوع القالب اتغيّر؟ الحركة اللي اتسجلت منه الشهر ده بتبعه على طول: سحب متكرر بيفضل
    // في مصروف الشهر وبينزل من المحفظة، بس بيخرج من صرف اليوم وبيبان في السحوبات.
    const aligned = reconcileRecurringPostings({ recurring: list(state().recurring), transactions: list(state().transactions), monthKey: currentMonthKey() });
    if (aligned.changed) state().transactions = aligned.transactions;
    close('recurringDialog');
    commitChanges(aligned.changed
      ? `اتحفظ القالب، والحركة اللي اتسجلت منه الشهر ده بقت ${record.type === 'withdrawal' ? 'سحب' : 'مصروف'}.`
      : (old ? 'تم تعديل قالب المصروف.' : 'اتحفظ المصروف المتكرر.'));
    runRecurringQuestions(600);
  }

  /* تسجيل المصروف المتكرر مرة واحدة للشهر ده، بعد ما هو قال إنه دفعه.
     التاريخ هو يوم الاستحقاق لو لسه النهاردة، ولو ردّ بعد يومه بنسجله بتاريخ ردّه
     والملاحظة بتقول إنه كان مستحق يوم كام — مفيش تاريخ بيتألف من غير ما يبان. */
  function postRecurringOnce(index, { allowOverdraft = false } = {}) {
    ensureRecurringIds();
    const item = state().recurring[index]; if (!item) return { ok: false, reason: 'gone' };
    const month = currentMonthKey(); const id = item.id;
    if (list(state().transactions).some(tx => tx.recurringId === id && tx.recurringMonth === month)) return { ok: false, reason: 'posted' };
    const resolution = recurringDayResolution(item, month);
    // يوم مش موجود في الشهر: مش بنحوّله ولا بنسيبه، بنسأله هو عايزه يوم كام.
    if (resolution.missing) return { ok: false, reason: 'needs-day' };
    const walletKey = item.walletKey || item.wallet; const wallet = walletFor(walletKey);
    // من غير محفظة، بنسيبه له بدل ما نسجله على محفظة غلط.
    if (!wallet) return { ok: false, reason: 'wallet' };
    const amount = Number(item.amount) || 0;
    if (!allowOverdraft && !hasEnough(wallet, amount, item.currency || 'EGP')) return { ok: false, reason: 'balance' };
    const dueDate = `${month}-${String(resolution.day).padStart(2, '0')}`;
    const answerDate = today();
    const date = answerDate > dueDate ? answerDate : dueDate;
    const movedNote = resolution.moved ? ` · اتحوّل من يوم ${resolution.requested} ليوم ${resolution.day} الشهر ده` : '';
    const lateNote = answerDate > dueDate ? ` · مستحق يوم ${resolution.day}، اتسجل يوم ${answerDate.slice(8, 10)}` : '';
    const withdrawal = item.type === 'withdrawal';
    const record = {
      id: uid('tx'), desc: item.desc, amount, currency: item.currency || 'EGP', type: withdrawal ? 'withdrawal' : 'expense',
      cat: item.catKey || item.cat || 'other', catKey: item.catKey || item.cat || 'other',
      wallet: walletKey, toWallet: '', date,
      note: `مصروف متكرر · اتسجل بعد ما أكّدت إنك دفعته${movedNote}${lateNote}`,
      recurring: true, recurringId: id, recurringMonth: month, recurringConfirmed: true,
    };
    // السحب المتكرر بيتحسب مصروف في فئته (ويفضل باين في السحوبات).
    if (withdrawal) record.countsAsExpense = true;
    if (resolution.moved) { record.recurringMovedFrom = resolution.requested; record.recurringMovedTo = resolution.day; }
    applyWalletEffect(record);
    list(state().transactions).unshift(record);
    return { ok: true, record };
  }

  function applyRecurringOne(index) {
    const result = postRecurringOnce(index);
    if (result.ok) return true;
    const item = state().recurring[index] || {};
    if (result.reason === 'needs-day') { openRecurringMove(index); return false; }
    if (result.reason === 'wallet') toast(`اختار محفظة لقالب «${item.desc}» الأول.`, 'warning');
    else if (result.reason === 'balance') toast(`رصيد محفظة «${walletFor(item.walletKey || item.wallet)?.name || ''}» مش كفاية لتسجيل ${item.desc}.`, 'warning');
    return false;
  }

  /* ===== سؤال يوم الدفع: هتدفع النهاردة؟ ===== */
  let payIndex = -1;

  function openRecurringPay(index) {
    ensureRecurringIds();
    const entry = recurringRows()[index];
    if (!entry || entry.state !== 'due') return false;
    payIndex = index;
    const item = entry.item;
    const name = item.desc || 'مصروف متكرر';
    const wallet = walletFor(item.walletKey || item.wallet);
    const late = entry.dueDate < today();
    $('recurringPayName').textContent = name;
    $('recurringPayAmount').textContent = `${money(entry.amount)} · يوم ${entry.dueDay}${entry.moved ? ` (متحوّل من ${entry.requestedDay})` : ''}`;
    const verb = item.type === 'withdrawal' ? 'سحب' : 'دفع';
    $('recurringPayQuestion').textContent = late
      ? `«${name}» كان مستحق يوم ${entry.dueDay}. ${verb === 'سحب' ? 'عملته؟' : 'دفعته؟'}`
      : `«${name}» مستحق النهاردة يوم ${entry.dueDay}. ${verb === 'سحب' ? 'هتسحبه؟' : 'هتدفعه؟'}`;
    $('recurringPayWallet').textContent = wallet
      ? `من محفظة «${wallet.name}» — الرصيد ${nativeMoney(wallet.balance, wallet.currency || 'EGP')}`
      : 'القالب ده من غير محفظة، فلازم تحدد محفظة الأول.';
    const short = wallet && !hasEnough(wallet, entry.amount, item.currency || 'EGP');
    $('recurringPayNote').textContent = late
      ? `لو دفعته هيتسجل بتاريخ النهاردة (${formatDate(today())})، والملاحظة هتقول إنه كان مستحق يوم ${entry.dueDay}.`
      : short
        ? 'الرصيد أقل من المبلغ — لو دفعته فعلًا هنخصمه والرصيد هيبان بالسالب.'
        : 'لو مش هتدفعه الشهر ده، الشهر هيتحسب متخطّى ويبان في الصفحة، وتقدر ترجّعه في أي وقت.';
    show('recurringPayDialog');
    focusNow($('recurringPayYes'));
    return true;
  }

  function snoozeRecurring(index) {
    const item = list(state().recurring)[index]; if (!item) return false;
    const month = currentMonthKey();
    const until = new Date(Date.now() + RECURRING_SNOOZE_HOURS * 3600 * 1000).toISOString();
    const snoozes = pruneRecurringMarks({ ...(item.snoozes && typeof item.snoozes === 'object' && !Array.isArray(item.snoozes) ? item.snoozes : {}), [month]: until }, month);
    state().recurring[index] = { ...item, snoozes };
    commitChanges('');
    // عشان السؤال يفضل «مسموح» يرجع بعد ما التأجيل يخلص في نفس الفتحة.
    askedThisSession.delete(`pay:${item.id}:${month}`);
    return true;
  }

  function skipRecurringMonth(index) {
    const item = list(state().recurring)[index]; if (!item) return false;
    const month = currentMonthKey();
    const entry = recurringRows()[index];
    if (!entry || entry.state !== 'due') return false;
    const skips = pruneRecurringMarks({ ...(item.skips && typeof item.skips === 'object' && !Array.isArray(item.skips) ? item.skips : {}), [month]: { at: new Date().toISOString(), dueDate: entry.dueDate } }, month);
    const snoozes = { ...(item.snoozes || {}) };
    delete snoozes[month];
    state().recurring[index] = { ...item, skips, snoozes };
    commitChanges(`«${item.desc || 'مصروف متكرر'}» اتحسب متخطّى في ${formatMonth(month)} — مش هيتسجل، وتقدر ترجّعه من نفس الصفحة.`);
    runRecurringQuestions(500);
    return true;
  }

  function unskipRecurringMonth(index) {
    const item = list(state().recurring)[index]; if (!item) return false;
    const month = currentMonthKey();
    const skips = { ...(item.skips && typeof item.skips === 'object' && !Array.isArray(item.skips) ? item.skips : {}) };
    if (!skips[month]) return false;
    delete skips[month];
    state().recurring[index] = { ...item, skips };
    askedThisSession.delete(`pay:${item.id}:${month}`);
    commitChanges(`«${item.desc || 'مصروف متكرر'}» رجع مستني ردك في ${formatMonth(month)}.`);
    runRecurringQuestions(500);
    return true;
  }

  function answerRecurringPay(choice) {
    const index = payIndex;
    close('recurringPayDialog');
    if (index < 0) return false;
    const entry = recurringRows()[index];
    const item = entry?.item;
    if (!entry || !item) { payIndex = -1; return false; }
    const name = item.desc || 'مصروف متكرر';
    payIndex = -1;
    if (choice === 'later') {
      snoozeRecurring(index);
      toast(`هرجع أسألك عن «${name}» بعد ${RECURRING_SNOOZE_HOURS} ساعات، أو أول ما تفتح التطبيق بعد كده.`);
      return true;
    }
    if (choice === 'skip') return skipRecurringMonth(index);
    const result = postRecurringOnce(index, { allowOverdraft: true });
    if (!result.ok) {
      if (result.reason === 'wallet') toast(`«${name}» من غير محفظة — اختار محفظة من تعديل القالب عشان يتسجل.`, 'warning');
      else if (result.reason === 'posted') toast(`«${name}» متسجل خلاص الشهر ده.`, 'warning');
      else if (result.reason === 'needs-day') openRecurringMove(index);
      else toast('مش عارف أسجله دلوقتي.', 'error');
      return false;
    }
    commitChanges(`اتسجل «${name}» بتاريخ ${formatDate(result.record.date)} بعد ما أكّدت إنك دفعته.`);
    runRecurringQuestions(600);
    return true;
  }

  /* ===== تنبيه قبل الدفع بيومين ===== */
  const reminderKeyOf = entry => `${entry.id}:${entry.dueDate}`;

  function recurringReminders() {
    return planRecurringReminders({
      recurring: list(state().recurring), transactions: list(state().transactions),
      monthKey: currentMonthKey(), today: today(), categories: state().categories, rates: state().rates,
    });
  }

  function reminderSeenToday(entry) {
    return deviceMap(RECURRING_SEEN_KEY)[reminderKeyOf(entry)] === today();
  }

  /* السطر اللي في النظرة العامة وفي صفحة المتكرر: بيقول قبل الدفع بيومين،
     ولو مفتحش التطبيق في يوم التنبيه بيفضل يقول «باقي يوم» لحد ما يوم الدفع ييجي. */
  function renderRecurringReminder() {
    const targets = [$('recurringReminder')].filter(Boolean);
    const reminders = recurringReminders();
    const asks = planRecurringAsks({
      recurring: list(state().recurring), transactions: list(state().transactions),
      monthKey: currentMonthKey(), today: today(), categories: state().categories, rates: state().rates,
    });
    const visible = reminders.filter(entry => !reminderSeenToday(entry));
    const rows = [];
    for (const entry of asks) {
      const name = entry.item.desc || 'مصروف متكرر';
      rows.push(`<div class="reminder-row is-ask"><span class="reminder-icon" aria-hidden="true">؟</span><div class="reminder-copy"><strong>«${escapeHTML(name)}» مستحق النهاردة</strong><small>${escapeHTML(money(entry.amount))} · يوم ${entry.dueDay} — محتاج ردك</small></div><button class="button button-mint button-small" type="button" data-action="open-recurring-pay" data-index="${list(state().recurring).findIndex(entry2 => String(entry2.id) === String(entry.id))}">ردّ عليّا</button></div>`);
    }
    for (const entry of visible) {
      const name = entry.item.desc || 'مصروف متكرر';
      const when = entry.daysAway === 2 ? 'فاضل يومين على دفع' : 'باقي يوم على دفع';
      const monthLabel = entry.monthKey === currentMonthKey() ? '' : ` · ${formatMonth(entry.monthKey)}`;
      rows.push(`<div class="reminder-row"><span class="reminder-icon" aria-hidden="true">⏰</span><div class="reminder-copy"><strong>${when} «${escapeHTML(name)}»</strong><small>${escapeHTML(money(entry.amount))} · يوم ${entry.dueDay}${escapeHTML(monthLabel)}</small></div><button class="button button-quiet button-small" type="button" data-action="dismiss-recurring-reminder">تمام</button></div>`);
    }
    const html = rows.length ? rows.join('') : '';
    for (const target of targets) {
      target.innerHTML = html;
      target.classList.toggle('is-hidden', !rows.length);
    }
    updateRecurringBadge(asks.length + visible.length);
    void notifyRecurringReminders(visible);
  }

  function dismissRecurringReminder() {
    const seen = deviceMap(RECURRING_SEEN_KEY);
    const day = today();
    const keep = {};
    for (const [key, value] of Object.entries(seen)) if (value === day) keep[key] = value;
    for (const entry of recurringReminders()) keep[reminderKeyOf(entry)] = day;
    saveDeviceMap(RECURRING_SEEN_KEY, keep);
    renderRecurringReminder();
  }

  function updateRecurringBadge(count) {
    try {
      if (count > 0 && navigator.setAppBadge) { void navigator.setAppBadge(count); return; }
      if (navigator.clearAppBadge) void navigator.clearAppBadge();
    } catch { /* الأيقونة على الجهاز ده مابتاخدش رقم */ }
  }

  /* إشعار من عامل الخدمة: بيبان في مركز الإشعارات، وبيعرض الرقم على الأيقونة.
     من غير سيرفر دفع، فالإشعار بيتبعت وقت ما التطبيق شغال (حتى لو في الخلفية). */
  async function notifyRecurringReminders(entries) {
    if (!entries.length) return;
    if (!('Notification' in window) || Notification.permission !== 'granted') return;
    if (!('serviceWorker' in navigator)) return;
    const sent = deviceMap(RECURRING_NOTIFIED_KEY);
    const day = today();
    const fresh = entries.filter(entry => sent[reminderKeyOf(entry)] !== day);
    if (!fresh.length) return;
    try {
      const registration = await navigator.serviceWorker.ready;
      if (!registration?.showNotification) return;
      for (const entry of fresh) {
        const name = entry.item.desc || 'مصروف متكرر';
        const when = entry.daysAway === 2 ? 'فاضل يومين' : 'باقي يوم';
        await registration.showNotification(`فلوسي · ${when} على «${name}»`, {
          body: `${money(entry.amount)} · يوم ${entry.dueDay}. افتح فلوسي وقول هتدفعه ولا لا.`,
          tag: `floosi-recurring-${reminderKeyOf(entry)}`,
          icon: 'icons/icon-192.png',
          badge: 'icons/icon-192.png',
          dir: 'rtl',
          lang: 'ar',
          data: { url: './?page=recurring' },
        });
        sent[reminderKeyOf(entry)] = day;
      }
      const keep = {};
      for (const [key, value] of Object.entries(sent)) if (value === day) keep[key] = value;
      saveDeviceMap(RECURRING_NOTIFIED_KEY, keep);
    } catch { /* الإشعارات مش متاحة على الجهاز ده، والتنبيه جوه التطبيق شغال */ }
  }

  async function enableRecurringNotifications() {
    if (!('Notification' in window) || !('serviceWorker' in navigator)) {
      toast('الجهاز ده مش بيدعم الإشعارات — التنبيه هيبان جوه التطبيق وعلى الأيقونة.', 'warning');
      return false;
    }
    if (Notification.permission === 'granted') { toast('التنبيه على الشاشة شغال.'); return true; }
    if (Notification.permission === 'denied') {
      toast('الإشعارات مقفولة من إعدادات المتصفح. التنبيه جوه التطبيق شغال عادي.', 'warning');
      return false;
    }
    try {
      const result = await Notification.requestPermission();
      renderRecurringNotifyButton();
      if (result === 'granted') { toast('تم. هينبهك على الشاشة قبل الدفع بيومين.'); void notifyRecurringReminders(recurringReminders().filter(entry => !reminderSeenToday(entry))); return true; }
      toast('من غير إذن الإشعارات، التنبيه هيفضل جوه التطبيق.', 'warning');
      return false;
    } catch { return false; }
  }

  /* ===== سؤال اليوم اللي مش موجود في الشهر =====
     القالب بيفضل على يومه (٣٠ أو ٣١). لو الشهر الحالي مفيهوش اليوم ده، بنسأله
     أول ما يفتح التطبيق في الشهر: تدفعه الشهر ده يوم كام؟ والإجابة بتتحفظ للشهر ده
     بس في dayMoves، فالقالب ما بيتغيّرش والشهور الجاية بتشتغل على يومها الأصلي.
     سؤال اليوم بيجي قبل سؤال الدفع، وسؤال واحد بس في المرة. */
  let moveIndex = -1;
  let moveLastDay = 0;
  let questionTimer = 0;
  const askedThisSession = new Set();

  function pendingDayMoves() {
    const month = currentMonthKey();
    const waiting = planRecurringMissingDays({
      recurring: list(state().recurring), transactions: list(state().transactions),
      monthKey: month, today: today(), rates: state().rates,
    });
    return waiting
      .map(item => ({ item, index: list(state().recurring).findIndex(entry => String(entry.id) === String(item.id)) }))
      .filter(entry => entry.index >= 0);
  }

  /* كل الأسئلة اللي مستنيا: الأول «تدفعه يوم كام» (لازم قبل أي حاجة)، وبعده
     «هتدفع النهاردة» مرتب بالأقدم استحقاق. */
  function recurringQuestions() {
    const month = currentMonthKey();
    const indexOf = id => list(state().recurring).findIndex(entry => String(entry.id) === String(id));
    const days = pendingDayMoves().map(entry => ({ kind: 'day', id: String(entry.item.id), index: entry.index }));
    const pays = planRecurringAsks({
      recurring: list(state().recurring), transactions: list(state().transactions),
      monthKey: month, today: today(), categories: state().categories, rates: state().rates,
    }).map(entry => ({ kind: 'pay', id: String(entry.id), index: indexOf(entry.id) }))
      .filter(question => question.index >= 0);
    return [...days, ...pays];
  }

  /* بيسأل سؤال واحد بس في المرة، وبيستنى أي شاشة مفتوحة تقفل الأول عشان
     السؤالين ما يركبوش فوق بعض. لو قال «بعدين» السؤال بيرجع بعد شوية. */
  function runRecurringQuestions(delay = 1200, { force = false } = {}) {
    clearTimeout(questionTimer);
    const startedAt = Date.now();
    const tick = () => {
      if (document.querySelector('dialog[open]')) {
        if (Date.now() - startedAt < 12000) { questionTimer = setTimeout(tick, 500); return; }
        return;
      }
      const month = currentMonthKey();
      const next = recurringQuestions().find(question => force || !askedThisSession.has(`${question.kind}:${question.id}:${month}`));
      if (!next) return;
      askedThisSession.add(`${next.kind}:${next.id}:${month}`);
      const opened = next.kind === 'day' ? openRecurringMove(next.index) : openRecurringPay(next.index);
      if (!opened) runRecurringQuestions(300);
    };
    questionTimer = setTimeout(tick, delay);
  }

  function openRecurringMove(index) {
    ensureRecurringIds();
    const item = list(state().recurring)[index];
    if (!item) return false;
    const month = currentMonthKey();
    const resolution = recurringDayResolution(item, month);
    if (!resolution.missing) { return false; }
    moveIndex = index; moveLastDay = resolution.lastDay;
    const monthName = formatMonth(month);
    const name = item.desc || 'مصروف متكرر';
    $('recurringMoveMonth').textContent = monthName;
    $('recurringMoveTitle').textContent = `مفيش يوم ${resolution.requested} في الشهر ده`;
    $('recurringMoveDesc').textContent = name;
    $('recurringMoveAmount').textContent = `${money(toEGP(item.amount, item.currency || 'EGP', state().rates))} · يوم ${resolution.requested} من الشهر`;
    $('recurringMoveQuestion').textContent = `«${name}» بيتدفع يوم ${resolution.requested}، و${monthName} آخره يوم ${resolution.lastDay}. تحب تدفعه الشهر ده يوم كام؟`;
    $('recurringMoveNote').textContent = `التحويل للشهر ده بس. القالب بيفضل على يوم ${resolution.requested}، والشهر الجاي لو مفيهوش اليوم هنسألك تاني. بعد ما تحدد اليوم هنسألك دفعت ولا لا.`;
    const currentDay = Number(today().slice(8, 10));
    $('recurringMoveGrid').innerHTML = dayGrid(resolution.lastDay).map(day => {
      const classes = ['day-picker-day'];
      if (day === currentDay) classes.push('is-today');
      return `<button type="button" class="${classes.join(' ')}" data-move-day="${day}" aria-label="يوم ${day}">${day}</button>`;
    }).join('');
    $('recurringMoveLastDay').textContent = `آخر يوم في الشهر (${resolution.lastDay})`;
    show('recurringMoveDialog');
    // التركيز على «آخر يوم» بدل ما يقف على زر الإغلاق أول ما الشاشة تفتح.
    $('recurringMoveLastDay').focus();
    return true;
  }

  function applyRecurringMove(index, day) {
    const item = list(state().recurring)[index]; if (!item) return false;
    const month = currentMonthKey();
    const resolution = recurringDayResolution(item, month);
    if (!resolution.missing) return false;
    const numeric = Math.round(Number(day));
    if (!Number.isInteger(numeric) || numeric < 1 || numeric > resolution.lastDay) return false;
    const target = numeric;
    const moves = pruneDayMoves({ ...(item.dayMoves && typeof item.dayMoves === 'object' && !Array.isArray(item.dayMoves) ? item.dayMoves : {}), [month]: target }, month);
    state().recurring[index] = { ...item, dayMoves: moves };
    close('recurringMoveDialog');
    const name = item.desc || 'مصروف متكرر';
    commitChanges(target <= Number(today().slice(8, 10))
      ? `«${name}» اتحوّل ليوم ${target} في الشهر ده، والقالب لسه على يوم ${resolution.requested}.`
      : `«${name}» اتحوّل ليوم ${target} في الشهر ده بس.`);
    // بعد ما حدد اليوم، بنكمل للسؤال اللي بعده: دفعت ولا لا.
    runRecurringQuestions(600);
    return true;
  }

  /* تراجع عن تسجيل متكرر: بيمسح الحركة ويرجّع رصيد المحفظة زي ما كان. */
  function undoRecurringPost(id) {
    const transaction = list(state().transactions).find(item => String(item.id) === String(id));
    if (!transaction) return;
    applyWalletEffect(transaction, true);
    state().transactions = list(state().transactions).filter(item => String(item.id) !== String(id));
    commitChanges('اتمسح المصروف المتكرر، ورصيد المحفظة رجع زي ما كان.');
    runRecurringQuestions(600);
  }

  function deleteRecurring(index) {
    const item = state().recurring[index]; if (!item || !confirm(`حذف قالب «${item.desc || 'مصروف متكرر'}»؟`)) return;
    state().recurring.splice(index, 1); commitChanges('تم حذف قالب المصروف المتكرر.');
  }

  function getSummaryDates(range) {
    const now = today();
    if (range === 'today') return [now, now];
    if (range === 'yesterday') { const y = dateOffset(now, -1); return [y, y]; }
    if (range === 'week') return [dateOffset(now, -6), now];
    if (range === 'month') return [`${currentMonthKey()}-01`, now];
    return [safeDate($('summaryStart').value), safeDate($('summaryEnd').value)];
  }

  function openSummary() {
    $('summaryRange').value = 'month'; $('summaryCustomRange').classList.add('is-hidden');
    $('summaryStart').value = `${currentMonthKey()}-01`; $('summaryEnd').value = today(); summaryDetailsOpen = false;
    $('summaryDetailsWrap').classList.add('is-hidden'); $('toggleSummaryDetails').textContent = 'عرض التفاصيل';
    renderSummary(); show('summaryDialog');
  }

  function renderSummary() {
    const range = $('summaryRange').value || 'month';
    $('summaryCustomRange').classList.toggle('is-hidden', range !== 'custom');
    const [start, end] = getSummaryDates(range);
    if (start > end) { $('summaryResult').innerHTML = '<p class="inline-warning">تاريخ البداية لازم يكون قبل النهاية.</p>'; return; }
    const transactions = list(state().transactions).filter(tx => tx.date >= start && tx.date <= end);
    const income = transactions.filter(tx => tx.type === 'income').reduce((sum, tx) => sum + toEGP(tx.amount, tx.currency, state().rates), 0);
    const expenses = transactions.filter(tx => tx.type === 'expense').reduce((sum, tx) => sum + toEGP(tx.amount, tx.currency, state().rates), 0);
    $('summaryResult').innerHTML = `<div class="summary-result-period">${escapeHTML(formatDate(start))} — ${escapeHTML(formatDate(end))} · ${transactions.length} حركة</div><div class="summary-result-cards"><div><span>الدخل</span><strong>${escapeHTML(money(income))}</strong></div><div><span>المصروف</span><strong>${escapeHTML(money(expenses))}</strong></div><div><span>الصافي</span><strong class="${income - expenses < 0 ? 'is-danger' : ''}">${escapeHTML(money(income - expenses, { sign: true }))}</strong></div></div>`;
    const totals = new Map();
    for (const tx of transactions.filter(item => item.type === 'expense')) {
      const key = getTransactionCategoryKey(tx, 'other'); const meta = getCategory(key, state().categories);
      totals.set(key, { name: meta?.name || tx.cat || tx.category || 'أخرى', icon: meta?.icon || '🧾', amount: (totals.get(key)?.amount || 0) + toEGP(tx.amount, tx.currency, state().rates) });
    }
    const categories = [...totals.values()].sort((a, b) => b.amount - a.amount).slice(0, 6); const max = Math.max(1, ...categories.map(item => item.amount));
    $('summaryCategories').innerHTML = categories.length ? categories.map(item => `<div class="category-row"><span class="category-name"><span class="category-emoji">${escapeHTML(item.icon)}</span><span>${escapeHTML(item.name)}</span></span><span class="category-meter"><span style="width:${Math.max(3, item.amount / max * 100)}%"></span></span><strong class="category-amount">${escapeHTML(money(item.amount))}</strong></div>`).join('') : '<div class="category-empty">مفيش مصروفات في الفترة دي.</div>';
    $('summaryDetails').innerHTML = transactions.length ? [...transactions].sort((a, b) => String(b.date).localeCompare(String(a.date))).map(tx => { const key = getTransactionCategoryKey(tx); const category = getCategory(key, state().categories); return `<div class="tx-row"><span class="tx-icon">${tx.type === 'income' ? '↙' : tx.type === 'transfer' ? '⇄' : tx.type === 'withdrawal' ? '↗' : escapeHTML(category?.icon || '🧾')}</span><span class="tx-main"><strong class="tx-title">${escapeHTML(tx.desc || tx.cat || tx.category || 'حركة مالية')}</strong><small class="tx-meta">${escapeHTML(formatDate(tx.date))} · ${escapeHTML(tx.type === 'income' ? 'دخل' : tx.type === 'transfer' ? 'تحويل' : tx.type === 'withdrawal' ? 'سحب' : category?.name || tx.cat || tx.category || 'مصروف')}</small></span><strong class="tx-amount">${escapeHTML(tx.type === 'income' ? '+' : tx.type === 'expense' || tx.type === 'withdrawal' ? '−' : '')}${escapeHTML(nativeMoney(tx.amount, tx.currency || 'EGP'))}</strong></div>`; }).join('') : '<div class="empty-state">مفيش حركات مسجلة في المدة دي.</div>';
    $('summaryDetailsWrap').classList.toggle('is-hidden', !summaryDetailsOpen);
  }

  function summaryText() {
    const result = $('summaryResult').innerText.replace(/\s+/g, ' ').trim();
    const categories = $('summaryCategories').innerText.replace(/\s+/g, ' ').trim();
    return `ملخص فلوسي: ${result}. ${categories}`;
  }

  async function shareText(text) {
    try {
      if (navigator.share) await navigator.share({ title: 'ملخص فلوسي', text });
      else if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(text); toast('اتنسخ الملخص — تقدر تبعته في أي تطبيق.'); }
      else { window.prompt('انسخ الملخص:', text); }
    } catch (error) { if (error?.name !== 'AbortError') toast('تعذرت مشاركة الملخص.', 'error'); }
  }

  function openWealth() {
    const wealth = currentWealth();
    $('wealthDialogContent').innerHTML = `${wealthMarkup()}<div class="wealth-caveat">القيم بالدولار اتحولت بسعر ${escapeHTML(money(normalizeUsdRate(state().rates?.USD), { precise: true }))} لكل دولار، ومحفظة Airtm بسعر ${escapeHTML(money(walletUsdRate({ type: 'airtm' }, state().rates), { precise: true }))} لكل دولار. غيّر السعرين من صفحة الإعدادات عند الحاجة؛ ده تقدير مش سعر سوق لحظي.</div>`;
    show('wealthDialog');
  }

  /* ---------- Wrapped الشهر: حكاية في لقطات.
     الأرقام كلها زي ما هي؛ اللي اتغيّر هو العرض: لقطة واحدة على الشاشة،
     عناصر بتدخل من الجناب، أرقام بتعدّ، وخلفية بتتبدّل مع كل لقطة. ---------- */
  const WRAPPED_ACCENTS = ['--chart-5', '--chart-4', '--chart-3', '--chart-2', '--chart-1'];
  const WRAPPED_CAT_COLORS = ['--chart-1', '--chart-3', '--chart-4'];
  const wrappedDigits = new Intl.NumberFormat('en-US');
  let wrappedFrames = [];
  let wrappedTimers = [];
  let wrappedSlides = [];
  let wrappedIndex = 0;
  let wrappedBindings = null;
  let wrappedSwipeStart = null;
  let wrappedJustSwiped = false;
  let wrappedGlowSide = 0;
  // أول الشهر الـWrapped بيلعب لوحده: بيقلب اللقطات لوحده لحد الآخر.
  let wrappedAuto = false;
  let wrappedAutoTimer = null;

  const splitMoney = text => {
    const parts = String(text ?? '').trim().split(/\s+/);
    const unit = parts.length > 1 ? parts.pop() : '';
    return { num: parts.join(' '), unit };
  };

  /* الرقم بنفس منسّق الفلوس بتاع التطبيق، والوحدة لوحدها عشان تكبر وتصغر لوحدها.
     الرقم معزول باتجاهه (ltr) فالـ + والـ − يفضلوا في مكانهم مهما كان اتجاه السطر. */
  const wrappedAmount = (value, options) => {
    const { num, unit } = splitMoney(money(value, options));
    return `<span class="wrapped-num" dir="ltr">${escapeHTML(num)}</span>${unit ? `<span class="wrapped-unit">${escapeHTML(unit)}</span>` : ''}`;
  };

  /* النسبة معزولة باتجاهها، عشان الـ % ما يتقفش على الشمال ويقلب الكلام. */
  const wrappedPct = value => `<bdi dir="ltr">${Math.round(Number(value) || 0)}%</bdi>`;
  const wrappedTimes = value => value === 1 ? 'مرة واحدة' : value === 2 ? 'مرتين' : `${value} مرات`;

  const wrappedAccent = index => `style="--beat: var(${WRAPPED_ACCENTS[index % WRAPPED_ACCENTS.length]})"`;

  const wrappedSparks = () => `<div class="wrapped-sparks" aria-hidden="true">${
    [[86, 14], [68, 32], [42, 9], [24, 26], [92, 62], [58, 74], [12, 58], [78, 88]]
      .map(([left, top], index) => `<i style="inset-inline-start:${left}%;top:${top}%;animation-delay:${index * .45}s"></i>`).join('')
  }</div>`;

  /* لقطة واحدة = سكشن بيملا الشاشة لوحده. جواه العناصر بتدخل ورا بعضها. */
  const wrappedSlide = (index, extra, body, sparks = false) => `<section class="wrapped-beat${extra ? ` ${extra}` : ''}" data-beat ${wrappedAccent(index)} aria-hidden="true">${sparks ? wrappedSparks() : ''}<div class="wrapped-body">${body}</div></section>`;

  /* --d هو ميعاد دخول العنصر بالملي ثانية بعد ما اللقطة تظهر،
     والناحية اللي بييجي منها بتتحدد بنوعه: من اليمين، من الشمال، أو من تحت. */
  const beatEl = (delay, from = '', extra = '') => `class="story-el${from ? ` story-el--${from}` : ''}${extra ? ` ${extra}` : ''}" style="--d:${Math.round(delay * 0.72)}"`;

  /* نسب المخططات بتتكتب كأرقام (مش نسب مئوية) عشان تتحرك بـ scale. */
  const wrappedScale = value => (Math.max(0, Math.min(100, Math.round(Number(value) || 0))) / 100).toFixed(3);

  function stopWrappedMotion() {
    for (const frame of wrappedFrames) cancelAnimationFrame(frame);
    wrappedFrames = [];
    for (const timer of wrappedTimers) clearTimeout(timer);
    wrappedTimers = [];
  }

  /* القفل والقفل: الحركة بتتوقف لوحدها مع كل لقطة، واللمس بيتشال بس لما الحكاية تقفل. */
  function stopWrappedStory() {
    wrappedAuto = false;
    clearWrappedAuto();
    stopWrappedMotion();
    unbindWrappedStory();
  }

  const wrappedLater = (callback, delay) => {
    const timer = setTimeout(() => { wrappedTimers = wrappedTimers.filter(item => item !== timer); callback(); }, delay);
    wrappedTimers.push(timer);
    return timer;
  };

  /* عدّاد للأرقام اللي مش فلوس: عدد أيام، عدد مرات، نسبة. */
  function wrappedCountPlain(node, value, { suffix = '', duration = 820 } = {}) {
    if (!node) return;
    const target = Number(value) || 0;
    const render = raw => { node.textContent = `${wrappedDigits.format(Math.round(raw))}${suffix}`; };
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches) { render(target); return; }
    const startedAt = performance.now();
    const step = now => {
      const progress = Math.min(1, (now - startedAt) / duration);
      render(target * (1 - Math.pow(1 - progress, 3)));
      if (progress < 1) wrappedFrames.push(requestAnimationFrame(step));
    };
    wrappedFrames.push(requestAnimationFrame(step));
  }

  /* العدّاد بيطلع من صفر للرقم مرة واحدة، ومنسّق بنفس دالة الفلوس. */
  function wrappedCount(node, value, { sign = false, duration = 900 } = {}) {
    if (!node) return;
    const target = Number(value) || 0;
    const render = raw => { node.innerHTML = wrappedAmount(raw, { sign }); };
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches) { render(target); return; }
    const startedAt = performance.now();
    const step = now => {
      const progress = Math.min(1, (now - startedAt) / duration);
      render(target * (1 - Math.pow(1 - progress, 3)));
      if (progress < 1) wrappedFrames.push(requestAnimationFrame(step));
    };
    wrappedFrames.push(requestAnimationFrame(step));
  }

  function wrappedBeats() {
    const month = previousMonthKey(currentMonthKey());
    const monthName = formatMonth(month);
    const transactions = list(state().transactions).filter(tx => String(tx.date || '').startsWith(month));
    const income = transactions.filter(tx => tx.type === 'income').reduce((sum, tx) => sum + toEGP(tx.amount, tx.currency, state().rates), 0);
    const expenses = transactions.filter(tx => tx.type === 'expense').reduce((sum, tx) => sum + toEGP(tx.amount, tx.currency, state().rates), 0);
    if (!transactions.length) {
      return [wrappedSlide(0, 'wrapped-cover wrapped-solo', `
        <div ${beatEl(40, '', 'wrapped-orb')} aria-hidden="true"><span>🧾</span></div>
        <p ${beatEl(120, '', 'wrapped-kicker')}>حكاية الشهر</p>
        <h3 ${beatEl(200, 'left', 'wrapped-month')}>${escapeHTML(monthName)}</h3>
        <div ${beatEl(300, 'up', 'wrapped-empty-mark')} aria-hidden="true"><span></span><span></span><span></span></div>
        <p ${beatEl(380, '', 'wrapped-empty-title')}>الشهر ده لسه من غير حركات</p>
        <p ${beatEl(470, 'up', 'wrapped-empty-copy')}>مفيش أرقام محفوظة للشهر ده، ومش هنخمن. أول حركة تسجّلها، اللقطة دي تبدأ تتكوّن لوحدها.</p>
        <div ${beatEl(600, 'up', 'wrapped-ghosts')} aria-hidden="true"><span>المبلغ اللي صرفته</span><span>أكتر حاجة صرفت فيها</span><span>أكبر يوم في الشهر</span><span>اللي فضل معاك</span></div>
      `, true)];
    }
    const slides = [];
    const daysInMonth = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).getUTCDate();
    const categoryTotals = new Map();
    const categoryCounts = new Map();
    for (const tx of transactions.filter(item => item.type === 'expense')) {
      const key = getTransactionCategoryKey(tx, 'other'); const meta = getCategory(key, state().categories);
      const name = meta?.name || tx.cat || tx.category || 'أخرى';
      categoryTotals.set(key, { name, icon: meta?.icon || '', amount: (categoryTotals.get(key)?.amount || 0) + toEGP(tx.amount, tx.currency, state().rates) });
      categoryCounts.set(key, { name, icon: meta?.icon || '', count: (categoryCounts.get(key)?.count || 0) + 1, amount: (categoryCounts.get(key)?.amount || 0) + toEGP(tx.amount, tx.currency, state().rates) });
    }
    const ranked = [...categoryTotals.values()].sort((a, b) => b.amount - a.amount);
    const topCategory = ranked[0];
    const mostRepeated = [...categoryCounts.values()].sort((a, b) => b.count - a.count)[0];
    /* أكبر حركة = أكبر مصروف بس. الدخل مش مصروف، ومينفعش يتحسب في النسبة من مصروف الشهر. */
    const biggest = transactions.filter(tx => tx.type === 'expense').sort((a, b) => toEGP(b.amount, b.currency, state().rates) - toEGP(a.amount, a.currency, state().rates))[0];
    const biggestCategory = biggest ? (getCategory(getTransactionCategoryKey(biggest, 'other'), state().categories)?.name || '') : '';
    const dailyTotals = new Map();
    for (const tx of transactions.filter(item => item.type === 'expense')) {
      const day = String(tx.date || '').slice(8, 10);
      dailyTotals.set(day, (dailyTotals.get(day) || 0) + toEGP(tx.amount, tx.currency, state().rates));
    }
    const peak = [...dailyTotals.entries()].sort((a, b) => b[1] - a[1])[0];
    const peakAmount = peak?.[1] || 0;
    const peakDay = peak?.[0] || '';
    const spendingDays = dailyTotals.size;
    const dailyAverage = Math.round(expenses / daysInMonth);
    const spendingAverage = spendingDays > 0 ? Math.round(expenses / spendingDays) : 0;
    const net = income - expenses;
    const savedRate = income > 0 ? Math.round((net / income) * 100) : 0;
    const previousMonth = previousMonthKey(month);
    const previousExpenses = list(state().transactions)
      .filter(tx => tx.type === 'expense' && String(tx.date || '').startsWith(previousMonth))
      .reduce((sum, tx) => sum + toEGP(tx.amount, tx.currency, state().rates), 0);

    /* أرقام الاستنتاجات: كلها من حركاته هو. أي رقم مش موجود، لقطته بتتشال. */
    const weekdayNames = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
    const dayWeekday = day => new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1, Number(day))).getUTCDay();
    const dayEntries = [...dailyTotals.entries()].map(([day, value]) => ({ day, value, weekday: dayWeekday(day) }));
    const topDays = dayEntries.filter(item => item.value > 0).sort((a, b) => b.value - a.value).slice(0, 3);
    const capsMap = getCoreBudgetMap({ coreBudget: state().coreBudget, budget: state().budget, categories: state().categories });
    const monthPlan = Object.values(capsMap || {}).reduce((sum, value) => sum + Math.max(0, Number(value) || 0), 0);
    const dailyPlan = Number(state().dailyBudget?.limit) > 0 ? Number(state().dailyBudget.limit) : (monthPlan > 0 ? monthPlan / daysInMonth : 0);
    const nearestCap = monthPlan > 0
      ? Object.entries(capsMap || {})
        .filter(([, cap]) => Number(cap) > 0)
        .map(([key, cap]) => {
          const meta = getCategory(key, state().categories);
          const spent = categoryMonthSpent({ transactions, monthKey: month, key, categories: state().categories, rates: state().rates });
          return { key, name: meta?.name || key, icon: meta?.icon || '', cap: Number(cap), spent, remaining: Number(cap) - spent, ratio: spent / Number(cap) };
        })
        .sort((a, b) => b.ratio - a.ratio)[0]
      : null;
    const nextMonthDays = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)) + 1, 0)).getUTCDate();
    const projection = dailyAverage > 0 ? Math.round(dailyAverage * nextMonthDays) : 0;
    const previousDays = new Date(Date.UTC(Number(previousMonth.slice(0, 4)), Number(previousMonth.slice(5, 7)), 0)).getUTCDate();
    const previousDailyAverage = previousExpenses > 0 ? Math.round(previousExpenses / previousDays) : 0;
    const weekendSpent = dayEntries.filter(item => item.weekday === 5 || item.weekday === 6).reduce((sum, item) => sum + item.value, 0);
    const weekdaySpent = Math.max(0, expenses - weekendSpent);
    let weekendDayCount = 0;
    for (let day = 1; day <= daysInMonth; day += 1) {
      if (dayWeekday(day) === 5 || dayWeekday(day) === 6) weekendDayCount += 1;
    }
    const weekdayDayCount = Math.max(0, daysInMonth - weekendDayCount);

    /* ١) الغلاف: الشهر والمبلغ الكبير */
    const coverValue = expenses > 0 ? expenses : income;
    const coverLabel = expenses > 0 ? 'صرفت الشهر ده' : 'دخل الشهر ده';
    const coverNote = expenses > 0
      ? `${countLabel(transactions.length)} · متوسط ${money(dailyAverage)} في اليوم`
      : `${countLabel(transactions.length)} مسجّلة`;
    slides.push(wrappedSlide(slides.length, 'wrapped-cover', `
      <div ${beatEl(40, '', 'wrapped-orb')} aria-hidden="true"><span>💰</span></div>
      <p ${beatEl(120, '', 'wrapped-kicker')}>حكاية الشهر</p>
      <h3 ${beatEl(200, 'left', 'wrapped-month')}>${escapeHTML(monthName)}</h3>
      <p ${beatEl(300, '', 'wrapped-label')}>${coverLabel}</p>
      <b ${beatEl(360, 'pop', 'wrapped-figure')} data-count="${Math.round(coverValue)}">${wrappedAmount(coverValue)}</b>
      <p ${beatEl(560, 'up', 'wrapped-sub')}>${escapeHTML(coverNote)}</p>
    `, true));

    /* ٢) أكبر فئة */
    if (topCategory) {
      const share = expenses > 0 ? Math.round((topCategory.amount / expenses) * 100) : 0;
      const rows = ranked.slice(0, 3).map((item, index) => `<div ${beatEl(620 + index * 120, '', 'wrapped-cat')}><span class="wrapped-cat-name">${escapeHTML(item.name)}</span><span class="wrapped-cat-value">${escapeHTML(money(item.amount))}</span><span class="wrapped-cat-track"><i class="wrapped-cat-fill" style="--w:${wrappedScale(Math.max(6, (item.amount / topCategory.amount) * 100))};--d:${800 + index * 120};--cat:var(${WRAPPED_CAT_COLORS[index % WRAPPED_CAT_COLORS.length]})"></i></span></div>`).join('');
      slides.push(wrappedSlide(slides.length, '', `
        <div ${beatEl(40, '', 'wrapped-orb')} aria-hidden="true"><span>${escapeHTML(topCategory.icon || '🧾')}</span></div>
        <p ${beatEl(120, '', 'wrapped-kicker')}>أكتر حاجة صرفت فيها</p>
        <h3 ${beatEl(200, 'left', 'wrapped-month')}>${escapeHTML(topCategory.name)}</h3>
        <b ${beatEl(280, 'pop', 'wrapped-figure')} data-count="${Math.round(topCategory.amount)}">${wrappedAmount(topCategory.amount)}</b>
        <div ${beatEl(470, 'up', 'wrapped-badge')}><b data-count-plain="${share}" data-suffix="%">${share}%</b><span>من مصروف الشهر</span></div>
        <div class="wrapped-cats">${rows}</div>
      `));
    }

    /* ٣) أكبر يوم — المخطط، خط المتوسط، والعلم اللي بينزل على اليوم */
    if (peakAmount > 0) {
      const bars = Array.from({ length: daysInMonth }, (_, index) => {
        const day = String(index + 1).padStart(2, '0');
        const value = dailyTotals.get(day) || 0;
        const height = value > 0 ? Math.max(6, Math.round((value / peakAmount) * 100)) : 3;
        const classes = ['', value > 0 ? '' : 'is-zero', day === peakDay ? 'is-peak' : ''].filter(Boolean).join(' ');
        return `<i class="${classes}" style="--h:${wrappedScale(height)};--d:${420 + index * 10}"></i>`;
      }).join('');
      const timesAverage = dailyAverage > 0 ? Math.round(peakAmount / dailyAverage) : 0;
      const peakIndex = Math.max(0, Number(peakDay) - 1);
      const peakSpot = daysInMonth > 1 ? ((peakIndex + .5) / daysInMonth) * 100 : 50;
      const averageLine = dailyAverage > 0 ? `<span class="wrapped-avg" style="--y:${wrappedScale((dailyAverage / peakAmount) * 100)}" aria-hidden="true"></span>` : '';
      slides.push(wrappedSlide(slides.length, '', `
        <div ${beatEl(40, '', 'wrapped-orb')} aria-hidden="true"><span>🗓️</span></div>
        <p ${beatEl(120, '', 'wrapped-kicker')}>أكبر يوم صرف</p>
        <h3 ${beatEl(200, 'left', 'wrapped-month')}>${escapeHTML(formatDate(`${month}-${peakDay}`))}</h3>
        <b ${beatEl(280, 'pop', 'wrapped-figure')} data-count="${Math.round(peakAmount)}">${wrappedAmount(peakAmount)}</b>
        ${timesAverage > 1
          ? `<div ${beatEl(450, 'up', 'wrapped-badge')}><b data-count-plain="${timesAverage}" data-suffix="×">${wrappedDigits.format(timesAverage)}×</b><span>متوسط يومك</span></div>`
          : `<p ${beatEl(450, 'up', 'wrapped-sub')}>أكبر يوم في الشهر</p>`}
        <div class="wrapped-chart">
          <div class="wrapped-bars" aria-hidden="true">${bars}</div>
          ${averageLine}
          <span class="wrapped-peak-dot" style="--x:${peakSpot.toFixed(2)}%" aria-hidden="true"></span>
        </div>
        <p ${beatEl(900, 'up', 'wrapped-caption')}>مصروف كل يوم في الشهر · الخط المتقطع هو المتوسط</p>
      `));
    }

    /* ٤) اللي فضل معاك — دايرة النسبة والدخل والمصروف */
    const ratioTop = Math.max(income, expenses, 1);
    const ratioRows = `${income > 0 ? `<div class="wrapped-ratio-row"><div class="wrapped-ratio-head"><span>دخل</span><b>${escapeHTML(money(income))}</b></div><span class="wrapped-ratio-track"><i class="wrapped-ratio-fill" style="--w:${wrappedScale(Math.max(4, (income / ratioTop) * 100))};--d:560;--cat:var(--chart-2)"></i></span></div>` : ''}${expenses > 0 ? `<div class="wrapped-ratio-row"><div class="wrapped-ratio-head"><span>مصروف</span><b>${escapeHTML(money(expenses))}</b></div><span class="wrapped-ratio-track"><i class="wrapped-ratio-fill" style="--w:${wrappedScale(Math.max(4, (expenses / ratioTop) * 100))};--d:700;--cat:var(--chart-4)"></i></span></div>` : ''}`;
    const keptNote = income <= 0
      ? 'مفيش دخل مسجّل الشهر ده'
      : expenses <= 0 ? 'مفيش مصروفات مسجّلة الشهر ده'
      : savedRate > 0 ? `سيبت ${wrappedPct(savedRate)} من دخلك` : net === 0 ? 'قفلت الشهر على القد بالظبط' : 'المصروف زاد عن الدخل';
    const ring = income > 0 && Math.abs(savedRate) >= 8 ? `<div ${beatEl(420, 'up', 'wrapped-donut')} aria-hidden="true"><svg viewBox="0 0 80 80"><circle class="ring-track" cx="40" cy="40" r="32"></circle><circle class="ring-fill" cx="40" cy="40" r="32" style="--p:${wrappedScale(Math.min(100, Math.abs(savedRate)))}"></circle></svg><span class="wrapped-donut-num"><b data-count-plain="${Math.abs(savedRate)}" data-suffix="%">${Math.abs(savedRate)}%</b><small>${net >= 0 ? 'فضل من دخلك' : 'زيادة في المصروف'}</small></span></div>` : '';
    slides.push(wrappedSlide(slides.length, '', `
      <div ${beatEl(40, '', 'wrapped-orb')} aria-hidden="true"><span>🪙</span></div>
      <p ${beatEl(120, '', 'wrapped-kicker')}>${income > 0 ? 'اللي فضل معاك' : 'صافي الشهر'}</p>
      <b ${beatEl(200, 'pop', 'wrapped-figure')} data-count="${Math.round(net)}" data-sign="1">${wrappedAmount(net, { sign: true })}</b>
      <p ${beatEl(340, 'up', 'wrapped-sub')}>${keptNote}</p>
      ${ring}
      <div ${beatEl(520, 'up', 'wrapped-ratio')}>${ratioRows}</div>
    `));

    /* ٥) أكبر حركة في الشهر */
    if (biggest) {
      const biggestValue = toEGP(biggest.amount, biggest.currency, state().rates);
      const biggestNote = [formatDate(biggest.date), biggestCategory].filter(Boolean).join(' · ');
      slides.push(wrappedSlide(slides.length, '', `
        <div ${beatEl(40, '', 'wrapped-orb')} aria-hidden="true"><span>💳</span></div>
        <p ${beatEl(120, '', 'wrapped-kicker')}>أكبر مصروف في الشهر</p>
        <h3 ${beatEl(200, 'left', 'wrapped-month')}>${escapeHTML(biggest.desc || 'حركة من غير وصف')}</h3>
        <b ${beatEl(280, 'pop', 'wrapped-figure')} data-count="${Math.round(biggestValue)}">${wrappedAmount(biggestValue)}</b>
        ${biggestNote ? `<div ${beatEl(470, 'up', 'wrapped-badge')}><b>${escapeHTML(biggestNote)}</b></div>` : ''}
        ${expenses > 0 ? `<p ${beatEl(600, 'up', 'wrapped-sub')}>لوحدها ${wrappedPct(Math.round((biggestValue / expenses) * 100))} من مصروف الشهر</p>` : ''}
      `));
    }

    /* ٦) الأيام اللي صرف فيها ومتوسط اليوم الواحد */
    if (spendingDays > 0) {
      slides.push(wrappedSlide(slides.length, '', `
        <div ${beatEl(40, '', 'wrapped-orb')} aria-hidden="true"><span>🗓️</span></div>
        <p ${beatEl(120, '', 'wrapped-kicker')}>الأيام اللي صرفت فيها</p>
        <b ${beatEl(200, 'pop', 'wrapped-figure')}><span data-count-plain="${spendingDays}">${wrappedDigits.format(spendingDays)}</span><span class="wrapped-unit">يوم</span></b>
        <div ${beatEl(430, 'up', 'wrapped-badge')}><b data-count-plain="${daysInMonth - spendingDays}" data-suffix=" يوم">${wrappedDigits.format(daysInMonth - spendingDays)} يوم</b><span>من غير صرف</span></div>
        <p ${beatEl(560, 'up', 'wrapped-sub')}>متوسط اليوم اللي صرفت فيه ${escapeHTML(money(spendingAverage))} — والمتوسط على الشهر كله ${escapeHTML(money(dailyAverage))}.</p>
        <div ${beatEl(700, 'up', 'wrapped-meter')} aria-hidden="true"><i style="--w:${wrappedScale((spendingDays / daysInMonth) * 100)}"></i></div>
      `));
    }

    /* ٧) أكتر فئة اتكررت */
    if (mostRepeated) {
      const repeatAverage = mostRepeated.count > 0 ? Math.round(mostRepeated.amount / mostRepeated.count) : 0;
      slides.push(wrappedSlide(slides.length, '', `
        <div ${beatEl(40, '', 'wrapped-orb')} aria-hidden="true"><span>${escapeHTML(mostRepeated.icon || '🔁')}</span></div>
        <p ${beatEl(120, '', 'wrapped-kicker')}>أكتر فئة اتكررت</p>
        <h3 ${beatEl(200, 'left', 'wrapped-month')}>${escapeHTML(mostRepeated.name)}</h3>
        <b ${beatEl(280, 'pop', 'wrapped-figure')}><span data-count-plain="${mostRepeated.count}">${wrappedDigits.format(mostRepeated.count)}</span><span class="wrapped-unit">مرة</span></b>
        <div ${beatEl(470, 'up', 'wrapped-badge')}><b>${escapeHTML(money(repeatAverage))}</b><span>متوسط الحركة</span></div>
        <p ${beatEl(600, 'up', 'wrapped-sub')}>مجموعها ${escapeHTML(money(mostRepeated.amount))} في الشهر.</p>
      `));
    }

    /* ٨) الويكند مقابل أيام الشغل — استنتاج مش رقم خام */
    if (expenses > 0 && weekendDayCount > 0 && weekdayDayCount > 0) {
      const weekendAverage = Math.round(weekendSpent / weekendDayCount);
      const weekdayAverage = Math.round(weekdaySpent / weekdayDayCount);
      const weekendShare = Math.round((weekendSpent / expenses) * 100);
      const weekendSaving = Math.max(0, Math.round(weekendSpent - weekdayAverage * weekendDayCount));
      slides.push(wrappedSlide(slides.length, '', `
        <div ${beatEl(40, '', 'wrapped-orb')} aria-hidden="true"><span>🌤️</span></div>
        <p ${beatEl(120, '', 'wrapped-kicker')}>الويكند مقابل أيام الشغل</p>
        <div ${beatEl(210, 'pop', 'wrapped-duo')}>
          <div class="wrapped-duo-cell"><small>يوم ويكند</small><b>${escapeHTML(money(weekendAverage))}</b><span>${wrappedDigits.format(weekendDayCount)} يوم في الشهر</span></div>
          <div class="wrapped-duo-cell is-soft"><small>يوم عادي</small><b>${escapeHTML(money(weekdayAverage))}</b><span>${wrappedDigits.format(weekdayDayCount)} يوم في الشهر</span></div>
        </div>
        <div ${beatEl(500, 'up', 'wrapped-card')}>
          <p class="wrapped-card-line">الويكند (الجمعة والسبت) خد <b>${wrappedPct(weekendShare)}</b> من مصروف الشهر في ${wrappedDigits.format(weekendDayCount)} يوم بس.</p>
          ${weekendSaving > 0 ? `<p class="wrapped-card-note">لو خليت يوم الويكند زي أي يوم عادي، كان ممكن يفضل معاك حوالي ${escapeHTML(money(weekendSaving))} — اقتراح، مش لازم.</p>` : ''}
        </div>
      `));
    }

    /* ٩) أعلى ٣ أيام — وهل هما على نفس اليوم من الأسبوع */
    if (topDays.length >= 2) {
      const sameWeekday = topDays.every(item => item.weekday === topDays[0].weekday);
      const rows = topDays.map((item, index) => `<div ${beatEl(520 + index * 130, '', 'wrapped-list-row')}><span class="wrapped-list-rank">${wrappedDigits.format(index + 1)}</span><div class="wrapped-list-copy"><b>${escapeHTML(formatDate(`${month}-${item.day}`))}</b><small>${escapeHTML(weekdayNames[item.weekday])}</small></div><strong>${escapeHTML(money(item.value))}</strong></div>`).join('');
      slides.push(wrappedSlide(slides.length, '', `
        <div ${beatEl(40, '', 'wrapped-orb')} aria-hidden="true"><span>📈</span></div>
        <p ${beatEl(120, '', 'wrapped-kicker')}>أعلى ٣ أيام صرف</p>
        <div class="wrapped-list">${rows}</div>
        <div ${beatEl(920, 'up', 'wrapped-card')}>
          <p class="wrapped-card-line">${sameWeekday
            ? `التلاتة كلهم ${escapeHTML(weekdayNames[topDays[0].weekday])} — اليوم ده بياخد منك أكتر من غيره.`
            : 'أيام مختلفة، مش مرتبطين بيوم واحد في الأسبوع.'}</p>
          <p class="wrapped-card-note">${sameWeekday ? 'لو عايز تصرف أقل الشهر الجاي، اليوم ده هو أول حاجة تستاهل نظرة.' : 'يعني الصرف الكبير عندك مناسبة مش عادة أسبوعية.'}</p>
        </div>
      `));
    }

    /* ١٠) أقرب فئة لسقفها — بس لو حاطط سقوف للفئات */
    if (nearestCap && nearestCap.cap > 0) {
      const used = Math.round(nearestCap.ratio * 100);
      const over = nearestCap.remaining < 0;
      slides.push(wrappedSlide(slides.length, '', `
        <div ${beatEl(40, '', 'wrapped-orb')} aria-hidden="true"><span>⚖️</span></div>
        <p ${beatEl(120, '', 'wrapped-kicker')}>أقرب فئة لسقفها</p>
        <h3 ${beatEl(200, 'left', 'wrapped-month')}>${escapeHTML(nearestCap.name)}</h3>
        <div ${beatEl(280, 'up', 'wrapped-donut')} aria-hidden="true"><svg viewBox="0 0 80 80"><circle class="ring-track" cx="40" cy="40" r="32"></circle><circle class="ring-fill" cx="40" cy="40" r="32" style="--p:${wrappedScale(Math.min(100, used))}"></circle></svg><span class="wrapped-donut-num"><b data-count-plain="${used}" data-suffix="%">${used}%</b><small>من السقف</small></span></div>
        <div ${beatEl(470, 'up', 'wrapped-badge')}><b>${escapeHTML(money(Math.abs(nearestCap.remaining)))}</b><span>${over ? 'زيادة عن السقف' : 'فاضل قبل السقف'}</span></div>
        <div ${beatEl(600, 'up', 'wrapped-card')}><p class="wrapped-card-line">سقف ${escapeHTML(nearestCap.name)} ${escapeHTML(money(nearestCap.cap))}، وصرفت ${escapeHTML(money(nearestCap.spent))}.</p><p class="wrapped-card-note">${over ? 'الشهر ده عدّيت السقف، فلو تحب تظبطه الشهر الجاي، دي أول فئة تبدأ بيها.' : 'دي أقرب فئة لسقفها الشهر ده، فلو رفعت السقف أو قللت شوية منها، هتبقى مرتاح أكتر.'}</p></div>
      `));
    }

    /* ١١) لو قللت أكبر فئة ٢٠٪ */
    if (topCategory && topCategory.amount > 0 && expenses > 0) {
      const saving = Math.round(topCategory.amount * 0.2);
      if (saving > 0) {
        const savingShare = Math.round((saving / expenses) * 100);
        slides.push(wrappedSlide(slides.length, '', `
          <div ${beatEl(40, '', 'wrapped-orb')} aria-hidden="true"><span>✂️</span></div>
          <p ${beatEl(120, '', 'wrapped-kicker')}>لو قللت ${escapeHTML(topCategory.name)} ٢٠٪</p>
          <b ${beatEl(200, 'pop', 'wrapped-figure')} data-count="${saving}">${wrappedAmount(saving)}</b>
          <p ${beatEl(360, 'up', 'wrapped-label')}>توفرها في الشهر</p>
          <div ${beatEl(470, 'up', 'wrapped-card')}>
            <p class="wrapped-card-line">${escapeHTML(topCategory.name)} لوحدها ${escapeHTML(money(topCategory.amount))}. ٢٠٪ منها = <b>${escapeHTML(money(saving))}</b>، يعني ${wrappedPct(savingShare)} من مصروف الشهر.</p>
            <p class="wrapped-card-note">رقم للتجربة، مش خطة. جربها شهر واحد وشوف.</p>
          </div>
          <div ${beatEl(620, 'up', 'wrapped-meter')} aria-hidden="true"><i style="--w:${wrappedScale((saving / expenses) * 100)}"></i></div>
        `));
      }
    }

    /* ١٢) الخطة اليومية: ماشي أسرع ولا أبطأ */
    if (dailyPlan > 0 || monthPlan > 0) {
      const planShare = monthPlan > 0 ? Math.round((expenses / monthPlan) * 100) : 0;
      const faster = dailyPlan > 0 && dailyAverage > dailyPlan;
      const dailyGap = dailyPlan > 0 ? Math.round(Math.abs((dailyAverage - dailyPlan) / dailyPlan) * 100) : 0;
      const planLeft = monthPlan - expenses;
      slides.push(wrappedSlide(slides.length, '', `
        <div ${beatEl(40, '', 'wrapped-orb')} aria-hidden="true"><span>📊</span></div>
        <p ${beatEl(120, '', 'wrapped-kicker')}>ماشي أسرع من خطتك ولا أبطأ؟</p>
        ${monthPlan > 0 ? `<b ${beatEl(200, 'pop', 'wrapped-figure')}><span data-count-plain="${planShare}" data-suffix="%">${wrappedDigits.format(planShare)}%</span></b><p ${beatEl(360, 'up', 'wrapped-label')}>من خطة الشهر</p>` : `<b ${beatEl(200, 'pop', 'wrapped-figure')} data-count="${Math.round(dailyAverage)}">${wrappedAmount(dailyAverage)}</b><p ${beatEl(360, 'up', 'wrapped-label')}>متوسط يومك</p>`}
        <div ${beatEl(460, 'up', 'wrapped-card')}>
          ${dailyPlan > 0 ? `<p class="wrapped-card-line">متوسط يومك ${escapeHTML(money(dailyAverage))} مقابل خطة ${escapeHTML(money(Math.round(dailyPlan)))} في اليوم — يعني ${faster ? 'أسرع' : 'أبطأ'} بحوالي <b>${wrappedPct(dailyGap)}</b>.</p>` : ''}
          ${monthPlan > 0 ? `<p class="wrapped-card-note">خطتك ${escapeHTML(money(monthPlan))}، وصرفت ${escapeHTML(money(expenses))}، ${planLeft >= 0 ? `فاضل ${escapeHTML(money(planLeft))}` : `زيادة ${escapeHTML(money(-planLeft))}`}.</p>` : ''}
        </div>
        ${monthPlan > 0 ? `<div ${beatEl(640, 'up', 'wrapped-ratio')}><div class="wrapped-ratio-row"><div class="wrapped-ratio-head"><span>خطة الشهر</span><b>${escapeHTML(money(monthPlan))}</b></div><span class="wrapped-ratio-track"><i class="wrapped-ratio-fill" style="--w:${wrappedScale(Math.min(100, planShare))};--d:700;--cat:var(${planLeft >= 0 ? '--chart-2' : '--chart-4'})"></i></span></div></div>` : ''}
      `));
    }

    /* ١٣) إسقاط الشهر الجاي على نفس المعدل */
    if (projection > 0 && dailyAverage > 0) {
      slides.push(wrappedSlide(slides.length, '', `
        <div ${beatEl(40, '', 'wrapped-orb')} aria-hidden="true"><span>💰</span></div>
        <p ${beatEl(120, '', 'wrapped-kicker')}>لو كملت على نفس المعدل</p>
        <b ${beatEl(200, 'pop', 'wrapped-figure')} data-count="${projection}">${wrappedAmount(projection)}</b>
        <p ${beatEl(360, 'up', 'wrapped-label')}>الشهر الجاي · ${wrappedDigits.format(nextMonthDays)} يوم</p>
        <div ${beatEl(470, 'up', 'wrapped-card')}>
          <p class="wrapped-card-line">متوسط يومك ${escapeHTML(money(dailyAverage))}، ولو مشي عليه الشهر الجاي يطلع حوالي ${escapeHTML(money(projection))}.</p>
          <p class="wrapped-card-note">تقدير على أرقام الشهر ده، مش وعد. أي شهر فيه حاجة كبيرة بيغيّره.</p>
        </div>
      `));
    }

    /* ١٤) مقارنة بالشهر اللي فات — بس لو فيه أرقام للشهر اللي فات */
    if (previousExpenses > 0 && expenses > 0) {
      const difference = expenses - previousExpenses;
      const differenceRate = Math.round((Math.abs(difference) / previousExpenses) * 100);
      const compareTop = Math.max(expenses, previousExpenses, 1);
      const compareRows = `<div class="wrapped-ratio-row"><div class="wrapped-ratio-head"><span>${escapeHTML(monthName)}</span><b>${escapeHTML(money(expenses))}</b></div><span class="wrapped-ratio-track"><i class="wrapped-ratio-fill" style="--w:${wrappedScale((expenses / compareTop) * 100)};--d:640;--cat:var(--chart-4)"></i></span></div><div class="wrapped-ratio-row"><div class="wrapped-ratio-head"><span>${escapeHTML(formatMonth(previousMonth))}</span><b>${escapeHTML(money(previousExpenses))}</b></div><span class="wrapped-ratio-track"><i class="wrapped-ratio-fill" style="--w:${wrappedScale((previousExpenses / compareTop) * 100)};--d:760;--cat:var(--chart-3)"></i></span></div>`;
      slides.push(wrappedSlide(slides.length, '', `
        <div ${beatEl(40, '', 'wrapped-orb')} aria-hidden="true"><span>⚖️</span></div>
        <p ${beatEl(120, '', 'wrapped-kicker')}>مقارنة بالشهر اللي فات</p>
        <b ${beatEl(200, 'pop', 'wrapped-figure')} data-count="${Math.round(difference)}" data-sign="1">${wrappedAmount(difference, { sign: true })}</b>
        <div ${beatEl(430, 'up', 'wrapped-badge')}><b data-count-plain="${differenceRate}" data-suffix="%">${differenceRate}%</b><span>${difference > 0 ? 'زيادة عن اللي قبله' : difference < 0 ? 'أقل من اللي قبله' : 'نفس الشهر اللي قبله'}</span></div>
        <div ${beatEl(560, 'up', 'wrapped-ratio')}>${compareRows}</div>
        ${previousDailyAverage > 0 ? `<p ${beatEl(760, 'up', 'wrapped-caption')}>متوسط اليوم: ${escapeHTML(money(dailyAverage))} الشهر ده مقابل ${escapeHTML(money(previousDailyAverage))} الشهر اللي فات.</p>` : ''}
      `));
    }

    /* ١٥) السطر اللي يختم الحكاية + الأرقام الصغيرة + الاحتفال */
    let landingLine = '';
    if (expenses <= 0) landingLine = 'الشهر ده دخل من غير مصروفات مسجّلة، فاللقطة دي نص الحكاية.';
    else if (income <= 0) landingLine = 'الشهر ده كان كله صرف، والأرقام دي بتخلي اللي جاي أهدى.';
    else if (net > 0 && savedRate >= 30) landingLine = `شهر كامل وانت ماسك فلوسك، سيبت ${wrappedPct(savedRate)} من اللي دخل.`;
    else if (net > 0) landingLine = `قفلت الشهر وفضل في إيدك ${money(net)}، مش بطال خالص.`;
    else if (net === 0) landingLine = 'الشهر طلع على القد بالظبط، ولا جنيه زيادة ولا ناقص.';
    else landingLine = 'الشهر كان تقيل شوية، بس بقيت عارف فلوسك راحت فين، وده نص الطريق.';
    const statRow = (label, value, note = '', delay = 0) => `<div ${beatEl(delay, '', 'wrapped-stat')}><span>${escapeHTML(label)}</span><div class="wrapped-stat-copy"><strong>${escapeHTML(value)}</strong>${note ? `<small>${escapeHTML(note)}</small>` : ''}</div></div>`;
    const stats = [
      statRow('عدد الحركات', countLabel(transactions.length), '', 420),
      biggest ? statRow('أكبر مصروف', biggest.desc || 'حركة من غير وصف', money(toEGP(biggest.amount, biggest.currency, state().rates)), 540) : '',
      topCategory ? statRow('أكبر فئة', topCategory.name, money(topCategory.amount), 660) : '',
      topCategory ? statRow('لو قللت أكبر فئة ٢٠٪', money(Math.round(topCategory.amount * 0.2)), 'توفير في الشهر', 780) : '',
      nearestCap && nearestCap.cap > 0 ? statRow('أقرب فئة لسقفها', nearestCap.name, nearestCap.remaining >= 0 ? `فاضل ${money(nearestCap.remaining)}` : `زيادة ${money(-nearestCap.remaining)}`, 900) : '',
      projection > 0 ? statRow('تقدير الشهر الجاي', money(projection), `على متوسط ${money(dailyAverage)} في اليوم`, 1020) : '',
    ].join('');
    const confettiColors = ['--chart-1', '--chart-3', '--chart-4', '--chart-5', '--chart-2'];
    const confetti = [[-96, 118, -140], [88, 132, 120], [-58, 156, 200], [122, 96, -90], [-132, 78, 60], [46, 168, -170], [-18, 190, 130], [148, 150, 210], [-108, 172, -60], [70, 196, 90], [-146, 140, 150], [16, 130, -210]]
      .map(([x, y, r], index) => `<i style="--x:${x}px;--y:${y}px;--r:${r}deg;--t:${300 + index * 40}ms;--c:var(${confettiColors[index % confettiColors.length]})"></i>`).join('');
    slides.push(wrappedSlide(slides.length, 'wrapped-final', `
      <div class="wrapped-confetti" aria-hidden="true">${confetti}</div>
      <span ${beatEl(60, '', 'wrapped-chip')}>${escapeHTML(monthName)}</span>
      <p ${beatEl(140, 'up', 'wrapped-line')}>${landingLine}</p>
      <div class="wrapped-stats">${stats}</div>
      <p ${beatEl(820, 'up', 'wrapped-sign')}>فلوسي · كل جنيه له خطة</p>
    `));

    return slides;
  }

  /* الخلفية بتتبدّل مع كل لقطة: طبقتين بنبادل بينهم، فاللون بيدخل بهدوء ورا الكلام. */
  function wrappedGlow(index) {
    const layers = [$('wrappedGlowA'), $('wrappedGlowB')];
    if (!layers[0] || !layers[1]) return;
    const incoming = layers[wrappedGlowSide];
    const outgoing = layers[1 - wrappedGlowSide];
    incoming.style.setProperty('--beat', `var(${WRAPPED_ACCENTS[index % WRAPPED_ACCENTS.length]})`);
    incoming.classList.add('is-on');
    outgoing.classList.remove('is-on');
    wrappedGlowSide = 1 - wrappedGlowSide;
  }

  /* لقطة واحدة بس هي الظاهرة؛ اللي فاتت بتقف على اليمين واللي جاية على الشمال،
     فالحركة بينهم بتبان كأنها سحبة واحدة مش قطع. */
  function wrappedShow(target, { instant = false } = {}) {
    if (!wrappedSlides.length) return;
    const next = Math.max(0, Math.min(wrappedSlides.length - 1, Number(target) || 0));
    if (!instant && next === wrappedIndex) return;
    wrappedIndex = next;
    stopWrappedMotion();
    wrappedSlides.forEach((slide, index) => {
      const current = index === next;
      slide.classList.toggle('is-current', current);
      slide.classList.toggle('is-before', index < next);
      slide.classList.toggle('is-after', index > next);
      slide.setAttribute('aria-hidden', current ? 'false' : 'true');
      if (!current) slide.scrollTop = 0;
    });
    wrappedGlow(next);
    const active = wrappedSlides[next];
    active.scrollTop = 0;
    /* العدّاد بيبدأ مع دخول الرقم نفسه مش قبلها، فالرقم بيتحرك قدام عينه. */
    for (const counter of active.querySelectorAll('[data-count], [data-count-plain]')) {
      const delay = Math.max(0, (Number(getComputedStyle(counter).getPropertyValue('--d')) || 0) - 140);
      if (counter.dataset.countPlain !== undefined) {
        const value = Number(counter.dataset.countPlain) || 0;
        const suffix = counter.dataset.suffix || '';
        if (delay > 0) wrappedLater(() => wrappedCountPlain(counter, value, { suffix }), delay);
        else wrappedCountPlain(counter, value, { suffix });
      } else {
        const value = Number(counter.dataset.count) || 0;
        const sign = counter.dataset.sign === '1';
        if (delay > 0) wrappedLater(() => wrappedCount(counter, value, { sign }), delay);
        else wrappedCount(counter, value, { sign });
      }
    }
    [...($('wrappedProgress')?.children || [])].forEach((segment, index) => {
      segment.classList.toggle('is-done', index < next);
      segment.classList.toggle('is-current', index === next);
    });
    const last = next === wrappedSlides.length - 1;
    const prevButton = $('wrappedPrev');
    const nextButton = $('wrappedNext');
    const shareButton = $('wrappedShare');
    if (prevButton) prevButton.disabled = next === 0;
    if (nextButton) nextButton.classList.toggle('is-off', last);
    if (shareButton) {
      shareButton.classList.remove('is-on');
      // الزر بيستنى اللقطة تخلص دخولها، وبعدها يبان.
      if (last) wrappedLater(() => shareButton.classList.add('is-on'), 560);
    }
    const status = $('wrappedStatus');
    if (status) status.textContent = `اللقطة ${wrappedDigits.format(next + 1)} من ${wrappedDigits.format(wrappedSlides.length)}`;
    scheduleWrappedAuto();
  }

  function wrappedStep(delta) {
    if (!wrappedSlides.length) return;
    const target = wrappedIndex + delta;
    if (target < 0 || target >= wrappedSlides.length) return;
    wrappedShow(target);
  }

  /* لمسة = اللقطة اللي بعدها، وسحبة أفقي = اللي قبلها أو بعدها.
     في العربي الحركة لليمين هي اللي بتروح لقدام، زي ما اللقطات نفسها بتتحرك. */
  function bindWrappedStory() {
    const stage = $('wrappedContent');
    if (!stage || wrappedBindings) return;
    const down = event => {
      wrappedJustSwiped = false;
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      wrappedSwipeStart = { x: event.clientX, y: event.clientY };
    };
    const up = event => {
      const start = wrappedSwipeStart; wrappedSwipeStart = null;
      if (!start) return;
      const dx = event.clientX - start.x; const dy = event.clientY - start.y;
      if (Math.abs(dx) < 46 || Math.abs(dx) < Math.abs(dy) * 1.15) return;
      wrappedJustSwiped = true;
      wrappedStep(dx > 0 ? 1 : -1);
    };
    const cancel = () => { wrappedSwipeStart = null; };
    const tap = event => {
      if (wrappedJustSwiped) { wrappedJustSwiped = false; return; }
      if (event.target.closest('button, a, input, select, textarea')) return;
      wrappedStep(1);
    };
    const keys = event => {
      if (event.key === 'ArrowLeft') { event.preventDefault(); wrappedStep(1); }
      else if (event.key === 'ArrowRight') { event.preventDefault(); wrappedStep(-1); }
    };
    stage.addEventListener('pointerdown', down);
    stage.addEventListener('pointerup', up);
    stage.addEventListener('pointercancel', cancel);
    stage.addEventListener('click', tap);
    document.addEventListener('keydown', keys);
    wrappedBindings = { down, up, cancel, tap, keys };
  }

  function unbindWrappedStory() {
    if (!wrappedBindings) return;
    const stage = $('wrappedContent');
    stage?.removeEventListener('pointerdown', wrappedBindings.down);
    stage?.removeEventListener('pointerup', wrappedBindings.up);
    stage?.removeEventListener('pointercancel', wrappedBindings.cancel);
    stage?.removeEventListener('click', wrappedBindings.tap);
    document.removeEventListener('keydown', wrappedBindings.keys);
    wrappedBindings = null;
    wrappedSwipeStart = null;
  }

  function wrappedShareText() {
    const text = $('wrappedContent')?.textContent?.replace(/\s+/g, ' ').trim() || '';
    return text ? `فلوسي Wrapped — ${text}` : 'فلوسي Wrapped';
  }

  function openWrapped({ auto = false } = {}) {
    const stage = $('wrappedContent');
    if (!stage) return;
    stopWrappedStory();
    stage.innerHTML = wrappedBeats().join('');
    wrappedSlides = [...stage.querySelectorAll('[data-beat]')];
    wrappedIndex = 0;
    const progress = $('wrappedProgress');
    if (progress) {
      progress.innerHTML = wrappedSlides.map(() => '<i><b></b></i>').join('');
      progress.classList.toggle('is-single', wrappedSlides.length < 2);
    }
    const prevButton = $('wrappedPrev');
    if (prevButton) prevButton.disabled = true;
    wrappedAuto = Boolean(auto);
    show('wrappedDialog');
    wrappedShow(0, { instant: true });
    bindWrappedStory();
  }

  function clearWrappedAuto() {
    if (wrappedAutoTimer) { clearTimeout(wrappedAutoTimer); wrappedAutoTimer = null; }
  }

  /** بيجدول اللقطة اللي بعدها وهي بتلعب لوحدها. أي لقطة بتوقف العدّاد القديم. */
  function scheduleWrappedAuto() {
    clearWrappedAuto();
    if (!wrappedAuto || !wrappedSlides.length) return;
    if (wrappedIndex >= wrappedSlides.length - 1) return;
    wrappedAutoTimer = setTimeout(() => {
      wrappedAutoTimer = null;
      if (!wrappedAuto) return;
      wrappedStep(1);
    }, 6200);
  }

  function renderDashboardWealth() {
    const target = $('dashboardWealth'); if (target) target.innerHTML = wealthMarkup({ compact: true, egpWalletsOnly: true });
  }

  function renderAll() {
    renderQuickCategoryBar(); renderDashboardWealth(); renderWallets(); renderDebts(); renderDebtHistory(); renderInvestments(); renderCategories(); renderWeekly(); renderRecurring(); renderRecurringReminder();
    if ($('quickAddDialog')?.open) { refreshQuickSelectors(); refreshQuickBalance(); syncQuickSliderScale(); markQuickCategoryChip($('quickCategory')?.value || ''); }
    if ($('summaryDialog')?.open) renderSummary();
  }

  function handleAction(button) {
    const action = button.dataset.action; const key = button.dataset.key; const index = Number(button.dataset.index);
    if (action === 'quick-category') openQuickAdd({ category: button.dataset.category || key, type: 'expense' });
    else if (action === 'quick-add' || action === 'new-transaction') openQuickAdd();
    else if (action === 'summary') openSummary();
    else if (action === 'how-much' || action === 'quick-how-much') openWealth();
    else if (action === 'wrapped') openWrapped();
    else if (action === 'new-wallet') openWallet();
    else if (action === 'new-fx-cash') openWallet(null, { type: 'cashfx' });
    else if (action === 'edit-wallet') openWallet(walletFor(key));
    else if (action === 'delete-wallet') deleteWallet(key);
    else if (action === 'new-debt-owe') openDebt('owe');
    else if (action === 'new-debt-lent') openDebt('lent');
    else if (action === 'edit-debt') openDebt(button.dataset.dir, index);
    else if (action === 'partial-debt') openPartialDebt(button.dataset.dir, index);
    else if (action === 'delete-debt') deleteDebt(button.dataset.dir, index);
    else if (action === 'debt-history-filter') { debtHistoryFilter = button.dataset.filter || 'all'; renderDebtHistory(); }
    else if (action === 'new-investment') openInvestment();
    else if (action === 'edit-investment') openInvestment(index);
    else if (action === 'delete-investment') deleteInvestment(index);
    else if (action === 'new-category') openCategory();
    else if (action === 'edit-category') openCategory(categoryList().find(item => item.key === key));
    else if (action === 'delete-category') deleteCategory(key);
    else if (action === 'toggle-category-essential') toggleCategory(key, button.checked);
    else if (action === 'new-recurring') openRecurring();
    else if (action === 'new-recurring-withdrawal') openRecurring(null, { type: 'withdrawal' });
    else if (action === 'edit-recurring') openRecurring(index);
    else if (action === 'delete-recurring') deleteRecurring(index);
    else if (action === 'apply-one-recurring') {
      if (applyRecurringOne(index)) commitChanges('اتسجل المصروف المتكرر مرة واحدة للشهر ده.');
    }
    else if (action === 'open-recurring-pay') openRecurringPay(index);
    else if (action === 'answer-recurring-paid') answerRecurringPay('paid');
    else if (action === 'answer-recurring-skip') answerRecurringPay('skip');
    else if (action === 'answer-recurring-later') answerRecurringPay('later');
    else if (action === 'unskip-recurring') unskipRecurringMonth(index);
    else if (action === 'move-recurring-day') openRecurringMove(index);
    else if (action === 'apply-recurring') runRecurringQuestions(0, { force: true });
    else if (action === 'dismiss-recurring-reminder') dismissRecurringReminder();
    else if (action === 'enable-recurring-notifications') void enableRecurringNotifications();
    else if (action === 'undo-recurring-post') undoRecurringPost(button.dataset.id);
    else if (action === 'share-summary') void shareText(summaryText());
    else if (action === 'share-wrapped') void shareText(wrappedShareText());
  }

  function bind() {
    $('wrappedDialog')?.addEventListener('close', stopWrappedStory);
    document.addEventListener('click', event => {
      // أزرار الحكاية: اللي فات واللي جاي.
      const wrappedNav = event.target.closest('[data-wrapped-nav]');
      if (wrappedNav) { wrappedStep(wrappedNav.dataset.wrappedNav === 'prev' ? -1 : 1); return; }
      const typeButton = event.target.closest('[data-quick-type]');
      if (typeButton) { setQuickType(typeButton.dataset.quickType); return; }
      if (event.target.closest('#toggleSummaryDetails')) {
        summaryDetailsOpen = !summaryDetailsOpen; $('summaryDetailsWrap').classList.toggle('is-hidden', !summaryDetailsOpen);
        $('toggleSummaryDetails').textContent = summaryDetailsOpen ? 'إخفاء التفاصيل' : 'عرض التفاصيل'; return;
      }
    });
    document.addEventListener('change', event => {
      if (event.target.id === 'quickWallet' || event.target.id === 'quickFromWallet' || event.target.id === 'quickCurrency' || event.target.id === 'quickType') refreshQuickBalance();
      // التحويل بيبدأ بعملة المحفظة اللي بيتحول منها (Airtm بالدولار مثلاً).
      if (event.target.id === 'quickFromWallet' && $('quickType').value === 'transfer') {
        const source = walletFor(event.target.value);
        if (source) $('quickCurrency').value = source.currency || 'EGP';
        const amountCurrency = $('quickAmountCurrency');
        if (amountCurrency) amountCurrency.textContent = String($('quickCurrency').value || 'EGP').toUpperCase() === 'USD' ? '$' : 'ج.م';
        refreshQuickBalance();
      }
      if (['quickFromWallet', 'quickToWallet', 'quickCurrency', 'quickType', 'quickAmount'].includes(event.target.id)) syncQuickFx();
      if (event.target.id === 'quickCurrency') {
        const amountCurrency = $('quickAmountCurrency');
        if (amountCurrency) amountCurrency.textContent = String($('quickCurrency').value || 'EGP').toUpperCase() === 'USD' ? '$' : 'ج.م';
      }
      if (event.target.id === 'quickCategory') { syncQuickSliderScale(); markQuickCategoryChip(event.target.value); }
      if (event.target.id === 'quickCategory' || event.target.id === 'quickDate') refreshQuickCap();
      if (event.target.id === 'summaryRange') renderSummary();
      if (event.target.id === 'weeklyMonthPicker') renderWeekly();
      if (event.target.matches('[data-action="toggle-category-essential"]')) handleAction(event.target);
    });
    document.addEventListener('input', event => {
      if (event.target.id === 'quickAmount') refreshQuickBalance();
      if (event.target.id === 'quickFxRate') syncQuickFx({ from: 'rate' });
      if (event.target.id === 'quickFxReceived') syncQuickFx({ from: 'received' });
      if (event.target.id === 'summaryStart' || event.target.id === 'summaryEnd') renderSummary();
    });
    // زر Airtm في محفظة جديدة: بيملا الاسم والعملة والنوع في دوسة واحدة.
    document.addEventListener('click', event => {
      const preset = event.target.closest('[data-wallet-preset]');
      if (!preset) return;
      if (preset.dataset.walletPreset === 'airtm') {
        $('walletName').value = 'Airtm';
        $('walletCurrency').value = 'USD';
        $('walletType').value = 'airtm';
        $('walletIcon').value = '💵';
        try { $('walletBalance').focus({ preventScroll: true }); } catch { /* مش مهم */ }
      }
      if (preset.dataset.walletPreset === 'cashfx') {
        const first = FX_CASH_CURRENCIES[0];
        $('walletName').value = `${first.short} كاش`;
        $('walletCurrency').value = first.code;
        $('walletType').value = 'cashfx';
        $('walletIcon').value = first.flag;
        try { $('walletBalance').focus({ preventScroll: true }); } catch { /* مش مهم */ }
      }
    });
    // لو غيّر العملة، العلم بيتغيّر معاها — إلا لو كتب هو أيقونة بإيده.
    $('walletCurrency')?.addEventListener('change', () => {
      if ($('walletType').value !== 'cashfx') return;
      const meta = fxCurrency($('walletCurrency').value);
      if (!meta) return;
      const icon = $('walletIcon');
      const current = icon.value.trim();
      const isCurrencyFlag = FX_CASH_CURRENCIES.some(item => item.flag === current);
      if (!current || isCurrencyFlag) icon.value = meta.flag;
    });
    // كاش عملات أجنبية مايتحفظش بالجنيه: أول ما النوع يتغيّر نوديه لأول عملة أجنبية.
    $('walletType')?.addEventListener('change', () => {
      if ($('walletType').value !== 'cashfx') return;
      const code = $('walletCurrency').value;
      const meta = fxCurrency(code);
      if (!meta || code === 'EGP') {
        const first = FX_CASH_CURRENCIES[0];
        $('walletCurrency').value = first.code;
        $('walletIcon').value = first.flag;
        if (!$('walletName').value.trim()) $('walletName').value = `${first.short} كاش`;
      }
    });
    $('quickAddForm').addEventListener('submit', saveQuickAdd);
    // أول ما الشيت يقفل، مفيش فئة «مختارة» في الشريط.
    $('quickAddDialog')?.addEventListener('close', () => markQuickCategoryChip(''));
    $('walletForm').addEventListener('submit', saveWallet);
    $('debtForm').addEventListener('submit', saveDebt);
    $('partialDebtForm').addEventListener('submit', payDebt);
    // السطر بيحدّث نفسه مع كل رقم أو محفظة، عشان يشوف التحويل قبل ما يأكد.
    $('partialDebtAmount')?.addEventListener('input', refreshPartialDebtHint);
    $('partialDebtWallet')?.addEventListener('change', refreshPartialDebtHint);
    $('investmentForm').addEventListener('submit', saveInvestment);
    $('categoryForm').addEventListener('submit', saveCategory);
    $('recurringForm').addEventListener('submit', saveRecurring);
    // نوع القالب: مصروف ولا سحب. الاختيار بيغيّر عنوان الشاشة وشرح الفئة.
    $('recurringTypeSwitch')?.addEventListener('click', event => {
      const button = event.target.closest('[data-recurring-type]');
      if (button) setRecurringType(button.dataset.recurringType);
    });
    // سؤال اليوم الناقص: دوسة على رقم في الشبكة بتحوّل المصروف للشهر ده وتقفل السؤال.
    $('recurringMoveGrid')?.addEventListener('click', event => {
      const day = event.target.closest('[data-move-day]');
      if (day) applyRecurringMove(moveIndex, Number(day.dataset.moveDay));
    });
    $('recurringMoveLastDay')?.addEventListener('click', () => applyRecurringMove(moveIndex, moveLastDay));
    // سؤال «هتدفع النهاردة؟»: التلات أزرار بيرجعوا نفس الجواب، وأي إغلاق تاني (Esc أو برّه)
    // بيتحسب «بعدين» مش «متخطّى» — عشان الشهر ما يتلغيش بغلطة لمسة.
    $('recurringPayYes')?.addEventListener('click', () => answerRecurringPay('paid'));
    $('recurringPayLater')?.addEventListener('click', () => answerRecurringPay('later'));
    $('recurringPaySkip')?.addEventListener('click', () => answerRecurringPay('skip'));
    $('recurringPayDialog')?.addEventListener('cancel', event => { event.preventDefault(); answerRecurringPay('later'); });
    // أي سؤال اتقفل بيفتح اللي بعده، واحد ورا التاني.
    $('recurringMoveDialog')?.addEventListener('close', () => runRecurringQuestions(400));
    $('recurringPayDialog')?.addEventListener('close', () => runRecurringQuestions(400));
    // لو سؤال اليوم كان مفتوح، سؤال المتكرر بيستنى لما يقفله عشان مايتلخبطوش.
    $('dailyExpectDialog')?.addEventListener('close', () => runRecurringQuestions(500));
    // لما يرجع للتطبيق من الخلفية، بنشوف لو فيه سؤال أو تنبيه جديد.
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') { renderRecurringReminder(); runRecurringQuestions(400); }
    });
    // التأجيل ٤ ساعات: لو التطبيق فاضل مفتوح، السؤال بيرجع لوحده.
    setInterval(() => { if (!document.querySelector('dialog[open]')) runRecurringQuestions(0); }, 15 * 60 * 1000);
    // رقم اليوم في فورم القالب بيتغيّر من المنتقي، فالزر بيعرض الرقم الجديد على طول.
    $('recurringDay')?.addEventListener('change', () => { const label = $('recurringDayLabel'); if (label) label.textContent = dayFieldLabel($('recurringDay').value); });
    $('saveWeeklyBudgetsBtn').addEventListener('click', saveWeekly);
  }

  /* شريط سحب المبلغ في التسجيل السريع: السحب بيكتب المبلغ المقرّب في الخانة،
     والكتابة في الخانة بتحرك المقبض. تحديث سقف الفئة والرصيد بيتأجل شوية مع
     كل حركة عشان السحب يفضل سموز والشيت ما يتلخبطش. */
  const quickAmountSliderApi = createAmountSlider({
    input: $('quickAmount'),
    range: $('quickAmountRange'),
    bubble: $('quickAmountBubble'),
    hint: $('quickAmountHint'),
    root: $('quickAmountSlider'),
    describe: scale => quickSliderHint(scale),
    // الرصيد بيتحدّث مع السحب نفسه (حساب صغير)، وسقف الفئة بيستنى ما يشيل إيده.
    onInput: () => refreshQuickBalance({ skipCap: true }),
    onChange: () => refreshQuickBalance(),
  });
  quickAmountSlider = quickAmountSliderApi;
  // الشريط بيتسحب بالعرض في الاتجاهين، وطرف اللي فيه حاجة مخبية بيتلاشى.
  quickCategoryStrip = mountScrollStrip($('quickCategoryBar'));

  bind();
  return {
    renderAll, renderPage: renderAll, handleAction, openQuickAdd, openSummary, openWealth, openWrapped,
    // أول ما يفتح التطبيق (أو بعد تحميل الشيت): مفيش تسجيل، بس سؤال عن اللي مستحق وتنبيه باللي جاي.
    askRecurringDue: (delay = 1400) => { renderRecurringReminder(); runRecurringQuestions(delay); },
    askRecurringQuestions: () => runRecurringQuestions(0, { force: true }),
    renderRecurringReminder,
  };
}
