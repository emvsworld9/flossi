export const LEGACY_STORAGE_KEY = 'floosi_v3';

/** Editable in Settings; every USD→EGP conversion reads state.rates.USD. */
export const DEFAULT_USD_RATE = 49.15;

/** الفرق الافتراضي بين سعر الدولار اللي بيكتبه وسعر Airtm (بيتغير من الإعدادات). */
export const DEFAULT_AIRTM_SPREAD = 2;

/**
 * عملات «الكاش الأجنبي» اللي بيدعمها التطبيق دلوقتي (طلب أيمن، ٢٨ ديسمبر ٢٠٢٦).
 * إضافة عملة جديدة = سطر هنا بس، والسعر بييجي لوحده من نفس مصدر سعر الدولار
 * (المصادر بترجّع كل العملات مقابل الدولار، فالسعر بيتحسب منها).
 */
export const FX_CASH_CURRENCIES = [
  { code: 'SAR', name: 'ريال سعودي', short: 'ريال', symbol: 'ر.س', flag: '🇸🇦' },
  { code: 'EUR', name: 'يورو', short: 'يورو', symbol: '€', flag: '🇪🇺' },
  { code: 'USD', name: 'دولار أمريكي', short: 'دولار', symbol: '$', flag: '🇺🇸' },
];

/** بيانات العملة (الاسم والأيقونة) من الجدول اللي فوق، أو null لو مش مدعومة. */
export function fxCurrency(code) {
  const key = String(code || '').toUpperCase();
  return FX_CASH_CURRENCIES.find(item => item.code === key) || null;
}

/** أكواد العملات المدعومة، عشان أي قائمة اختيار تتبني منها بدل ما تتكتب في الـ HTML. */
export function fxCurrencyCodes() {
  return FX_CASH_CURRENCIES.map(item => item.code);
}

/**
 * الحسابات القديمة كان عندها خمس فئات أساسية ثابتة قبل ما الفئات تبقى بتاعته هو.
 * الجدول ده بيترجم مفاتيح وأسماء قديمة بس (عشان حركاته القديمة تفضل مفهومة)،
 * وعمره ما بيضيف فئة للتطبيق: الفئات بتيجي من بياناته هو وبس.
 */
export const LEGACY_CATEGORY_ALIASES = [
  { key: 'transport', label: 'المواصلات', icon: '🚌', color: '#70cdb8', aliases: ['مواصلات', 'مواصلات عامة', 'تنقل', 'بنزين', 'وقود', 'transport', 'transportation', 'commute', 'transit', 'fuel', 'taxi', 'uber'] },
  { key: 'gym', label: 'الجيم', icon: '🏋️', color: '#9b8af4', aliases: ['جيم', 'gym', 'fitness', 'fitness club'] },
  { key: 'barber', label: 'الحلاق', icon: '💈', color: '#e9b86e', aliases: ['حلاق', 'حلاقة', 'barber', 'haircut'] },
  { key: 'medicine', label: 'الأدوية', icon: '💊', color: '#ee8b9d', aliases: ['ادوية', 'دواء', 'علاج', 'صيدلية', 'medicine', 'medication', 'pharmacy', 'medical'] },
  { key: 'credit', label: 'رصيد الهاتف', icon: '📱', color: '#72b6ed', aliases: ['رصيد', 'رصيد الهاتف', 'رصيد الموبايل', 'شحن رصيد', 'كارت شحن', 'mobile credit', 'phone credit', 'top up', 'topup', 'recharge'] },
];

/** One emoji per category. A stored emoji always wins; otherwise the name/key picks a fitting one. Icons never touch keys or maths. */
const CATEGORY_EMOJI_RULES = [
  [/(مواصلات|مواصله|مواصلة|تنقل|مشاوير|نقل|بنزين|وقود|تاكسي|اتوبيس|مترو|transport|commute|transit|fuel|taxi|uber|careem|bus)/, '🚌'],
  [/(جيم|نادي|رياضه|رياضة|تمرين|gym|fitness|workout|sport)/, '🏋️'],
  [/(حلاق|حلاقه|حلاقة|barber|haircut|salon)/, '💈'],
  [/(دواء|ادويه|ادوية|علاج|صيدليه|صيدلية|medicine|medication|pharmacy|medical)/, '💊'],
  [/(رصيد|موبايل|هاتف|شحن|credit|phone|mobile|topup|top up|recharge)/, '📱'],
  [/(مشتريات|تسوق|shopping|purchase)/, '🛍️'],
  [/(اكل|طعام|مطعم|فطار|غدا|عشا|قهوه|كافيه|food|meal|restaurant|lunch|dinner|breakfast|cafe|coffee)/, '🍽️'],
  [/(خروج|ترفيه|فسح|fun|outing|entertainment|hangout)/, '🎉'],
  [/(هديه|هدية|gift|present)/, '🎁'],
  [/(حجز|تذاكر|booking|ticket|reservation)/, '🎟️'],
  [/(سنيما|سينما|cinema|movie)/, '🎬'],
  [/(خدمات|صيانه|صيانة|تصليح|service|repair|maintenance)/, '🛠️'],
  [/(فواتير|فاتوره|فاتورة|bill|utility)/, '🧾'],
  [/(ايجار|إيجار|سكن|rent|home|house)/, '🏠'],
  [/(كهربا|كهرباء|غاز|مياه|electric|gas|water)/, '💡'],
  [/(سفر|طيران|رحلات|travel|flight|trip)/, '✈️'],
  [/(ملابس|هدوم|لبس|clothes|clothing|outfit)/, '👕'],
  [/(تعليم|كورس|دراسه|دراسة|كتب|education|course|book|study|school|university)/, '📚'],
  [/(عياده|عيادة|مستشفي|مستشفى|دكتور|hospital|clinic|doctor)/, '🏥'],
  [/(اشتراك|subscri|subscription)/, '📶'],
  [/(ضرايب|ضريبه|ضريبة|tax|fees)/, '🧾'],
  [/(حيوان|قطه|قطة|كلب|pet)/, '🐾'],
];

const EMOJI_RE = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE0F}]/u;

/** True for a real emoji, false for old Tabler names such as «ti-heart». */
export function isEmojiIcon(value) {
  return typeof value === 'string' && EMOJI_RE.test(value);
}

/** The emoji shown for one category: the stored one when it is already an emoji, else a fitting default. */
export function categoryEmoji(icon, name = '', key = '') {
  const stored = String(icon ?? '').trim();
  if (isEmojiIcon(stored)) return stored;
  const text = normalizeText(`${name} ${key}`);
  if (text) {
    for (const [pattern, emoji] of CATEGORY_EMOJI_RULES) {
      if (pattern.test(text)) return emoji;
    }
  }
  return '🧾';
}

/** Replaces stored icon names with emoji once, so the sheet and the app show the same icon. */
export function normalizeCategoryIcons(categories = []) {
  let changed = false;
  const next = (Array.isArray(categories) ? categories : []).map(item => {
    if (!item || typeof item !== 'object') return item;
    const icon = categoryEmoji(item.icon, item.name, item.key);
    if (icon === item.icon) return item;
    changed = true;
    return { ...item, icon };
  });
  return { categories: next, changed };
}

/** The sheet keeps live categories only; deleted ones ride along separately so their name stays known. */
export function splitCategoriesForSheet(categories = []) {
  const list = (Array.isArray(categories) ? categories : []).filter(item => item && typeof item === 'object');
  return { live: list.filter(item => !item.hidden), deleted: list.filter(item => item.hidden) };
}

/**
 * الشيت هو المرجع: اللي مكتوب هناك حي، واللي عنده شاهد حذف ميت.
 * شاهد الحذف بيكسب دايمًا — نسخة قديمة من جهاز تاني مش بترجّع فئة هو مسحها.
 */
export function mergeCategoriesFromSheet(live = [], deleted = []) {
  const list = (Array.isArray(live) ? live : []).filter(item => item && typeof item === 'object' && item.key);
  const tombstones = (Array.isArray(deleted) ? deleted : []).filter(item => item && typeof item === 'object' && item.key);
  const hiddenByKey = new Map();
  for (const item of list.filter(entry => entry.hidden)) hiddenByKey.set(String(item.key), { ...item, hidden: true });
  for (const item of tombstones) hiddenByKey.set(String(item.key), { ...item, hidden: true });
  const kept = [];
  const seen = new Set();
  for (const item of list) {
    const key = String(item.key);
    if (item.hidden || hiddenByKey.has(key) || seen.has(key)) continue;
    seen.add(key);
    kept.push(item);
  }
  return [...kept, ...hiddenByKey.values()];
}

export const DEFAULT_STATE = {
  profile: { name: '', currency: 'EGP', monthlyExpensePlans: {} },
  transactions: [], debts: { owe: [], lent: [] }, goals: [], investments: [], wallets: [],
  budget: [], coreBudget: {}, monthlyPlans: {}, categories: [], weeklyBudget: { limit: 0, startDate: '' },
  weeklyBudgets: [], dailyBudget: { limit: 0, spentManual: 0, lastDate: '' }, rates: { USD: DEFAULT_USD_RATE, airtmSpread: DEFAULT_AIRTM_SPREAD },
  // متوقع الصرف لكل يوم: {'2026-12-25': 300}. رقم بيكتبه هو، ومش بيدخل في حساب الميزانية.
  dailyExpectations: {},
  // أول الشهر: '2027-01' بعد ما الـWrapped واقتراح الميزانية يتعرضوا مرة واحدة.
  monthStartSeen: '',
  // آخر شهر اتعدّلت فيه سقوف الميزانية بإيده — الاقتراح مايلمسهاش لو الشهر ده.
  budgetEditedAt: '',
  sheets: { url: '' }, recurring: [], shoppingList: [],
};

export function normalizeText(value) {
  return String(value ?? '').toLowerCase().normalize('NFKD')
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
    .replace(/[\s_-]+/g, ' ').trim();
}

function matchCoreKey(value) {
  const text = normalizeText(value);
  if (!text) return '';
  for (const category of LEGACY_CATEGORY_ALIASES) {
    const choices = [category.key, category.label, ...category.aliases].map(normalizeText);
    if (choices.some(alias => text === alias || (alias.length >= 4 && text.includes(alias)))) return category.key;
  }
  return '';
}

export function resolveCoreCategory(value, categories = []) {
  if (value && typeof value === 'object') {
    const direct = matchCoreKey(value.key) || matchCoreKey(value.name) || matchCoreKey(value.label);
    if (direct) return direct;
  }
  const raw = String(value ?? '');
  const direct = matchCoreKey(raw);
  if (direct) return direct;
  const category = (Array.isArray(categories) ? categories : []).filter(item => item && !item.hidden)
    .find(item => String(item.key) === raw || normalizeText(item.name) === normalizeText(raw));
  return category ? (matchCoreKey(category.key) || matchCoreKey(category.name)) : '';
}

/** A deleted category keeps a tombstone record so its transactions stay identifiable. */
export function isDeletedCategory(value, categories = []) {
  const key = String(value ?? '');
  if (!key) return false;
  return (Array.isArray(categories) ? categories : []).some(item => item?.hidden && String(item?.key) === key);
}

/** فئاته هو وبس: مفيش أي فئة مبنية جوه الكود. اللي مش محفوظ في بياناته مش موجود. */
export function getCategories(categories = []) {
  const seen = new Set();
  const result = [];
  for (const item of Array.isArray(categories) ? categories : []) {
    if (!item || typeof item !== 'object' || item.hidden || !item.key || !item.name) continue;
    const key = String(item.key);
    if (seen.has(key)) continue;
    seen.add(key);
    result.push({ color: '#7ce0b3', essential: false, isCore: false, ...item,
      key, name: String(item.name), icon: categoryEmoji(item.icon, item.name, key) });
  }
  return result;
}

/** «المواصلات» و«مواصلات» نفس الاسم: بنشيل «ال» التعريف قبل المقارنة. */
function looseName(value) {
  return normalizeText(value).replace(/^ال/, '').trim();
}

export function getCategory(value, categories = []) {
  const list = getCategories(categories);
  if (value && typeof value === 'object') value = value.key ?? value.name ?? value.label;
  const raw = String(value ?? '');
  const norm = normalizeText(raw);
  const loose = looseName(raw);
  const exact = list.find(item => String(item.key) === raw || normalizeText(item.name) === norm || looseName(item.name) === loose);
  if (exact) return exact;
  // مفتاح أو اسم من الفئات الخمس القديمة: بنوديه على فئته هو اللي بنفس الاسم، لو موجودة.
  const legacyKey = matchCoreKey(raw);
  if (!legacyKey) return undefined;
  const legacy = LEGACY_CATEGORY_ALIASES.find(category => category.key === legacyKey);
  if (!legacy) return undefined;
  const labels = [legacy.label, ...legacy.aliases].map(looseName);
  return list.find(item => labels.includes(looseName(item.name)));
}

export function defaultQuickAddCategory(categories = []) {
  return getCategory('transport', categories)?.key || 'other';
}

export function getTransactionCategoryKey(transaction, fallback = 'transport') {
  const value = transaction?.catKey || transaction?.cat || transaction?.category;
  if (value && typeof value === 'object') return String(value.key || value.name || value.label || fallback);
  return String(value || fallback);
}

/**
 * The options of a category picker: his own categories in their order, and «أخرى» (key `other`)
 * always last, so anything outside his categories is the option at the bottom of the list.
 * A transaction from a category he deleted already reports under «أخرى», so it never adds a second
 * «أخرى» row; when one is the current value it comes back as a hidden option that keeps its own key.
 */
export function categoryPickerChoices({ categories = [], current = '', otherLabel = '🧾 أخرى' } = {}) {
  const choices = new Map();
  for (const category of getCategories(categories)) choices.set(String(category.key), `${category.icon || '🧾'} ${category.name}`);
  for (const category of Array.isArray(categories) ? categories : []) {
    if (category?.hidden || !category?.key || !category?.name) continue;
    choices.set(String(category.key), `${category.icon || '🧾'} ${category.name}`);
  }
  if (!choices.has('other')) choices.set('other', otherLabel);
  const entries = [];
  let fallback = null;
  for (const [key, label] of choices) {
    if (key === 'other') { fallback = { key, label }; continue; }
    entries.push({ key, label });
  }
  if (fallback) entries.push(fallback);
  if (current && !choices.has(String(current))) entries.push({ key: String(current), label: otherLabel, hidden: true });
  return entries;
}

export function getEssentialCategories(categories = []) {
  return getCategories(categories).filter(category => category.essential === true);
}

export function isEssentialCategory(value, categories = []) {
  return getCategory(value, categories)?.essential === true;
}

export function getCairoDate(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(date);
  const fields = Object.fromEntries(parts.map(part => [part.type, part.value]));
  return `${fields.year}-${fields.month}-${fields.day}`;
}

export function currentMonthKey(date = new Date()) { return getCairoDate(date).slice(0, 7); }

export function daysInMonth(monthKey) {
  const [year, month] = String(monthKey).split('-').map(Number);
  if (!year || !month || month < 1 || month > 12) return 30;
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/** Keeps a hand-typed rate usable: anything empty, zero, negative or non-numeric falls back. */
export function normalizeUsdRate(value, fallback = DEFAULT_USD_RATE) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric) || numeric <= 0) return fallback;
  return Math.round(numeric * 10000) / 10000;
}

/**
 * أسعار العملات التانية بالجنيه (كام جنيه للوحدة الواحدة)، جاية مع نفس تحديث السعر.
 * أي عملة برة الجدول أو رقم مش منطقي بيتشال — ما بنحفظش سعر مش مفهوم.
 */
export function normalizeFxCross(value) {
  if (!value || typeof value !== 'object') return {};
  const out = {};
  Object.keys(value).forEach(code => {
    const key = String(code || '').toUpperCase();
    if (!key || key === 'EGP' || key === 'USD') return;
    const numeric = Number(value[code]);
    if (!Number.isFinite(numeric) || numeric <= 0 || numeric > 500) return;
    out[key] = Math.round(numeric * 10000) / 10000;
  });
  return out;
}

/** سعر تلقائي جاي من السكريبت: {USD, at, source, cross}. أي رقم أو وقت مش منطقي بيترفض. */
export function normalizeAutoRate(value) {
  if (!value || typeof value !== 'object') return null;
  const USD = Number(value.USD);
  if (!Number.isFinite(USD) || USD <= 0 || USD > 999) return null;
  const at = String(value.at || '');
  if (!/^\d{4}-\d{2}-\d{2}T/.test(at)) return null;
  return {
    USD: Math.round(USD * 100) / 100,
    at,
    source: String(value.source || ''),
    sources: Array.isArray(value.sources) ? value.sources.map(String) : [],
    cross: normalizeFxCross(value.cross),
  };
}

/** السعر اللي هو كتبه بإيده في الإعدادات. */
export function normalizeManualRate(value) {
  if (!value || typeof value !== 'object') return null;
  const USD = Number(value.USD);
  if (!Number.isFinite(USD) || USD <= 0 || USD > 999) return null;
  return { USD: Math.round(USD * 100) / 100, at: String(value.at || '') };
}

/**
 * كل أسعار التطبيق بتتقري من هنا: السعر اليدوي بيكسب، وبعده التلقائي، وبعده آخر سعر محفوظ.
 * التحديث التلقائي مايغيّرش السعر اليدوي — هو اللي بيمسحه بنفسه من الإعدادات.
 */
export function normalizeRates(rates = {}) {
  const auto = normalizeAutoRate(rates?.auto);
  const manual = normalizeManualRate(rates?.manual);
  const out = {
    USD: manual ? manual.USD : auto ? auto.USD : normalizeUsdRate(rates?.USD),
    airtmSpread: normalizeAirtmSpread(rates?.airtmSpread),
    auto,
    manual,
  };
  if (rates?.autoAttemptAt) out.autoAttemptAt = String(rates.autoAttemptAt);
  if (rates?.autoError) out.autoError = String(rates.autoError);
  return out;
}

/** التحديث التلقائي بيتحسب واقف لو آخر قيمة صحية عدّت ٢٦ ساعة (٣ تحديثات + هامش). */
export function rateAutoStale(rates, now = Date.now()) {
  const at = Date.parse(rates?.auto?.at || '');
  if (!Number.isFinite(at)) return true;
  return now - at > 26 * 60 * 60 * 1000;
}

/** السعر التلقائي مستحق لو مفيش سعر محفوظ، أو آخر قيمة عدّت المهلة (٧ ساعات افتراضيًا). */
export function rateAutoDue(rates, maxAgeMs = 7 * 60 * 60 * 1000) {
  const at = Date.parse(rates?.auto?.at || '');
  if (!Number.isFinite(at)) return true;
  return Date.now() - at > maxAgeMs;
}

/**
 * كام جنيه في الوحدة الواحدة من العملة دي: الجنيه = ١، والدولار من سعره المحفوظ،
 * وأي عملة تانية (ريال، يورو…) من جدول الأسعار اللي جاي مع تحديث السعر.
 * لو السعر مش موجود بيرجّع null — ما بنخمّنش سعر من دماغنا.
 */
export function egpPerUnit(currency, rates = {}) {
  const code = String(currency || 'EGP').toUpperCase();
  if (code === 'EGP') return 1;
  if (code === 'USD') return normalizeUsdRate(rates?.USD);
  const cross = normalizeFxCross(rates?.auto?.cross || rates?.cross);
  return cross[code] || null;
}

export function toEGP(amount, currency = 'EGP', rates = {}) {
  const numeric = Number(amount);
  if (!Number.isFinite(numeric)) return 0;
  const rate = egpPerUnit(currency, rates);
  return rate === null ? numeric : numeric * rate;
}

function budgetAmount(row) { return Math.max(0, Number(row?.total ?? row?.limit ?? row?.amount ?? 0) || 0); }

/** Transactions of a deleted category keep their data but report under «أخرى». */
function categoryKey(value, categories = []) {
  const meta = getCategory(value, categories);
  if (meta) return meta.key;
  const raw = String(value ?? '');
  return isDeletedCategory(raw, categories) ? 'other' : raw;
}

/** Keeps allocations for inactive/non-essential categories so changing their type never loses a cap. */
export function getCoreBudgetMap({ coreBudget = {}, budget = [], categories = [] } = {}) {
  const live = getCategories(categories);
  const liveKeys = new Set(live.map(category => String(category.key)));
  const result = Object.fromEntries(live.map(category => [String(category.key), 0]));
  for (const row of Array.isArray(budget) ? budget : []) {
    const raw = String(row?.catKey || row?.cat || row?.category || '');
    if (!raw) continue;
    const key = liveKeys.has(raw) ? raw : (getCategory(raw, categories)?.key || '');
    if (!key) continue;
    result[key] = (Number(result[key]) || 0) + budgetAmount(row);
  }
  for (const [key, value] of Object.entries(coreBudget || {})) {
    if (value === undefined || value === null || value === '') continue;
    if (!liveKeys.has(String(key))) continue;
    result[String(key)] = Math.max(0, Number(value) || 0);
  }
  return result;
}

/** الإجمالي الكلي: مجموع سقوف كل الفئات، الأساسية وغير الأساسية. */
export function totalBudgetedCaps(budgetMap = {}) {
  return Object.values(budgetMap || {}).reduce((sum, value) => sum + Math.max(0, Number(value) || 0), 0);
}

function transactionAmount(transaction, rates) { return toEGP(transaction?.amount, transaction?.currency, rates); }

export function calculateMonthMetrics({
  transactions = [], monthKey = currentMonthKey(), today = getCairoDate(),
  coreBudget = {}, budget = [], categories = [], rates = {},
} = {}) {
  const monthDays = daysInMonth(monthKey);
  const monthTransactions = (Array.isArray(transactions) ? transactions : []).filter(tx => typeof tx?.date === 'string' && tx.date.slice(0, 7) === monthKey);
  // مصروف الشهر = المصروفات + السحوبات، كل حركة مرة واحدة.
  const expenses = monthTransactions.filter(countsInMonthSpending);
  const income = monthTransactions.filter(tx => tx.type === 'income');
  const expenseTotal = expenses.reduce((sum, tx) => sum + transactionAmount(tx, rates), 0);
  const incomeTotal = income.reduce((sum, tx) => sum + transactionAmount(tx, rates), 0);
  const budgetMap = getCoreBudgetMap({ coreBudget, budget, categories });
  // خطة الشهر = مجموع سقوف فئاته، الأساسية وغير الأساسية. مفيش رقم بيتكتب بإيده،
  // عشان الخطة ما تتعارضش أبداً مع السقوف اللي هو محدّدها بنفسه.
  const monthlyExpected = totalBudgetedCaps(budgetMap);
  const hasExpectedMonthly = monthlyExpected > 0;
  const monthlyRemaining = hasExpectedMonthly ? monthlyExpected - expenseTotal : null;
  const essentialKeys = new Set(getEssentialCategories(categories).map(category => category.key));
  const coreMonthlyTotal = Object.entries(budgetMap).reduce((sum, [key, amount]) => sum + (essentialKeys.has(key) ? Number(amount) || 0 : 0), 0);
  const dailyLimit = coreMonthlyTotal / monthDays;
  const coreTodaySpent = monthTransactions.filter(tx => countsInDailySpending(tx) && tx.date === today && isEssentialCategory(tx.catKey || tx.cat || tx.category, categories))
    .reduce((sum, tx) => sum + transactionAmount(tx, rates), 0);
  const elapsedDays = monthKey === today.slice(0, 7) ? Math.max(1, Math.min(monthDays, Number(today.slice(8, 10)) || 1)) : monthDays;
  const projectedMonthExpenses = expenseTotal > 0 ? (expenseTotal / elapsedDays) * monthDays : 0;
  const savings = incomeTotal - expenseTotal;
  return {
    monthKey, monthDays, elapsedDays, daysRemaining: Math.max(0, monthDays - elapsedDays), income: incomeTotal,
    expenses: expenseTotal, savings, savingRate: incomeTotal > 0 ? (savings / incomeTotal) * 100 : 0,
    hasExpectedMonthly, expectedMonthly: hasExpectedMonthly ? monthlyExpected : null, monthlyExpected, monthlyRemaining,
    monthProgress: hasExpectedMonthly ? Math.min(1, expenseTotal / monthlyExpected) : 0,
    projectedMonthExpenses, budgetMap, essentialKeys: [...essentialKeys], coreMonthlyTotal,
    hasDailyBudget: coreMonthlyTotal > 0, dailyLimit, coreTodaySpent, dailyRemaining: dailyLimit - coreTodaySpent,
    todayProgress: dailyLimit > 0 ? coreTodaySpent / dailyLimit : 0,
  };
}

/**
 * الفئات اللي بتظهر في صفحة الميزانية: الأساسية اللي هو حددها، وأي فئة ليها مخصص محفوظ.
 * الفئات الأساسية بس هي اللي بتدخل في حساب ميزانية اليوم.
 */
export function getBudgetCategories(categories = [], budgetMap = {}) {
  return getCategories(categories).filter(category =>
    category.essential === true || (Number(budgetMap?.[category.key]) || 0) > 0);
}

/**
 * سقف الفئة: أي فئة تقدر تاخد سقف شهري، أساسية أو لأ.
 * سقف الفئة بيتابع صرفك فيها وبس. الفئات الأساسية بس سقوفها هي اللي بتكوّن ميزانية اليوم،
 * فسقف هديه أو سنيما مش بيدخل في ميزانية اليوم ولا بيغيّر رقمك اليومي.
 * «قربت» = استهلاك ٨٠٪ من السقف: نسبة معناها واحد مهما كان حجم السقف،
 * بخلاف مبلغ ثابت (١٠٠ ج.م مثلاً) معناه بيفرق بين سقف ٣٠٠ وسقف ٥٠٠٠.
 */
export const CATEGORY_CAP_WARN_RATIO = 0.8;

/** حالة سقف فئة واحدة: فاضي، ماشي كويس، قربت، أو عدّيت. */
export function categoryCapStatus({ cap = 0, spent = 0 } = {}) {
  const limit = Math.max(0, Number(cap) || 0);
  const used = Math.max(0, Number(spent) || 0);
  if (limit <= 0) return { hasCap: false, cap: 0, spent: used, remaining: 0, ratio: 0, level: 'none' };
  const remaining = limit - used;
  const ratio = used / limit;
  const level = remaining < 0 ? 'over' : ratio >= CATEGORY_CAP_WARN_RATIO ? 'near' : 'ok';
  return { hasCap: true, cap: limit, spent: used, remaining, ratio, level };
}

/** نفس الحساب بس مع المبلغ اللي بيكتبه دلوقتي، عشان التحذير يظهر وهو بيكتب مش بعد الحفظ. */
export function previewCategoryCap({ cap = 0, spent = 0, amount = 0 } = {}) {
  const base = categoryCapStatus({ cap, spent });
  const added = Math.max(0, Number(amount) || 0);
  if (!base.hasCap) return { ...base, amount: added, projected: base.spent, projectedRemaining: 0, projectedRatio: 0 };
  const projected = base.spent + added;
  const projectedRatio = projected / base.cap;
  const level = projected > base.cap ? 'over' : projectedRatio >= CATEGORY_CAP_WARN_RATIO ? 'near' : 'ok';
  return { ...base, amount: added, projected, projectedRemaining: base.cap - projected, projectedRatio, level };
}

/** صرف فئة واحدة في شهر بالجنيه. الحركة اللي بتتعدّل بتتشال من الحساب عشان متتحسبش مرتين. */
export function categoryMonthSpent({ transactions = [], monthKey = currentMonthKey(), key = '', categories = [], rates = {}, excludeId = null } = {}) {
  const target = String(key ?? '');
  if (!target) return 0;
  return (Array.isArray(transactions) ? transactions : []).reduce((sum, tx) => {
    if (!countsAsSpending(tx)) return sum;
    if (!String(tx?.date || '').startsWith(monthKey)) return sum;
    if (excludeId !== null && excludeId !== undefined && excludeId !== '' && String(tx.id) === String(excludeId)) return sum;
    if (categoryKey(tx.catKey || tx.cat || tx.category, categories) !== target) return sum;
    return sum + transactionAmount(tx, rates);
  }, 0);
}

/** الفئات اللي ليها سقف، وحالة كل واحدة في الشهر ده. الأساسية وغير الأساسية بنفس الشكل. */
export function categoryCapOverview({ transactions = [], monthKey = currentMonthKey(), categories = [], coreBudget = {}, budget = [], rates = {} } = {}) {
  const caps = getCoreBudgetMap({ coreBudget, budget, categories });
  return getCategories(categories).map(category => {
    const status = categoryCapStatus({
      cap: caps[category.key],
      spent: categoryMonthSpent({ transactions, monthKey, key: category.key, categories, rates }),
    });
    return { key: category.key, name: category.name, icon: category.icon, essential: category.essential === true, ...status };
  }).filter(item => item.hasCap);
}

/** جملة واحدة تقول الباقي في الفئة، وبتتغلّظ لما تقرب أو تعدّي السقف. */
export function describeCategoryCap({ name = '', cap = 0, spent = 0, amount = 0 } = {}, formatMoney = value => String(Math.round((Number(value) || 0) * 100) / 100)) {
  const status = previewCategoryCap({ cap, spent, amount });
  if (!status.hasCap) return { level: 'none', text: '' };
  const label = String(name || 'الفئة');
  const cash = value => formatMoney(Math.abs(Number(value) || 0));
  const share = Math.round(status.projectedRatio * 100);
  if (status.level === 'over') {
    if (status.remaining < 0) {
      return {
        level: 'over',
        text: `انت عدّيت سقف ${label} بـ ${cash(status.remaining)} قبل كده${status.amount > 0 ? `، والحركة دي هتزوّد ${cash(status.amount)}` : ''}.`,
      };
    }
    return {
      level: 'over',
      text: `الحركة دي هتعدّي سقف ${label}: باقي لك ${cash(status.remaining)} بس، والزيادة ${cash(status.projectedRemaining)}.`,
    };
  }
  if (status.level === 'near') {
    return {
      level: 'near',
      text: status.amount > 0
        ? `قربت من سقف ${label}: بعد الحركة دي باقي لك ${cash(status.projectedRemaining)} (${share}٪ من السقف).`
        : `قربت من سقف ${label}: باقي لك ${cash(status.remaining)} بس (${share}٪).`,
    };
  }
  return {
    level: 'ok',
    text: status.amount > 0
      ? `باقي لك في ${label} ${cash(status.projectedRemaining)} بعد الحركة دي، من سقف ${cash(status.cap)}.`
      : `باقي لك في ${label} ${cash(status.remaining)} من سقف ${cash(status.cap)}.`,
  };
}

/**
 * يوم المصروف المتكرر في شهر معيّن.
 * - لو هو حدّد يوم بديل للشهر ده (dayMoves)، اليوم هو البديل، والتحويل للشهر ده بس.
 * - لو يوم القالب موجود في الشهر، اليوم هو يوم القالب.
 * - لو الشهر مفيهوش اليوم (٣٠ في فبراير، ٣١ في شهر ٣٠ يوم) مفيش يوم خالص:
 *   بنرجّع missing ونستناه يسأل، ومش بنحوّله لآخر يوم من غير ما يعرف،
 *   ومش بنسيبه يتسجل في يوم تاني من وراه.
 */
export function recurringDayResolution(item, monthKey) {
  const lastDay = daysInMonth(monthKey);
  const requested = Math.min(31, Math.max(1, Math.round(Number(item?.day) || 1)));
  const moves = item?.dayMoves && typeof item.dayMoves === 'object' && !Array.isArray(item.dayMoves) ? item.dayMoves : {};
  const moved = Number(moves[monthKey]);
  if (Number.isInteger(moved) && moved >= 1 && moved <= lastDay) {
    return { monthKey: String(monthKey), requested, lastDay, day: moved, moved: true, missing: false };
  }
  if (requested > lastDay) return { monthKey: String(monthKey), requested, lastDay, day: null, moved: false, missing: true };
  return { monthKey: String(monthKey), requested, lastDay, day: requested, moved: false, missing: false };
}

/** بيشيل تحويلات الشهور القديمة من القالب، عشان خريطة التحويلات ماتكبرش من غير داعي. */
export function pruneDayMoves(moves, monthKey, months = 12) {
  const source = moves && typeof moves === 'object' && !Array.isArray(moves) ? moves : {};
  const [year, month] = String(monthKey || '').split('-').map(Number);
  if (!year || !month || month < 1 || month > 12) return { ...source };
  const cutoff = new Date(Date.UTC(year, month - 1 - months, 1));
  const cutoffKey = `${cutoff.getUTCFullYear()}-${String(cutoff.getUTCMonth() + 1).padStart(2, '0')}`;
  return Object.fromEntries(Object.entries(source).filter(([key]) => String(key) >= cutoffKey));
}

/**
 * المصروفات المتكررة اللي يومها مش موجود في الشهر الحالي ولسه محتاجة قرار منه.
 * بترجع القالب نفسه ومعاه اليوم المطلوب وآخر يوم في الشهر، عشان السؤال يقول الأرقام.
 */
export function planRecurringMissingDays({ recurring = [], transactions = [], monthKey = currentMonthKey(), today = getCairoDate(), rates = {} } = {}) {
  if (String(monthKey) !== String(today).slice(0, 7)) return [];
  const posted = (Array.isArray(transactions) ? transactions : []).filter(tx => countsAsSpending(tx) && String(tx?.date || '').startsWith(monthKey));
  return (Array.isArray(recurring) ? recurring : []).filter(item => {
    if (!item || !item.id) return false;
    if (!(toEGP(item.amount, item.currency || 'EGP', rates) > 0)) return false;
    if (!recurringDayResolution(item, monthKey).missing) return false;
    return !posted.some(tx => String(tx.recurringId || '') === String(item.id));
  }).map(item => {
    const resolution = recurringDayResolution(item, monthKey);
    return { ...item, requestedDay: resolution.requested, lastDay: resolution.lastDay };
  });
}

const monthMap = value => value && typeof value === 'object' && !Array.isArray(value) ? value : {};
const pad2 = value => String(value).padStart(2, '0');

/**
 * خرائط الشهر في القالب (skips / snoozes) مابتنموش مع الوقت: بنشيل اللي أقدم من سنة.
 * نفس منطق pruneDayMoves، عشان التحويلات والتخطّي والتأجيل يفضلوا بنفس الحجم.
 */
export function pruneRecurringMarks(marks, monthKey, months = 13) {
  return pruneDayMoves(marks, monthKey, months);
}

/** الشهر اللي بعد الشهر ده، عشان تنبيه يوم ١ ييجي في آخر الشهر اللي قبله. */
export function nextMonthKey(monthKey) {
  const [year, month] = String(monthKey || '').split('-').map(Number);
  if (!year || !month || month < 1 || month > 12) return String(monthKey || '');
  const date = new Date(Date.UTC(year, month, 1));
  return `${date.getUTCFullYear()}-${pad2(date.getUTCMonth() + 1)}`;
}

/** عدد الأيام من تاريخ لتاريخ. سالب لو التاني فات. */
export function daysBetween(fromKey, toKey) {
  const from = Date.parse(`${String(fromKey || '')}T00:00:00Z`);
  const to = Date.parse(`${String(toKey || '')}T00:00:00Z`);
  if (!Number.isFinite(from) || !Number.isFinite(to)) return null;
  return Math.round((to - from) / 86400000);
}

/** إمتى بيرجع يسأله تاني عن الشهر ده لو قال «بعدين». صفر معناها مفيش تأجيل. */
export function recurringSnoozedUntil(item, monthKey) {
  const at = Date.parse(String(monthMap(item?.snoozes)[monthKey] || ''));
  return Number.isFinite(at) ? at : 0;
}

/**
 * حالة قالب متكرر في شهر واحد. دالة قراية بس: مابتكتبش أي حاجة ومابتسجلش أي حركة.
 * - paid: اتسجل الشهر ده، سواء بالقالب (postedTx) أو هو سجله بإيده بنفس الفئة والمبلغ (byHand).
 * - skipped: قال «مش هدفعه الشهر ده»، ومحفوظ في skips عشان يفضل باين وقابل للرجوع.
 * - due: يومه جه ولسه ما ردّش، ومحتاج سؤال «هتدفع النهاردة؟».
 * - upcoming: يومه لسه مجاش.
 * - waiting-day: الشهر مفيهوش يومه (٣٠ في فبراير)، فالسؤال الأول هو «تدفعه يوم كام».
 * مفيش حالة «اتسجل لوحده»: مفيش حاجة بتتسجل من غير ردّه.
 */
export function recurringMonthState({ item, transactions = [], monthKey = currentMonthKey(), today = getCairoDate(), categories = [], rates = {} } = {}) {
  const resolution = recurringDayResolution(item, monthKey);
  const id = String(item?.id || '');
  const inMonth = (Array.isArray(transactions) ? transactions : []).filter(tx => countsAsSpending(tx) && String(tx?.date || '').startsWith(monthKey));
  const postedTx = inMonth.find(tx => String(tx.recurringId || '') === id) || null;
  const amount = toEGP(item?.amount, item?.currency || 'EGP', rates);
  const key = categoryKey(item?.catKey || item?.cat || 'other', categories);
  const byHand = postedTx || !(amount > 0) ? null : inMonth.find(tx => !tx.recurringId
    && categoryKey(tx.catKey || tx.cat || tx.category, categories) === key
    && Math.abs(toEGP(tx.amount, tx.currency, rates) - amount) <= Math.max(1, amount * 0.01)) || null;
  const skip = monthMap(item?.skips)[monthKey] || null;
  const dueDay = resolution.missing ? null : resolution.day;
  const dueDate = dueDay ? `${monthKey}-${pad2(dueDay)}` : '';
  const inCurrentMonth = String(monthKey) === String(today).slice(0, 7);
  let state = 'upcoming';
  if (resolution.missing) state = 'waiting-day';
  else if (postedTx || byHand) state = 'paid';
  else if (skip) state = 'skipped';
  else if (inCurrentMonth && dueDate && dueDate <= today) state = 'due';
  return {
    item, id, resolution, state, dueDay, dueDate, postedTx, byHand, skip, amount,
    requestedDay: resolution.requested, moved: resolution.moved, lastDay: resolution.lastDay,
    snoozedUntil: recurringSnoozedUntil(item, monthKey),
  };
}

/** حالة كل القوالب في شهر واحد، بنفس الترتيب اللي هو كاتبه. */
export function planRecurringMonth({ recurring = [], transactions = [], monthKey = currentMonthKey(), today = getCairoDate(), categories = [], rates = {} } = {}) {
  return (Array.isArray(recurring) ? recurring : [])
    .filter(item => item && item.id)
    .map(item => recurringMonthState({ item, transactions, monthKey, today, categories, rates }));
}

/**
 * الأسئلة اللي لازم تظهرله دلوقتي: يومه جه، لسه ما ردّش، ومش متخطّي، ومش مؤجّل.
 * التأجيل (snoozes) محفوظ في القالب، فالسؤال بيرجع بعد ما التأجيل يخلص أو أول ما يفتح التطبيق.
 */
export function planRecurringAsks({ recurring = [], transactions = [], monthKey = currentMonthKey(), today = getCairoDate(), categories = [], rates = {}, now = Date.now() } = {}) {
  return planRecurringMonth({ recurring, transactions, monthKey, today, categories, rates })
    .filter(entry => entry.state === 'due' && entry.amount > 0 && !(entry.snoozedUntil > now))
    .sort((a, b) => String(a.dueDate).localeCompare(String(b.dueDate)));
}

/**
 * تنبيه قبل الدفع بيومين: لكل قالب يومه بعد يومين بالظبط، وكمان بعد يوم واحد لو ما فتحش
 * التطبيق في يوم التنبيه. اليوم بيتحسب من recurringDayResolution، فالتحويل لشهر معيّن
 * (يوم ٣٠ في فبراير بقى ٢٦) بيتحسب في التنبيه كمان. وبيغطي أول الشهر الجاي، عشان
 * قالب يومه ١ يتنبّه له يوم ٢٩ أو ٣٠ من الشهر اللي قبله.
 */
export function planRecurringReminders({ recurring = [], transactions = [], monthKey = currentMonthKey(), today = getCairoDate(), categories = [], rates = {} } = {}) {
  const months = [String(monthKey), nextMonthKey(monthKey)];
  const found = [];
  const seen = new Set();
  for (const month of months) {
    for (const entry of planRecurringMonth({ recurring, transactions, monthKey: month, today, categories, rates })) {
      if (entry.state === 'paid' || entry.state === 'skipped' || entry.state === 'waiting-day') continue;
      if (!(entry.amount > 0)) continue;
      const daysAway = daysBetween(today, entry.dueDate);
      if (daysAway === null || daysAway < 1 || daysAway > 2) continue;
      const key = `${entry.id}:${entry.dueDate}`;
      if (seen.has(key)) continue;
      seen.add(key);
      found.push({ ...entry, monthKey: month, daysAway });
    }
  }
  return found.sort((a, b) => a.daysAway - b.daysAway || String(a.dueDate).localeCompare(String(b.dueDate)));
}

/**
 * ميزانية اليوم: الحد اليومي ناقص اللي اتصرف النهارده من الفئات الأساسية.
 * مفيش ترحيل من يوم ليوم: اللي مش بتصرفه النهارده مابيستناش بكرة، والزيادة مابتتخصمش من بكرة.
 * الترحيل بس في ميزانية الأسبوع (شوف calculateWeeklyRollover)، ومفيش أي حاجة بتعدّي من شهر لشهر.
 * صرف الفئات غير الأساسية مش بيدخل في الحساب ده خالص، وبيتحسب لوحده في allSpentToday.
 *
 * الرقمين هنا مختلفين عن بعض في السحب (طلب أيمن، ٢٦ ديسمبر ٢٠٢٦):
 * • essentialSpentToday = المصروفات بس في الفئات الأساسية. هو اللي بيتخصم من الحد اليومي،
 *   والسحب — حتى لو فئته أساسية — ما بياخدش منه حاجة.
 * • allSpentToday = «المصروف ككل النهارده»: المصروفات والسحوبات مع بعض، في كل الفئات
 *   الأساسية وغير الأساسية. السحب رجع يتحسب هنا زي الأول.
 * والمتوقع اليومي (dailyExpectationSummary) بيفضل على المصروفات بس.
 */
export function calculateDailyRollover({
  transactions = [], monthKey = currentMonthKey(), today = getCairoDate(),
  categories = [], coreBudget = {}, budget = [], rates = {},
} = {}) {
  const monthDays = daysInMonth(monthKey);
  const budgetMap = getCoreBudgetMap({ coreBudget, budget, categories });
  const essentialKeys = new Set(getEssentialCategories(categories).map(category => category.key));
  const monthlyTotal = [...essentialKeys].reduce((sum, key) => sum + (Number(budgetMap[key]) || 0), 0);
  const dailyAllowance = monthDays > 0 ? monthlyTotal / monthDays : 0;
  const inMonth = today.slice(0, 7) === monthKey;
  const dayOfMonth = inMonth ? Math.max(1, Math.min(monthDays, Number(today.slice(8, 10)) || 1)) : monthDays;
  const essentialByDay = new Map();
  let allSpentToday = 0;
  for (const tx of Array.isArray(transactions) ? transactions : []) {
    const date = String(tx?.date || '');
    if (date.slice(0, 7) !== monthKey) continue;
    const amount = transactionAmount(tx, rates);
    const essential = essentialKeys.has(categoryKey(tx.catKey || tx.cat || tx.category, categories));
    // صرف اليوم ككل: المصروفات + السحوبات، أساسية وغير أساسية، كل حركة مرة واحدة.
    if (inMonth && date === today && countsInDayOverallSpending(tx)) allSpentToday += amount;
    // والحد اليومي بيتحسب من المصروفات بس: السحب ما بياخدش من حد اليوم
    // حتى لو فئته أساسية. بيتحسب في مصروف الشهر وفي صفحة السحوبات.
    if (!essential || !countsInDailySpending(tx)) continue;
    essentialByDay.set(date, (essentialByDay.get(date) || 0) + amount);
  }
  const essentialSpentToday = inMonth ? (essentialByDay.get(today) || 0) : 0;
  const availableToday = dailyAllowance;
  const remainingToday = availableToday - essentialSpentToday;
  return {
    inMonth, monthKey, monthDays, dayOfMonth, dailyAllowance, availableToday,
    essentialSpentToday, allSpentToday, remainingToday, monthlyTotal,
    hasDailyBudget: monthlyTotal > 0,
    todayProgress: availableToday > 0 ? essentialSpentToday / availableToday : (essentialSpentToday > 0 ? 1 : 0),
  };
}

/**
 * جملة النتيجة اليومية اللي تحت الرقم: نفس الكلام بالحرف في صفحة الميزانية وفي كارت
 * ميزانية اليوم في الداشبورد، عشان الرقمين ما يتعارضوش في الوصف.
 */
export function dailyResultCopy(rollover = {}, formatMoney = value => String(Math.round((Number(value) || 0) * 100) / 100)) {
  if (!rollover?.hasDailyBudget) return 'أدخل مخصصاً لفئة أساسية واحدة على الأقل لتظهر ميزانيتك اليومية.';
  const remaining = Number(rollover.remainingToday) || 0;
  if (remaining < 0) return `تجاوزت المتاح اليوم بـ ${formatMoney(Math.abs(remaining))}.`;
  return `المتبقي بعد صرف ${formatMoney(Number(rollover.essentialSpentToday) || 0)} من الفئات الأساسية.`;
}

/**
 * المتوقع اليومي مبني على المصروفات فقط، سواء في اقتراحات السؤال أو مقارنة الصرف الفعلي.
 * السحب يفضل خارج الحساب حتى لو كان محسوباً في مصروف الشهر.
 */
function countsInDailyExpectation(transaction) {
  return transaction?.type === 'expense' && countsInDailySpending(transaction);
}

/**
 * متوقع الصرف النهارده: رقم بيكتبه هو لكل يوم، وبيتقارن بإجمالي المصروفات اللي اتصرفت النهارده.
 * المتوقع ده رقمه هو للمقارنة بس، وعمره ما بيدخل في حساب ميزانية اليوم ولا في خطة الشهر.
 */
export function dailyExpectationSummary({ transactions = [], expectations = {}, today = getCairoDate(), rates = {} } = {}) {
  const expected = Math.max(0, Number(expectations && expectations[today]) || 0);
  const spent = (Array.isArray(transactions) ? transactions : [])
    .filter(tx => countsInDailyExpectation(tx) && String(tx?.date || '') === today)
    .reduce((sum, tx) => sum + transactionAmount(tx, rates), 0);
  const remaining = expected - spent;
  return {
    date: today, hasExpectation: expected > 0, expected, spent, remaining,
    ratio: expected > 0 ? spent / expected : (spent > 0 ? 1 : 0),
  };
}

/** جملة تحليل اليوم: نفس الأرقام اللي فوق في كلمات. */
export function dailyExpectationCopy(summary = {}, formatMoney = value => String(Math.round((Number(value) || 0) * 100) / 100)) {
  if (!summary?.hasExpectation) return 'لسه ما حددتش متوقع النهاردة. اضغط «حدد المتوقع» أو اكتبه من صفحة الميزانية.';
  const remaining = Number(summary.remaining) || 0;
  if (remaining < 0) return `عدّيت متوقعك النهارده بـ ${formatMoney(Math.abs(remaining))}.`;
  return `فاضل ${formatMoney(remaining)} من متوقعك النهارده.`;
}

/** الساعة في القاهرة (0–23) — سؤال اليوم بيبدأ بعد ٦ الصبح. */
export function getCairoHour(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Cairo', hour: '2-digit', hour12: false }).formatToParts(date);
  const hour = Number(parts.find(part => part.type === 'hour')?.value);
  return Number.isFinite(hour) ? hour % 24 : 0;
}

export const DAILY_EXPECT_PROMPT_HOUR = 6;

/**
 * سؤال «متوقع تصرف النهاردة قد إيه؟» بييجي أول ما يفتح التطبيق بعد ٦ الصبح،
 * وبيرجع في الفتحة اللي بعدها لو اختار «مش دلوقتي». الإجابة نفسها (متوقع موجب
 * لليوم) هي اللي بتقفل السؤال لليوم كله، وبتوصل مع الشيت فبتقفله على كل أجهزته.
 */
export function dailyExpectationPromptDue({ now = new Date(), today = getCairoDate(now), expectations = {}, hour = DAILY_EXPECT_PROMPT_HOUR } = {}) {
  if (getCairoHour(now) < hour) return false;
  return !(Number(expectations && expectations[today]) > 0);
}

/**
 * اقتراحات سريعة لسؤال اليوم من أرقامه هو: زي إمبارح، ومتوسط آخر ٧ أيام، وحصة اليوم من خطة الشهر.
 * المصروفات بس تدخل في الاقتراحات؛ الأرقام بتتقرب لعشرة (خمسين لو كبيرة) وبترجع من غير تكرار،
 * عشان الإجابة تبقى دوسة واحدة على الموبايل.
 */
export function dailyExpectationSuggestions({ transactions = [], today = getCairoDate(), rates = {}, monthlyPlan = 0 } = {}) {
  const expenses = (Array.isArray(transactions) ? transactions : []).filter(countsInDailyExpectation);
  const dayTotal = dateKey => expenses
    .filter(tx => String(tx.date || '') === dateKey)
    .reduce((sum, tx) => sum + transactionAmount(tx, rates), 0);
  const shift = offset => {
    const date = new Date(`${today}T12:00:00Z`);
    date.setUTCDate(date.getUTCDate() + offset);
    return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}`;
  };
  const round = value => {
    const step = value >= 1000 ? 50 : 10;
    return Math.max(step, Math.round(value / step) * step);
  };
  const rows = [];
  const push = (key, label, value) => {
    const amount = Number(value);
    if (!Number.isFinite(amount) || amount <= 0) return;
    const rounded = round(amount);
    if (rows.some(row => row.amount === rounded)) return;
    rows.push({ key, label, amount: rounded });
  };
  push('yesterday', 'زي إمبارح', dayTotal(shift(-1)));
  const week = [1, 2, 3, 4, 5, 6, 7].reduce((sum, offset) => sum + dayTotal(shift(-offset)), 0);
  push('week', 'متوسط الأسبوع', week / 7);
  if (Number(monthlyPlan) > 0) push('plan', 'حصة اليوم من خطتك', Number(monthlyPlan) / daysInMonth(today.slice(0, 7)));
  return rows.slice(0, 3);
}

/**
 * ترحيل ميزانية الأسبوع جوه الشهر: المتبقي من أسبوع بيزيد سقف الأسبوع اللي بعده,
 * والأسبوع اللي من غير سقف بيعدّي الترحيل زي ما هو من غير ما يشيل معاه حاجة.
 * تجاوز أسبوع بيقلل سقف اللي بعده. الأسابيع كلها جوه الشهر، فأول الشهر الترحيل بيبدأ من صفر.
 * حصة اليوم من الأسبوع = المتبقي ÷ الأيام الباقية فيه (بما فيها النهارده).
 */
export function calculateWeeklyRollover({ transactions = [], weeklyBudgets = [], monthKey = currentMonthKey(), today = getCairoDate(), rates = {} } = {}) {
  const saved = Array.isArray(weeklyBudgets) ? weeklyBudgets : [];
  const inMonth = today.slice(0, 7) === monthKey;
  let carry = 0;
  const weeks = getMonthWeekSlots(monthKey).map(slot => {
    const plan = saved.find(item => item.start === slot.start && item.end === slot.end);
    const limit = Math.max(0, Number(plan?.limit) || 0);
    // آخر أسبوع في الشهر غالباً ناقص (٣ أيام مثلاً): سقفه بيتحسب بنسبة أيامه من ٧،
    // عشان حصة اليوم منه تبقى منطقية بدل ما ٣ أيام تاخد سقف أسبوع كامل.
    const partial = Number(slot.days) < 7;
    const effectiveLimit = partial ? Math.round((limit * Number(slot.days) / 7) * 100) / 100 : limit;
    const spent = (Array.isArray(transactions) ? transactions : [])
      .filter(tx => countsAsSpending(tx) && tx.date >= slot.start && tx.date <= slot.end)
      .reduce((sum, tx) => sum + transactionAmount(tx, rates), 0);
    const carriedIn = effectiveLimit > 0 ? carry : 0;
    const cap = effectiveLimit + carriedIn;
    const remaining = cap - spent;
    const isCurrent = inMonth && today >= slot.start && today <= slot.end;
    const daysLeft = isCurrent ? Math.max(1, Math.round((new Date(`${slot.end}T12:00:00Z`) - new Date(`${today}T12:00:00Z`)) / 86400000) + 1) : 0;
    if (limit > 0) carry = remaining;
    return {
      ...slot, limit, effectiveLimit, partial, carriedIn, cap, spent, remaining, isCurrent, daysLeft,
      dailyShare: isCurrent && daysLeft > 0 ? remaining / daysLeft : 0,
      hasLimit: limit > 0, hasCarry: Math.round(carriedIn * 100) !== 0,
    };
  });
  return { weeks, current: weeks.find(week => week.isCurrent) || null };
}

/**
 * سطر الأسبوع: الأرقام لما يكون فيه سقف، والدعوة لتحديده لما مفيش. نفس السطر في المكانين.
 */
export function weeklyLineCopy(week = null, formatMoney = value => String(Math.round((Number(value) || 0) * 100) / 100)) {
  if (!week || !week.hasLimit) return 'حدد سقف الأسبوع من صفحة ميزانية الأسابيع عشان تشوف حصته اليومية.';
  const carry = week.hasCarry ? ` (منهم ${formatMoney(week.carriedIn, { sign: true })} مرحّل)` : '';
  return `سقف الأسبوع ${formatMoney(week.cap)}${carry} · باقي ${formatMoney(week.remaining)} · حصة اليوم ${formatMoney(week.dailyShare)}`;
}

export function categoryTotals(transactions = [], monthKey = currentMonthKey(), categories = [], rates = {}) {
  const totals = new Map();
  for (const tx of Array.isArray(transactions) ? transactions : []) {
    if (!countsAsSpending(tx) || !String(tx?.date || '').startsWith(monthKey)) continue;
    const key = categoryKey(tx.catKey || tx.cat || tx.category || 'other', categories);
    const meta = getCategory(key, categories);
    const name = meta?.name || (key === 'other' ? 'أخرى' : key);
    const current = totals.get(key) || { key, name, icon: meta?.icon || '🧾', color: meta?.color || '#7ce0b3', amount: 0, count: 0 };
    current.amount += transactionAmount(tx, rates);
    current.count += 1;
    totals.set(key, current);
  }
  return [...totals.values()].sort((a, b) => b.amount - a.amount);
}


/**
 * «سحب»: مبلغ خرج من محفظة على حاجة بتتشرى كل فترة (لبس، مكملات، حاجة مرة واحدة).
 * بيقل من رصيد المحفظة. بعد طلب أيمن (٢٦ ديسمبر ٢٠٢٦): السحب بيتحسب في مصروف
 * الشهر كله وفي «المصروف ككل النهارده»، بس بره صرف الفئات الأساسية اليومي — ما بياخدش
 * من الحد اليومي ولا بيزود صرف الأساسية ولا المتوقع. وفي صفحة السحوبات وتحليلاتي بيبان
 * برقمه لوحده، وكل حركة بتتحسب مرة واحدة بس.
 */
export const WITHDRAWAL_TYPE = 'withdrawal';

export function isWithdrawal(transaction) {
  return transaction?.type === WITHDRAWAL_TYPE;
}

/**
 * حركة بتتحسب في مصروف الشهر: كل مصروف، وكل سحب — بإيده أو متكرر، بأي فئة
 * (طلب أيمن، ٢٦ ديسمبر ٢٠٢٦: «بيتحسب في مصروف الشهر كله بس ما ياثرش على المصروف
 * اليومي»). كل حركة بتدخل هنا مرة واحدة بس.
 */
export function countsInMonthSpending(transaction) {
  if (!transaction) return false;
  return transaction.type === 'expense' || transaction.type === WITHDRAWAL_TYPE;
}

/**
 * حركة بتتحسب على المصروف: مصروف عادي، أو سحب متكرر له فئة (طلب أيمن، ٢٦ ديسمبر ٢٠٢٦).
 * السحب اللي بيسجله بإيده فضل زي ما هو: بيقل من المحفظة وبيبان في السحوبات، ومش داخل
 * في مصروف الشهر ولا الفئات. السحب المتكرر بس هو اللي بيتحسب من مصروف فئته.
 */
export function countsAsSpending(transaction) {
  if (!transaction) return false;
  if (transaction.type === 'expense') return true;
  return transaction.type === WITHDRAWAL_TYPE && transaction.countsAsExpense === true;
}

/**
 * اللي بيتحسب في صرف الفئات الأساسية اليومي (الحد اليومي والمتبقي): المصروف بس.
 * السحب كله بره الحساب ده، أياً كانت فئته — حتى السحب المتكرر اللي فئته أساسية.
 * مصروف الشهر و«المصروف ككل النهارده» لسه بيشوفوا السحب زي ما هو، والسحوبات ليها
 * رقمها في صفحتها (طلب أيمن، ٢٦ ديسمبر ٢٠٢٦).
 */
export function countsInDailySpending(transaction) {
  return countsAsSpending(transaction) && !isWithdrawal(transaction);
}

/**
 * «المصروف ككل النهارده»: كل اللي خرج من المحافظ النهارده — المصروفات والسحوبات،
 * في كل الفئات، أساسية وغير أساسية (طلب أيمن، ٢٦ ديسمبر ٢٠٢٦: السحب كان اتشال من
 * الرقم ده كله، ورجع يتحسب فيه).
 */
export function countsInDayOverallSpending(transaction) {
  return countsInMonthSpending(transaction);
}

/**
 * الحركة اللي اتسجلت من قالب متكرر بتتبع نوع القالب: القالب لو بقى «سحب متكرر» بعد ما الحركة
 * اتسجلت، الحركة بتتحول سحب — بتفضل في مصروف الشهر مرة واحدة، وبتخرج من صرف الفئات الأساسية
 * اليومي (وفضلت في «المصروف ككل النهارده»)، وبتظهر في صفحة السحوبات. ولو رجع «مصروف» بترجع مصروف. المبلغ والمحفظة والفئة والتاريخ ما بيتغيّروش،
 * والشهور اللي فاتت ما بتتلمسش، والحركة تفضل واحدة فمفيش حاجة بتتعد مرتين.
 * (أيمن، ٢٦ ديسمبر ٢٠٢٦: سجّل الجيم وهو قالب مصروف، وبعدها خلّى القالب سحب — فالـ٤٠٠ فضل في
 * صرف اليوم وما بانش في السحوبات.)
 */
export function reconcileRecurringPostings({ recurring = [], transactions = [], monthKey = currentMonthKey() } = {}) {
  const rows = Array.isArray(transactions) ? transactions : [];
  const templates = new Map();
  for (const item of Array.isArray(recurring) ? recurring : []) {
    if (item && item.id !== undefined && item.id !== null && item.id !== '') templates.set(String(item.id), item);
  }
  if (!templates.size) return { transactions: rows, changed: 0 };
  let changed = 0;
  const next = rows.map(transaction => {
    if (!transaction || transaction.recurring !== true) return transaction;
    const template = templates.get(String(transaction.recurringId || ''));
    if (!template) return transaction;
    // الحركة المتسجلة من قالب نوعها مصروف أو سحب بس؛ أي نوع تاني مش بتاعنا.
    if (transaction.type !== 'expense' && transaction.type !== WITHDRAWAL_TYPE) return transaction;
    const month = String(transaction.recurringMonth || String(transaction.date || '').slice(0, 7));
    if (month !== String(monthKey)) return transaction;
    const wanted = template.type === WITHDRAWAL_TYPE ? WITHDRAWAL_TYPE : 'expense';
    const aligned = wanted === WITHDRAWAL_TYPE
      ? transaction.type === WITHDRAWAL_TYPE && transaction.countsAsExpense === true
      : transaction.type === 'expense' && transaction.countsAsExpense !== true;
    if (aligned) return transaction;
    changed += 1;
    if (wanted === WITHDRAWAL_TYPE) return { ...transaction, type: WITHDRAWAL_TYPE, countsAsExpense: true };
    const { countsAsExpense, ...rest } = transaction;
    return { ...rest, type: 'expense' };
  });
  return { transactions: changed ? next : rows, changed };
}

/** ملخص السحوبات: الشهر الحالي، الإجمالي، وكل شهر لوحده، عشان صفحة السحوبات تعرض أرقامها من مصدر واحد. */
export function withdrawalSummary({ transactions = [], monthKey = currentMonthKey(), rates = {} } = {}) {
  const rows = (Array.isArray(transactions) ? transactions : []).filter(isWithdrawal);
  const months = new Map();
  let total = 0;
  let monthTotal = 0;
  let monthCount = 0;
  for (const tx of rows) {
    const amount = transactionAmount(tx, rates);
    total += amount;
    const key = String(tx?.date || '').slice(0, 7);
    if (!/^\d{4}-\d{2}$/.test(key)) continue;
    const bucket = months.get(key) || { monthKey: key, total: 0, count: 0 };
    bucket.total += amount;
    bucket.count += 1;
    months.set(key, bucket);
    if (key === monthKey) { monthTotal += amount; monthCount += 1; }
  }
  return {
    total, count: rows.length, monthKey, monthTotal, monthCount,
    months: [...months.values()].sort((a, b) => b.monthKey.localeCompare(a.monthKey)),
  };
}

/**
 * مبلغ بعملة الدين بالعملة اللي المحفظة شغالة بيها (الدين ممكن يكون بالدولار والمحفظة بالجنيه).
 */
export function walletAmountIn(amount, currency = 'EGP', walletCurrency = 'EGP', rates = {}) {
  const egp = toEGP(amount, currency, rates);
  if (String(walletCurrency || 'EGP').toUpperCase() === 'USD') return egp / normalizeUsdRate(rates?.USD);
  return egp;
}

function roundMoney(value) {
  return Math.round((Number(value) || 0) * 100) / 100;
}

/**
 * تحويل مبلغ من عملة لعملة بسعر دولار معيّن — مش سعر التطبيق العام بالضرورة.
 * السعر هنا دايماً «كام جنيه للدولار الواحد».
 */
export function convertAtRate(amount, fromCurrency = 'EGP', toCurrency = 'EGP', egpPerUsd) {
  const value = Number(amount) || 0;
  const from = String(fromCurrency || 'EGP').toUpperCase();
  const to = String(toCurrency || 'EGP').toUpperCase();
  if (from === to) return roundMoney(value);
  const rate = normalizeUsdRate(egpPerUsd);
  if (from === 'USD' && to === 'EGP') return roundMoney(value * rate);
  if (from === 'EGP' && to === 'USD') return roundMoney(value / rate);
  return roundMoney(value);
}

/**
 * تحويل بين محفظتين بسعر أيمن الفعلي (طلب أيمن، ٢٨ ديسمبر ٢٠٢٦).
 *
 * أيمن بيسحب من محفظة بالدولار (زي Airtm) على محفظة بالجنيه بسعر بيحصله هو،
 * ومش سعر التطبيق. فبقى لكل تحويل سعره هو: يقدر يكتب السعر، أو يكتب المبلغ
 * اللي وصل فعلاً في المحفظة التانية والتطبيق يستنتج السعر منه.
 *
 * بيرجّع: السعر المستخدم، المبلغ اللي بيتحسب على المحفظة اللي وصلها التحويل،
 * والمبلغ اللي سعر التطبيق كان هيدّيه والفرق — عشان يتحقق من الرقم قبل الحفظ.
 * السعر الفعلي بيتخزن على التحويل ده بس؛ `rates.USD` العام ما بيتغيّرش خالص.
 */
export function transferConversion({ amount, currency = 'EGP', toCurrency = 'EGP', fxRate = null, received = null, rates = {} } = {}) {
  const value = Number(amount) || 0;
  const from = String(currency || 'EGP').toUpperCase();
  const to = String(toCurrency || 'EGP').toUpperCase();
  const globalRate = normalizeUsdRate(rates?.USD);
  const globalReceived = convertAtRate(value, from, to, globalRate);
  if (from === to) {
    return { crossCurrency: false, actual: false, rate: 1, received: roundMoney(value), globalReceived: roundMoney(value), globalRate, difference: 0 };
  }
  const typedRate = Number(fxRate);
  const typedReceived = Number(received);
  if (Number.isFinite(typedRate) && typedRate > 0) {
    const rate = normalizeUsdRate(typedRate);
    const credited = convertAtRate(value, from, to, rate);
    return { crossCurrency: true, actual: true, rate, received: credited, globalReceived, globalRate, difference: roundMoney(credited - globalReceived) };
  }
  if (Number.isFinite(typedReceived) && typedReceived > 0 && value > 0) {
    const credited = roundMoney(typedReceived);
    const rate = normalizeUsdRate(from === 'USD' ? credited / value : value / credited);
    return { crossCurrency: true, actual: true, rate, received: credited, globalReceived, globalRate, difference: roundMoney(credited - globalReceived) };
  }
  return { crossCurrency: true, actual: false, rate: globalRate, received: globalReceived, globalReceived, globalRate, difference: 0 };
}

/**
 * المبلغ اللي بيتحسب على المحفظة اللي التحويل وصلها. لو التحويل اتسجل بسعر فعلي
 * (toAmount) بنستخدمه زي ما هو؛ غير كده بنحوّل بسعر التطبيق العام زي الأول.
 */
export function transferCredit({ amount, currency = 'EGP', toCurrency = 'EGP', toAmount = null, rates = {} } = {}) {
  const stored = Number(toAmount);
  if (Number.isFinite(stored) && stored > 0) return roundMoney(stored);
  return convertAtRate(amount, currency, toCurrency, normalizeUsdRate(rates?.USD));
}

/**
 * Airtm: فلوسه بالدولار بس بيتحوّل للجنيه بسعر أقل من سعر التطبيق (طلب أيمن، ٢٨ ديسمبر ٢٠٢٦).
 * الفرق بيتظبط من الإعدادات (افتراضي ٢ جنيه)، فالرقم مايتحفرش في الكود.
 * Airtm بيدخل في أرقام الأصول، بس مش مع محافظ الدولار التانية — ليه سطره لوحده.
 */
export function normalizeAirtmSpread(value, fallback = DEFAULT_AIRTM_SPREAD) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric) || numeric < 0) return fallback;
  return Math.round(numeric * 100) / 100;
}

/** محفظة Airtm: نوعها airtm، أو اسمها Airtm — عشان المحفظة القديمة لو اسمها كده تتحسب صح. */
export function isAirtmWallet(wallet) {
  return String(wallet?.type || '').toLowerCase() === 'airtm' || /airtm|أيرتم|ايرتم/i.test(String(wallet?.name || ''));
}

/**
 * محفظة كاش العملات الأجنبية (طلب أيمن، ٢٨ ديسمبر ٢٠٢٦): نوعها cashfx، وكل عملة
 * بتبقى محفظة لوحدها جواها — فبتحتفظ برصيدها وعملتها زي أي محفظة تانية.
 */
export function isFxCashWallet(wallet) {
  return String(wallet?.type || '').toLowerCase() === 'cashfx';
}

/** سعر الدولار اللي بيتحسب بيه رصيد المحفظة دي بالجنيه: Airtm بسعره، وأي محفظة تانية بسعر التطبيق. */
export function walletUsdRate(wallet, rates = {}) {
  const base = normalizeUsdRate(rates?.USD);
  if (!isAirtmWallet(wallet)) return base;
  const rate = base - normalizeAirtmSpread(rates?.airtmSpread);
  return rate > 0.01 ? Math.round(rate * 10000) / 10000 : 0.01;
}

/** قيمة المحفظة بالجنيه بسعرها هي. */
export function walletEgpValue(wallet, rates = {}) {
  const currency = String(wallet?.currency || 'EGP').toUpperCase();
  if (currency === 'USD') return convertAtRate(wallet?.balance, 'USD', 'EGP', walletUsdRate(wallet, rates));
  const rate = egpPerUnit(currency, rates);
  if (rate === null) return 0;
  return roundMoney((Number(wallet?.balance) || 0) * rate);
}

/**
 * سداد دين أو تحصيله على محفظة واحدة (طلب أيمن، ٢٧ ديسمبر ٢٠٢٦).
 *
 * • «ديون عليّ» (dir='owe'): المبلغ بيتخصم من المحفظة اللي اختارها، ومفيش حركة معاملات
 *   خالص — فمايتحسبش في مصروف اليوم ولا الشهر ولا السحوبات ولا أي رقم تاني، لأنه دين مش مصروف.
 * • «فلوس ليا عند ناس» (dir='lent'): المبلغ بيتزوّد في المحفظة، وبيتسجل حركة دخل عادية،
 *   فبيتحسب دخل زي أي دخل تاني.
 *
 * بيرجّع رصيد المحفظة الجديد والحركة اللي تتسجل (أو null لو مفيش)، من غير ما يلمس أي حاجة بنفسه.
 */
export function planDebtSettlement({ dir = 'owe', debt = {}, paid = 0, wallet = null, rates = {}, date = '' } = {}) {
  const amount = Number(paid) || 0;
  const currency = debt?.currency || 'EGP';
  const collecting = dir === 'lent';
  const walletAmount = Math.round(walletAmountIn(amount, currency, wallet?.currency || 'EGP', rates) * 100) / 100;
  const current = Number(wallet?.balance) || 0;
  if (!collecting && wallet && current + 0.0001 < walletAmount) {
    return { ok: false, error: 'insufficient', walletAmount, balance: null, transaction: null };
  }
  if (!wallet) return { ok: true, walletAmount, balance: null, transaction: null };
  if (collecting) {
    const name = String(debt?.name || '').trim();
    return {
      ok: true,
      walletAmount,
      balance: Math.round((current + walletAmount) * 100) / 100,
      transaction: {
        desc: name ? `تحصيل دين من «${name}»` : 'تحصيل دين',
        amount, currency, type: 'income', cat: '', catKey: '',
        wallet: wallet.key, toWallet: '', date,
        note: String(debt?.reason || debt?.note || '').trim(),
      },
    };
  }
  return { ok: true, walletAmount, balance: Math.round((current - walletAmount) * 100) / 100, transaction: null };
}

/**
 * سلفة جديدة لحد (طلب أيمن، ٢٧ ديسمبر ٢٠٢٦): وقت ما بيسجّل «فلوس ليا عند الناس» بيقول
 * سلف من أنهي محفظة. المبلغ بيتخصم من رصيدها وقت التسجيل نفسه، ومفيش حركة معاملات خالص —
 * فمايتحسبش في مصروف اليوم ولا الشهر ولا السحوبات ولا أي فئة، لأنه دين مش مصروف.
 * نفس حساب سداد الدين، بس في لحظة إنشاء الدين.
 *
 * بيرجّع رصيد المحفظة الجديد، من غير ما يلمس أي حاجة بنفسه.
 */
export function planDebtLending({ debt = {}, wallet = null, rates = {}, amount = null } = {}) {
  const value = amount === null || amount === undefined ? Number(debt?.amount) || 0 : Number(amount) || 0;
  const walletAmount = Math.round(walletAmountIn(value, debt?.currency || 'EGP', wallet?.currency || 'EGP', rates) * 100) / 100;
  const current = Number(wallet?.balance) || 0;
  if (!wallet) return { ok: true, walletAmount, balance: null };
  if (current + 0.0001 < walletAmount) return { ok: false, error: 'insufficient', walletAmount, balance: null };
  return { ok: true, walletAmount, balance: Math.round((current - walletAmount) * 100) / 100 };
}

/**
 * حذف دين اتسجل من محفظة: المتبقي منه بيرجع لرصيد نفس المحفظة،
 * عشان مسح الدين مايسيبش فلوس ناقصة من غير سبب.
 */
export function planDebtLendingRefund({ debt = {}, wallet = null, rates = {} } = {}) {
  const remaining = Math.max(0, Number(debt?.amount) || 0);
  const walletAmount = Math.round(walletAmountIn(remaining, debt?.currency || 'EGP', wallet?.currency || 'EGP', rates) * 100) / 100;
  if (!wallet) return { walletAmount, balance: null };
  return { walletAmount, balance: Math.round(((Number(wallet?.balance) || 0) + walletAmount) * 100) / 100 };
}

/**
 * هيستري الديون (طلب أيمن، ٢٩ ديسمبر ٢٠٢٦): «أنا دخل عليا ديون ودفعت منها،
 * يبان تحت هيستري» — كل دين وكل دفعة عليه في سجل واحد: التاريخ والمبلغ
 * والمحفظة اللي اتحرك منها أو ليها، والفاضل بعد كل حركة.
 *
 * السجل بيتبني من اللي متخزن على الدين نفسه (تاريخ التسجيل، lendWalletName،
 * و payments)، فبيشتغل كمان على الديون القديمة اللي اتسجلت قبل الميزة دي.
 * الفاضل بعد كل حركة بيتحسب بالرجوع من المتبقي الحالي (debt.amount)، عشان لو
 * عدّل مبلغ الدين بعدين تفضل الأرقام متسقة مع اللي شايفه في الصفحة.
 *
 * بيرجّع الحركات من الأحدث للأقدم. مفيش أي حساب بيتغيّر هنا: الدالة بتقرأ بس.
 */
export function buildDebtHistory({ owe = [], lent = [] } = {}) {
  const entries = [];
  const add = (dir, debt) => {
    if (!debt || typeof debt !== 'object') return;
    const currency = debt.currency || 'EGP';
    const name = String(debt.name || '').trim();
    const payments = (Array.isArray(debt.payments) ? debt.payments : [])
      .filter(payment => payment && Number(payment.amount) > 0);
    const paidTotal = payments.reduce((sum, payment) => sum + (Number(payment.amount) || 0), 0);
    const remainingNow = Math.max(0, Number(debt.amount) || 0);
    const start = roundMoney(remainingNow + paidTotal);
    entries.push({
      dir,
      kind: 'created',
      name,
      currency,
      date: String(debt.lendDate || debt.date || '').slice(0, 10),
      amount: start,
      left: start,
      total: start,
      walletName: dir === 'lent' ? String(debt.lendWalletName || '') : '',
      note: String(debt.reason || debt.note || '').trim(),
      order: 0,
    });
    let left = start;
    payments.forEach((payment, index) => {
      const amount = Number(payment.amount) || 0;
      left = Math.max(0, roundMoney(left - amount));
      entries.push({
        dir,
        kind: dir === 'lent' ? 'collected' : 'paid',
        name,
        currency: payment.currency || currency,
        date: String(payment.date || '').slice(0, 10),
        amount,
        left,
        total: start,
        wallet: String(payment.wallet || ''),
        walletName: String(payment.walletName || ''),
        // المبلغ اللي اتحرك فعلاً من/إلى المحفظة بعملتها هي — مختلف عن عملة الدين
        // لما يدفع دين بالدولار من محفظة بالجنيه.
        walletAmount: Number(payment.walletAmount) || 0,
        walletCurrency: String(payment.walletCurrency || ''),
        note: '',
        order: index + 1,
      });
    });
  };
  (Array.isArray(owe) ? owe : []).forEach(debt => add('owe', debt));
  (Array.isArray(lent) ? lent : []).forEach(debt => add('lent', debt));
  // الأحدث فوق. وفي نفس اليوم، الحركة اللي بعدها فوق اللي قبلها.
  return entries.sort((a, b) => (a.date === b.date ? b.order - a.order : (a.date < b.date ? 1 : -1)));
}

/**
 * إجماليات الهيستري للعرض: المدفوع والمتحصّل محوّلين للجنيه بسعر التطبيق،
 * لأن الديون ممكن تكون بعملات مختلفة (دين بالدولار + دين بالجنيه) ومينفعش
 * يتجمعوا كأرقام خام. كل حركة في السجل نفسها بتفضل بعملة الدين.
 */
export function debtHistoryTotals(entries = [], rates = {}) {
  const sum = kind => (Array.isArray(entries) ? entries : [])
    .filter(entry => entry && entry.kind === kind)
    .reduce((total, entry) => total + toEGP(entry.amount, entry.currency, rates), 0);
  const round = value => Math.round((Number(value) || 0) * 100) / 100;
  return { paid: round(sum('paid')), collected: round(sum('collected')) };
}

/** إزاحة شهر لورا/لقدام على شكل yyyy-mm. */
function shiftMonthKey(monthKey, offset) {
  const [year, month] = String(monthKey || '').split('-').map(Number);
  if (!year || !month) return '';
  const date = new Date(Date.UTC(year, month - 1 + offset, 1));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
}

/** رقم سقف مقرّب لرقم سهل يقراه ويعدّله: ١٠ / ٢٥ / ٥٠ حسب حجمه. */
function roundBudgetAmount(value) {
  const amount = Math.max(0, Number(value) || 0);
  if (amount <= 0) return 0;
  if (amount < 100) return Math.max(10, Math.round(amount / 10) * 10);
  if (amount < 500) return Math.round(amount / 25) * 25;
  return Math.round(amount / 50) * 50;
}

/**
 * أول الشهر (طلب أيمن، ١ يناير ٢٠٢٧): أول فتحة في الشهر بعد ٦ الصبح بتعرض الـWrapped
 * واقتراح الميزانية مرة واحدة بس. الشهر اللي اتعلّم في monthStartSeen مايتعرضش تاني،
 * والفجر (قبل ٦) بيتحسب ليلة الشهر اللي فات.
 */
export function monthStartDue({ seen = '', today = '', hour = 0, minHour = 6 } = {}) {
  const month = String(today || '').slice(0, 7);
  if (!/^\d{4}-\d{2}$/.test(month)) return false;
  if (String(seen || '') === month) return false;
  return Number(hour) >= Number(minHour);
}

/**
 * اقتراح سقوف الشهر الجديد من صرف الشهور اللي فاتت (طلب أيمن، ١ يناير ٢٠٢٧).
 * المتوسط بيتحسب على الشهور اللي فيها حركات فعلاً (لحد ٣ شهور)، عشان شهر مفتحش
 * فيه التطبيق ماينزّلش المتوسط. بيرجّع صف لكل فئة صرف عليها، مقرّب لرقم سهل.
 */
export function suggestBudgetCaps({ transactions = [], categories = [], monthKey = currentMonthKey(), rates = {}, monthsBack = 3 } = {}) {
  const rows = Array.isArray(transactions) ? transactions : [];
  const keys = [];
  for (let offset = 1; offset <= monthsBack; offset += 1) {
    const key = shiftMonthKey(monthKey, -offset);
    if (key) keys.push(key);
  }
  const used = keys.filter(key => rows.some(tx => String(tx?.date || '').slice(0, 7) === key));
  const list = getCategories(categories).map(category => {
    const spends = used.map(key => categoryMonthSpent({ transactions: rows, monthKey: key, key: category.key, categories, rates }));
    const total = spends.reduce((sum, value) => sum + (Number(value) || 0), 0);
    const average = used.length ? total / used.length : 0;
    return {
      key: String(category.key),
      name: category.name || 'فئة',
      icon: category.icon || '🧾',
      essential: category.essential === true,
      lastMonth: Math.round((Number(spends[0]) || 0) * 100) / 100,
      average: Math.round(average * 100) / 100,
      suggested: roundBudgetAmount(average),
    };
  }).filter(row => row.suggested > 0).sort((a, b) => b.suggested - a.suggested);
  return { months: used, rows: list, total: list.reduce((sum, row) => sum + row.suggested, 0) };
}

/**
 * «الادخار»: المبلغ اللي بيتحوّل من محفظة لهدف ادخار.
 * linkedSaved هو الجزء اللي خرج من محفظة فعلاً — مش كل المدخر — عشان الأصول
 * تتحسب مرة واحدة بس: المحفظة نقصت والمدخر زاد بنفس المبلغ.
 */
export function goalLinkedSaved(goal) {
  const saved = Math.max(0, Number(goal?.saved) || 0);
  return Math.min(saved, Math.max(0, Number(goal?.linkedSaved) || 0));
}

/**
 * الهدف وصل للمبلغ كامل؟ (طلب أيمن، ٣٠ ديسمبر ٢٠٢٦): «لما المبلغ المطلوب يكمل،
 * اسألني اشتريت ولا لسه». السؤال بيتوجه مرة واحدة لكل مبلغ: لو قال «لسه»،
 * buySkippedAt بيتسجل على نفس المبلغ، فمايتسألش تاني إلا لو زوّد مبلغ جديد.
 */
export function shouldAskGoalBought(goal) {
  if (!goal || typeof goal !== 'object') return false;
  if (goal.archived || goal.done) return false;
  const target = Number(goal.target) || 0;
  const saved = Number(goal.saved) || 0;
  if (target <= 0 || saved + 0.0001 < target) return false;
  return Number(goal.buySkippedAt) !== saved;
}

/**
 * «أيوه اشتريته»: الهدف بيتقفل ويتحفظ في المكتمل (archived) زي الحاجات اللي
 * اتشريت من سلة المشتريات، فمايفضلش قاعد كهدف مفتوح ومايتحسبش في المتبقي.
 * مفيش فلوس بترجع لأي محفظة: المبلغ خرج من المحفظة وقت الادخار واتصرف في الحاجة.
 */
export function markGoalBought(goal = {}, date = '') {
  return {
    ...goal,
    done: true,
    doneAt: String(date || ''),
    archived: true,
    achieved: true,
  };
}

/** إجمالي المدخر اللي خرج من المحافظ، عشان يتحسب في الأصول بدل ما يختفي من الإجمالي. */
export function goalsSavedAssets(goals = []) {
  return (Array.isArray(goals) ? goals : []).reduce((sum, goal) => sum + goalLinkedSaved(goal), 0);
}

/**
 * سلة المشتريات اندمجت في أهداف الادخار: كل حاجة في السلة بتبقى هدف بنفس الاسم،
 * والسعر المتوقع هو المبلغ المستهدف، والتاريخ هو الموعد، والملاحظة بتفضل معاها.
 *
 * الحاجة اللي اتشريت خلاص بتتحفظ كهدف مؤرشف: اسمها وسعرها وتاريخها موجودين،
 * بس مش بتدخل في إجماليات الادخار ولا في التحليلات، ومفيش مبلغ بيظهر كأنه متدخر
 * ومش متخصوم من أي محفظة (linkedSaved = 0).
 *
 * التشغيل آمن لو اتنفذ أكتر من مرة: الهدف بيمسك cartId بتاع عنصر السلة،
 * فمفيش نسخة تانية بتتعمل لنفس العنصر.
 */
export function migrateCartToGoals({ goals = [], shoppingList = [] } = {}) {
  const currentGoals = Array.isArray(goals) ? goals : [];
  const items = Array.isArray(shoppingList) ? shoppingList : [];
  if (!items.length) return { goals: currentGoals, shoppingList: items, migrated: 0 };
  const seen = new Set(currentGoals.map(goal => String(goal?.cartId || '')).filter(Boolean));
  const nextGoals = [...currentGoals];
  let migrated = 0;
  for (const item of items) {
    if (!item || typeof item !== 'object') continue;
    const cartId = String(item.id || '').trim();
    if (cartId && seen.has(cartId)) continue;
    const price = Math.max(0, Number(item.price) || 0);
    const bought = Boolean(item.bought);
    const goal = {
      name: String(item.name || '').trim() || 'حاجة من السلة',
      target: price,
      saved: 0,
      linkedSaved: 0,
      deadline: String(item.date || ''),
      note: String(item.note || ''),
      item: '',
      icon: '🛒',
      fromCart: true,
    };
    if (cartId) goal.cartId = cartId;
    if (bought) {
      goal.bought = true;
      goal.archived = true;
      if (item.boughtAt) goal.boughtAt = String(item.boughtAt);
      if (item.transactionId) goal.transactionId = String(item.transactionId);
    }
    nextGoals.push(goal);
    if (cartId) seen.add(cartId);
    migrated += 1;
  }
  return { goals: nextGoals, shoppingList: [], migrated };
}

/**
 * خطة تحريك فلوس الهدف من غير ما تلمس أي حالة:
 * زيادة المدخر بتتخصم من المحفظة اللي اختارها، وتقليله بيرجّع الفرق لنفس المحفظة،
 * وتغيير المحفظة بيرجّع القديم كله ويخصم الجديد كله.
 * الحركات بالجنيه: سالب = خصم من المحفظة، موجب = رجوع للمحفظة.
 */
export function planGoalWalletMove({ previous = null, saved = 0, wallet = '', wallets = [], rates = {} } = {}) {
  const prevWallet = String(previous?.wallet || '');
  const prevLinked = goalLinkedSaved(previous);
  const nextSaved = Math.max(0, Number(saved) || 0);
  const nextWallet = String(wallet || '');
  const moves = [];
  if (!nextWallet) {
    if (prevWallet && prevLinked > 0) moves.push({ wallet: prevWallet, amountEGP: prevLinked });
    return { moves, linkedSaved: 0, error: null };
  }
  const target = (Array.isArray(wallets) ? wallets : []).find(item => String(item?.key) === nextWallet);
  if (!target) return { moves: [], linkedSaved: prevLinked, error: 'wallet-missing' };
  const available = toEGP(target.balance, target.currency, rates);
  if (prevWallet && prevWallet !== nextWallet) {
    if (nextSaved > available + 0.005) return { moves: [], linkedSaved: prevLinked, error: 'insufficient' };
    if (prevLinked > 0) moves.push({ wallet: prevWallet, amountEGP: prevLinked });
    if (nextSaved > 0) moves.push({ wallet: nextWallet, amountEGP: -nextSaved });
    return { moves, linkedSaved: nextSaved, error: null };
  }
  const delta = nextSaved - prevLinked;
  if (delta > 0) {
    if (delta > available + 0.005) return { moves: [], linkedSaved: prevLinked, error: 'insufficient' };
    moves.push({ wallet: nextWallet, amountEGP: -delta });
  } else if (delta < 0) {
    moves.push({ wallet: nextWallet, amountEGP: -delta });
  }
  return { moves, linkedSaved: Math.max(0, Math.min(nextSaved, prevLinked + delta)), error: null };
}

/** الجزء اللي اتخصم فعلاً من محفظة عشان استثمار — بالجنيه، مش بعملة الاستثمار. */
export function investmentLinkedCost(investment) {
  return Math.max(0, Number(investment?.linkedCost) || 0);
}

/**
 * خطة تحريك فلوس الاستثمار من غير ما تلمس أي حالة:
 * المبلغ اللي اتدفع (التكلفة) بيتخصم من المحفظة اللي اختارها وقت التسجيل،
 * وزيادة التكلفة بعد كده بتخصم الفرق بس، وتقليلها بيرجّع الفرق،
 * وتغيير المحفظة بيرجّع اللي اتخصم للقديمة ويخصم التكلفة كلها من الجديدة.
 * الحركات بالجنيه: سالب = خصم من المحفظة، موجب = رجوع للمحفظة.
 */
export function planInvestmentWalletMove({ previous = null, costEGP = 0, wallet = '', wallets = [], rates = {} } = {}) {
  const prevWallet = String(previous?.wallet || '');
  const prevLinked = investmentLinkedCost(previous);
  const nextCost = Math.max(0, Number(costEGP) || 0);
  const nextWallet = String(wallet || '');
  const moves = [];
  if (!nextWallet) {
    if (prevWallet && prevLinked > 0) moves.push({ wallet: prevWallet, amountEGP: prevLinked });
    return { moves, linkedCost: 0, error: null };
  }
  const target = (Array.isArray(wallets) ? wallets : []).find(item => String(item?.key) === nextWallet);
  if (!target) return { moves: [], linkedCost: prevLinked, error: 'wallet-missing' };
  const available = toEGP(target.balance, target.currency, rates);
  if (prevWallet && prevWallet !== nextWallet) {
    if (nextCost > available + 0.005) return { moves: [], linkedCost: prevLinked, error: 'insufficient' };
    if (prevLinked > 0) moves.push({ wallet: prevWallet, amountEGP: prevLinked });
    if (nextCost > 0) moves.push({ wallet: nextWallet, amountEGP: -nextCost });
    return { moves, linkedCost: nextCost, error: null };
  }
  const delta = nextCost - prevLinked;
  if (delta > 0) {
    if (delta > available + 0.005) return { moves: [], linkedCost: prevLinked, error: 'insufficient' };
    moves.push({ wallet: nextWallet, amountEGP: -delta });
  } else if (delta < 0) {
    moves.push({ wallet: nextWallet, amountEGP: -delta });
  }
  return { moves, linkedCost: Math.max(0, Math.min(nextCost, prevLinked + delta)), error: null };
}

function dateKeyUTC(date) {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}`;
}

export function getMonthWeekSlots(monthKey) {
  const [year, month] = String(monthKey).split('-').map(Number);
  if (!year || !month) return [];
  const count = daysInMonth(monthKey);
  const slots = [];
  for (let day = 1, index = 1; day <= count; day += 7, index += 1) {
    const endDay = Math.min(count, day + 6);
    slots.push({ index, days: endDay - day + 1, start: `${monthKey}-${String(day).padStart(2, '0')}`, end: `${monthKey}-${String(endDay).padStart(2, '0')}` });
  }
  return slots;
}

export function calculateWeeklyBudgets({ transactions = [], weeklyBudgets = [], monthKey = currentMonthKey(), rates = {} } = {}) {
  const saved = Array.isArray(weeklyBudgets) ? weeklyBudgets : [];
  return getMonthWeekSlots(monthKey).map(slot => {
    const plan = saved.find(item => item.start === slot.start && item.end === slot.end);
    const spent = (Array.isArray(transactions) ? transactions : []).filter(tx => countsAsSpending(tx) && tx.date >= slot.start && tx.date <= slot.end)
      .reduce((sum, tx) => sum + transactionAmount(tx, rates), 0);
    const limit = Math.max(0, Number(plan?.limit) || 0);
    const partial = Number(slot.days) < 7;
    const effectiveLimit = partial ? Math.round((limit * Number(slot.days) / 7) * 100) / 100 : limit;
    return { ...slot, ...(plan || {}), limit, effectiveLimit, partial, spent, remaining: effectiveLimit - spent, hasLimit: limit > 0 };
  });
}

/**
 * هل فيه بيانات حقيقية محفوظة؟ الحقول الافتراضية الفاضية (weeklyBudget و dailyBudget) مش بيانات،
 * عشان كده متجر جديد بيتعامل معاه كأنه فاضي ويجيب نسخة الشيت لوحده أول ما يفتح.
 */
export function hasMeaningfulData(state = {}, defaults = DEFAULT_STATE) {
  const filled = value => Array.isArray(value) && value.length > 0;
  if ([state.transactions, state.wallets, state.goals, state.investments, state.categories, state.budget,
    state.weeklyBudgets, state.shoppingList, state.recurring, state.debts?.owe, state.debts?.lent].some(filled)) return true;
  if (Object.values(state.coreBudget || {}).some(value => Number(value) > 0)) return true;
  if (Object.keys(state.monthlyPlans || {}).length > 0) return true;
  if (Number(state.weeklyBudget?.limit) > 0 || Number(state.dailyBudget?.limit) > 0 || Number(state.dailyBudget?.spentManual) > 0) return true;
  if (String(state.profile?.name || '').trim()) return true;
  return Object.keys(state).some(key => !(key in defaults) && state[key] != null &&
    (Array.isArray(state[key]) ? state[key].length > 0 : typeof state[key] === 'object' ? Object.keys(state[key]).length > 0 : state[key] !== ''));
}

export function calculateWealth({ wallets = [], debts = { owe: [], lent: [] }, investments = [], goals = [], rates = {} } = {}) {
  const owe = Array.isArray(debts) ? debts.filter(debt => debt.dir === 'owe') : (debts?.owe || []);
  const lent = Array.isArray(debts) ? debts.filter(debt => debt.dir !== 'owe') : (debts?.lent || []);
  const walletList = Array.isArray(wallets) ? wallets : [];
  // كل محفظة بسعرها: Airtm بيتقيّم بسعره الأقل، والباقي بسعر التطبيق.
  const walletAssets = walletList.reduce((sum, wallet) => sum + walletEgpValue(wallet, rates), 0);
  const airtmWallets = walletList.filter(isAirtmWallet);
  // كاش العملات الأجنبية: أصوله، بس بره الكاش وبره إجمالي الجنيه (طلب أيمن، ٢٨ ديسمبر ٢٠٢٦).
  const fxCashWallets = walletList.filter(isFxCashWallet);
  const fxCashAssets = fxCashWallets.reduce((sum, wallet) => sum + walletEgpValue(wallet, rates), 0);
  const airtmUsd = airtmWallets.reduce((sum, wallet) => sum + (Number(wallet?.balance) || 0), 0);
  const airtmAssets = airtmWallets.reduce((sum, wallet) => sum + walletEgpValue(wallet, rates), 0);
  const airtmRate = walletUsdRate(airtmWallets[0] || {}, rates);
  // محافظ الجنيه بس: جمع مباشر من غير أي تحويل، عشان كارت الداشبورد يعرض فلوسه المصري بالظبط.
  const egpWallets = walletList.filter(wallet => !isFxCashWallet(wallet) && String(wallet?.currency || 'EGP').toUpperCase() === 'EGP');
  const egpWalletAssets = egpWallets.reduce((sum, wallet) => sum + (Number(wallet.balance) || 0), 0);
  // الكاش اللي في إيده: محافظ نوعها كاش (أو اسمها كاش)، وبالجنيه بس زي كارت المحافظ.
  // كاش العملات الأجنبية مستثنى صريح: متجمّد، ومش بيتحسب في اللي في إيده.
  const isCash = wallet => !isFxCashWallet(wallet) && (String(wallet?.type || '').toLowerCase() === 'cash' || /cash|كاش/i.test(String(wallet?.name || '')));
  const cashWallets = walletList.filter(isCash);
  const egpCashWallets = cashWallets.filter(wallet => String(wallet?.currency || 'EGP').toUpperCase() === 'EGP');
  const cashAssets = egpCashWallets.reduce((sum, wallet) => sum + (Number(wallet.balance) || 0), 0);
  const investmentAssets = (Array.isArray(investments) ? investments : []).reduce((sum, investment) => sum + toEGP(investment.value, investment.currency, rates), 0);
  const receivables = lent.reduce((sum, debt) => sum + toEGP(debt.amount, debt.currency, rates), 0);
  const liabilities = owe.reduce((sum, debt) => sum + toEGP(debt.amount, debt.currency, rates), 0);
  // المدخر في الأهداف اللي خرج من محفظة: فلوسه لسه موجودة، بس مش في المحافظ.
  const savedAssets = goalsSavedAssets(goals);
  const totalAssets = walletAssets + investmentAssets + receivables + savedAssets;
  return {
    walletAssets, egpWalletAssets, egpWalletCount: egpWallets.length, otherWalletCount: walletList.length - egpWallets.length,
    // محافظ الدولار اللي مش Airtm ومش كاش أجنبي: هي اللي تتحسب في بلوك الدولار.
    dollarWalletCount: walletList.filter(wallet => !isFxCashWallet(wallet) && String(wallet?.currency || 'EGP').toUpperCase() !== 'EGP' && !isAirtmWallet(wallet)).length,
    airtmCount: airtmWallets.length, airtmUsd, airtmAssets, airtmRate,
    fxCashAssets, fxCashCount: fxCashWallets.length,
    cashAssets, cashWalletCount: cashWallets.length, otherCashCount: cashWallets.length - egpCashWallets.length,
    investmentAssets, receivables, savedAssets, liabilities, totalAssets, netWorth: totalAssets - liabilities,
  };
}

/* «أنا معايا كام»: الجنيه اللي في إيده فعلاً بعد ما يشيل الديون اللي عليه.
   زي كارت الكاش بالظبط: محافظ الجنيه بس، والديون المسجلة بالجنيه بس — من غير
   أي تحويل للدولار. فلوس الناس اللي عنده بتتعدّ لوحدها ومش بتدخل في الصافي. */
export function calculateEgpPosition({ wallets = [], debts = { owe: [], lent: [] }, rates = {} } = {}) {
  const isEgp = value => String(value || 'EGP').toUpperCase() === 'EGP';
  const walletList = Array.isArray(wallets) ? wallets : [];
  const oweList = (Array.isArray(debts) ? debts.filter(debt => debt?.dir === 'owe') : (debts?.owe || []))
    .filter(debt => (Number(debt?.amount) || 0) > 0.005);
  const lentList = (Array.isArray(debts) ? debts.filter(debt => debt?.dir !== 'owe') : (debts?.lent || []))
    .filter(debt => (Number(debt?.amount) || 0) > 0.005);

  const egpWallets = walletList.filter(wallet => isEgp(wallet?.currency) && !isFxCashWallet(wallet));
  // Airtm مش من محافظ الدولار: بيتعرض في سطره لوحده، ومحسوب في الأصول بسعره هو.
  const airtmWallets = walletList.filter(wallet => isAirtmWallet(wallet) && !isEgp(wallet?.currency));
  // كاش العملات الأجنبية مش من محافظ الدولار: ليه سطره وقيمته بالجنيه، ومش داخل في إجمالي الجنيه.
  const fxCashWallets = walletList.filter(isFxCashWallet);
  const foreignWallets = walletList.filter(wallet => !isEgp(wallet?.currency) && !isAirtmWallet(wallet) && !isFxCashWallet(wallet));
  const egpOwe = oweList.filter(debt => isEgp(debt?.currency));
  const foreignOwe = oweList.filter(debt => !isEgp(debt?.currency));
  const egpLent = lentList.filter(debt => isEgp(debt?.currency));

  const sum = values => values.reduce((total, value) => total + (Number(value) || 0), 0);
  const walletsTotal = sum(egpWallets.map(wallet => wallet?.balance));
  const debtsTotal = sum(egpOwe.map(debt => debt?.amount));
  return {
    walletsTotal,
    egpWalletCount: egpWallets.length,
    foreignWalletCount: foreignWallets.length,
    foreignWalletsTotal: sum(foreignWallets.map(wallet => wallet?.balance)),
    airtmCount: airtmWallets.length,
    airtmUsd: sum(airtmWallets.map(wallet => wallet?.balance)),
    airtmEgp: airtmWallets.reduce((total, wallet) => total + walletEgpValue(wallet, rates), 0),
    airtmRate: walletUsdRate(airtmWallets[0] || {}, rates),
    fxCashCount: fxCashWallets.length,
    fxCashEgp: fxCashWallets.reduce((total, wallet) => total + walletEgpValue(wallet, rates), 0),
    debtsTotal,
    debtCount: egpOwe.length,
    foreignDebtCount: foreignOwe.length,
    foreignDebtsTotal: sum(foreignOwe.map(debt => debt?.amount)),
    owedToMe: sum(egpLent.map(debt => debt?.amount)),
    owedCount: egpLent.length,
    net: walletsTotal - debtsTotal,
  };
}

/**
 * محفظة العملات الأجنبية الكاش (طلب أيمن، ٢٨ ديسمبر ٢٠٢٦).
 *
 * كل عملة بتبقى سطر لوحده: قد إيه معاه منها، وسعرها بالجنيه اللي جاي لوحده من نفس
 * مصدر سعر الدولار، وقيمتها بالجنيه. الإجمالي ده بيتعرض لوحده — مش داخل في
 * «الكاش اللي معايا» ولا في إجمالي الجنيه، لأنها عملة متجمّدة مش مفكوكة.
 */
export function fxCashPosition({ wallets = [], rates = {} } = {}) {
  const rows = (Array.isArray(wallets) ? wallets : []).filter(isFxCashWallet).map(wallet => {
    const code = String(wallet.currency || '').toUpperCase();
    const meta = fxCurrency(code);
    const amount = Number(wallet.balance) || 0;
    const rate = egpPerUnit(code, rates);
    return {
      key: wallet.key,
      code,
      label: String(wallet.name || '').trim() || meta?.name || code,
      name: meta?.name || code,
      short: meta?.short || code,
      symbol: meta?.symbol || code,
      flag: wallet.icon || meta?.flag || '💵',
      amount,
      rate,
      hasRate: rate !== null,
      egp: rate === null ? null : roundMoney(amount * rate),
    };
  });
  const total = rows.reduce((sum, row) => sum + (row.egp || 0), 0);
  return {
    rows,
    count: rows.length,
    total: roundMoney(total),
    missingRates: [...new Set(rows.filter(row => !row.hasRate).map(row => row.code))],
  };
}
