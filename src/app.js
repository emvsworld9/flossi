import {
  DEFAULT_STATE,
  LEGACY_CATEGORY_ALIASES,
  LEGACY_STORAGE_KEY,
  calculateDailyRollover,
  calculateEgpPosition,
  calculateMonthMetrics,
  calculateWeeklyRollover,
  categoryCapOverview,
  categoryCapStatus,
  categoryEmoji,
  categoryMonthSpent,
  categoryTotals,
  currentMonthKey,
  dailyExpectationCopy,
  dailyExpectationPromptDue,
  dailyExpectationSuggestions,
  dailyExpectationSummary,
  monthStartDue,
  suggestBudgetCaps,
  dailyResultCopy,
  describeCategoryCap,
  getBudgetCategories,
  getCategories,
  getCategory,
  getCairoDate,
  getCoreBudgetMap,
  getTransactionCategoryKey,
  hasMeaningfulData,
  isDeletedCategory,
  mergeCategoriesFromSheet,
  normalizeCategoryIcons,
  categoryPickerChoices,
  normalizeUsdRate,
  normalizeAirtmSpread,
  normalizeRates,
  rateAutoDue,
  rateAutoStale,
  walletUsdRate,
  walletEgpValue,
  isAirtmWallet,
  isFxCashWallet,
  fxCashPosition,
  fxCurrency,
  FX_CASH_CURRENCIES,
  egpPerUnit,
  convertAtRate,
  transferConversion,
  transferCredit,
  splitCategoriesForSheet,
  resolveCoreCategory,
  totalBudgetedCaps,
  toEGP,
  isWithdrawal,
  withdrawalSummary,
  countsAsSpending,
  goalLinkedSaved,
  shouldAskGoalBought,
  markGoalBought,
  migrateCartToGoals,
  reconcileRecurringPostings,
  planGoalWalletMove,
  weeklyLineCopy,
} from './finance.js?v=20270101a';
import { createSyncQueue, DEFAULT_OUTBOX_KEY } from './sync-queue.js?v=20270101a';
import { mountExtendedFeatures } from './extended.js?v=20270101a';
import { countLabel, createAmountSlider, scaleForCategory } from './amount-slider.js?v=20270101a';
import { mountDatePickers } from './datepicker.js?v=20270101a';
import { mountDayPicker } from './daypicker.js?v=20270101a';
import { goalAnalytics } from './goal-analytics.js?v=20270101a';
import { buildInsights, renderInsightsPage } from './insights.js?v=20270101a';
// Same Apps Script Web App URL used by the uploaded app.
const SHEETS_HARDCODED_URL = 'https://script.google.com/macros/s/AKfycbzZVRo77cvGeB34_Isf8eApsyOVbcraW071B6d38aX8d38MLimnRi4LyVME0kvis0Gg4A/exec';
const OUTBOX_KEY = DEFAULT_OUTBOX_KEY;
const CLIENT_ID_KEY = 'floosi_sync_client_id_v1';
// مفتاح الوصول بتاع السكريبت. بيتحفظ على الجهاز ده بس — مش في الكود ولا في الموقع.
const ACCESS_KEY_STORAGE = 'floosi_access_key_v1';
const LAST_SYNC_KEY = 'floosi_lastSync';
const REMOTE_REV_KEY = 'floosi_remote_saved_at';
const REMOTE_TX_KEY = 'floosi_remote_tx_count';
const REMOTE_POLL_MS = 25000;
const REMOTE_POLL_MAX_MS = 300000;
const PAGE_META = {
  dashboard: ['نظرة عامة', 'ملخصك المالي'],
  transactions: ['المعاملات', 'دخل ومصروف واضحين'],
  withdrawals: ['السحوبات', 'خرج ومش من المصروف اليومي'],
  wallets: ['المحافظ', 'سيولتك في مكان واحد'],
  budget: ['الميزانية', 'خطة الشهر وحدّ اليوم'],
  weekly: ['ميزانية الأسابيع', 'قسّم الشهر أسبوع أسبوع'],
  debts: ['الديون', 'اللي عليك واللي ليك'],
  investments: ['الاستثمارات', 'قيمة أصولك الحالية'],
  goals: ['أهداف الادخار', 'كل خطوة بتقرّبك'],
  insights: ['تحليلاتي', 'صورة أوضح عن عاداتك'],
  categories: ['الفئات', 'صنّفها بطريقتك'],
  recurring: ['المصروفات المتكررة', 'الحاجات اللي بتتكرر'],
  settings: ['الإعدادات', 'بياناتك تحت سيطرتك'],
};
const ICONS = {
  overview: '<rect x="3.5" y="3.5" width="7" height="7" rx="1.4"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.4"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.4"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.4"/>',
  transactions: '<path d="M8 5H20M8 12H20M8 19H20"/><path d="M4 5h.01M4 12h.01M4 19h.01" stroke-width="3"/>',
  budget: '<path d="M12 3v18M3 12h18"/><circle cx="12" cy="12" r="9"/>',
  goals: '<path d="m12 3 2.7 5.5 6.1.9-4.4 4.3 1 6.1-5.4-2.9-5.4 2.9 1-6.1-4.4-4.3 6.1-.9L12 3Z"/>',
  insights: '<path d="M4 19.5V12M10 19.5V5M16 19.5v-9M22 19.5V2.5"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="m19.4 15 .1.1a1.7 1.7 0 1 1-2.4 2.4l-.1-.1a1.7 1.7 0 0 0-2.9 1.2v.2a1.7 1.7 0 1 1-3.4 0v-.2a1.7 1.7 0 0 0-2.9-1.2l-.1.1a1.7 1.7 0 1 1-2.4-2.4l.1-.1a1.7 1.7 0 0 0-1.2-2.9H4a1.7 1.7 0 1 1 0-3.4h.2a1.7 1.7 0 0 0 1.2-2.9l-.1-.1a1.7 1.7 0 1 1 2.4-2.4l.1.1a1.7 1.7 0 0 0 2.9-1.2V2a1.7 1.7 0 1 1 3.4 0v.2a1.7 1.7 0 0 0 2.9 1.2l.1-.1a1.7 1.7 0 1 1 2.4 2.4l-.1.1a1.7 1.7 0 0 0 1.2 2.9h.2a1.7 1.7 0 1 1 0 3.4h-.2a1.7 1.7 0 0 0-1.2 2.9Z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  download: '<path d="M12 3v12m0 0 4-4m-4 4-4-4M4 17v3h16v-3"/>',
  upload: '<path d="M12 15V3m0 0L8 7m4-4 4 4M4 17v3h16v-3"/>',
  sync: '<path d="M20 7v5h-5M4 17v-5h5"/><path d="M5.5 9A7 7 0 0 1 18 6l2 2M4 16l2 2a7 7 0 0 0 12.5-3"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/>',
  income: '<path d="M12 19V5m0 0-6 6m6-6 6 6"/>',
  expense: '<path d="M12 5v14m0 0 6-6m-6 6-6-6"/>',
  savings: '<path d="M19.5 8.5a4.5 4.5 0 0 0-7.5-3.3A4.5 4.5 0 0 0 4.5 8.5c0 5 7.5 10 7.5 10s7.5-5 7.5-10Z"/><path d="M8 11h2l1-2 2 4 1-2h2"/>',
  wallet: '<path d="M4 6.5A2.5 2.5 0 0 1 6.5 4H20v16H6.5A2.5 2.5 0 0 1 4 17.5v-11Z"/><path d="M4 7h13a2 2 0 0 1 2 2v2h-4a2 2 0 0 0 0 4h4v2"/><path d="M15 13h.01" stroke-width="3"/>',
  sliders: '<path d="M4 7h9m4 0h3M4 17h3m4 0h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  cloud: '<path d="M7 18h10a4 4 0 0 0 .5-8A6 6 0 0 0 6 9a4.5 4.5 0 0 0 1 9Z"/>',
  backup: '<path d="M12 3v12m0 0 4-4m-4 4-4-4"/><path d="M4 17v3h16v-3M5 7V4h14v3"/>',
  search: '<circle cx="10.8" cy="10.8" r="6.8"/><path d="m16 16 4.5 4.5"/>',
  shield: '<path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z"/><path d="m9 12 2 2 4-4"/>',
  edit: '<path d="m4 16.5-.8 4.3 4.3-.8L19.7 7.8a2.4 2.4 0 0 0-3.4-3.4L4 16.5Z"/><path d="m14.5 6.2 3.3 3.3"/>',
  trash: '<path d="M4 7h16M10 11v6m4-6v6M5.5 7l1 14h11l1-14M9 7V4h6v3"/>',
};

const clone = value => JSON.parse(JSON.stringify(value));
const byId = id => document.getElementById(id);
const numberFormat = new Intl.NumberFormat('en-EG', { maximumFractionDigits: 0 });
const preciseFormat = new Intl.NumberFormat('en-EG', { maximumFractionDigits: 2 });
// عدد عناصر سلة المشتريات اللي اتحوّلت لأهداف وقت فتح التطبيق، عشان نبلّغه مرة واحدة.
let cartMergedOnLoad = 0;
// سؤال «اشتريت؟» لما الهدف يكمل: بنعرف إذا اتجاوب عشان الإغلاق مايتحسبش رفض.
let goalBoughtAnswered = false;
// عدد الحركات المتكررة اللي نوعها اتظبط على نوع قالبها وقت فتح التطبيق.
let recurringAlignedOnLoad = 0;
let state = loadState();
let syncQueue = null;
let remotePollTimer = null;
let remotePollDelay = REMOTE_POLL_MS;
let remoteCheckBusy = false;
let sheetLoadInFlight = false;
let extended = null;
let txAmountSlider = null;
let activePage = 'dashboard';
let toastTimer = null;
// سؤال «متوقع تصرف النهاردة قد إيه؟»: بعد ٦ الصبح، ومرة واحدة في كل فتحة للتطبيق.
const DAILY_EXPECT_MIN_HOUR = 6;
let dailyPromptShownThisLoad = false;
let dailyPromptTimer = 0;

function safeRead(key, fallback = null) {
  try { const value = localStorage.getItem(key); return value === null ? fallback : JSON.parse(value); }
  catch { return fallback; }
}

/* مفتاح الوصول: قراءة/حفظ/مسح على الجهاز. مفيش مفتاح في الكود ولا في الشيت. */
function storedAccessKey() {
  try { return String(localStorage.getItem(ACCESS_KEY_STORAGE) || ''); } catch { return ''; }
}

function rememberAccessKey(value) {
  try { localStorage.setItem(ACCESS_KEY_STORAGE, String(value || '')); } catch { /* الحفظ فشل — البوابة هتفضل مفتوحة */ }
}

function forgetAccessKey() {
  try { localStorage.removeItem(ACCESS_KEY_STORAGE); } catch { /* لا شيء */ }
}

function hasAccessKey() {
  return storedAccessKey() !== '';
}

/* قفل Face ID اتشال من التطبيق نهائياً. بنمسح أثره من الجهاز عشان مايفضلش
   أي أثر لقفل مش موجود، ومفتاح الوصول نفسه مابيتلمسش. */
function dropStaleFaceIdRecord() {
  try { localStorage.removeItem('floosi_faceid_v1'); } catch { /* مش مهم */ }
}

function loadState() {
  const saved = safeRead(LEGACY_STORAGE_KEY, {}) || {};
  const plans = {
    ...(saved.monthlyPlans || {}),
    ...(saved.profile?.monthlyExpensePlans || {}),
  };
  const next = {
    ...clone(DEFAULT_STATE),
    ...saved,
    profile: { ...DEFAULT_STATE.profile, ...(saved.profile || {}), monthlyExpensePlans: plans },
    transactions: Array.isArray(saved.transactions) ? saved.transactions : [],
    wallets: Array.isArray(saved.wallets) ? saved.wallets : [],
    goals: Array.isArray(saved.goals) ? saved.goals : [],
    investments: Array.isArray(saved.investments) ? saved.investments : [],
    recurring: Array.isArray(saved.recurring) ? saved.recurring : [],
    shoppingList: Array.isArray(saved.shoppingList) ? saved.shoppingList : [],
    categories: Array.isArray(saved.categories) ? saved.categories : [],
    budget: Array.isArray(saved.budget) ? saved.budget : [],
    weeklyBudgets: Array.isArray(saved.weeklyBudgets) ? saved.weeklyBudgets : [],
    debts: Array.isArray(saved.debts)
      ? { owe: saved.debts.filter(debt => debt.dir === 'owe').map(({ dir, ...rest }) => rest), lent: saved.debts.filter(debt => debt.dir !== 'owe').map(({ dir, ...rest }) => rest) }
      : saved.debts || { owe: [], lent: [] },
    rates: normalizeRates(saved.rates),
    sheets: { ...DEFAULT_STATE.sheets, ...(saved.sheets || {}) },
    monthlyPlans: plans,
    dailyExpectations: saved.dailyExpectations && typeof saved.dailyExpectations === 'object' && !Array.isArray(saved.dailyExpectations) ? saved.dailyExpectations : {},
    coreBudget: getCoreBudgetMap({ coreBudget: saved.coreBudget || {}, budget: saved.budget || [], categories: saved.categories || [] }),
  };
  if (!next.sheets.url) next.sheets.url = SHEETS_HARDCODED_URL;
  // سلة المشتريات بقت جزء من أهداف الادخار: أي عنصر لسه في السلة بيتحوّل لهدف والسلة بتتفضى.
  const cartMerge = migrateCartToGoals({ goals: next.goals, shoppingList: next.shoppingList });
  next.goals = cartMerge.goals;
  next.shoppingList = cartMerge.shoppingList;
  cartMergedOnLoad = cartMerge.migrated;
  // القالب المتكرر لما نوعه بيتغيّر (مصروف ↔ سحب)، الحركة اللي اتسجلت منه الشهر ده بتتبعه.
  const recurringAlign = reconcileRecurringPostings({ recurring: next.recurring, transactions: next.transactions, monthKey: currentMonthKey() });
  next.transactions = recurringAlign.transactions;
  recurringAlignedOnLoad = recurringAlign.changed;
  return next;
}

function escapeHTML(value) {
  return String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
}

function money(value, { precise = false, sign = false } = {}) {
  const numeric = Number(value) || 0;
  const prefix = sign && numeric > 0 ? '+' : numeric < 0 ? '−' : '';
  const amount = precise ? preciseFormat.format(Math.abs(numeric)) : numberFormat.format(Math.round(Math.abs(numeric)));
  return `${prefix}${amount} ج.م`;
}

function percent(value) {
  if (!Number.isFinite(Number(value))) return '0%';
  return `${Math.round(Number(value))}%`;
}

function formatMonth(monthKey) {
  if (!/^\d{4}-\d{2}$/.test(String(monthKey))) return 'هذا الشهر';
  const date = new Date(`${monthKey}-01T12:00:00Z`);
  return new Intl.DateTimeFormat('ar-EG', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(date);
}

/* اسم الشهر والسنة كوحدتين منفصلتين: كل واحدة معزولة باتجاهها، فالترتيب مايتقلبش
   والأرقام ما تتلخبطش لو الحاوية اتجاهها مختلف (زي فلتر الشهور). الترتيب نفسه
   جاي من Intl مش مكتوب بإيدينا، فاللغات التانية بتطلع بترتيبها الصح. */
function formatMonthPill(monthKey) {
  if (!/^\d{4}-\d{2}$/.test(String(monthKey))) return 'هذا الشهر';
  const parts = new Intl.DateTimeFormat('ar-EG', { month: 'long', year: 'numeric', timeZone: 'UTC' })
    .formatToParts(new Date(`${monthKey}-01T12:00:00Z`));
  const month = parts.find(part => part.type === 'month')?.value || '';
  const year = parts.find(part => part.type === 'year')?.value || '';
  if (!month || !year) return formatMonth(monthKey);
  return `\u2068${month}\u2069 \u2068${year}\u2069`;
}

function formatDate(dateKey) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(dateKey))) return String(dateKey || '');
  return new Intl.DateTimeFormat('ar-EG', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${dateKey}T12:00:00Z`));
}

function formatSyncTime(value) {
  if (!value) return 'لم تتم المزامنة بعد';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'آخر إرسال محفوظ';
  return `آخر إرسال ${new Intl.DateTimeFormat('ar-EG', { hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Cairo' }).format(date)}`;
}

function toast(message, kind = 'success') {
  const region = byId('toastRegion');
  if (!region) return;
  region.replaceChildren();
  const item = document.createElement('div');
  item.className = `toast${kind === 'error' ? ' error' : kind === 'warning' ? ' warning' : ''}`;
  item.textContent = message;
  region.append(item);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => item.remove(), 3800);
}

function setConnection(message, mode = 'idle') {
  const text = byId('connectionText');
  const dot = byId('connectionDot');
  if (text) text.textContent = message;
  if (dot) dot.className = `connection-dot${mode === 'good' ? ' is-good' : mode === 'bad' ? ' is-bad' : ''}`;
  const last = byId('lastSyncLabel');
  if (last) last.textContent = mode === 'sending' ? 'جاري إرسال التغييرات…' : message;
  const settings = byId('syncSettingsStatus');
  if (settings) settings.textContent = message;
}

function injectIcons(root = document) {
  root.querySelectorAll('[data-icon]').forEach(node => {
    const key = node.dataset.icon;
    if (!ICONS[key]) return;
    node.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[key]}</svg>`;
  });
}

function monthMetrics(monthKey = currentMonthKey()) {
  return calculateMonthMetrics({
    transactions: state.transactions,
    monthKey,
    today: getCairoDate(),
    coreBudget: state.coreBudget,
    budget: state.budget,
    categories: state.categories,
    rates: state.rates,
  });
}

/** صرف كل فئة في الشهر، بالمفتاح، سواء كانت من الفئات الخمس القديمة أو فئة من فئاته. */
function categorySpendingMap(monthKey = currentMonthKey()) {
  return Object.fromEntries(categoryTotals(state.transactions, monthKey, state.categories, state.rates).map(item => [item.key, item.amount]));
}

function dailyRollover(monthKey = currentMonthKey()) {
  return calculateDailyRollover({
    transactions: state.transactions, monthKey, today: getCairoDate(),
    categories: state.categories, coreBudget: state.coreBudget, budget: state.budget, rates: state.rates,
  });
}

function weeklyRollover(monthKey = currentMonthKey()) {
  return calculateWeeklyRollover({
    transactions: state.transactions, weeklyBudgets: state.weeklyBudgets, monthKey, today: getCairoDate(), rates: state.rates,
  });
}

function getCategoryName(value) {
  if (isDeletedCategory(value, state.categories)) return 'أخرى';
  const stored = getCategory(value, state.categories);
  if (stored) return stored.name;
  const key = resolveCoreCategory(value, state.categories);
  if (key) return LEGACY_CATEGORY_ALIASES.find(category => category.key === key)?.label || String(value);
  const existing = state.categories.find(category => String(category.key) === String(value) || String(category.name) === String(value));
  return existing?.name || (String(value || '') === 'other' ? 'أخرى' : String(value || 'مصروف'));
}

function getCategoryIcon(value) {
  if (isDeletedCategory(value, state.categories)) return '🧾';
  const stored = getCategory(value, state.categories);
  if (stored?.icon) return stored.icon;
  const key = resolveCoreCategory(value, state.categories);
  const core = LEGACY_CATEGORY_ALIASES.find(category => category.key === key);
  if (core) return categoryEmoji(core.icon, core.label, core.key);
  const record = state.categories.find(category => String(category.key) === String(value));
  return categoryEmoji(record?.icon, record?.name, record?.key);
}

function getPageFromUrl() {
  const value = new URLSearchParams(location.search).get('page');
  // السلة اتدمجت في أهداف الادخار، فاللينكات القديمة بتوصل للأهداف مش لصفحة فاضية.
  if (value === 'shopping') return 'goals';
  return PAGE_META[value] ? value : 'dashboard';
}

function setMoreMenuOpen(open) {
  const menu = byId('mobileMoreMenu');
  const toggle = byId('mobileMoreToggle');
  if (!menu) return;
  menu.hidden = !open;
  menu.classList.toggle('is-open', open);
  if (toggle) toggle.setAttribute('aria-expanded', String(open));
}

function moreMenuIsOpen() {
  const menu = byId('mobileMoreMenu');
  return Boolean(menu) && !menu.hidden;
}

/**
 * «المزيد» sits in the fixed bottom bar, so the toggle is driven from pointerdown with a
 * click fallback: on a phone the tap can arrive as touch only, and a handler delegated to
 * the document also keeps working if the bar is ever re-rendered. Tapping anywhere outside
 * the menu closes it again.
 */
function setupMoreMenu() {
  const toggle = byId('mobileMoreToggle');
  let handledByPointer = 0;
  if (toggle) {
    toggle.addEventListener('pointerdown', event => {
      event.preventDefault();
      handledByPointer = Date.now();
      setMoreMenuOpen(!moreMenuIsOpen());
    });
    toggle.addEventListener('click', () => {
      if (Date.now() - handledByPointer < 800) return;
      setMoreMenuOpen(!moreMenuIsOpen());
    });
  }
  document.addEventListener('pointerdown', event => {
    if (!moreMenuIsOpen()) return;
    if (event.target.closest('#mobileMoreMenu') || event.target.closest('#mobileMoreToggle')) return;
    setMoreMenuOpen(false);
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && moreMenuIsOpen()) setMoreMenuOpen(false);
  });
}

function showPage(page, { push = false } = {}) {
  // السلة بقت جزء من أهداف الادخار: أي رابط أو اختصار قديم على ?page=shopping بيفتح الأهداف.
  if (page === 'shopping') page = 'goals';
  if (!PAGE_META[page]) page = 'dashboard';
  activePage = page;
  document.querySelectorAll('.page-view').forEach(view => view.classList.toggle('is-active', view.dataset.view === page));
  document.querySelectorAll('.nav-link[data-page]').forEach(button => button.classList.toggle('is-active', button.dataset.page === page));
  setMoreMenuOpen(false);
  const moreToggle = byId('mobileMoreToggle');
  if (moreToggle) moreToggle.classList.toggle('is-active', ['withdrawals', 'weekly', 'debts', 'investments', 'categories', 'recurring', 'transactions', 'settings'].includes(page));
  byId('pageTitle').textContent = PAGE_META[page][0];
  byId('topbarEyebrow').textContent = PAGE_META[page][1];
  if (push) {
    const url = new URL(location.href);
    url.searchParams.set('page', page);
    history.pushState({ page }, '', `${url.pathname}${url.search}${url.hash}`);
  }
  if (page === 'budget') renderBudget();
  if (page === 'transactions') renderTransactions();
  if (page === 'withdrawals') renderWithdrawals();
  if (page === 'goals') renderGoals();
  if (page === 'insights') renderAnalytics();
  if (page === 'settings') renderSettings();
  if (['wallets', 'weekly', 'debts', 'investments', 'categories', 'recurring'].includes(page)) extended?.renderPage(page);
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function updateNavRoute() {
  const url = new URL(location.href);
  url.searchParams.set('page', activePage);
  history.replaceState({ page: activePage }, '', `${url.pathname}${url.search}${url.hash}`);
}

function updateMonthSelects() {
  const months = new Set([currentMonthKey()]);
  state.transactions.forEach(tx => {
    const month = String(tx.date || '').slice(0, 7);
    if (/^\d{4}-\d{2}$/.test(month)) months.add(month);
  });
  const ordered = [...months].sort((a, b) => b.localeCompare(a));
  for (const id of ['transactionMonth', 'analyticsMonth']) {
    const select = byId(id);
    if (!select) continue;
    const prior = select.value;
    const firstLabel = id === 'transactionMonth' ? 'كل الشهور' : '';
    const firstValue = id === 'transactionMonth' ? 'all' : currentMonthKey();
    const choices = id === 'transactionMonth' ? ['<option value="all">كل الشهور</option>'] : [];
    ordered.forEach(month => choices.push(`<option value="${month}">${escapeHTML(formatMonthPill(month))}</option>`));
    select.innerHTML = choices.join('');
    if (prior && (prior === 'all' || ordered.includes(prior))) select.value = prior;
    else select.value = firstValue;
  }
}

/* سقوف الفئات: نفس الحساب في الفورم الكامل والفورم السريع، عشان التحذير يبان وهو بيكتب المبلغ. */
function categoryCaps() {
  return getCoreBudgetMap({ coreBudget: state.coreBudget, budget: state.budget, categories: state.categories });
}

function capNotice(categoryKey, amount = 0, { monthKey = currentMonthKey(), excludeId = null } = {}) {
  const cap = Number(categoryCaps()[categoryKey]) || 0;
  if (!cap) return null;
  const category = getCategory(categoryKey, state.categories);
  const spent = categoryMonthSpent({ transactions: state.transactions, monthKey, key: categoryKey, categories: state.categories, rates: state.rates, excludeId });
  const described = describeCategoryCap({ name: category?.name || categoryKey, cap, spent, amount }, money);
  return described.text ? described : null;
}

function paintCapWarning(target, described) {
  if (!target) return;
  const text = described?.text || '';
  target.textContent = text;
  target.hidden = !text;
  target.className = text ? `cap-warning is-${described.level}` : 'cap-warning';
}

function renderTxCapWarning() {
  const target = byId('txCapWarning');
  if (!target) return;
  const isExpense = byId('txType').value === 'expense';
  const key = byId('txCategory').value;
  const monthKey = String(byId('txDate').value || getCairoDate()).slice(0, 7);
  paintCapWarning(target, isExpense
    ? capNotice(key, Number(byId('txAmount').value) || 0, { monthKey, excludeId: byId('transactionEditId').value || null })
    : null);
}

/* لمحة سريعة في الداشبورد: الفئات اللي قربت من سقفها أو عدّيته، من غير ما تفتح حاجة. */
function renderDashboardCaps() {
  const target = byId('dashboardCaps');
  if (!target) return;
  const items = categoryCapOverview({
    transactions: state.transactions, monthKey: currentMonthKey(), categories: state.categories,
    coreBudget: state.coreBudget, budget: state.budget, rates: state.rates,
  });
  const alerts = items.filter(item => item.level !== 'ok')
    .sort((a, b) => (a.level === b.level ? b.ratio - a.ratio : a.level === 'over' ? -1 : 1));
  target.hidden = items.length === 0;
  if (!items.length) { target.innerHTML = ''; return; }
  target.innerHTML = `<span class="cap-strip-label">سقوف الفئات</span>${alerts.length
    ? alerts.map(item => `<button type="button" class="cap-chip is-${item.level}" data-page="budget"><span aria-hidden="true">${escapeHTML(item.icon || '🧾')}</span><span>${escapeHTML(item.name)}</span><strong>${item.level === 'over' ? `زيادة ${escapeHTML(money(Math.abs(item.remaining)))}` : `باقي ${escapeHTML(money(item.remaining))}`}</strong></button>`).join('')
    : '<span class="cap-strip-ok">مفيش فئة قربت من سقفها الشهر ده.</span>'}`;
}

/* «أنا معايا كام»: مجموع محافظ الجنيه ناقص الديون اللي عليه بالجنيه — نفس منطق
   كارت الكاش، من غير أي تحويل للدولار. التفاصيل تحت الرقم عشان يشوف الرقم
   اتحسب إزاي، مش بس النتيجة. فلوس الناس اللي عنده بتظهر في سطر لوحدها ومش
   داخلة في الصافي لأنه سأل عن اللي معاه بعد ديونه. */
function renderMyMoney() {
  const net = byId('myMoneyNet');
  if (!net) return;
  const position = calculateEgpPosition({ wallets: state.wallets, debts: state.debts, rates: state.rates });
  net.textContent = money(position.net);
  net.classList.toggle('is-negative', position.net < 0);
  const dollarText = value => `${preciseFormat.format(Number(value) || 0)} $`;
  const parts = byId('myMoneyParts');
  if (parts) {
    const rows = [
      [`محافظ الجنيه${position.egpWalletCount ? ` (${position.egpWalletCount})` : ''}`, position.walletsTotal, false],
      [`ديون عليّ بالجنيه${position.debtCount ? ` (${position.debtCount})` : ''}`, -position.debtsTotal, true],
    ];
    parts.innerHTML = rows.map(([label, value, minus]) => `<li class="my-money-part${minus ? ' is-minus' : ''}"><span>${escapeHTML(label)}</span><strong>${escapeHTML(money(value, { sign: minus }))}</strong></li>`).join('');
  }
  const notes = [];
  if (position.owedToMe > 0) notes.push(`فلوس ليا عند الناس ${money(position.owedToMe)} — مش محسوبة في الرقم`);
  if (position.foreignDebtCount > 0) notes.push(`ديون عليّ بالدولار (${dollarText(position.foreignDebtsTotal)}) مش محسوبة في الرقم`);
  if (position.foreignWalletCount > 0) notes.push(`محافظ بالدولار (${dollarText(position.foreignWalletsTotal)}) مش داخلة في الرقم`);
  // كاش العملات الأجنبية ليه سطره: بالجنيه بسعره، ومش داخل في الرقم ولا في الكاش اللي معاه.
  if (position.fxCashCount > 0) notes.push(`كاش عملات أجنبية ≈ ${money(position.fxCashEgp)} — مش في الرقم ده ولا في الكاش، ومحسوب في صافي الثروة`);
  // Airtm ليه سطره: مش مع محافظ الدولار، ومحسوب في أصولك بسعره هو مش بسعر التطبيق.
  if (position.airtmCount > 0) notes.push(`Airtm ${dollarText(position.airtmUsd)} ≈ ${money(position.airtmEgp)} بسعر ${preciseFormat.format(position.airtmRate)} — مش في الرقم ده، ومحسوب في أصولك بسعره`);
  const noteEl = byId('myMoneyNote');
  if (noteEl) {
    noteEl.innerHTML = notes.map(note => `<span>${escapeHTML(note)}</span>`).join('');
    noteEl.hidden = notes.length === 0;
  }
}

function renderDashboard() {
  const month = currentMonthKey();
  const today = getCairoDate();
  const metric = monthMetrics(month);
  byId('todayLabel').textContent = new Intl.DateTimeFormat('ar-EG', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${today}T12:00:00Z`));
  byId('heroDate').textContent = formatDate(today);
  const name = String(state.profile?.name || '').trim();
  byId('welcomeTitle').textContent = name ? `أهلاً ${name}، دي صورتك النهارده` : 'أهلاً بيك في فلوسي';
  byId('dashboardMonth').textContent = formatMonth(month);

  const rollover = dailyRollover(month);
  const todayWeek = weeklyRollover(month).current;
  byId('dailyLimit').textContent = rollover.hasDailyBudget ? money(rollover.availableToday) : 'غير محدد';
  byId('dailySpent').textContent = money(rollover.essentialSpentToday);
  const dailyNegative = rollover.hasDailyBudget && rollover.remainingToday < 0;
  byId('dailyRemaining').textContent = rollover.hasDailyBudget ? money(rollover.remainingToday) : '—';
  byId('dailyRemaining').classList.toggle('is-negative', dailyNegative);
  byId('dailyCaption').textContent = dailyNegative ? 'التجاوز عن ميزانية اليوم' : 'المتبقي من ميزانية اليوم';
  byId('dailyTotalSpent').textContent = money(rollover.allSpentToday);
  // الكارت ده هو نفسه النتيجة اليومية: نفس جملة الوصف ونفس سطر الأسبوع اللي في صفحة الميزانية،
  // من دالة واحدة (dailyResultCopy / weeklyLineCopy) عشان الكلمتين ما يختلفوش أبداً.
  byId('dailyDetail').textContent = dailyResultCopy(rollover, money);
  const weekLine = byId('dailyWeekLine');
  weekLine.hidden = false;
  weekLine.textContent = weeklyLineCopy(todayWeek, money);
  const dailyStatus = byId('dailyStatus');
  dailyStatus.className = 'status-pill';
  if (!rollover.hasDailyBudget) {
    dailyStatus.textContent = 'حدد المخصصات';
    dailyStatus.classList.add('status-neutral');
  } else if (dailyNegative) {
    dailyStatus.textContent = 'تجاوزت المتاح';
    dailyStatus.classList.add('status-danger');
  } else if (rollover.todayProgress >= .8) {
    dailyStatus.textContent = 'قربت من المتاح';
    dailyStatus.classList.add('status-warning');
  } else {
    dailyStatus.textContent = 'ماشي كويس';
    dailyStatus.classList.add('status-success');
  }
  const dailyBar = byId('dailyProgress');
  dailyBar.style.width = `${Math.max(rollover.todayProgress > 0 ? 3 : 0, Math.min(100, rollover.todayProgress * 100))}%`;
  dailyBar.style.background = dailyNegative ? 'linear-gradient(90deg,var(--danger),rgba(var(--danger-rgb),.55))' : rollover.todayProgress >= .8 ? 'linear-gradient(90deg,#dfb568,#efd39b)' : '';
  byId('dailyFormulaHint').textContent = !rollover.hasDailyBudget
    ? 'حدد مخصصات فئاتك الأساسية من صفحة الميزانية.'
    : `مخصصاتك الأساسية ${money(rollover.monthlyTotal)} ÷ ${rollover.monthDays} يوم، ومفيش ترحيل من يوم ليوم.`;

  const remaining = byId('monthlyRemaining');
  remaining.textContent = metric.hasExpectedMonthly ? money(metric.monthlyRemaining) : '—';
  remaining.classList.toggle('is-negative', metric.hasExpectedMonthly && metric.monthlyRemaining < 0);
  byId('monthlyRemainingCaption').textContent = !metric.hasExpectedMonthly ? 'حدد سقوف فئاتك' : metric.monthlyRemaining < 0 ? 'التجاوز عن خطتك' : 'المتبقي من خطتك';
  byId('monthlyPlanTotal').textContent = metric.hasExpectedMonthly ? money(metric.expectedMonthly) : '—';
  byId('monthSpent').textContent = money(metric.expenses);
  const monthBar = byId('monthProgress');
  const monthRatio = metric.hasExpectedMonthly ? (metric.expectedMonthly > 0 ? metric.expenses / metric.expectedMonthly : metric.expenses > 0 ? 1 : 0) : 0;
  monthBar.style.width = `${Math.max(monthRatio > 0 ? 2 : 0, Math.min(100, monthRatio * 100))}%`;
  monthBar.style.background = metric.monthlyRemaining < 0 ? 'linear-gradient(90deg,var(--danger),rgba(var(--danger-rgb),.55))' : '';
  if (!metric.hasExpectedMonthly) {
    byId('monthForecast').textContent = 'حدد سقوف فئاتك من صفحة الميزانية عشان تتابع المتبقي والتوقع.';
  } else if (metric.projectedMonthExpenses > metric.expectedMonthly) {
    byId('monthForecast').textContent = `على إيقاع الصرف الحالي، المتوقع ${money(metric.projectedMonthExpenses)} — أعلى من الخطة.`;
  } else {
    byId('monthForecast').textContent = `التوقع الحالي لنهاية الشهر: ${money(metric.projectedMonthExpenses)}.`;
  }

  byId('metricIncome').textContent = money(metric.income);
  byId('metricExpenses').textContent = money(metric.expenses);
  byId('metricSavings').textContent = money(metric.savings, { sign: true });
  byId('metricSavings').classList.toggle('is-negative', metric.savings < 0);
  byId('metricSavingRate').textContent = metric.income > 0 ? `معدل الادخار ${percent(metric.savingRate)}` : 'من الدخل المسجل';
  const assets = state.wallets.reduce((sum, wallet) => sum + walletEgpValue(wallet, state.rates), 0);
  byId('metricAssets').textContent = money(assets);
  renderMyMoney();
  renderWeekChart(byId('weekChart'), month);
  renderCategoryBreakdown(byId('dashboardCategories'), month, 5);
  renderTransactionRows(byId('recentTransactions'), [...state.transactions].sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')) || Number(b.id || 0) - Number(a.id || 0)).slice(0, 5));
  renderGoalPreview();
  renderDashboardCaps();
  renderTodayExpectation();
}

/* تحليل اليوم: متوقع الصرف النهارده (رقمه هو) مقابل اللي اتصرف فعلاً،
   من كل الفئات — نفس رقم «الصرف اليومي ككل» في كارت ميزانية اليوم. */
function renderTodayExpectation() {
  const today = getCairoDate();
  const summary = dailyExpectationSummary({
    transactions: state.transactions, expectations: state.dailyExpectations, today, rates: state.rates,
  });
  const input = byId('todayExpectInput');
  if (input && document.activeElement !== input) input.value = summary.hasExpectation ? String(summary.expected) : '';
  const tag = formatDate(today);
  byId('todayExpectTag').textContent = tag;
  const budgetTag = byId('budgetTodayExpectTag');
  if (budgetTag) budgetTag.textContent = tag;
  const budgetValue = byId('budgetTodayExpectValue');
  if (budgetValue) budgetValue.textContent = summary.hasExpectation ? money(summary.expected) : 'مش محدد';
  byId('todayExpectValue').textContent = summary.hasExpectation ? money(summary.expected) : 'مش محدد';
  byId('todaySpentValue').textContent = money(summary.spent);
  const diff = byId('todayDiffValue');
  const over = summary.hasExpectation && summary.remaining < 0;
  diff.textContent = summary.hasExpectation ? money(summary.remaining, { sign: true }) : '—';
  diff.classList.toggle('is-negative', over);
  byId('todayDiffLabel').textContent = over ? 'زيادة عن المتوقع' : 'الباقي من المتوقع';
  const bar = byId('todayExpectProgress');
  bar.style.width = summary.hasExpectation ? `${Math.max(summary.ratio > 0 ? 3 : 0, Math.min(100, summary.ratio * 100))}%` : '0%';
  bar.style.background = summary.hasExpectation && summary.ratio > 1 ? 'linear-gradient(90deg,var(--danger),rgba(var(--danger-rgb),.55))' : '';
  byId('todayExpectCopy').textContent = dailyExpectationCopy(summary, money);
  const editButton = byId('todayExpectEditBtn');
  if (editButton) editButton.textContent = summary.hasExpectation ? 'تعديل' : 'حدد المتوقع';
}

/* ===== سؤال اليوم: «متوقع تصرف النهاردة قد إيه؟» =====
   بيظهر أول ما يفتح التطبيق بعد ٦ الصبح، ولو اختار «مش دلوقتي» بيرجع في الفتحة
   اللي بعدها. الإجابة بتتحفظ في نفس بياناته (dailyExpectations) وبتمشي مع الشيت،
   فأول ما يجاوب على جهاز السؤال بيقف على باقي أجهزته. */
function dailyPromptDue() {
  return dailyExpectationPromptDue({
    now: new Date(),
    today: getCairoDate(),
    expectations: state.dailyExpectations,
    hour: DAILY_EXPECT_MIN_HOUR,
  });
}

function scheduleDailyExpectationPrompt() {
  clearTimeout(dailyPromptTimer);
  const startedAt = Date.now();
  const tick = () => {
    if (dailyPromptShownThisLoad) return;
    if (!dailyPromptDue()) return;
    // البيانات بتوصل من الشيت بعد الرسم، فبنمهّل السؤال شوية لو التحميل شغال — بس
    // مش أكتر من ٣ ثواني. السؤال عمره ما بيمنع التطبيق من إنه يفتح أو يرسم.
    const waiting = sheetLoadInFlight || syncQueue?.isRunning();
    if (waiting && Date.now() - startedAt < 3000) { dailyPromptTimer = setTimeout(tick, 350); return; }
    openDailyExpectationPrompt();
  };
  dailyPromptTimer = setTimeout(tick, 700);
}

function dailyExpectationSuggestionsNow() {
  const monthlyPlan = Object.values(state.coreBudget || {}).reduce((sum, value) => sum + (Number(value) || 0), 0);
  return dailyExpectationSuggestions({
    transactions: state.transactions,
    today: getCairoDate(),
    rates: state.rates,
    monthlyPlan,
  });
}

function openDailyExpectationPrompt() {
  const dialog = byId('dailyExpectDialog');
  if (!dialog || dialog.open) return;
  // مفيش سؤال فوق حاجة هو بيكتبها دلوقتي.
  if (document.querySelector('dialog[open]')) return;
  dailyPromptShownThisLoad = true;
  const today = getCairoDate();
  const existing = Number(state.dailyExpectations?.[today]) || 0;
  const input = byId('dailyExpectInput');
  if (input) input.value = existing > 0 ? String(existing) : '';
  const chips = byId('dailyExpectSuggestions');
  if (chips) {
    const rows = dailyExpectationSuggestionsNow();
    chips.innerHTML = rows
      .map(row => `<button class="daily-expect-chip" type="button" data-daily-suggest="${row.amount}"><span>${escapeHTML(row.label)}</span><strong>${escapeHTML(money(row.amount))}</strong></button>`)
      .join('');
    chips.hidden = rows.length === 0;
  }
  dialog.showModal();
  if (input) {
    try { input.focus({ preventScroll: true }); }
    catch { try { input.focus(); } catch { /* مش مهم */ } }
  }
}

function closeDailyPromptIfAnswered() {
  const dialog = byId('dailyExpectDialog');
  if (!dialog?.open) return;
  const input = byId('dailyExpectInput');
  // لو لسه ما كتبش حاجة، وجه من جهاز تاني إن النهاردة متوقع، نقفل السؤال بدل ما نسأله تاني.
  if (String(input?.value || '').trim()) return;
  if (dailyPromptDue()) return;
  dialog.close();
  toast('متوقع النهاردة موجود بالفعل — قفلت السؤال.');
}

function saveDailyExpectationPrompt() {
  const input = byId('dailyExpectInput');
  const value = Number(String(input?.value || '').trim());
  if (!Number.isFinite(value) || value <= 0) {
    toast('اكتب مبلغ أكبر من صفر، أو اختار «مش دلوقتي».', 'error');
    if (input) { try { input.focus(); } catch { /* مش مهم */ } }
    return;
  }
  const today = getCairoDate();
  const firstAnswer = !(Number(state.dailyExpectations?.[today]) > 0);
  if (!storeDailyExpectation(value)) return;
  byId('dailyExpectDialog')?.close();
  toast(firstAnswer ? 'اتحفظ متوقع النهاردة — هقارنه باللي بتصرفه.' : 'اتحدّث متوقع النهاردة.');
}

function skipDailyExpectationPrompt() {
  byId('dailyExpectDialog')?.close();
  toast('تمام — هسألك تاني لما تفتح التطبيق.');
}

/* ===== أول الشهر: Wrapped الشهر اللي فات + اقتراح ميزانية الشهر الجديد =====
   أول فتحة في الشهر بعد ٦ الصبح: الـWrapped بيفتح لوحده وبيقلب لوحده، وبعده اقتراح
   سقوف الفئات محسوب من صرف الشهور اللي فاتت. مرة واحدة في الشهر، ولو قفله مايرجعش،
   والاقتراح مايتطبقش غير لما هو يوافق. */
const MONTH_START_MIN_HOUR = 6;
let monthStartFlowPending = false;

function monthStartPromptDue() {
  return monthStartDue({
    seen: state.monthStartSeen,
    today: getCairoDate(),
    hour: new Date().getHours(),
    minHour: MONTH_START_MIN_HOUR,
  });
}

function scheduleMonthStart() {
  const startedAt = Date.now();
  const tick = () => {
    if (!monthStartPromptDue()) return;
    // بنستنى تحميل الشيت عشان الـWrapped يبقى فيه أرقام الشهر الحقيقية.
    const waiting = sheetLoadInFlight || syncQueue?.isRunning();
    if (waiting && Date.now() - startedAt < 4000) { setTimeout(tick, 400); return; }
    // ومفيش حاجة بتتفتح فوق نافذة هو فاتحها.
    if (document.querySelector('dialog[open]')) {
      if (Date.now() - startedAt < 30000) setTimeout(tick, 900);
      return;
    }
    startMonthFlow();
  };
  setTimeout(tick, 1600);
}

function startMonthFlow() {
  if (!monthStartPromptDue()) return;
  monthStartFlowPending = true;
  // بنعلّم الشهر قبل ما نعرض: لو قفل الـWrapped أو الاقتراح، مايتعرضوش تاني الشهر ده.
  state.monthStartSeen = currentMonthKey();
  saveLocalState();
  queueSync();
  extended?.openWrapped({ auto: true });
  if (!byId('wrappedDialog')?.open) monthStartFlowPending = false;
}

/** بعد الـWrapped (خلص أو قفله) بنعرض اقتراح الميزانية. */
function afterWrappedMonthFlow() {
  if (!monthStartFlowPending) return;
  monthStartFlowPending = false;
  setTimeout(() => openBudgetProposal({ auto: true }), 350);
}

function monthsLabel(months) {
  const list = Array.isArray(months) ? months : [];
  if (list.length === 1) return `شهر ${formatMonth(list[0])}`;
  const count = new Intl.NumberFormat('ar-EG', { useGrouping: false }).format(list.length);
  return `آخر ${count} شهور`;
}

function openBudgetProposal({ auto = false } = {}) {
  const dialog = byId('budgetProposalDialog');
  if (!dialog || dialog.open) return;
  if (document.querySelector('dialog[open]')) return;
  const month = currentMonthKey();
  // ميزانية الشهر ده اتعدّلت بإيده خلاص؟ الاقتراح التلقائي مايجيش يزنق نفسه عليها.
  if (auto && state.budgetEditedAt === month) return;
  const proposal = suggestBudgetCaps({
    transactions: state.transactions,
    categories: state.categories,
    monthKey: month,
    rates: state.rates,
    monthsBack: 3,
  });
  const caps = getCoreBudgetMap({ coreBudget: state.coreBudget, budget: state.budget, categories: state.categories });
  byId('budgetProposalTitle').textContent = `ميزانية ${formatMonth(month)} مقترحة`;
  const apply = byId('budgetProposalApply');
  if (!proposal.rows.length) {
    byId('budgetProposalLead').textContent = 'مفيش صرف مسجل في الشهور اللي فاتت أقترح منه. اكتب سقوف الشهر بنفسك من صفحة الميزانية.';
    byId('budgetProposalList').innerHTML = '<div class="category-empty">لسه مفيش بيانات كفاية للاقتراح.</div>';
    byId('budgetProposalTotal').textContent = money(0);
    if (apply) apply.disabled = true;
    dialog.showModal();
    return;
  }
  if (apply) apply.disabled = false;
  const editedThisMonth = state.budgetEditedAt === month;
  byId('budgetProposalLead').textContent = `اقتراح سقوف على أساس صرفك في ${monthsLabel(proposal.months)}. عدّل أي رقم براحتك — مفيش حاجة هتتطبق غير لما تعتمدها.${editedThisMonth ? ' (انت عدّلت ميزانية الشهر ده — الاعتماد هيستبدل السقوف باللي فوق.)' : ''}`;
  byId('budgetProposalList').innerHTML = proposal.rows.map(row => {
    const current = Number(caps[row.key]) || 0;
    const hint = [`صرفت الشهر اللي فات ${money(row.lastMonth)}`, current > 0 ? `سقفك الحالي ${money(current)}` : ''].filter(Boolean).join(' · ');
    return `<label class="budget-proposal-row"><span class="bpr-head"><span class="bpr-name">${escapeHTML(row.icon)} ${escapeHTML(row.name)}</span><span class="bpr-hint">${escapeHTML(hint)}</span></span><input type="number" min="0" step="10" inputmode="decimal" data-proposal-key="${escapeHTML(row.key)}" value="${row.suggested}"></label>`;
  }).join('');
  updateBudgetProposalTotal();
  dialog.showModal();
}

function updateBudgetProposalTotal() {
  const total = [...document.querySelectorAll('[data-proposal-key]')]
    .reduce((sum, field) => sum + Math.max(0, Number(field.value) || 0), 0);
  const target = byId('budgetProposalTotal');
  if (target) target.textContent = money(total);
}

function applyBudgetProposal(event) {
  event.preventDefault();
  const fields = [...document.querySelectorAll('[data-proposal-key]')];
  if (!fields.length) { byId('budgetProposalDialog')?.close(); return; }
  const next = { ...(state.coreBudget || {}) };
  for (const field of fields) {
    next[field.dataset.proposalKey] = Math.max(0, Math.round((Number(field.value) || 0) * 100) / 100);
  }
  state.coreBudget = next;
  state.budgetEditedAt = currentMonthKey();
  updateLegacyBudgetRows();
  byId('budgetProposalDialog')?.close();
  commitChanges('اتعتمدت ميزانية الشهر — سقوف الفئات اتحدّثت.');
}

function dateOffset(dateKey, offset) {
  const date = new Date(`${dateKey}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + offset);
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}`;
}

function expenseOn(dateKey) {
  return state.transactions.filter(tx => countsAsSpending(tx) && tx.date === dateKey)
    .reduce((sum, tx) => sum + toEGP(tx.amount, tx.currency, state.rates), 0);
}

function renderWeekChart(container, monthKey) {
  if (!container) return;
  const today = getCairoDate();
  const dates = Array.from({ length: 7 }, (_, index) => dateOffset(today, index - 6));
  const values = dates.map(expenseOn);
  const max = Math.max(...values, 1);
  byId('weekSpendTotal').textContent = money(values.reduce((sum, value) => sum + value, 0));
  container.innerHTML = dates.map((date, index) => {
    const value = values[index];
    const height = value > 0 ? Math.max(7, (value / max) * 100) : 3;
    const label = date === today ? 'اليوم' : new Intl.DateTimeFormat('ar-EG', { weekday: 'short', timeZone: 'UTC' }).format(new Date(`${date}T12:00:00Z`));
    return `<div class="chart-day" title="${escapeHTML(formatDate(date))}: ${escapeHTML(money(value))}"><span class="chart-day-amount">${value > 0 ? escapeHTML(numberFormat.format(Math.round(value))) : ''}</span><div class="chart-bar-wrap"><span class="chart-bar${date === today ? ' is-today' : ''}${value === 0 ? ' is-empty' : ''}" style="height:${height}%"></span></div><span class="chart-day-label">${escapeHTML(label)}</span></div>`;
  }).join('');
}

function renderCategoryBreakdown(container, monthKey, limit = Infinity) {
  if (!container) return;
  const items = categoryTotals(state.transactions, monthKey, state.categories, state.rates).slice(0, limit);
  if (!items.length) {
    container.innerHTML = '<div class="category-empty">سجّل مصروفاتك وهنا هتشوف توزيعها.</div>';
    return;
  }
  const max = Math.max(...items.map(item => item.amount), 1);
  container.innerHTML = items.map(item => {
    const core = LEGACY_CATEGORY_ALIASES.find(category => category.key === item.key);
    const color = core?.color || '#7ce0b3';
    return `<div class="category-row"><span class="category-name"><span class="category-emoji">${escapeHTML(getCategoryIcon(item.key))}</span><span>${escapeHTML(item.name)}</span></span><span class="category-meter"><span style="width:${Math.max(3, item.amount / max * 100)}%;--category-color:${color}"></span></span><strong class="category-amount">${escapeHTML(money(item.amount))}</strong></div>`;
  }).join('');
}

function renderTransactionRows(container, transactions) {
  if (!container) return;
  if (!transactions.length) {
    container.innerHTML = '<div class="empty-state">لسه مفيش معاملات هنا. ابدأ بإضافة أول حركة.</div>';
    return;
  }
  container.innerHTML = transactions.map(tx => {
    const type = tx.type === 'income' ? 'income' : tx.type === 'transfer' ? 'transfer' : isWithdrawal(tx) ? 'withdrawal' : 'expense';
    const categoryKey = getTransactionCategoryKey(tx);
    const counted = isWithdrawal(tx) && tx.countsAsExpense === true;
    const label = type === 'income' ? 'دخل' : type === 'transfer' ? 'تحويل' : type === 'withdrawal' ? (counted ? `سحب متكرر · محسوب في مصروف ${getCategoryName(categoryKey)}` : `سحب · ${getCategoryName(categoryKey)}`) : getCategoryName(categoryKey);
    const amount = toEGP(tx.amount, tx.currency, state.rates);
    const rawAmount = `${type === 'income' ? '+' : type === 'expense' || type === 'withdrawal' ? '−' : ''}${preciseFormat.format(Math.abs(Number(tx.amount) || 0))} ${escapeHTML(tx.currency || 'EGP')}`;
    const icon = type === 'income' ? '↙' : type === 'transfer' ? '⇄' : type === 'withdrawal' ? '↗' : getCategoryIcon(categoryKey);
    const fxNote = transferFxRowNote(tx);
    const id = escapeHTML(tx.id ?? '');
    return `<div class="tx-row"><span class="tx-icon">${escapeHTML(icon)}</span><span class="tx-main"><strong class="tx-title">${escapeHTML(tx.desc || label || 'حركة مالية')}</strong><small class="tx-meta">${escapeHTML(label)} · ${escapeHTML(formatDate(tx.date))}${fxNote ? ` · ${escapeHTML(fxNote)}` : ''}${tx.note ? ` · ${escapeHTML(tx.note)}` : ''}${tx.auto ? ' · <span class="auto-tag">تلقائي</span>' : ''}</small></span><span class="tx-side"><strong class="tx-amount${type === 'income' ? ' is-income' : type === 'expense' ? ' is-expense' : type === 'withdrawal' ? ' is-withdrawal' : ''}" title="${escapeHTML(money(amount))}">${rawAmount}</strong><span class="tx-actions"><button class="tx-action" type="button" data-action="edit-transaction" data-id="${id}" aria-label="تعديل"><span data-icon="edit"></span></button><button class="tx-action danger" type="button" data-action="delete-transaction" data-id="${id}" aria-label="حذف"><span data-icon="trash"></span></button></span></span></div>`;
  }).join('');
  injectIcons(container);
}

function renderRecentTransactions() {
  const month = byId('transactionMonth')?.value || 'all';
  const type = byId('transactionType')?.value || 'all';
  const needle = String(byId('transactionSearch')?.value || '').trim().toLocaleLowerCase();
  const filtered = [...state.transactions].filter(tx => {
    if (month !== 'all' && !String(tx.date || '').startsWith(month)) return false;
    if (type !== 'all' && tx.type !== type) return false;
    if (needle) {
      const haystack = `${tx.desc || ''} ${tx.note || ''} ${tx.type === 'income' ? '' : getCategoryName(getTransactionCategoryKey(tx))} ${tx.type || ''}`.toLocaleLowerCase();
      if (!haystack.includes(needle)) return false;
    }
    return true;
  }).sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')) || Number(b.id || 0) - Number(a.id || 0));
  byId('transactionCount').textContent = `${filtered.length} حركة`;
  renderTransactionRows(byId('transactionList'), filtered);
}

function renderTransactions() {
  updateMonthSelects();
  renderRecentTransactions();
}

/**
 * صفحة السحوبات: كل مبلغ خرج من محفظة على حاجة مش شهرية (لبس، مكملات...).
 * الأرقام هنا من withdrawalSummary. السحب بيتحسب في مصروف الشهر مرة واحدة،
 * وما بيدخلش في المصروف اليومي ولا في سقف أي فئة.
 */
function renderWithdrawals() {
  const month = currentMonthKey();
  const summary = withdrawalSummary({ transactions: state.transactions, monthKey: month, rates: state.rates });
  const strip = byId('withdrawalSummary');
  if (strip) {
    strip.innerHTML = `<div class="summary-stat"><span>سحوبات ${escapeHTML(formatMonth(month))}</span><strong>${escapeHTML(money(summary.monthTotal))}</strong></div><div class="summary-stat"><span>إجمالي السحوبات</span><strong>${escapeHTML(money(summary.total))}</strong></div><div class="summary-stat"><span>عدد السحوبات</span><strong>${summary.count}</strong></div>`;
  }
  const monthLabel = byId('withdrawalMonthLabel');
  if (monthLabel) monthLabel.textContent = summary.monthCount ? `${summary.monthCount} سحب الشهر ده` : 'مفيش سحوبات الشهر ده';
  const container = byId('withdrawalList');
  if (!container) return;
  const rows = state.transactions.filter(isWithdrawal)
    .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')) || Number(b.id || 0) - Number(a.id || 0));
  if (!rows.length) {
    container.innerHTML = '<div class="empty-state">لسه مفيش سحوبات. أول حاجة بتشتريها مرة واحدة — لبس أو مكملات — سجّلها هنا: هتقل من المحفظة من غير ما تلمس مصاريف الشهر.</div>';
    return;
  }
  container.innerHTML = rows.map(tx => {
    const categoryKey = getTransactionCategoryKey(tx);
    const category = getCategory(categoryKey, state.categories);
    const wallet = state.wallets.find(item => String(item.key) === String(tx.wallet));
    const counted = tx.countsAsExpense === true;
    const meta = [category?.name || 'سحب', wallet?.name || '', formatDate(tx.date), counted ? `سحب متكرر محسوب في مصروف ${category?.name || 'الفئة'}` : '', tx.note].filter(Boolean).join(' · ');
    const amount = `${preciseFormat.format(Math.abs(Number(tx.amount) || 0))} ${escapeHTML(tx.currency || 'EGP')}`;
    const id = escapeHTML(tx.id ?? '');
    return `<div class="tx-row"><span class="tx-icon">${escapeHTML(category?.icon || '🛍️')}</span><span class="tx-main"><strong class="tx-title">${escapeHTML(tx.desc || category?.name || 'سحب')}</strong><small class="tx-meta">${escapeHTML(meta)}</small></span><span class="tx-side"><strong class="tx-amount is-withdrawal" title="${escapeHTML(money(toEGP(tx.amount, tx.currency, state.rates)))}">−${amount}</strong><span class="tx-actions"><button class="tx-action" type="button" data-action="edit-transaction" data-id="${id}" aria-label="تعديل"><span data-icon="edit"></span></button><button class="tx-action danger" type="button" data-action="delete-transaction" data-id="${id}" aria-label="حذف"><span data-icon="trash"></span></button></span></span></div>`;
  }).join('');
  injectIcons(container);
}

function renderBudget() {
  const month = currentMonthKey();
  const metric = monthMetrics(month);
  const rollover = dailyRollover(month);
  const week = weeklyRollover(month).current;
  const values = getCoreBudgetMap({ coreBudget: state.coreBudget, budget: state.budget, categories: state.categories });
  // كل الفئات بتظهر هنا، عشان أي فئة تقدر تاخد سقف. الأساسية بس هي اللي بتدخل في ميزانية اليوم.
  const rows = getCategories(state.categories);
  const spent = categorySpendingMap(month);
  const list = byId('budgetCategoryList');
  if (list) {
    list.innerHTML = rows.length
      ? rows.map(category => {
        const limit = Number(values[category.key]) || 0;
        const used = Number(spent[category.key]) || 0;
        const remain = limit - used;
        const status = categoryCapStatus({ cap: limit, spent: used });
        const tone = status.level === 'over' ? 'is-danger' : status.level === 'near' ? 'is-warning' : '';
        const tag = category.essential === true ? '' : '<span class="budget-tag">مش أساسية</span>';
        const figures = `صرفت ${escapeHTML(money(used))} · ${limit > 0 ? (remain >= 0 ? `باقي ${escapeHTML(money(remain))}` : `زيادة ${escapeHTML(money(Math.abs(remain)))}`) : 'من غير مخصص'}`;
        return `<div class="budget-category-row"><div class="budget-category-info"><span class="category-emoji">${escapeHTML(category.icon || '🧾')}</span><span class="budget-category-copy"><strong>${escapeHTML(category.name)}${tag}</strong><small class="${tone}">${figures}</small></span></div><label class="budget-input-wrap"><span>ج.م</span><input type="number" min="0" step="50" inputmode="decimal" data-budget-key="${escapeHTML(category.key)}" value="${limit}" aria-label="مخصص ${escapeHTML(category.name)} الشهري"></label></div>`;
      }).join('')
      : '<div class="category-empty">ضيف فئة من صفحة الفئات وحددها كأساسية عشان تحدد مخصصها الشهري.</div>';
  }
  const total = rollover.monthlyTotal;
  byId('coreBudgetTotal').textContent = money(total);
  byId('allBudgetTotal').textContent = money(totalBudgetedCaps(values));
  byId('budgetDailyPreview').textContent = total > 0 ? money(rollover.dailyAllowance) : '—';
  byId('budgetMonthLabel').textContent = formatMonth(month);
  byId('budgetMonthlyPlan').textContent = metric.hasExpectedMonthly ? money(metric.expectedMonthly) : '—';
  const hasPlan = metric.hasExpectedMonthly;
  byId('budgetMonthlyRemaining').textContent = hasPlan ? money(metric.monthlyRemaining) : '—';
  byId('budgetMonthlyRemaining').classList.toggle('is-negative', hasPlan && metric.monthlyRemaining < 0);
  byId('budgetMonthlySpent').textContent = money(metric.expenses);
  byId('budgetDailyRemaining').textContent = rollover.hasDailyBudget ? money(rollover.remainingToday) : '—';
  byId('budgetDailyRemaining').classList.toggle('is-negative', rollover.hasDailyBudget && rollover.remainingToday < 0);
  byId('budgetDailyDetail').textContent = dailyResultCopy(rollover, money);
  byId('budgetDailyAllowance').textContent = money(rollover.dailyAllowance);
  byId('budgetDailySpentToday').textContent = money(rollover.essentialSpentToday);
  byId('budgetDailyAllToday').textContent = money(rollover.allSpentToday);
  byId('budgetWeekLine').textContent = weeklyLineCopy(week, money);
  const todayRatio = byId('budgetTodayProgress');
  todayRatio.style.width = `${Math.max(rollover.todayProgress > 0 ? 3 : 0, Math.min(100, rollover.todayProgress * 100))}%`;
  todayRatio.style.background = rollover.remainingToday < 0 ? 'linear-gradient(90deg,var(--danger),rgba(var(--danger-rgb),.55))' : '';
  renderBudgetSpending(month, spent, values);
  renderTodayExpectation();
}

function renderBudgetSpending(month, spent, limits) {
  const target = byId('budgetSpentList');
  if (!target) return;
  target.innerHTML = getBudgetCategories(state.categories, limits).map(category => {
    const limit = Number(limits[category.key]) || 0;
    const amount = Number(spent[category.key]) || 0;
    const ratio = limit > 0 ? amount / limit : 0;
    const color = ratio > 1 ? 'var(--danger)' : category.color;
    const remain = limit - amount;
    return `<div class="budget-spent-row"><span class="budget-spent-name"><span class="category-emoji">${escapeHTML(category.icon || '🧾')}</span>${escapeHTML(category.name)}</span><span class="category-meter"><span style="width:${Math.max(amount > 0 ? 3 : 0, Math.min(100, ratio * 100))}%;--category-color:${escapeHTML(color)}"></span></span><span class="budget-spent-values"><strong>${escapeHTML(money(amount))}</strong> / ${limit > 0 ? escapeHTML(money(limit)) : 'بدون حد'}${limit > 0 ? ` · ${remain >= 0 ? 'باقي' : 'زيادة'} ${escapeHTML(money(Math.abs(remain)))}` : ''}</span></div>`;
  }).join('');
}

function renderGoalPreview() {
  const goals = (state.goals || []).filter(goal => !goal.achieved && !goal.archived).slice(0, 3);
  const target = byId('dashboardGoals');
  if (!goals.length) {
    target.innerHTML = '<div class="category-empty">حدد هدف ادخار بسيط وابدأ تتابع تقدمك.</div>';
    return;
  }
  target.innerHTML = goals.map(goal => {
    const ratio = Number(goal.target) > 0 ? Math.min(100, (Number(goal.saved) || 0) / Number(goal.target) * 100) : 0;
    return `<div class="goal-preview-row"><div class="goal-preview-head"><span>${escapeHTML(goal.name || 'هدف ادخار')}</span><strong>${Math.round(ratio)}%</strong></div><div class="meter-track"><span style="width:${ratio}%"></span></div><div class="goal-preview-head"><span>${escapeHTML(money(goal.saved || 0))}</span><span>من ${escapeHTML(money(goal.target || 0))}</span></div></div>`;
  }).join('');
}

function renderGoals() {
  const entries = (state.goals || []).map((goal, index) => ({ goal, index }));
  // الحاجات اللي اتشريت من السلة بتتحفظ كأهداف مؤرشفة: سجلها موجود، بس مش بتدخل في الإجماليات.
  const active = entries.filter(entry => !entry.goal.archived);
  const archived = entries.filter(entry => entry.goal.archived);
  const savedTotal = active.reduce((sum, entry) => sum + (Number(entry.goal.saved) || 0), 0);
  const targetTotal = active.reduce((sum, entry) => sum + (Number(entry.goal.target) || 0), 0);
  byId('goalActiveCount').textContent = String(active.filter(entry => !entry.goal.achieved).length);
  byId('goalSavedTotal').textContent = money(savedTotal);
  byId('goalTargetTotal').textContent = money(targetTotal);
  renderGoalAnalytics();
  const grid = byId('goalGrid');
  if (!active.length && !archived.length) {
    grid.innerHTML = '<div class="panel empty-state" style="grid-column:1/-1">مفيش أهداف لسه. ابدأ بهدف صغير وواضح — حتى لو مبلغ بسيط.</div>';
    return;
  }
  if (archived.length) {
    // المكتمل تحت في قسم لوحده، عشان مايتلخبطش مع الأهداف اللي لسه شغالة.
    grid.innerHTML = `${active.map(goalCardMarkup).join('')}<div class="goal-section-heading">مكتمل (${archived.length})</div>${archived.map(goalCardMarkup).join('')}`;
  } else {
    grid.innerHTML = active.map(goalCardMarkup).join('');
  }
  injectIcons(grid);
}

/** كارت الهدف. نفس الشكل للحاجة اللي جت من سلة المشتريات، بس مع سطر «تم الشراء» لو اتشريت. */
function goalCardMarkup({ goal, index }) {
  const target = Number(goal.target) || 0;
  const saved = Number(goal.saved) || 0;
  const ratio = target > 0 ? Math.min(100, saved / target * 100) : 0;
  const remaining = Math.max(0, target - saved);
  const date = goal.deadline || goal.date;
  const wallet = goal.wallet ? walletFor(goal.wallet) : null;
  const linked = goalLinkedSaved(goal);
  const walletNote = wallet
    ? `<p class="goal-wallet-note">بيتدخر من «${escapeHTML(wallet.name || 'محفظتك')}»${linked > 0 ? ` · ${escapeHTML(money(linked))} مخصومة من رصيدها` : ''}</p>`
    : '';
  const itemNote = goal.item ? `<p class="goal-wallet-note">البند في التحليلات: «${escapeHTML(goal.item)}»</p>` : '';
  const noteLine = goal.note ? `<p class="goal-wallet-note">${escapeHTML(goal.note)}</p>` : '';
  // هدف وصل للمبلغ كامل ولسه مفتوح: زرار واضح يسأله اشتريت ولا لسه.
  const reachedTarget = !goal.archived && target > 0 && saved + 0.0001 >= target;
  const saveButton = goal.archived ? '' : `<button class="tx-action" type="button" data-action="save-to-goal" data-index="${index}" aria-label="أضف مبلغ للهدف"><span data-icon="plus"></span></button>`;
  const askCta = reachedTarget
    ? `<button class="goal-ask-cta" type="button" data-action="ask-goal-bought" data-index="${index}">وصلت للمبلغ — اشتريت الحاجة؟</button>`
    : '';
  const actions = `<span class="goal-card-actions">${saveButton}<button class="tx-action" type="button" data-action="edit-goal" data-index="${index}" aria-label="تعديل الهدف"><span data-icon="edit"></span></button><button class="tx-action danger" type="button" data-action="delete-goal" data-index="${index}" aria-label="حذف الهدف"><span data-icon="trash"></span></button></span>`;
  const isDone = Boolean(goal.done);
  const doneDate = goal.doneAt || '';
  const deadlineText = goal.archived
    ? isDone
      ? `خلص الهدف${doneDate ? ` · ${escapeHTML(formatDate(doneDate))}` : ''}`
      : `اتشريت${date ? ` · ${escapeHTML(formatDate(date))}` : ''}`
    : date ? `الموعد ${escapeHTML(formatDate(date))}` : 'موعدك مفتوح — استمر';
  const head = `<div class="goal-card-top"><div class="goal-card-title"><span class="goal-icon">${escapeHTML(goal.icon || '🎯')}</span><span><h3>${escapeHTML(goal.name || 'هدف ادخار')}</h3><p class="goal-deadline">${deadlineText}</p></span></div>${actions}</div>`;
  if (goal.archived) {
    return `<article class="goal-card is-archived${isDone ? ' is-done' : ''}">${head}<div class="goal-card-foot"><span>${target > 0 ? `المبلغ ${escapeHTML(money(target))}` : 'من غير مبلغ'}</span><span class="subtle-tag">${isDone ? 'خلص الهدف ✓' : 'تم الشراء'}</span></div>${noteLine}</article>`;
  }
  const progress = target > 0
    ? `<div class="goal-progress-caption"><span>المدخر <strong>${escapeHTML(money(saved))}</strong></span><strong>${Math.round(ratio)}%</strong></div><div class="meter-track"><span style="width:${ratio}%"></span></div><div class="goal-card-foot"><span>المتبقي ${escapeHTML(money(remaining))}</span><span>من ${escapeHTML(money(target))}</span></div>`
    : '<p class="goal-wallet-note">مفيش مبلغ مستهدف لسه — افتح الهدف وحدد المبلغ اللي محتاجه.</p>';
  return `<article class="goal-card">${head}${progress}${askCta}${walletNote}${itemNote}${noteLine}</article>`;
}

/** مصروفات الشهر بالجنيه ومعاها اسم الفئة، عشان التحليلات تقارن المدخر بالمصروف. */
function goalSpendingRows() {
  return (state.transactions || [])
    .filter(tx => (tx.type || 'expense') === 'expense' && !isWithdrawal(tx))
    .map(tx => ({
      desc: tx.desc || '',
      category: getCategoryName(getTransactionCategoryKey(tx)),
      amountEGP: toEGP(tx.amount, tx.currency, state.rates),
      date: String(tx.date || ''),
    }));
}

/** صيغة العدد بالعربي: هدف واحد، هدفين، ٣ أهداف، ١١ هدف — عشان الكلام يبان طبيعي. */
function goalCountText(count) {
  const n = Number(count) || 0;
  if (n === 1) return 'هدف واحد';
  if (n === 2) return 'هدفين';
  if (n >= 3 && n <= 10) return `${n} أهداف`;
  return `${n} هدف`;
}

function activeGoalsText(count) {
  const n = Number(count) || 0;
  if (n === 1) return 'هدف واحد نشط';
  if (n === 2) return 'هدفين نشطين';
  if (n >= 3 && n <= 10) return `${n} أهداف نشطة`;
  return `${n} هدف نشط`;
}

function overdueGoalsText(count) {
  const n = Number(count) || 0;
  if (n === 1) return 'هدف واحد فات موعده';
  if (n === 2) return 'هدفين فات موعدهم';
  if (n >= 3 && n <= 10) return `${n} أهداف فات موعدهم`;
  return `${n} هدف فات موعدهم`;
}

function goalsWithDeadlineText(count) {
  const n = Number(count) || 0;
  if (n === 1) return 'هدف واحد بموعد';
  if (n === 2) return 'هدفين بموعد';
  if (n >= 3 && n <= 10) return `${n} أهداف بموعد`;
  return `${n} هدف بموعد`;
}

function monthsText(months) {
  const n = Number(months) || 0;
  if (n === 1) return 'شهر واحد';
  if (n === 2) return 'شهرين';
  if (n >= 3 && n <= 10) return `${n} شهور`;
  return `${n} شهر`;
}

/**
 * تحليلات أهداف الادخار: الإجمالي المطلوب، المطلوب تحوشه الشهر ده لكل هدف حسب موعده،
 * ومقارنة تراكمية لكل بند بين اللي ادخرته واللي صرفته عليه.
 */
function renderGoalAnalytics() {
  const stats = byId('goalAnalyticsStats');
  const rowsBox = byId('goalAnalyticsRows');
  const itemsBox = byId('goalAnalyticsItems');
  if (!stats || !rowsBox || !itemsBox) return;
  // كل الأهداف بتدخل التحليلات، حتى اللي خلصت واتحفظت في المكتمل: أرقامها سجل،
  // ومكانش منطقي إن الصفحة تفضل فاضية لما كل الأهداف تخلص.
  const analysis = goalAnalytics({
    goals: (state.goals || []),
    transactions: goalSpendingRows(),
    today: getCairoDate(),
    month: currentMonthKey(),
  });
  const totals = analysis.totals;
  const noteParts = [
    totals.active ? activeGoalsText(totals.active) : (analysis.rows.length ? 'مفيش أهداف مفتوحة' : ''),
    totals.overdue ? overdueGoalsText(totals.overdue) : '',
    totals.done ? `${totals.done} ${totals.done === 1 ? 'هدف خلص' : 'أهداف خلصت'}` : '',
  ].filter(Boolean);
  byId('goalAnalyticsNote').textContent = noteParts.join(' · ');

  stats.innerHTML = `
    <div><span>${totals.active ? 'محتاج تجمّعه كله' : 'مفيش أهداف مفتوحة'}</span><strong>${escapeHTML(money(totals.remaining))}</strong><small>${escapeHTML(money(totals.saved))} مدخر من ${escapeHTML(money(totals.target))}</small></div>
    <div><span>تحوش الشهر ده</span><strong>${escapeHTML(money(totals.monthly))}</strong><small>${totals.monthlyCount ? `موزعة على ${goalsWithDeadlineText(totals.monthlyCount)}` : 'حدد مواعيد الأهداف'}</small></div>
    <div><span>أهداف خلصت</span><strong>${totals.achieved}</strong><small>من إجمالي ${goalCountText(analysis.rows.length)}</small></div>
    <div><span>أهداف فات موعدها</span><strong>${totals.overdue}</strong><small>${totals.overdue ? 'المتبقي مطلوب حالاً' : 'مفيش تأخير'}</small></div>`;

  rowsBox.innerHTML = analysis.rows.length
    ? analysis.rows.map(row => {
      const deadlineText = row.done
        ? `خلص الهدف${row.doneAt ? ` · ${formatDate(row.doneAt)}` : ''}`
        : row.achieved
          // هدف وصل للمبلغ ولسه مفتوح: مفيش «فاضل كام شهر»، هو خلص خلاص.
          ? (row.deadline ? `الموعد ${formatDate(row.deadline)} · وصلت للمبلغ` : 'وصلت للمبلغ من غير موعد')
          : row.deadline
            ? `${row.overdue ? 'فات موعده' : 'الموعد'} ${formatDate(row.deadline)}${row.months ? ` · فاضل ${monthsText(row.months)}` : ''}`
            : 'بدون موعد — المتبقي كله من غير خطة شهرية';
      const monthlyText = row.achieved ? 'خلص' : row.monthly > 0 ? money(row.monthly) : 'حدد موعد';
      return `<div class="goal-analytics-row${row.overdue ? ' is-overdue' : ''}${row.done ? ' is-done' : ''}"><div class="gar-name"><strong>${escapeHTML(row.name)}</strong><span>${escapeHTML(deadlineText)}${row.item ? ` · بند «${escapeHTML(row.item)}»` : ''}</span></div><div class="gar-num"><span>متبقي</span><strong>${escapeHTML(money(row.remaining))}</strong></div><div class="gar-num"><span>الشهر ده</span><strong>${escapeHTML(monthlyText)}</strong></div></div>`;
    }).join('')
    : '<div class="category-empty">مفيش أهداف لسه — اضغط «هدف جديد» من فوق، وهنا هتشوف المطلوب تحوشه الشهر ده وكل هدف مع موعده.</div>';

  itemsBox.innerHTML = analysis.items.length
    ? analysis.items.map(item => {
      const foot = [
        goalCountText(item.goals),
        item.monthly > 0 ? `تحوش الشهر ده ${money(item.monthly)}` : '',
        item.spentTotal > 0 ? `الفرق ${money(item.difference, { sign: true })}` : 'مفيش صرف متسجل على البند ده',
      ].filter(Boolean).join(' · ');
      return `<div class="goal-analytics-item"><div class="gai-head"><strong>${escapeHTML(item.label)}</strong><span class="gai-diff ${item.difference >= 0 ? 'is-up' : 'is-down'}">${escapeHTML(money(item.difference, { sign: true }))}</span></div><div class="gai-nums"><span>ادخرت <strong>${escapeHTML(money(item.saved))}</strong></span><span>صرفت الشهر ده <strong>${escapeHTML(money(item.spentMonth))}</strong></span><span>صرفت كله <strong>${escapeHTML(money(item.spentTotal))}</strong></span></div><div class="meter-track"><span style="width:${Math.max(2, item.ratio)}%"></span></div><p class="gai-foot">${escapeHTML(foot)}</p></div>`;
    }).join('')
    : '<div class="category-empty">ضيف هدف، وهنا هتشوف لكل بند ادخرت له قد إيه وصرفت عليه قد إيه.</div>';
}

function renderAnalytics() {
  updateMonthSelects();
  const select = byId('analyticsMonth');
  const month = select?.value || currentMonthKey();
  const body = byId('insightsBody');
  if (!body) return;
  const analysis = buildInsights({
    state,
    monthKey: month,
    today: getCairoDate(),
    categoryName: getCategoryName,
    categoryIcon: getCategoryIcon,
  });
  body.innerHTML = renderInsightsPage(analysis, {
    money: (value, options) => money(value, options),
    percent,
    monthLabel: formatMonth,
    dateLabel: formatDate,
    wide: window.innerWidth >= 720,
  });
}

/**
 * تلميح الأرقام على الرسومات: أي عنصر في الرسومات عليه data-tip بيظهر رقمه
 * لما تقف عليه بالماوس أو تلمسه بالإصبع. الأرقام نفسها جاية من insights.js،
 * وده بس الطبقة اللي بتعرضها جنب المكان اللي انت عليه.
 * التلميح بيتحط جوه نفس الكارت اللي فيه الرسم، مش في الشاشة، عشان مايتصادمش
 * مع أي حاجة فوق الصفحة ويفضل مقروء على الموبايل.
 */
function initChartTooltips() {
  const host = byId('insightsBody');
  if (!host || host.dataset.chartTipReady === '1') return;
  host.dataset.chartTipReady = '1';
  let hideTimer = 0;
  let tip = null;
  // التلميح بيتعمل جوه نفس الكارت اللي فيه الرسم. لو الرسم اتغيّر أو الكارت اتعاد
  // رسمه، بنعمل عنصر جديد بدل ما ننقل القديم.
  const tipIn = holder => {
    if (tip && tip.parentElement === holder && tip.isConnected) return tip;
    if (tip) tip.remove();
    tip = document.createElement('div');
    tip.className = 'chart-tip';
    tip.setAttribute('role', 'status');
    holder.appendChild(tip);
    return tip;
  };
  const hide = () => {
    clearTimeout(hideTimer);
    if (tip) tip.remove();
    tip = null;
  };
  const show = (target, x, y) => {
    const text = target.getAttribute('data-tip');
    if (!text) return;
    const holder = target.closest('.ins-chart, .ins-donut, .ins-alloc-bar, .ins-panel') || host;
    const node = tipIn(holder);
    clearTimeout(hideTimer);
    if (node.textContent !== text) node.textContent = text;
    const frame = holder.getBoundingClientRect();
    const box = node.getBoundingClientRect();
    const pad = 4;
    let left = x - frame.left - box.width / 2;
    left = Math.max(pad, Math.min(frame.width - box.width - pad, left));
    let top = y - frame.top - box.height - 12;
    if (top < pad) top = y - frame.top + 16;
    node.style.left = `${Math.round(left)}px`;
    node.style.top = `${Math.round(top)}px`;
  };
  const scheduleHide = (delay = 2800) => {
    clearTimeout(hideTimer);
    hideTimer = setTimeout(hide, delay);
  };
  const targetOf = event => (event.target.closest ? event.target.closest('[data-tip]') : null);
  host.addEventListener('pointerover', event => {
    if (event.pointerType === 'touch') return;
    const target = targetOf(event);
    if (target) show(target, event.clientX, event.clientY);
  });
  host.addEventListener('pointermove', event => {
    if (event.pointerType === 'touch') return;
    const target = targetOf(event);
    if (target) show(target, event.clientX, event.clientY);
    else hide();
  });
  host.addEventListener('pointerdown', event => {
    const target = targetOf(event);
    if (!target) {
      hide();
      return;
    }
    show(target, event.clientX, event.clientY);
    scheduleHide();
  });
  host.addEventListener('pointerleave', hide);
  window.addEventListener('scroll', hide, { passive: true });
  window.addEventListener('resize', hide);
}

function renderSettings() {
  const name = String(state.profile?.name || '').trim();
  if (document.activeElement !== byId('profileNameInput')) byId('profileNameInput').value = name;
  byId('profileAvatar').textContent = name ? name[0] : 'م';
  byId('profileNameSide').textContent = name || 'دفترك المالي';
  if (document.activeElement !== byId('sheetsUrlInput')) byId('sheetsUrlInput').value = state.sheets?.url || SHEETS_HARDCODED_URL;
  byId('localDataCount').textContent = `${state.transactions.length} معاملة · ${state.goals.length} هدف`;
  const rateInput = byId('usdRateInput');
  if (rateInput && document.activeElement !== rateInput) rateInput.value = String(normalizeUsdRate(state.rates?.USD));
  const rateStatus = byId('usdRateStatus');
  if (rateStatus) rateStatus.textContent = `الدولار = ${money(normalizeUsdRate(state.rates?.USD), { precise: true })} في كل التحويلات`;
  const fxRatesStatus = byId('fxRatesStatus');
  if (fxRatesStatus) {
    const cross = state.rates?.auto?.cross || {};
    const parts = FX_CASH_CURRENCIES.filter(item => item.code !== 'USD').map(item => {
      const rate = Number(cross[item.code]);
      return rate > 0 ? `1 ${item.short} = ${money(rate, { precise: true })}` : `${item.short}: السعر لسه ما وصلش`;
    });
    fxRatesStatus.textContent = parts.join(' · ');
  }
  const autoStatus = byId('usdRateAutoStatus');
  if (autoStatus) autoStatus.textContent = usdRateAutoCopy();
  const clearManualBtn = byId('clearUsdRateManualBtn');
  if (clearManualBtn) clearManualBtn.hidden = !state.rates?.manual;
  const refreshRateBtn = byId('refreshUsdRateBtn');
  if (refreshRateBtn) refreshRateBtn.disabled = !hasAccessKey();
  const spreadInput = byId('airtmSpreadInput');
  if (spreadInput && document.activeElement !== spreadInput) spreadInput.value = String(normalizeAirtmSpread(state.rates?.airtmSpread));
  const spreadStatus = byId('airtmSpreadStatus');
  if (spreadStatus) spreadStatus.textContent = `Airtm = ${money(walletUsdRate({ type: 'airtm' }, state.rates), { precise: true })} للدولار (الدولار ناقص ${preciseFormat.format(normalizeAirtmSpread(state.rates?.airtmSpread))})`;
  const last = localStorage.getItem(LAST_SYNC_KEY);
  byId('syncSettingsStatus').textContent = last ? formatSyncTime(last) : (readOutbox() ? 'في انتظار الإرسال' : 'لم تتم المزامنة بعد');
  const keyStatus = byId('accessKeyStatus');
  if (keyStatus) {
    keyStatus.textContent = hasAccessKey()
      ? 'المفتاح متسجل على الجهاز ده'
      : 'مفيش مفتاح على الجهاز — المزامنة موقوفة لحد ما تكتبه';
  }
  const changeKeyLabel = byId('changeKeyLabel');
  if (changeKeyLabel) changeKeyLabel.textContent = hasAccessKey() ? 'تغيير المفتاح' : 'اكتب مفتاح الوصول';
}

function renderAll() {
  updateMonthSelects();
  renderDashboard();
  renderTransactions();
  renderWithdrawals();
  renderBudget();
  renderGoals();
  renderAnalytics();
  renderSettings();
  extended?.renderAll();
}

function saveLocalState() {
  state.profile = state.profile || {};
  state.profile.monthlyExpensePlans = { ...(state.monthlyPlans || {}) };
  try {
    localStorage.setItem(LEGACY_STORAGE_KEY, JSON.stringify(state));
    setConnection(navigator.onLine ? 'محفوظ على جهازك' : 'محفوظ محلياً — بدون إنترنت', navigator.onLine ? 'good' : 'bad');
    return true;
  } catch (error) {
    setConnection('مساحة الحفظ ممتلئة', 'bad');
    toast('تعذر الحفظ على الجهاز. صدّر نسخة وامسح بيانات قديمة.', 'error');
    return false;
  }
}

function clientId() {
  let value = localStorage.getItem(CLIENT_ID_KEY);
  if (!value) {
    value = globalThis.crypto?.randomUUID?.() || `device-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    localStorage.setItem(CLIENT_ID_KEY, value);
  }
  return value;
}

/* حماية من مزامنة قديمة بتمسح حركات: بنفتكر عدد حركات آخر نسخة شوفناها على
   الشيت، ونسأل قبل أي إرسال بيقلل الرقم ده. والسيرفر كمان بيرفض النقص ده. */
let shrinkAllowed = false;

function knownRemoteTxCount() {
  try {
    const value = localStorage.getItem(REMOTE_TX_KEY);
    return value === null || value === '' ? null : Number(value);
  } catch { return null; }
}

function rememberRemoteTxCount(count) {
  const value = Number(count);
  if (!Number.isFinite(value) || value < 0) return;
  try { localStorage.setItem(REMOTE_TX_KEY, String(value)); } catch { /* مش مهم */ }
}

/* صفوف الميزانية اللي بتتكتب في الشيت: نفس فئات صفحة الميزانية بمخصصاتها الحقيقية،
   عشان تبويب «الميزانية الشهرية» يفضل مطابق للتطبيق بعد كل مزامنة، ومفيش صفوف
   للفئات القديمة اللي اتمسحت. */
function updateLegacyBudgetRows() {
  const existing = Array.isArray(state.budget) ? state.budget : [];
  const values = getCoreBudgetMap({ coreBudget: state.coreBudget, budget: existing, categories: state.categories });
  const spent = categorySpendingMap(currentMonthKey());
  const keyOf = row => String(row?.catKey || row?.cat || row?.category || '');
  state.budget = getBudgetCategories(state.categories, values).map(category => {
    const old = existing.find(row => keyOf(row) === category.key) || {};
    const amount = Math.max(0, Number(values[category.key]) || 0);
    // «المنصرف» بيروح للشيت كمان، عشان ملخص الشيت ميوريش صفر جنب الميزانية.
    const used = Math.round((Number(spent[category.key]) || 0) * 100) / 100;
    return { ...old, catKey: category.key, cat: category.name, icon: category.icon || old.icon || '🧾',
      color: category.color || old.color || '#7ce0b3', limit: amount, total: amount, spent: used };
  });
}

function buildPayload(revision = null) {
  updateLegacyBudgetRows();
  const flatDebts = [
    ...(Array.isArray(state.debts?.owe) ? state.debts.owe.map(debt => ({ ...debt, dir: 'owe' })) : []),
    ...(Array.isArray(state.debts?.lent) ? state.debts.lent.map(debt => ({ ...debt, dir: 'lent' })) : []),
  ];
  const categorySplit = splitCategoriesForSheet(state.categories);
  const payload = {
    ...state,
    transactions: state.transactions,
    wallets: state.wallets,
    debts: flatDebts,
    goals: state.goals,
    investments: state.investments,
    weeklyBudgets: state.weeklyBudgets || [],
    budget: state.budget || [],
    profile: { ...(state.profile || {}), monthlyExpensePlans: { ...(state.monthlyPlans || {}) } },
    rates: { ...(state.rates || {}), USD: normalizeUsdRate(state.rates?.USD) },
    categories: categorySplit.live,
    hiddenCategories: categorySplit.deleted,
    shoppingList: state.shoppingList || [],
    monthlyPlans: { ...(state.monthlyPlans || {}) },
    coreBudget: { ...(state.coreBudget || {}) },
    exportedAt: new Date().toISOString(),
  };
  if (revision) payload.sync = { clientId: revision.clientId, revision: revision.revision, requestId: revision.requestId, changedAt: revision.changedAt, basedOn: remoteBaseline(), allowShrink: shrinkAllowed === true };
  shrinkAllowed = false;
  return payload;
}

function readOutbox() {
  return syncQueue ? syncQueue.pending() : safeRead(OUTBOX_KEY, null);
}

function queueSync() {
  if (!syncQueue) return;
  const remoteCount = knownRemoteTxCount();
  const localCount = Array.isArray(state.transactions) ? state.transactions.length : 0;
  if (remoteCount !== null && localCount < remoteCount && !shrinkAllowed) {
    const lost = remoteCount - localCount;
    const ok = window.confirm(`على الشيت ${remoteCount} حركة، والجهاز ده فيه ${localCount}. لو بعت من هنا هيمسح ${lost} حركة من الشيت.\n\nتحب تبعت برضه؟`);
    if (!ok) {
      toast('ما بعتتش — بيانات الشيت زي ما هي.', 'warning');
      return;
    }
    shrinkAllowed = true;
  }
  try { syncQueue.enqueue(); }
  catch { setConnection('تعذر حفظ قائمة المزامنة — بياناتك المحلية لم تتغير', 'bad'); }
}

function commitChanges(message = 'تم الحفظ') {
  if (!saveLocalState()) return false;
  renderAll();
  queueSync();
  if (message) toast(message);
  return true;
}

function appendAction(url, action, extra = {}) {
  const target = new URL(url);
  target.searchParams.set('action', action);
  Object.entries(extra).forEach(([key, value]) => target.searchParams.set(key, String(value)));
  // كل طلب بياخد مفتاح الوصول بتاع الجهاز، إلا لو الطلب حدد مفتاح بنفسه (وقت التجربة قبل الحفظ).
  if (extra.key === undefined) {
    const key = storedAccessKey();
    if (key) target.searchParams.set('key', key);
  }
  return target.toString();
}

function jsonp(url, timeoutMs = 9000) {
  return new Promise((resolve, reject) => {
    const callbackName = '__floosi_cb__';
    const old = document.getElementById('floosiJsonpScript');
    if (old) old.remove();
    let settled = false;
    const script = document.createElement('script');
    script.id = 'floosiJsonpScript';
    script.async = true;
    const timeout = setTimeout(() => finish(new Error('انتهت مهلة قراءة Google Sheets')), timeoutMs);
    function cleanup() {
      clearTimeout(timeout);
      script.remove();
      try { delete window[callbackName]; } catch { window[callbackName] = undefined; }
    }
    function finish(error, value) {
      if (settled) return;
      settled = true;
      cleanup();
      if (error) reject(error); else resolve(value);
    }
    window[callbackName] = value => finish(null, value);
    script.onerror = () => finish(new Error('تعذر تحميل رد Google Apps Script'));
    script.src = url;
    document.head.append(script);
  });
}

/* ══════════════════════════════════════════════════════════════════
   بوابة مفتاح الوصول: السكريبت بيرفض أي طلب من غير مفتاح، فالجهاز اللي لسه
   معهوش مفتاح بيطلب من المستخدم يكتبه مرة واحدة، وبيحفظه لو السكريبت قبله.
   لو المفتاح اتغير من ناحية الشيت، البوابة بتفتح تاني وتطلب الجديد.
   ══════════════════════════════════════════════════════════════════ */
let keyGateBusy = false;
let keyGateOpen = false;
let keyGateWelcomeNote = '';

/* صفحة المفتاح ليها تلات أشكال بنفس العناصر ونفس السلوك، الكلام بس هو اللي بيتغير:
   أول مرة (ترحيب)، والسكريبت اللي رفض المفتاح، وتغيير المفتاح من الإعدادات. */
const KEY_GATE_COPY = {
  welcome: {
    eyebrow: 'أهلاً بيك',
    title: 'فلوسك كلها في مكان واحد',
    lead: 'مصاريفك وميزانيتك وادخارك قدامك على طول. حاجة واحدة بس وندخل سوا.',
    cta: 'ادخل على فلوسي',
  },
  refused: {
    eyebrow: 'قفل السكريبت',
    title: 'مفتاح الوصول',
    lead: 'اكتب مفتاح الوصول الجديد عشان المزامنة ترجع.',
    cta: 'جرّب المفتاح',
  },
  update: {
    eyebrow: 'مفتاح الوصول',
    title: 'مفتاح الوصول',
    lead: 'المفتاح اللي بيفتح المزامنة مع الشيت. بيتحفظ على الجهاز ده بس.',
    cta: 'احفظ المفتاح',
  },
};

function paintKeyGate({ refused, mode }) {
  const gate = byId('keyGate');
  if (!gate) return;
  gate.classList.toggle('is-refused', refused);
  const copy = KEY_GATE_COPY[mode] || KEY_GATE_COPY.welcome;
  const eyebrow = byId('keyGateEyebrow');
  if (eyebrow) eyebrow.textContent = copy.eyebrow;
  const title = byId('keyGateTitle');
  if (title) title.textContent = copy.title;
  const lead = byId('keyGateLead');
  if (lead) lead.textContent = copy.lead;
  const cta = byId('keyGateSubmit');
  if (cta) cta.textContent = copy.cta;
}

function setKeyGateStatus(message, mode = '') {
  const status = byId('keyGateStatus');
  if (!status) return;
  status.textContent = message || '';
  status.className = 'key-gate-status' + (mode ? ` is-${mode}` : '');
}

function openKeyGate(note, { mode } = {}) {
  const gate = byId('keyGate');
  if (!gate) return;
  keyGateOpen = true;
  const kind = mode || (note ? 'refused' : 'welcome');
  const noteNode = byId('keyGateNote');
  if (noteNode) {
    if (!keyGateWelcomeNote) keyGateWelcomeNote = noteNode.textContent;
    noteNode.textContent = note || keyGateWelcomeNote;
  }
  paintKeyGate({ refused: kind === 'refused', mode: kind });
  gate.hidden = false;
  document.body.classList.add('is-key-locked');
  setKeyGateStatus('');
  const input = byId('keyGateInput');
  const reveal = byId('keyGateReveal');
  if (reveal) {
    reveal.textContent = 'إظهار';
    reveal.setAttribute('aria-pressed', 'false');
  }
  if (input) {
    input.type = 'password';
    input.value = '';
    setTimeout(() => {
      if (gate.hidden) return;
      const active = document.activeElement;
      if (active === input || (active && gate.contains(active))) return;
      try { input.focus({ preventScroll: true }); }
      catch { try { input.focus(); } catch { /* مش مهم */ } }
    }, 80);
  }
  renderSettings();
}

function closeKeyGate() {
  const gate = byId('keyGate');
  if (gate) gate.hidden = true;
  keyGateOpen = false;
  document.body.classList.remove('is-key-locked');
}

/* تجربة مفتاح من غير ما نحفظه: ping بيرجع ok لو المفتاح صح، unauthorized لو غلط. */
async function probeAccessKey(candidate) {
  const url = state.sheets?.url || SHEETS_HARDCODED_URL;
  const result = await jsonp(appendAction(url, 'ping', { callback: '__floosi_cb__', key: candidate, _: Date.now() }), 9000);
  return result?.status === 'ok';
}

async function submitKeyGate() {
  if (keyGateBusy) return;
  const input = byId('keyGateInput');
  const button = byId('keyGateSubmit');
  const value = String(input?.value || '').trim();
  if (!value) {
    setKeyGateStatus('اكتب المفتاح الأول.', 'bad');
    return;
  }
  keyGateBusy = true;
  if (button) button.disabled = true;
  setKeyGateStatus('بنتأكد من المفتاح…', 'checking');
  try {
    const ok = await probeAccessKey(value);
    if (!ok) {
      setKeyGateStatus('المفتاح مش مقبول. راجع المفتاح اللي جالك واكتبه تاني.', 'bad');
      return;
    }
    rememberAccessKey(value);
    if (input) input.value = '';
    setKeyGateStatus('');
    closeKeyGate();
    toast('اتحفظ المفتاح على الجهاز.');
    resumeAfterKey();
  } catch {
    setKeyGateStatus('مش قادر أوصل للسكريبت دلوقتي. اتأكد من النت وجرب تاني.', 'bad');
  } finally {
    keyGateBusy = false;
    if (button) button.disabled = false;
  }
}

/* السكريبت رفض المفتاح المحفوظ (اتغير من ناحية الشيت، أو مفيش مفتاح على الخادم):
   نمسح المفتاح القديم ونوقف المتابعة ونفتح البوابة برسالة واضحة. */
function handleUnauthorized() {
  forgetAccessKey();
  clearTimeout(remotePollTimer);
  remotePollTimer = null;
  setConnection('السكريبت رفض المفتاح — المزامنة واقفة', 'bad');
  // مفيش شاشة مفتاح بتقف في النص: التطبيق بيفضل شغال على الجهاز، والمفتاح
  // بيتكتب من الإعدادات وقت ما يحب يرجع المزامنة.
  if (keyGateOpen) return;
  toast('المزامنة واقفة: السكريبت رفض المفتاح. اكتب مفتاح الوصول من الإعدادات.', 'warning');
}

/* بعد ما المفتاح يتحفظ: نكمّل اللي كان واقف — إرسال معلّق، أو أول تحميل، ومتابعة الشيت. */
function resumeAfterKey() {
  if (!hasAccessKey()) return;
  setConnection(navigator.onLine ? 'المفتاح متسجل — المزامنة رجعت' : 'المفتاح متسجل — بدون إنترنت', navigator.onLine ? 'good' : 'bad');
  if (readOutbox()) {
    setConnection('في انتظار إرسال تغييرات محفوظة', 'idle');
    if (navigator.onLine) scheduleSync(200);
  } else if (!hasLocalData() && navigator.onLine) {
    void loadFromSheets({ silent: false, confirmReplace: false });
  }
  startRemoteWatch();
  renderSettings();
}

async function verifyRevision(item) {
  const url = state.sheets?.url || SHEETS_HARDCODED_URL;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    try {
      const result = await jsonp(appendAction(url, 'getdata', { callback: '__floosi_cb__', _: Date.now() }), 7000);
      if (result?.status === 'unauthorized') { handleUnauthorized(); return false; }
      if (result?.status === 'ok' && Array.isArray(result?.data?.transactions)) rememberRemoteTxCount(result.data.transactions.length);
      const rejected = result?.lastReject;
      if (rejected && item.requestId && rejected.requestId === item.requestId) {
        syncQueue?.clearPending();
        setConnection('المزامنة اترفضت — بيانات الشيت ما اتغيرتش', 'bad');
        toast(`السيرفر رفض المزامنة: ${rejected.reason || 'النسخة أقدم من اللي على الشيت.'}`, 'error');
        return true;
      }
      const perClient = result?.syncRevisions?.[item.clientId];
      if (perClient && Number(perClient.revision) >= Number(item.revision) &&
          (Number(perClient.revision) > Number(item.revision) || !item.requestId || perClient.requestId === item.requestId)) return true;
      const saved = result?.data?.sync;
      if (result?.status === 'ok' && saved?.clientId === item.clientId && Number(saved.revision) >= Number(item.revision) &&
          (Number(saved.revision) > Number(item.revision) || !item.requestId || !saved.requestId || saved.requestId === item.requestId)) return true;
      if (result?.status === 'stale' && result?.clientId === item.clientId && Number(result.revision) > Number(item.revision)) return true;
      if (result?.status === 'empty') return false;
    } catch { /* Keep the outbox; retry later if Apps Script is slow or unreachable. */ }
    await new Promise(resolve => setTimeout(resolve, 350 + attempt * 400));
  }
  return false;
}

function scheduleSync(delay = 700) {
  syncQueue?.schedule(delay);
}

function initializeSyncQueue() {
  syncQueue = createSyncQueue({
    storage: localStorage,
    getClientId: clientId,
    makePayload: metadata => buildPayload(metadata),
    isOnline: () => navigator.onLine,
    send: async item => {
      const url = state.sheets?.url || SHEETS_HARDCODED_URL;
      const body = new URLSearchParams({ data: JSON.stringify(item.payload) });
      await fetch(appendAction(url, 'sync'), {
        method: 'POST',
        mode: 'no-cors',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
        body,
      });
    },
    verify: verifyRevision,
    onStatus: (message, mode) => {
      if (message !== 'مفيش تغييرات معلّقة') setConnection(message, mode === 'offline' ? 'bad' : mode);
    },
    onSuccess: () => {
      void rememberRemoteBaseline();
      const now = new Date().toISOString();
      localStorage.setItem(LAST_SYNC_KEY, now);
      setConnection('تم التأكد من حفظ التعديلات على الشيت', 'good');
      byId('lastSyncLabel').textContent = formatSyncTime(now);
      byId('syncSettingsStatus').textContent = 'تم التأكد من الحفظ على Google Sheets';
    },
    onRetry: ({ attempts, delay }) => {
      setConnection(`المزامنة معلّقة — إعادة المحاولة بعد ${Math.ceil(delay / 1000)} ث`, 'bad');
      byId('syncSettingsStatus').textContent = `في انتظار إعادة المحاولة (${attempts})`;
    },
  });
}

function hasLocalData() {
  return hasMeaningfulData(state);
}

function applyLoadedData(rawData, { fromRemote = false, savedAt = '' } = {}) {
  const data = rawData?.data && rawData?.status ? rawData.data : rawData;
  if (!data || typeof data !== 'object') throw new Error('البيانات المستلمة غير مفهومة');
  const hasState = ['transactions', 'wallets', 'goals', 'investments', 'budget', 'debts', 'monthlyPlans', 'coreBudget', 'weeklyBudgets', 'categories', 'shoppingList', 'recurring'].some(key => Object.prototype.hasOwnProperty.call(data, key));
  if (!hasState) throw new Error('الرد لا يحتوي على بيانات فلوسي');
  const previousState = state;
  const next = clone(DEFAULT_STATE);
  for (const [key, value] of Object.entries(data)) {
    if (!['sync', 'syncRevisions', 'exportedAt', 'savedAt'].includes(key)) next[key] = value;
  }
  next.transactions = Array.isArray(data.transactions) ? data.transactions : clone(DEFAULT_STATE.transactions);
  next.wallets = Array.isArray(data.wallets) ? data.wallets : clone(DEFAULT_STATE.wallets);
  next.goals = Array.isArray(data.goals) ? data.goals : clone(DEFAULT_STATE.goals);
  next.investments = Array.isArray(data.investments) ? data.investments : clone(DEFAULT_STATE.investments);
  next.budget = Array.isArray(data.budget) ? data.budget : clone(DEFAULT_STATE.budget);
  const normalizedCategories = normalizeCategoryIcons(mergeCategoriesFromSheet(
    Array.isArray(data.categories) ? data.categories : clone(DEFAULT_STATE.categories),
    data.hiddenCategories,
  ));
  next.categories = normalizedCategories.categories;
  const sheetStillListsDeleted = Array.isArray(data.categories) && data.categories.some(item => item?.hidden);
  next.weeklyBudgets = Array.isArray(data.weeklyBudgets) ? data.weeklyBudgets : clone(DEFAULT_STATE.weeklyBudgets);
  next.weeklyBudget = data.weeklyBudget && typeof data.weeklyBudget === 'object' ? data.weeklyBudget : clone(DEFAULT_STATE.weeklyBudget);
  next.dailyBudget = data.dailyBudget && typeof data.dailyBudget === 'object' ? data.dailyBudget : clone(DEFAULT_STATE.dailyBudget);
  next.dailyExpectations = data.dailyExpectations && typeof data.dailyExpectations === 'object' && !Array.isArray(data.dailyExpectations)
    ? data.dailyExpectations : clone(DEFAULT_STATE.dailyExpectations);
  if (data.debts) {
    if (Array.isArray(data.debts)) {
      next.debts = {
        owe: data.debts.filter(debt => debt.dir === 'owe').map(({ dir, ...rest }) => rest),
        lent: data.debts.filter(debt => debt.dir !== 'owe').map(({ dir, ...rest }) => rest),
      };
    } else {
      next.debts = { ...clone(DEFAULT_STATE.debts), ...data.debts,
        owe: Array.isArray(data.debts.owe) ? data.debts.owe : [],
        lent: Array.isArray(data.debts.lent) ? data.debts.lent : [] };
    }
  }
  next.rates = (() => {
    const loaded = data.rates || {};
    const previousState = state;
    if (!loaded.auto) return normalizeRates(loaded);
    const loadedCross = loaded.auto.cross || {};
    const localCross = previousState?.rates?.auto?.cross || {};
    // سيرفر لسه مابيبعتش أسعار الريال/اليورو: ما نضيّعش اللي على الجهاز.
    const cross = Object.keys(loadedCross).length ? loadedCross : localCross;
    return normalizeRates({ ...loaded, auto: { ...loaded.auto, cross } });
  })();
  next.sheets = { ...DEFAULT_STATE.sheets, ...(state.sheets || {}), ...(data.sheets || {}) };
  const hasPlans = Object.prototype.hasOwnProperty.call(data, 'monthlyPlans') || Object.prototype.hasOwnProperty.call(data.profile || {}, 'monthlyExpensePlans');
  next.monthlyPlans = hasPlans ? { ...(data.monthlyPlans || {}), ...(data.profile?.monthlyExpensePlans || {}) } : clone(DEFAULT_STATE.monthlyPlans);
  next.profile = { ...clone(DEFAULT_STATE.profile), ...(data.profile || {}), monthlyExpensePlans: { ...next.monthlyPlans } };
  next.recurring = Array.isArray(data.recurring) ? data.recurring : clone(DEFAULT_STATE.recurring);
  next.shoppingList = Array.isArray(data.shoppingList) ? data.shoppingList : clone(DEFAULT_STATE.shoppingList);
  const cartMerge = migrateCartToGoals({ goals: next.goals, shoppingList: next.shoppingList });
  next.goals = cartMerge.goals;
  next.shoppingList = cartMerge.shoppingList;
  next.coreBudget = getCoreBudgetMap({ coreBudget: data.coreBudget || {}, budget: next.budget, categories: next.categories });
  // نفس الحكاية مع الشيت: الحركة المتسجلة من قالب متكرر بتتبع نوع القالب المحفوظ.
  const recurringAlign = reconcileRecurringPostings({ recurring: next.recurring, transactions: next.transactions, monthKey: currentMonthKey() });
  next.transactions = recurringAlign.transactions;
  state = next;
  if (!saveLocalState()) {
    state = previousState;
    throw new Error('تعذر حفظ البيانات المستوردة على الجهاز؛ بياناتك الحالية وقائمة المزامنة لم تتغير.');
  }
  if (fromRemote) {
    rememberRemoteTxCount(state.transactions.length);
    if (savedAt) localStorage.setItem(REMOTE_REV_KEY, String(savedAt));
    if (data.exportedAt) localStorage.setItem(LAST_SYNC_KEY, data.exportedAt);
    syncQueue?.clearPending();
  }
  renderAll();
  if (cartMerge.migrated) toast(`نقلنا ${cartMerge.migrated} من سلة المشتريات لأهداف الادخار.`);
  if (recurringAlign.changed) toast('الحركة اللي اتسجلت من القالب المتكرر اتبعتت نوعه الجديد.');
  if (data.exportedAt) byId('lastSyncLabel').textContent = formatSyncTime(data.exportedAt);
  if (normalizedCategories.changed || sheetStillListsDeleted || cartMerge.migrated || recurringAlign.changed) queueSync();
  // بعد أي تحميل من الشيت: لو السعر التلقائي عدّى ٧ ساعات، بنجيبه من المتصفح فوراً.
  void refreshUsdRateFromMarket();
  closeDailyPromptIfAnswered();
  return true;
}

async function loadFromSheets({ silent = false, confirmReplace = true } = {}) {
  if (sheetLoadInFlight) return false;
  sheetLoadInFlight = true;
  try {
    return await runSheetLoad({ silent, confirmReplace });
  } finally {
    sheetLoadInFlight = false;
  }
}

async function runSheetLoad({ silent = false, confirmReplace = true } = {}) {
  const url = state.sheets?.url || SHEETS_HARDCODED_URL;
  if (!url) {
    if (!silent) toast('أضف رابط Apps Script في الإعدادات أولاً.', 'error');
    return false;
  }
  if (confirmReplace && !silent && readOutbox()) {
    if (!window.confirm('فيه تغييرات لسه ما اتأكدش وصولها للشيت. هبعتها الأول، وبعدها أحمل النسخة. نكمل؟')) return false;
    const flushed = await syncQueue.flush();
    if (!flushed || readOutbox()) {
      toast('لسه فيه تغييرات معلّقة؛ ما حمّلتش الشيت عشان ما نخسرش تعديل.', 'warning');
      return false;
    }
  }
  if (confirmReplace && !silent && hasLocalData() && !window.confirm('تحميل الشيت هيستبدل البيانات الموجودة على هذا الجهاز. هل تريد المتابعة؟')) return false;
  setConnection('جاري تحميل نسخة الشيت…', 'sending');
  try {
    let result;
    try {
      result = await jsonp(appendAction(url, 'getdata', { callback: '__floosi_cb__', _: Date.now() }), 9000);
    } catch {
      const response = await fetch(appendAction(url, 'getdata', { _: Date.now() }), { method: 'GET', redirect: 'follow', cache: 'no-store', headers: { Accept: 'application/json' } });
      const text = await response.text();
      if (!response.ok || text.trim().startsWith('<')) throw new Error('Apps Script لم يعُد JSON صالحاً');
      result = JSON.parse(text);
    }
    if (result?.status === 'unauthorized') {
      handleUnauthorized();
      if (!silent) toast('السكريبت رفض مفتاح الوصول. اكتب المفتاح الجديد عشان تقرا من الشيت.', 'error');
      return false;
    }
    if (result?.status === 'empty') {
      setConnection('الشيت فاضي — بياناتك المحلية سليمة', 'idle');
      if (!silent) toast('مفيش نسخة محفوظة في الشيت لسه.', 'warning');
      return false;
    }
    if (result?.status !== 'ok' || !result.data) throw new Error(result?.message || 'تعذر قراءة بيانات الشيت');
    applyLoadedData(result.data, { fromRemote: true, savedAt: result.savedAt || '' });
    extended?.askRecurringDue(600);
    setConnection('تم تحميل البيانات من الشيت', 'good');
    if (!silent) toast('تم تحميل بياناتك من Google Sheets.');
    return true;
  } catch (error) {
    setConnection('تعذر التحميل — بيانات الجهاز محفوظة', 'bad');
    if (!silent) toast('تعذر التحميل من الشيت. تحقق من الرابط والاتصال ثم حاول مرة أخرى.', 'error');
    return false;
  }
}

/* متابعة الشيت طول ما الصفحة مفتوحة: لو جهاز تاني حفظ تغييرات، الصفحة دي بتحدّث نفسها.
   مفيش طلبات والتاب مخفي، وهدوء (backoff) لو الطلب فشل، ومفيش طلب وسط مزامنة أو تحميل شغال. */
function remoteBaseline() {
  try { return localStorage.getItem(REMOTE_REV_KEY) || ''; } catch { return ''; }
}

function isNewerRemote(remote, local) {
  if (!remote) return false;
  if (!local) return true;
  const a = Date.parse(remote), b = Date.parse(local);
  if (Number.isFinite(a) && Number.isFinite(b)) return a > b;
  return String(remote) > String(local);
}

function showRemoteNote(show) {
  const note = byId('remoteNote');
  if (!note) return;
  const wasHidden = note.classList.contains('is-hidden');
  note.classList.toggle('is-hidden', !show);
  if (show && wasHidden) toast('فيه تغييرات على الشيت من جهاز تاني.', 'warning');
}

/* بنسجّل savedAt كخط أساس بعد مزامنة ناجحة، بس لو آخر كتابة على الشيت كانت من الجهاز ده. */
async function rememberRemoteBaseline() {
  if (remoteCheckBusy || sheetLoadInFlight) return;
  const url = state.sheets?.url || SHEETS_HARDCODED_URL;
  try {
    const result = await jsonp(appendAction(url, 'getdata', { callback: '__floosi_cb__', _: Date.now() }), 8000);
    const writer = result?.metadata?.clientId;
    if (result?.status === 'ok' && result.savedAt && (!writer || writer === clientId())) {
      localStorage.setItem(REMOTE_REV_KEY, String(result.savedAt));
    }
  } catch { /* الخط الأساسي هيفضل زي ما هو؛ أسوأ حالة إننا نقرا الشيت مرة زيادة */ }
}

async function checkRemoteChange() {
  if (remoteCheckBusy || document.visibilityState === 'hidden' || !navigator.onLine) return;
  if (syncQueue?.isRunning() || sheetLoadInFlight) return;
  remoteCheckBusy = true;
  const url = state.sheets?.url || SHEETS_HARDCODED_URL;
  try {
    const result = await jsonp(appendAction(url, 'getdata', { callback: '__floosi_cb__', _: Date.now() }), 8000);
    remotePollDelay = REMOTE_POLL_MS;
    if (result?.status === 'unauthorized') { handleUnauthorized(); return; }
    if (result?.status !== 'ok' || !isNewerRemote(result.savedAt, remoteBaseline())) { showRemoteNote(false); return; }
    // فيه نسخة أحدث على الشيت
    if (readOutbox()) { showRemoteNote(true); return; }
    if (document.querySelector('dialog[open]')) return; // مش بنقاطع اللي بيكتبه دلوقتي
    showRemoteNote(false);
    const applied = await loadFromSheets({ silent: true, confirmReplace: false });
    if (applied) toast('اتحدّث من الجهاز التاني.');
  } catch {
    remotePollDelay = Math.min(remotePollDelay * 2, REMOTE_POLL_MAX_MS);
  } finally {
    remoteCheckBusy = false;
    scheduleRemoteCheck();
  }
}

function scheduleRemoteCheck(delay = remotePollDelay) {
  clearTimeout(remotePollTimer);
  remotePollTimer = setTimeout(() => { void checkRemoteChange(); }, delay);
}

function startRemoteWatch() {
  if (remotePollTimer) return;
  scheduleRemoteCheck();
}

/* متوقع النهارده بيتحفظ في بياناته زي أي حاجة تانية: localStorage + نفس المزامنة.
   الصفر معناه «مفيش متوقع» — بنحفظه كصفر مش بنحذف الصف، عشان الدمج مع الشيت ما يرجّعش رقم قديم. */
function saveTodayExpectation() {
  const input = byId('todayExpectInput');
  if (!input) return;
  const raw = String(input.value || '').trim();
  const value = raw === '' ? 0 : Number(raw);
  if (!Number.isFinite(value) || value < 0) { toast('اكتب مبلغاً صحيحاً موجباً أو صفراً.', 'error'); return; }
  storeDailyExpectation(value);
}

/* الحفظ الوحيد لمتوقع اليوم: السؤال وصفحة الميزانية بيكتبوا نفس المكان ونفس المزامنة. */
function storeDailyExpectation(value) {
  const today = getCairoDate();
  state.dailyExpectations = { ...(state.dailyExpectations || {}) };
  state.dailyExpectations[today] = Math.round(value * 100) / 100;
  return commitChanges(value > 0 ? 'اتحفظ متوقع النهارده.' : 'اتشال متوقع النهارده.');
}

function saveCoreBudget() {
  const next = {};
  for (const field of document.querySelectorAll('[data-budget-key]')) {
    const value = Number(field.value);
    if (!Number.isFinite(value) || value < 0) { toast('تأكد إن كل مخصص أكبر من أو يساوي صفر.', 'error'); return; }
    next[field.dataset.budgetKey] = value;
  }
  state.coreBudget = next;
  // علامة إن الشهر ده سقوفه اتعدّلت بإيده — اقتراح أول الشهر مايلمسهاش.
  state.budgetEditedAt = currentMonthKey();
  updateLegacyBudgetRows();
  commitChanges('اتحفظت سقوف الفئات.');
}

function categoryOptions(current = '') {
  return categoryPickerChoices({ categories: state.categories, current })
    .map(entry => `<option value="${escapeHTML(entry.key)}"${entry.hidden ? ' hidden' : ''}>${escapeHTML(entry.label)}</option>`)
    .join('');
}

function walletOptions(selected = '') {
  const options = ['<option value="">بدون محفظة محددة</option>'];
  // كاش العملات الأجنبية متجمّد ومش بيتفكّك، فمش بيختاره في حركة — عشان ما يتلخبطش حساب المصروف.
  state.wallets.filter(wallet => !isFxCashWallet(wallet)).forEach(wallet => {
    options.push(`<option value="${escapeHTML(wallet.key)}">${escapeHTML(wallet.icon || '🏦')} ${escapeHTML(wallet.name || 'محفظة')} · ${escapeHTML(wallet.currency || 'EGP')}</option>`);
  });
  return options.join('');
}

/** اختيار المحفظة اللي بيتدخر منها: بالرصيد، عشان يعرف قبل ما يخصم. */
function goalWalletOptions(selected = '') {
  const options = ['<option value="">بدون محفظة (مفيش خصم من رصيد)</option>'];
  state.wallets.filter(wallet => !isFxCashWallet(wallet)).forEach(wallet => {
    const balance = preciseFormat.format(Number(wallet.balance) || 0);
    const isSelected = String(wallet.key) === String(selected) ? ' selected' : '';
    options.push(`<option value="${escapeHTML(wallet.key)}"${isSelected}>${escapeHTML(wallet.icon || '🏦')} ${escapeHTML(wallet.name || 'محفظة')} · ${escapeHTML(balance)} ${escapeHTML(wallet.currency || 'EGP')}</option>`);
  });
  return options.join('');
}

/* المحفظة الافتراضية في أي حركة جديدة هي «الكاش» — بالاسم الأول، وبعدين النوع (طلب أيمن). */
function defaultCashWalletKey() {
  const name = item => String(item?.name || '').trim();
  const wallet = state.wallets.find(item => !isFxCashWallet(item) && /كاش/.test(name(item)))
    || state.wallets.find(item => !isFxCashWallet(item) && /^cash$/i.test(name(item)))
    || state.wallets.find(item => !isFxCashWallet(item) && String(item.type || '').toLowerCase() === 'cash')
    || state.wallets.find(item => !isFxCashWallet(item));
  return wallet?.key || '';
}

function openTransactionDialog(transaction = null, preset = {}) {
  const form = byId('transactionForm');
  form.reset();
  byId('transactionEditId').value = transaction ? String(transaction.id ?? '') : '';
  byId('transactionDialogTitle').textContent = transaction ? 'تعديل حركة' : 'إضافة حركة';
  byId('txType').value = transaction?.type || preset.type || 'expense';
  byId('txAmount').value = transaction?.amount ?? '';
  byId('txCurrency').value = transaction?.currency || 'EGP';
  byId('txDescription').value = transaction?.desc || '';
  byId('txDate').value = transaction?.date || getCairoDate();
  byId('txNote').value = transaction?.note || '';
  // A new transaction starts on the first of his categories; an old one keeps whatever it was filed under.
  const categoryKey = transaction ? getTransactionCategoryKey(transaction) : '';
  byId('txCategory').innerHTML = categoryOptions(categoryKey);
  byId('txCategory').value = categoryKey || byId('txCategory').options[0]?.value || '';
  const selectedWallet = transaction?.wallet || defaultCashWalletKey();
  byId('txWallet').innerHTML = walletOptions(selectedWallet);
  byId('txToWallet').innerHTML = walletOptions(transaction?.toWallet || '');
  byId('txWallet').value = selectedWallet;
  byId('txToWallet').value = transaction?.toWallet || '';
  byId('txFxRate').value = transaction?.fxRate ? String(transaction.fxRate) : '';
  byId('txFxReceived').value = transaction?.toAmount ? String(transaction.toAmount) : '';
  byId('txWalletRow').classList.toggle('is-hidden', state.wallets.length === 0);
  toggleTransactionFields();
  renderTxCapWarning();
  // المقبض بيتظبط على المبلغ الحالي قبل ما الشيت يظهر (reset مابيبعتش أحداث input).
  txAmountSlider?.syncFromInput();
  byId('transactionDialog').showModal();
  // التركيز جوه نفس اللمسة عشان كيبورد الأرقام يفتح لوحده على iOS (التأجيل بيلغي الإيماءة).
  byId('txAmount').focus({ preventScroll: true });
}

function toggleTransactionFields() {
  const transfer = byId('txType').value === 'transfer';
  byId('txToWalletWrap').classList.toggle('is-hidden', !transfer || state.wallets.length === 0);
  const income = byId('txType').value === 'income';
  // الدخل من غير فئة: الفئة للمصروف والسحب بس (طلب أيمن).
  byId('txCategoryLabel').classList.toggle('is-hidden', transfer || income);
  const labelType = byId('txType').value;
  byId('txCategoryLabel').firstChild.textContent = labelType === 'income' ? 'مصدر الدخل' : labelType === 'withdrawal' ? 'نوع السحب' : 'الفئة';
  // تحويل جديد بيبدأ بعملة المحفظة اللي بيتحول منها، عشان المبلغ يبقى بالعملة اللي في إيده.
  if (transfer && !byId('transactionEditId').value) {
    const source = walletFor(byId('txWallet').value);
    if (source) byId('txCurrency').value = source.currency || 'EGP';
  }
  syncTransferFx();
  syncTxSliderScale();
}

/* مدى البار في فورم الحركة: من حركاته هو في الفئة المختارة. */
function syncTxSliderScale() {
  if (!txAmountSlider?.setScale) return;
  const type = byId('txType').value || 'expense';
  const categoryKey = (type === 'transfer' || type === 'income') ? '' : (byId('txCategory').value || '');
  const scale = scaleForCategory({
    transactions: Array.isArray(state.transactions) ? state.transactions : [],
    type, categoryKey,
    convert: (amount, currency) => toEGP(Number(amount) || 0, currency, state.rates),
  });
  txAmountSlider.setScale(scale);
}

/* السطر اللي تحت بار فورم الحركة: المدى جه منين، بأرقامه هو. */
function txSliderHint(scale) {
  const type = byId('txType')?.value || 'expense';
  const categoryKey = (type === 'transfer' || type === 'income') ? '' : (byId('txCategory')?.value || '');
  const name = getCategory(categoryKey, state.categories)?.name || '';
  const typeLabel = { expense: 'المصروف', income: 'الدخل', transfer: 'التحويلات', withdrawal: 'السحب' }[type] || 'المصروف';
  if (scale.source === 'category' && name) return `المدى من ${countLabel(scale.samples)} في «${name}»`;
  if (scale.source === 'type') {
    if (name) return `لسه مفيش حركات في «${name}» — المدى من ${typeLabel}`;
    if (type === 'income') return `المدى من ${countLabel(scale.samples)} دخل`;
    return `المدى من ${countLabel(scale.samples)} ${typeLabel}`;
  }
  return 'مدى مبدئي — أول ما تسجل حركات في الفئة دي هيتظبط على أرقامك';
}

function getWalletAmount(amount, transactionCurrency, walletCurrency, egpPerUsd = state.rates?.USD) {
  return convertAtRate(amount, transactionCurrency, walletCurrency, egpPerUsd);
}

function walletFor(key) { return state.wallets.find(wallet => String(wallet.key) === String(key)); }

function canApplyWalletEffect(transaction) {
  if (!['expense', 'transfer', 'withdrawal'].includes(transaction.type) || !transaction.wallet) return true;
  const source = walletFor(transaction.wallet);
  if (!source) return true;
  const required = getWalletAmount(transaction.amount, transaction.currency, source.currency);
  return Number(source.balance) >= required;
}

function alterWallet(key, amount, currency, factor) {
  const wallet = walletFor(key);
  if (!wallet) return;
  const value = getWalletAmount(amount, currency, wallet.currency);
  wallet.balance = Math.round((Number(wallet.balance || 0) + factor * value) * 100) / 100;
}

/** نفس alterWallet لكن بمبلغ محسوب خلاص بعملة المحفظة. */
function alterWalletValue(key, value, factor) {
  const wallet = walletFor(key);
  if (!wallet) return;
  wallet.balance = Math.round((Number(wallet.balance || 0) + factor * (Number(value) || 0)) * 100) / 100;
}

function applyWalletEffect(transaction, reverse = false) {
  const direction = reverse ? -1 : 1;
  if (transaction.type === 'expense' || transaction.type === 'withdrawal') alterWallet(transaction.wallet, transaction.amount, transaction.currency, -direction);
  if (transaction.type === 'income') alterWallet(transaction.wallet, transaction.amount, transaction.currency, direction);
  if (transaction.type === 'transfer') {
    const source = walletFor(transaction.wallet);
    alterWallet(transaction.wallet, transaction.amount, transaction.currency, -direction);
    // المحفظة اللي وصلها التحويل بتاخد المبلغ بسعره الفعلي لو اتسجل، وإلا بسعر المحفظة اللي خرجت منه.
    const target = walletFor(transaction.toWallet);
    if (target) alterWalletValue(target.key, transferCredit({ amount: transaction.amount, currency: transaction.currency, toCurrency: target.currency, toAmount: transaction.toAmount, rates: { USD: walletUsdRate(source, state.rates) } }), direction);
  }
}

/* ══ سعر التحويل الفعلي (طلب أيمن، ٢٨ ديسمبر ٢٠٢٦) ══
   تحويل بين محفظتين مختلفتين في العملة (زي Airtm بالدولار ← محفظة بالجنيه):
   بيكتب السعر اللي حصّله هو، أو المبلغ اللي وصل فعلاً، والتطبيق بيمشي بالرقم ده
   على التحويل ده بس. سعر التطبيق العام في الإعدادات ما بيتغيّرش. */
function currencyWord(code) {
  return String(code || 'EGP').toUpperCase() === 'USD' ? 'دولار' : 'ج.م';
}

function amountWithCurrency(value, currency) {
  return `${preciseFormat.format(Number(value) || 0)} ${currencyWord(currency)}`;
}

function transferFxContext() {
  if (byId('txType').value !== 'transfer') return null;
  const source = walletFor(byId('txWallet').value);
  const target = walletFor(byId('txToWallet').value);
  if (!source || !target || String(source.key) === String(target.key)) return null;
  const currency = String(byId('txCurrency').value || 'EGP').toUpperCase();
  const toCurrency = String(target.currency || 'EGP').toUpperCase();
  if (currency === toCurrency) return null;
  return {
    source, target, currency, toCurrency,
    amount: Number(byId('txAmount').value) || 0,
    fxRate: Number(byId('txFxRate').value) || null,
    received: Number(byId('txFxReceived').value) || null,
    // السعر اللي بيتحسب لو ما كتبش حاجة: سعر المحفظة اللي خرج منها (Airtm بسعره الأقل).
    baseRate: walletUsdRate(source, state.rates),
    rateLabel: isAirtmWallet(source) ? 'سعر Airtm' : 'سعر التطبيق',
  };
}

/** السطر اللي تحت الخانتين: نفس الرقم اللي بيتحفظ، والفرق عن سعر التطبيق. */
function transferFxHintText(ctx, conversion) {
  if (!ctx) return '';
  const sign = ctx.currency === 'USD' ? '×' : '÷';
  const label = ctx.rateLabel || 'سعر التطبيق';
  const line = ctx.amount > 0
    ? `${amountWithCurrency(ctx.amount, ctx.currency)} ${sign} ${preciseFormat.format(conversion.rate)} = ${amountWithCurrency(conversion.received, ctx.toCurrency)}`
    : '';
  if (!conversion.actual) {
    return `${line ? `${line} · ` : ''}بـ${label} (${preciseFormat.format(conversion.globalRate)}). لو حصّلت سعر مختلف اكتبه هنا، وهيتحفظ على التحويل ده بس.`;
  }
  const diff = conversion.difference;
  const diffText = Math.abs(diff) < 0.01
    ? `نفس ${label} (${preciseFormat.format(conversion.globalRate)})`
    : `فرق ${diff > 0 ? '+' : '−'}${preciseFormat.format(Math.abs(diff))} ج.م عن ${label} (${preciseFormat.format(conversion.globalRate)})`;
  return `${line} · ${diffText}`;
}

function syncTransferFx({ from = '' } = {}) {
  const wrap = byId('txFxWrap');
  if (!wrap) return;
  const ctx = transferFxContext();
  wrap.classList.toggle('is-hidden', !ctx);
  if (!ctx) return;
  const label = byId('txFxCurrencyLabel');
  if (label) label.textContent = currencyWord(ctx.toCurrency);
  // خانة السعر بتحسب خانة المبلغ، وخانة المبلغ بتحسب خانة السعر — والتاني دايماً بيبان عشان يتحقق منه.
  if (from === 'rate') {
    const conversion = transferConversion({ ...ctx, received: null, rates: { USD: ctx.baseRate } });
    if (conversion.actual) byId('txFxReceived').value = String(conversion.received);
  } else if (from === 'received') {
    const conversion = transferConversion({ ...ctx, fxRate: null, rates: { USD: ctx.baseRate } });
    if (conversion.actual) byId('txFxRate').value = String(conversion.rate);
  }
  const hint = byId('txFxHint');
  if (hint) hint.textContent = transferFxHintText(ctx, transferConversion({ ...ctx, rates: { USD: ctx.baseRate } }));
}

/** التحويل بسعر مكتوب بالإيد، ولا null لو هيتحسب بسعر التطبيق. */
function readTransferFx() {
  const ctx = transferFxContext();
  if (!ctx) return null;
  const conversion = transferConversion({ ...ctx, rates: { USD: ctx.baseRate } });
  return conversion.actual ? conversion : null;
}

/* سطر التحويل في سجل الحركات: السعر اللي اتحوّل بيه، والمبلغ اللي وصل، ومن مين لمين. */
function transferFxRowNote(tx) {
  if (tx?.type !== 'transfer') return '';
  const source = walletFor(tx.wallet);
  const target = walletFor(tx.toWallet);
  if (!target) return '';
  const from = String(tx.currency || 'EGP').toUpperCase();
  const to = String(target.currency || 'EGP').toUpperCase();
  if (from === to) return '';
  const credit = transferCredit({ amount: tx.amount, currency: tx.currency, toCurrency: to, toAmount: tx.toAmount, rates: { USD: walletUsdRate(source, state.rates) } });
  const actual = Number(tx.toAmount) > 0 && Number(tx.fxRate) > 0;
  const rate = actual ? Number(tx.fxRate) : walletUsdRate(source, state.rates);
  const sign = from === 'USD' ? '×' : '÷';
  const route = source && target ? `من «${source.name || 'محفظة'}» إلى «${target.name || 'محفظة'}» · ` : '';
  const rateLabel = actual ? 'بسعرك الفعلي' : (isAirtmWallet(source) ? 'بسعر Airtm' : 'بسعر التطبيق');
  return `${route}${amountWithCurrency(tx.amount, from)} ${sign} ${preciseFormat.format(rate)} = ${amountWithCurrency(credit, to)} · ${rateLabel}`;
}

function saveTransaction(event) {
  event.preventDefault();
  const amount = Number(byId('txAmount').value);
  if (!Number.isFinite(amount) || amount <= 0) { toast('اكتب مبلغاً أكبر من صفر.', 'error'); return; }
  const type = byId('txType').value;
  const oldId = byId('transactionEditId').value;
  const index = oldId ? state.transactions.findIndex(tx => String(tx.id) === oldId) : -1;
  const old = index >= 0 ? state.transactions[index] : null;
  const wallet = byId('txWallet').value;
  const toWallet = type === 'transfer' ? byId('txToWallet').value : '';
  if (type === 'transfer' && (!wallet || !toWallet || wallet === toWallet)) { toast('اختار محفظتين مختلفتين للتحويل.', 'error'); return; }
  // الدخل بيتسجل من غير فئة؛ ولو كان دخل قديم بفئة، بيتحفظ زي ما هو وقت التعديل.
  const cat = type === 'transfer'
    ? getTransactionCategoryKey(old, '')
    : type === 'income'
      ? (old?.type === 'income' ? String(old.cat || old.catKey || '') : '')
      : byId('txCategory').value;
  const description = byId('txDescription').value.trim() || (type === 'income' ? 'دخل' : type === 'transfer' ? 'تحويل بين محافظ' : getCategoryName(cat));
  const record = {
    ...(old || {}),
    id: old?.id ?? Date.now(),
    desc: description,
    amount,
    currency: byId('txCurrency').value,
    type,
    cat,
    catKey: type === 'transfer' ? (old?.catKey || '') : cat,
    wallet,
    toWallet,
    date: byId('txDate').value || getCairoDate(),
    note: byId('txNote').value.trim(),
  };
  // التحويل بسعر مكتوب بالإيد بيتحفظ على الحركة دي بس؛ لو مفيش سعر بنشيل أي أثر قديم ونرجع لسعر التطبيق.
  const fx = type === 'transfer' ? readTransferFx() : null;
  if (fx) {
    record.fxRate = fx.rate;
    record.toAmount = fx.received;
  } else {
    delete record.fxRate;
    delete record.toAmount;
  }
  if (old) applyWalletEffect(old, true);
  if (!canApplyWalletEffect(record)) {
    if (old) applyWalletEffect(old, false);
    toast('رصيد المحفظة غير كافٍ للحركة دي.', 'error');
    return;
  }
  applyWalletEffect(record, false);
  if (old) state.transactions[index] = record;
  else state.transactions.unshift(record);
  byId('transactionDialog').close();
  const capAfterSave = type === 'expense' ? capNotice(cat, 0, { monthKey: String(record.date || '').slice(0, 7) }) : null;
  commitChanges(capAfterSave?.text || (old ? 'تم تعديل الحركة.' : 'تم تسجيل الحركة.'));
}

function deleteTransaction(id) {
  const index = state.transactions.findIndex(tx => String(tx.id) === String(id));
  if (index < 0) return;
  const transaction = state.transactions[index];
  if (!window.confirm(`حذف «${transaction.desc || 'الحركة'}»؟`)) return;
  applyWalletEffect(transaction, true);
  state.transactions.splice(index, 1);
  shrinkAllowed = true;
  commitChanges('تم حذف الحركة.');
}

/** اقتراحات بند التحليل: فئاتك الحالية وأي بند استخدمته قبل كده، عشان نفس البند يتكتب بنفس الاسم. */
function goalItemSuggestions() {
  const values = [];
  const push = value => {
    const text = String(value || '').trim();
    if (text && !values.some(item => item.toLowerCase() === text.toLowerCase())) values.push(text);
  };
  (state.categories || []).filter(category => !category.hidden).forEach(category => push(category.name));
  (state.goals || []).forEach(goal => push(goal.item));
  return values;
}

function openGoalDialog(index = null) {
  const goal = index === null ? null : state.goals[index];
  byId('goalForm').reset();
  byId('goalEditIndex').value = index === null ? '' : String(index);
  byId('goalDialogTitle').textContent = goal ? 'تعديل هدف الادخار' : 'هدف ادخار جديد';
  byId('goalNameInput').value = goal?.name || '';
  byId('goalTargetInput').value = goal?.target ?? '';
  byId('goalSavedInput').value = goal?.saved ?? 0;
  byId('goalDateInput').value = goal?.deadline || goal?.date || '';
  byId('goalNoteInput').value = goal?.note || '';
  byId('goalItemInput').value = goal?.item || '';
  byId('goalItemOptions').innerHTML = goalItemSuggestions()
    .map(value => `<option value="${escapeHTML(value)}"></option>`).join('');
  byId('goalWalletInput').innerHTML = goalWalletOptions(goal?.wallet || '');
  byId('goalWalletInput').value = goal?.wallet || '';
  const linked = goalLinkedSaved(goal);
  byId('goalWalletHint').textContent = linked > 0
    ? `مخصوم من محفظتك لحد دلوقتي ${money(linked)}. لو زوّدت المدخر، الفرق بس هو اللي هيتخصم.`
    : 'اختار المحفظة اللي بتدخر منها، وأي مبلغ تدخره هيتخصم من رصيدها.';
  byId('goalDialog').showModal();
}

/**
 * بتنفّذ حركة فلوس الهدف على المحافظ. بترجّع linkedSaved الجديد، أو null لو المحفظة مش مكفية.
 * نفس الدالة مستخدمة في تعديل الهدف وفي «أضف مبلغ»، عشان الحساب يفضل واحد.
 */
function applyGoalWalletMove(previous, next) {
  const plan = planGoalWalletMove({
    previous, saved: next.saved, wallet: next.wallet, wallets: state.wallets, rates: state.rates,
  });
  if (plan.error === 'insufficient') { toast('رصيد المحفظة مش كافي للمبلغ ده.', 'error'); return null; }
  if (plan.error === 'wallet-missing') { toast('المحفظة اللي اختارتها مش موجودة.', 'error'); return null; }
  plan.moves.forEach(move => alterWallet(move.wallet, Math.abs(move.amountEGP), 'EGP', move.amountEGP < 0 ? -1 : 1));
  return plan.linkedSaved;
}

function saveGoal(event) {
  event.preventDefault();
  const name = byId('goalNameInput').value.trim();
  const target = Number(byId('goalTargetInput').value);
  const saved = Number(byId('goalSavedInput').value) || 0;
  if (!name || !Number.isFinite(target) || target <= 0 || saved < 0) { toast('تأكد من اسم الهدف والمبالغ.', 'error'); return; }
  const indexValue = byId('goalEditIndex').value;
  const index = indexValue === '' ? -1 : Number(indexValue);
  const previous = index >= 0 ? state.goals[index] : null;
  const wallet = byId('goalWalletInput').value || '';
  const item = byId('goalItemInput').value.trim();
  const note = byId('goalNoteInput').value.trim();
  const goal = { ...(previous || {}), name, target, saved, deadline: byId('goalDateInput').value, achieved: saved >= target, wallet, item, note };
  const linkedSaved = applyGoalWalletMove(previous, goal);
  if (linkedSaved === null) return;
  goal.linkedSaved = linkedSaved;
  if (index >= 0) state.goals[index] = goal;
  else state.goals.unshift(goal);
  byId('goalDialog').close();
  const moved = linkedSaved - goalLinkedSaved(previous);
  commitChanges(moved > 0
    ? `تم حفظ الهدف، وخصمنا ${money(moved)} من محفظتك.`
    : index >= 0 ? 'تم تحديث هدفك.' : 'تم إضافة هدف الادخار.');
  // وصل للمبلغ؟ نسأله على طول، بدل ما الهدف يفضل قاعد مفتوح وهو خلص.
  maybeAskGoalBought(index >= 0 ? index : 0);
}

function openGoalSaveDialog(index) {
  const goal = state.goals[index];
  if (!goal) return;
  byId('goalSaveForm').reset();
  byId('goalSaveIndex').value = String(index);
  byId('goalSaveTitle').textContent = `ادخر في «${goal.name || 'هدفك'}»`;
  byId('goalSaveWallet').innerHTML = goalWalletOptions(goal.wallet || defaultCashWalletKey());
  byId('goalSaveWallet').value = goal.wallet || defaultCashWalletKey() || '';
  byId('goalSaveDialog').showModal();
  byId('goalSaveAmount').focus({ preventScroll: true });
}

function saveGoalDeposit(event) {
  event.preventDefault();
  const index = Number(byId('goalSaveIndex').value);
  const goal = state.goals[index];
  const amount = Number(byId('goalSaveAmount').value);
  if (!goal) return;
  if (!Number.isFinite(amount) || amount <= 0) { toast('اكتب مبلغ أكبر من صفر.', 'error'); return; }
  const wallet = byId('goalSaveWallet').value || '';
  if (!wallet) { toast('اختار المحفظة اللي بتدخر منها.', 'error'); return; }
  const next = { ...goal, wallet, saved: (Number(goal.saved) || 0) + amount };
  const linkedSaved = applyGoalWalletMove(goal, next);
  if (linkedSaved === null) return;
  next.linkedSaved = linkedSaved;
  next.achieved = Number(next.saved) >= (Number(next.target) || 0);
  state.goals[index] = next;
  byId('goalSaveDialog').close();
  const walletName = walletFor(wallet)?.name || 'محفظتك';
  commitChanges(`ادخرت ${money(amount)} من «${walletName}» في «${goal.name || 'هدفك'}».`);
  maybeAskGoalBought(index);
}

/* لما الهدف يكمل: «اشتريت ولا لسه؟» — أيوه بيقفل الهدف ويحفظه في المكتمل،
   ولسه بيسيبه مفتوح ويسجّل إنه اتسأل على المبلغ ده عشان مايرجعش يسأل على طول. */
function openGoalBoughtDialog(index) {
  const goal = state.goals[index];
  if (!goal) return;
  byId('goalBoughtIndex').value = String(index);
  byId('goalBoughtTitle').textContent = `اشتريت «${goal.name || 'الهدف'}»؟`;
  byId('goalBoughtText').textContent = `جمعت ${money(goal.target || 0)} كاملين. لو اشتريت، هعلّم الهدف إنه خلص وأحفظه في المكتمل — والفلوس مش هترجع لأي محفظة لأنها اتصرفت في الحاجة.`;
  goalBoughtAnswered = false;
  byId('goalBoughtDialog').showModal();
}

function maybeAskGoalBought(index) {
  if (!shouldAskGoalBought(state.goals[index])) return false;
  openGoalBoughtDialog(index);
  return true;
}

function answerGoalBought(yes) {
  const index = Number(byId('goalBoughtIndex').value);
  const goal = state.goals[index];
  goalBoughtAnswered = true;
  byId('goalBoughtDialog')?.close();
  if (!goal) return;
  if (yes) {
    state.goals[index] = markGoalBought(goal, getCairoDate());
    commitChanges('خلص الهدف — اتحفظ في المكتمل.');
    return;
  }
  state.goals[index] = { ...goal, buySkippedAt: Number(goal.saved) || 0 };
  commitChanges('تمام — الهدف فاضل مفتوح، وهسألك تاني لو زوّدت مبلغ.');
}

function handleAction(button) {
  const action = button.dataset.action;
  switch (action) {
    case 'new-transaction': openTransactionDialog(); return true;
    case 'daily-expect': openDailyExpectationPrompt(); return true;
    case 'new-withdrawal': extended?.openQuickAdd({ type: 'withdrawal' }); return true;
    case 'edit-transaction': {
      const tx = state.transactions.find(item => String(item.id) === String(button.dataset.id));
      if (tx) openTransactionDialog(tx);
      return true;
    }
    case 'delete-transaction': deleteTransaction(button.dataset.id); return true;
    case 'suggest-budget': openBudgetProposal(); return true;
    case 'new-goal': openGoalDialog(); return true;
    case 'edit-goal': openGoalDialog(Number(button.dataset.index)); return true;
    case 'save-to-goal': openGoalSaveDialog(Number(button.dataset.index)); return true;
    case 'ask-goal-bought': openGoalBoughtDialog(Number(button.dataset.index)); return true;
    case 'delete-goal': {
      const index = Number(button.dataset.index);
      const goal = state.goals[index];
      if (!goal) return true;
      const linked = goalLinkedSaved(goal);
      const wallet = linked > 0 ? walletFor(goal.wallet) : null;
      const refundNote = wallet ? `\n${money(linked)} هيرجعوا لرصيد محفظة «${wallet.name || 'محفظتك'}».` : '';
      if (window.confirm(`حذف هدف «${goal.name || 'ادخار'}»؟${refundNote}`)) {
        if (wallet) alterWallet(goal.wallet, linked, 'EGP', 1);
        state.goals.splice(index, 1);
        commitChanges(wallet ? 'تم حذف الهدف ورجّعنا المبلغ للمحفظة.' : 'تم حذف الهدف.');
      }
      return true;
    }
    default: return false;
  }
}

function saveProfile() {
  state.profile.name = byId('profileNameInput').value.trim();
  saveLocalState();
  renderAll();
  queueSync();
  toast('تم حفظ اسمك.');
}

/* كتابة السعر بإيده = تحكّم يدوي. بيكسب على التحديث التلقائي لحد ما يرجّعه بنفسه،
   عشان رقمه مايتغيّرش تحته من غير ما يعرف. */
function saveUsdRate() {
  const input = byId('usdRateInput');
  const typed = String(input?.value ?? '').trim();
  const value = Number(typed);
  if (!typed || !Number.isFinite(value) || value <= 0 || value > 999) {
    if (input) input.value = String(normalizeUsdRate(state.rates?.USD));
    toast('اكتب سعر للدولار أكبر من صفر. السعر القديم لسه شغال.', 'error');
    return;
  }
  state.rates = normalizeRates({ ...(state.rates || {}), manual: { USD: normalizeUsdRate(value), at: new Date().toISOString() } });
  if (!saveLocalState()) return;
  renderAll();
  queueSync();
  toast(`اتحفظ سعر الدولار يدوي: ${money(normalizeUsdRate(value), { precise: true })} للدولار. التحديث التلقائي مش هيغيّره لحد ما ترجّعه.`);
}

/* رجوع للسعر التلقائي: بيمسح التحكم اليدوي، والسعر اللي بيشتغل يبقى آخر سعر جاي من السوق. */
function clearUsdRateManual() {
  if (!state.rates?.manual) {
    toast('مفيش سعر يدوي شغال.');
    return;
  }
  const auto = state.rates?.auto;
  state.rates = normalizeRates({ ...(state.rates || {}), manual: null });
  if (!saveLocalState()) return;
  renderAll();
  queueSync();
  toast(auto
    ? `رجّعنا التحديث التلقائي: ${money(auto.USD, { precise: true })} للدولار.`
    : 'اتمسح السعر اليدوي. اضغط «جيب السعر دلوقتي» عشان يجيب سعر جديد.');
}

/* السعر من المتصفح مباشرة: مصدرين مفتوحين بدون مفتاح، والوسيط بينهم لو اتفقوا.
   الطريق ده بيكمّل التريجر: لو التريجر واقف، السعر لسه بيتحرّك أول ما يفتح التطبيق.
   نفس المصدرين بيرجّعوا كل العملات مقابل الدولار، فمنهم بنحسب الريال واليورو كمان
   (كام جنيه للوحدة) — من غير مصدر جديد ولا مفتاح API. */
const FX_BROWSER_SOURCES = [
  { name: 'open.er-api.com', url: 'https://open.er-api.com/v6/latest/USD', pick: data => ({ EGP: data?.rates?.EGP, EUR: data?.rates?.EUR, SAR: data?.rates?.SAR }) },
  { name: 'currency-api', url: 'https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.json', pick: data => ({ EGP: data?.usd?.egp, EUR: data?.usd?.eur, SAR: data?.usd?.sar }) },
];
let marketRateBusy = false;

function saneEgpRate(value) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric) || numeric < 20 || numeric > 120) return null;
  return Math.round(numeric * 100) / 100;
}

/** كام جنيه للوحدة من كل عملة، محسوبة من جدول «كام وحدة للدولار» اللي راجع من المصدر. */
function crossFromUnits(units, egpPerUsd) {
  const out = {};
  Object.keys(units || {}).forEach(code => {
    if (code === 'EGP') return;
    const perUsd = Number(units[code]);
    if (!Number.isFinite(perUsd) || perUsd <= 0) return;
    const rate = Math.round((egpPerUsd / perUsd) * 10000) / 10000;
    if (Number.isFinite(rate) && rate > 0 && rate < 500) out[code] = rate;
  });
  return out;
}

function medianRate(values) {
  const sorted = values.slice().sort((a, b) => a - b);
  return sorted.length % 2
    ? sorted[(sorted.length - 1) / 2]
    : (sorted[sorted.length / 2 - 1] + sorted[sorted.length / 2]) / 2;
}

async function fetchMarketRate() {
  const got = await Promise.all(FX_BROWSER_SOURCES.map(async source => {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 9000);
      const response = await fetch(source.url, { cache: 'no-store', signal: controller.signal });
      clearTimeout(timer);
      if (!response.ok) return null;
      const units = source.pick(await response.json()) || {};
      const rate = saneEgpRate(units.EGP);
      if (!rate) return null;
      return { name: source.name, rate, cross: crossFromUnits(units, rate) };
    } catch { return null; }
  }));
  const found = got.filter(Boolean);
  if (!found.length) return null;
  const mid = medianRate(found.map(item => item.rate));
  const agreed = found.filter(item => Math.abs(item.rate - mid) / mid <= 0.03);
  const used = agreed.length ? agreed : found;
  // كل عملة بسعرها: وسيط المصادر اللي اتفقت على سعر الدولار، عشان مصدر بايظ لوحده مايحرّكش الرقم.
  const cross = {};
  Object.keys(used[0].cross || {}).forEach(code => {
    const values = used.map(item => item.cross[code]).filter(value => Number.isFinite(value) && value > 0);
    if (values.length) cross[code] = Math.round(medianRate(values) * 10000) / 10000;
  });
  return {
    USD: Math.round(mid * 100) / 100,
    at: new Date().toISOString(),
    source: used.map(item => item.name).join(' + '),
    sources: used.map(item => item.name),
    cross,
  };
}

/* أسعار العملات التانية (ريال/يورو) ناقصة؟ ده يحصل لو الجهاز لسه ماجابش سعر جديد،
   أو لو السيرفر رجّع سعر من غير الأسعار الجديدة. */
function rateCrossMissing(rates) {
  const cross = rates?.auto?.cross || {};
  return FX_CASH_CURRENCIES.some(item => item.code !== 'USD' && !(Number(cross[item.code]) > 0));
}

/* بيتشغّل لوحده أول ما التطبيق يفتح: لو آخر تحديث عدّى ٧ ساعات، أو لو أسعار
   الريال/اليورو لسه مش موجودة. السعر اليدوي بيفضل زي ما هو — بنكمّل بس العملات الناقصة. */
async function refreshUsdRateFromMarket() {
  if (!navigator.onLine || marketRateBusy) return false;
  const manual = state.rates?.manual;
  const crossMissing = rateCrossMissing(state.rates);
  if (!crossMissing && (manual || !rateAutoDue(state.rates))) return false;
  marketRateBusy = true;
  try {
    const fresh = await fetchMarketRate();
    if (!fresh) {
      state.rates = normalizeRates({ ...(state.rates || {}), autoAttemptAt: new Date().toISOString(), autoError: 'مصادر السوق مش راجعة' });
      saveLocalState();
      renderSettings();
      return false;
    }
    state.rates = normalizeRates({ ...(state.rates || {}), auto: fresh, autoAttemptAt: fresh.at, autoError: '' });
    saveLocalState();
    renderAll();
    queueSync();
    return true;
  } finally {
    marketRateBusy = false;
  }
}

/* سحب السعر من السكريبت دلوقتي بدل ما نستنى التحديث الجاي. */
async function refreshUsdRateNow() {
  if (!hasAccessKey()) {
    toast('محتاج مفتاح الوصول عشان السعر التلقائي يشتغل على الجهاز ده.', 'error');
    return;
  }
  const button = byId('refreshUsdRateBtn');
  const status = byId('usdRateAutoStatus');
  if (button) button.disabled = true;
  if (status) status.textContent = 'بنجيب السعر دلوقتي…';
  try {
    const url = state.sheets?.url || SHEETS_HARDCODED_URL;
    const result = await jsonp(appendAction(url, 'refreshrate', { callback: '__floosi_cb__', _: Date.now() }), 15000);
    if (result?.status === 'unauthorized') { handleUnauthorized(); return; }
    if (result?.status !== 'ok' || !result.auto) throw new Error(result?.message || 'السكريبت مارجّعش سعر');
    // السكريبت القديم مابيبعتش أسعار الريال/اليورو: بنكمّل الناقص من المتصفح،
    // وما بنمسحش الأسعار اللي على الجهاز أصلًا.
    const serverCross = result.auto.cross && Object.keys(result.auto.cross).length ? result.auto.cross : null;
    const auto = { ...result.auto, cross: serverCross || state.rates?.auto?.cross || {} };
    state.rates = normalizeRates({ ...(state.rates || {}), auto, autoAttemptAt: auto.at, autoError: '' });
    if (rateCrossMissing(state.rates)) {
      const fresh = await fetchMarketRate();
      if (fresh?.cross) state.rates = normalizeRates({ ...state.rates, auto: { ...state.rates.auto, cross: fresh.cross } });
    }
    if (!saveLocalState()) return;
    renderAll();
    queueSync();
    toast(`السعر اتجاب: ${money(state.rates.USD, { precise: true })} للدولار${state.rates.manual ? ' (والسعر اليدوي لسه شغال)' : ''}.`);
  } catch {
    if (status) status.textContent = usdRateAutoCopy();
    toast('مش قادر أجيب السعر دلوقتي — السعر اللي شغال زي ما هو.', 'error');
  } finally {
    if (button) button.disabled = !hasAccessKey();
  }
}

/* حالة السعر التلقائي بلغة واضحة: إمتى اتحدث، منين، وهل اليدوي شغال. */
function usdRateAutoCopy() {
  const rates = state.rates || {};
  const auto = rates.auto;
  const manual = rates.manual;
  const rate = value => money(value, { precise: true });
  if (!hasAccessKey()) return 'مفتاح الوصول مش على الجهاز ده، فالسعر التلقائي مش بيوصل. اكتب المفتاح من فوق وهو هيشتغل.';
  if (!auto) return 'مفيش سعر تلقائي محفوظ لسه. اضغط «جيب السعر دلوقتي» وهو هيمشي لوحده بعد كده ٣ مرات في اليوم.';
  const when = formatRateTime(auto.at);
  const from = auto.source || 'مصادر السوق';
  const failed = rates.autoError && rates.autoAttemptAt && Date.parse(rates.autoAttemptAt) > Date.parse(auto.at)
    ? `آخر محاولة فشلت ${formatRateTime(rates.autoAttemptAt)} — `
    : '';
  if (manual) {
    return `${failed}السعر اليدوي شغال: ${rate(manual.USD)}. التحديث التلقائي بيجيب ${rate(auto.USD)} (${when} من ${from}) — اضغط «رجّع التحديث التلقائي» عشان يمشي لوحده.`;
  }
  if (rateAutoStale(rates)) {
    return `${failed}التحديث التلقائي واقف: آخر قيمة صحية ${rate(auto.USD)} من ${when}، والسعر اللي شغال هو ده.`;
  }
  return `${failed}التحديث التلقائي شغال: ${rate(auto.USD)} للدولار — آخر تحديث ${when} من ${from}.`;
}

/* وقت التحديث زي ما هو بيفهمه: النهاردة، امبارح، أو بالتاريخ. */
function formatRateTime(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'وقت غير معروف';
  const clock = new Intl.DateTimeFormat('ar-EG', { hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Cairo' }).format(date);
  const day = getCairoDate(date);
  if (day === getCairoDate()) return `النهاردة ${clock}`;
  if (day === getCairoDate(new Date(Date.now() - 86400000))) return `امبارح ${clock}`;
  return `${formatDate(day)} ${clock}`;
}

/* فرق سعر Airtm: كام جنيه أقل من سعر الدولار اللي كتبه. Airtm بيتقيّم بسعره هو. */
function saveAirtmSpread() {
  const input = byId('airtmSpreadInput');
  const typed = String(input?.value ?? '').trim();
  const value = Number(typed);
  if (!typed || !Number.isFinite(value) || value < 0 || value > 50) {
    if (input) input.value = String(normalizeAirtmSpread(state.rates?.airtmSpread));
    toast('اكتب فرق بين صفر و٥٠ جنيه. الفرق القديم لسه شغال.', 'error');
    return;
  }
  state.rates = { ...(state.rates || {}), airtmSpread: normalizeAirtmSpread(value) };
  if (!saveLocalState()) return;
  renderAll();
  queueSync();
  const rate = normalizeUsdRate(state.rates?.USD) - normalizeAirtmSpread(value);
  toast(`اتحفظ فرق Airtm: ${money(Math.max(0.01, rate), { precise: true })} للدولار في Airtm.`);
}

function saveSheetsUrl() {
  const value = byId('sheetsUrlInput').value.trim();
  if (value && !/^https:\/\/script\.google\.com\/macros\/s\//i.test(value)) {
    toast('تأكد إن ده رابط Web App من Google Apps Script.', 'error');
    return;
  }
  state.sheets.url = value || SHEETS_HARDCODED_URL;
  saveLocalState();
  renderSettings();
  toast('تم حفظ رابط Apps Script.');
}

function exportData() {
  const copy = { ...state, profile: { ...(state.profile || {}), monthlyExpensePlans: { ...(state.monthlyPlans || {}) } } };
  const blob = new Blob([JSON.stringify(copy, null, 2)], { type: 'application/json;charset=utf-8' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = `floosi-backup-${getCairoDate()}.json`;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(link.href);
  toast('بدأ تنزيل النسخة الاحتياطية.');
}

async function importData(file) {
  if (!file) return;
  try {
    const text = await file.text();
    const data = JSON.parse(text);
    if (!window.confirm('استيراد النسخة هيستبدل بيانات الجهاز. هل تريد المتابعة؟')) return;
    if (!applyLoadedData(data)) return;
    shrinkAllowed = true;
    syncQueue?.clearPending();
    queueSync();
    toast('تم استيراد النسخة، وهتتبعت للشيت بعد لحظات.');
  } catch {
    toast('تعذر استيراد النسخة. راجع سلامة الملف ومساحة الحفظ على الجهاز؛ البيانات الحالية لم تتغير.', 'error');
  } finally {
    byId('importFileInput').value = '';
  }
}

function initEvents() {
  document.addEventListener('click', event => {
    const pageButton = event.target.closest('[data-page]');
    if (pageButton) {
      event.preventDefault();
      showPage(pageButton.dataset.page, { push: true });
      return;
    }
    const actionButton = event.target.closest('[data-action]');
    if (actionButton) {
      if (actionButton.matches('[data-action="toggle-category-essential"]')) return;
      if (!handleAction(actionButton)) extended?.handleAction(actionButton);
      return;
    }
    const closeButton = event.target.closest('[data-close]');
    if (closeButton) byId(closeButton.dataset.close)?.close();
  });
  byId('addTxHeader').addEventListener('click', () => extended?.openQuickAdd());
  byId('saveUsdRateBtn').addEventListener('click', saveUsdRate);
  const clearRateBtn = byId('clearUsdRateManualBtn');
  if (clearRateBtn) clearRateBtn.addEventListener('click', clearUsdRateManual);
  const refreshRateBtn = byId('refreshUsdRateBtn');
  if (refreshRateBtn) refreshRateBtn.addEventListener('click', () => { void refreshUsdRateNow(); });
  const saveSpreadBtn = byId('saveAirtmSpreadBtn');
  if (saveSpreadBtn) saveSpreadBtn.addEventListener('click', saveAirtmSpread);
  setupMoreMenu();
  byId('transactionForm').addEventListener('submit', saveTransaction);
  byId('goalForm').addEventListener('submit', saveGoal);
  byId('goalSaveForm').addEventListener('submit', saveGoalDeposit);
  byId('goalBoughtYes').addEventListener('click', () => answerGoalBought(true));
  byId('goalBoughtLater').addEventListener('click', () => answerGoalBought(false));
  // قفل النافذة من غير جواب = «لسه»، مش رفض دائم ولا سؤال كل مرة.
  byId('budgetProposalForm').addEventListener('submit', applyBudgetProposal);
  byId('budgetProposalList').addEventListener('input', updateBudgetProposalTotal);
  byId('budgetProposalLater').addEventListener('click', () => byId('budgetProposalDialog')?.close());
  byId('wrappedDialog')?.addEventListener('close', afterWrappedMonthFlow);
  byId('goalBoughtDialog').addEventListener('close', () => {
    if (goalBoughtAnswered) return;
    const index = Number(byId('goalBoughtIndex').value);
    const goal = state.goals[index];
    if (!goal || goal.archived) return;
    state.goals[index] = { ...goal, buySkippedAt: Number(goal.saved) || 0 };
    commitChanges('');
  });
  byId('txType').addEventListener('change', toggleTransactionFields);
  // تغيير المحفظة أو العملة بيعيد حساب سطر التحويل؛ وتغيير محفظة المصدر بيظبط العملة على عملتها.
  for (const id of ['txWallet', 'txToWallet', 'txCurrency']) {
    const field = byId(id);
    if (!field) continue;
    field.addEventListener('change', event => {
      if (event.target.id === 'txWallet' && byId('txType').value === 'transfer') {
        const wallet = walletFor(byId('txWallet').value);
        if (wallet) byId('txCurrency').value = wallet.currency || 'EGP';
      }
      syncTransferFx();
    });
  }
  for (const id of ['txAmount', 'txFxRate', 'txFxReceived']) {
    const field = byId(id);
    if (!field) continue;
    field.addEventListener('input', () => syncTransferFx({ from: id === 'txAmount' ? '' : (id === 'txFxRate' ? 'rate' : 'received') }));
  }
  for (const id of ['txAmount', 'txCategory', 'txType', 'txCurrency', 'txDate']) {
    const field = byId(id);
    if (field) field.addEventListener(id === 'txAmount' ? 'input' : 'change', renderTxCapWarning);
  }
  // الفئة أو نوع الحركة بيتغيّر ⇒ مدى البار بيتغيّر معاهم.
  for (const id of ['txCategory', 'txType']) {
    const field = byId(id);
    if (field) field.addEventListener('change', syncTxSliderScale);
  }
  const saveTodayExpectBtn = byId('saveTodayExpectBtn');
  if (saveTodayExpectBtn) saveTodayExpectBtn.addEventListener('click', saveTodayExpectation);
  const todayExpectInput = byId('todayExpectInput');
  if (todayExpectInput) todayExpectInput.addEventListener('keydown', event => {
    if (event.key === 'Enter') { event.preventDefault(); saveTodayExpectation(); }
  });
  const dailyExpectForm = byId('dailyExpectForm');
  if (dailyExpectForm) dailyExpectForm.addEventListener('submit', event => { event.preventDefault(); saveDailyExpectationPrompt(); });
  const dailyExpectSkip = byId('dailyExpectSkipBtn');
  if (dailyExpectSkip) dailyExpectSkip.addEventListener('click', skipDailyExpectationPrompt);
  const dailyExpectSuggestions = byId('dailyExpectSuggestions');
  if (dailyExpectSuggestions) dailyExpectSuggestions.addEventListener('click', event => {
    const chip = event.target.closest('[data-daily-suggest]');
    if (!chip) return;
    const input = byId('dailyExpectInput');
    if (!input) return;
    input.value = String(Number(chip.dataset.dailySuggest) || '');
    try { input.focus(); } catch { /* مش مهم */ }
  });
  byId('saveCoreBudgetBtn').addEventListener('click', saveCoreBudget);
  byId('transactionMonth').addEventListener('change', renderRecentTransactions);
  byId('transactionType').addEventListener('change', renderRecentTransactions);
  byId('transactionSearch').addEventListener('input', renderRecentTransactions);
  byId('clearFiltersBtn').addEventListener('click', () => {
    byId('transactionMonth').value = 'all';
    byId('transactionType').value = 'all';
    byId('transactionSearch').value = '';
    renderRecentTransactions();
  });
  byId('analyticsMonth').addEventListener('change', renderAnalytics);
  byId('saveProfileBtn').addEventListener('click', saveProfile);
  byId('saveSheetsUrlBtn').addEventListener('click', saveSheetsUrl);
  byId('keyGateForm').addEventListener('submit', event => { event.preventDefault(); void submitKeyGate(); });
  // إظهار المفتاح: مفيد لو الرقم طويل أو اتكتب غلط، وبيرجع مخفي مع كل فتحة للصفحة.
  const keyGateReveal = byId('keyGateReveal');
  if (keyGateReveal) keyGateReveal.addEventListener('click', () => {
    const field = byId('keyGateInput');
    if (!field) return;
    const showing = field.type === 'text';
    field.type = showing ? 'password' : 'text';
    keyGateReveal.textContent = showing ? 'إظهار' : 'إخفاء';
    keyGateReveal.setAttribute('aria-pressed', String(!showing));
    try { field.focus(); } catch { /* مش مهم */ }
  });
  // أول ما يبدأ يكتب تاني، رسالة الرفض القديمة تتشال.
  byId('keyGateInput').addEventListener('input', () => setKeyGateStatus(''));
  const changeKeyBtn = byId('changeKeyBtn');
  if (changeKeyBtn) changeKeyBtn.addEventListener('click', () => {
    const hasKey = hasAccessKey();
    openKeyGate(
      hasKey ? 'اكتب مفتاح الوصول الجديد. المفتاح القديم بيتلغي لما تحفظ الجديد من ناحية الشيت.' : '',
      { mode: hasKey ? 'update' : 'welcome' }
    );
  });
  byId('exportBtn').addEventListener('click', exportData);
  byId('importFileInput').addEventListener('change', event => importData(event.target.files?.[0]));
  for (const id of ['syncBtn', 'syncSettingsBtn']) {
    byId(id).addEventListener('click', () => {
      queueSync();
      if (readOutbox()) scheduleSync(0);
      toast('تم وضع أحدث نسخة في قائمة الإرسال.');
    });
  }
  const remoteLoad = byId('remoteNoteLoad');
  if (remoteLoad) remoteLoad.addEventListener('click', async () => {
    if (remoteLoad.disabled) return;
    remoteLoad.disabled = true;
    try {
      const loaded = await loadFromSheets({ silent: false, confirmReplace: true });
      if (loaded) showRemoteNote(false);
    } finally { remoteLoad.disabled = false; }
  });
  for (const id of ['loadSheetBtn', 'loadSettingsBtn']) {
    byId(id).addEventListener('click', async event => {
      const button = event.currentTarget;
      if (button.disabled) return;
      button.disabled = true;
      try { await loadFromSheets({ silent: false, confirmReplace: true }); } finally { button.disabled = false; }
    });
  }
  window.addEventListener('popstate', () => showPage(getPageFromUrl()));
  window.addEventListener('online', () => {
    setConnection('رجع الإنترنت — جاري متابعة الإرسال', 'good');
    if (readOutbox()) scheduleSync(250);
  });
  window.addEventListener('offline', () => setConnection('بدون إنترنت — التغييرات محفوظة محلياً', 'bad'));
  window.addEventListener('focus', () => { if (navigator.onLine && readOutbox()) scheduleSync(250); });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    if (navigator.onLine && readOutbox()) scheduleSync(250);
    // رجعت للتطبيق: شوف الشيت على طول بدل ما تستنى الدورة الجاية.
    if (navigator.onLine) { clearTimeout(remotePollTimer); void checkRemoteChange(); }
  });
  window.addEventListener('storage', event => {
    if (event.key === OUTBOX_KEY && event.newValue && !syncQueue?.isRunning() && navigator.onLine) scheduleSync(350);
  });
  window.addEventListener('pagehide', () => {
    clearTimeout(remotePollTimer);
    syncQueue?.dispose();
    const pending = readOutbox();
    if (!pending || syncQueue?.isRunning() || !navigator.onLine) return;
    const body = new URLSearchParams({ data: JSON.stringify(pending.payload) });
    if (body.toString().length < 60000 && navigator.sendBeacon) {
      navigator.sendBeacon(appendAction(state.sheets?.url || SHEETS_HARDCODED_URL, 'sync'), body);
    }
  });
}

/* سحب من فوق لتحديث البيانات من الشيت: لمس بس، ومن أول الصفحة بس، ومش بيعطّل السكرول العادي. */
function initPullToRefresh() {
  const indicator = byId('pullRefresh');
  const label = indicator?.querySelector('.pull-refresh-label');
  if (!indicator || !('ontouchstart' in window)) return;
  const threshold = 62;
  let startY = 0;
  let startX = 0;
  let distance = 0;
  let tracking = false;
  let busy = false;

  const atTop = () => (window.scrollY || document.documentElement.scrollTop || 0) <= 0;
  /* لو اللمسة بدأت جوه حاجة بتتسحب بالعرض (شريط الفئات)، دي سحبة عرضية مش
     سحب لتحديث الصفحة — بنسيبها للمتصفح. */
  const insideHorizontalScroller = target => {
    let node = target instanceof Element ? target : target?.parentElement;
    while (node && node !== document.body) {
      const style = window.getComputedStyle?.(node);
      const overflowX = style?.overflowX || '';
      if ((overflowX === 'auto' || overflowX === 'scroll') && node.scrollWidth - node.clientWidth > 1) return true;
      node = node.parentElement;
    }
    return false;
  };
  const paint = () => {
    indicator.style.setProperty('--pull', `${distance}px`);
    indicator.classList.toggle('is-ready', distance >= threshold);
    if (label) label.textContent = distance >= threshold ? 'سيب عشان تحدّث' : 'اسحب للتحديث';
  };
  const reset = () => {
    tracking = false;
    distance = 0;
    indicator.classList.remove('is-pulling', 'is-ready');
    indicator.style.setProperty('--pull', '0px');
  };

  document.addEventListener('touchstart', event => {
    if (busy || event.touches.length !== 1 || !atTop() || document.querySelector('dialog[open]')) { tracking = false; return; }
    if (insideHorizontalScroller(event.target)) { tracking = false; return; }
    startY = event.touches[0].clientY;
    startX = event.touches[0].clientX;
    tracking = true;
    distance = 0;
    indicator.classList.add('is-pulling');
  }, { passive: true });

  document.addEventListener('touchmove', event => {
    if (!tracking || busy) return;
    if (event.touches.length !== 1) { reset(); return; }
    const delta = event.touches[0].clientY - startY;
    const sideways = Math.abs(event.touches[0].clientX - startX);
    // سكرول عادي (فوق أو الصفحة مش في الأول أو السحبة بالعرض) — نسيب المتصفح يعمل شغله.
    if (delta <= 0 || !atTop() || sideways > Math.abs(delta)) { if (distance) { distance = 0; paint(); } if (sideways > Math.abs(delta)) reset(); return; }
    event.preventDefault();
    distance = Math.min(96, delta * 0.55);
    paint();
  }, { passive: false });

  document.addEventListener('touchend', () => {
    if (!tracking || busy) return;
    const shouldRefresh = distance >= threshold;
    reset();
    if (!shouldRefresh) return;
    busy = true;
    indicator.classList.add('is-busy');
    if (label) label.textContent = 'بيحدّث من الشيت…';
    // نفس تحميل الشيت، من غير سؤال إلا لو فيه تغييرات لسه ما وصلتش للشيت.
    void loadFromSheets({ silent: false, confirmReplace: Boolean(readOutbox()) }).finally(() => {
      busy = false;
      indicator.classList.remove('is-busy');
      indicator.style.setProperty('--pull', '0px');
      if (label) label.textContent = 'اسحب للتحديث';
    });
  }, { passive: true });

  document.addEventListener('touchcancel', () => { if (!busy) reset(); }, { passive: true });
}

/* عامل الخدمة: بيخلي التطبيق يتثبت على الشاشة ويشتغل زي تطبيق. الكاش مش بيخدم نسخة قديمة
   لأن الصفحة نفسها بتتقري من الشبكة الأول. */
function initServiceWorker() {
  if (!('serviceWorker' in navigator) || !window.isSecureContext) return;
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  });
}

async function init() {
  initServiceWorker();
  dropStaleFaceIdRecord();
  // التطبيق بيفتح على طول: مفيش قفل بصمة ومفيش شاشة مفتاح بتقف في الطريق.
  // مفتاح الوصول بيفضل محفوظ على الجهاز للمزامنة، وبيتكتب من الإعدادات لو احتاجه.
  initializeSyncQueue();
  injectIcons();
  // منتقي يوم الشهر (١..٣١) بيتظبط قبل الشاشات عشان زر اليوم في فورم المصروف المتكرر يلاقيه.
  mountDayPicker();
  extended = mountExtendedFeatures({ getState: () => state, commitChanges, notify: toast, money, formatDate, formatMonth, preciseFormat });
  // نفس شريط السحب في فورم الحركة الكامل: السحب بيكتب في خانة المبلغ، والخانة بتحرك المقبض.
  txAmountSlider = createAmountSlider({
    input: byId('txAmount'),
    range: byId('txAmountRange'),
    bubble: byId('txAmountBubble'),
    hint: byId('txAmountHint'),
    root: byId('txAmountSlider'),
    describe: scale => txSliderHint(scale),
    onChange: () => renderTxCapWarning(),
  });
  initEvents();
  mountDatePickers({ today: getCairoDate });
  initPullToRefresh();
  initChartTooltips();
  renderAll();
  showPage(getPageFromUrl());
  // سؤال متوقع النهاردة بعد الرسم، وبعد مهلة قصيرة للتحميل الأول من الشيت.
  scheduleDailyExpectationPrompt();
  // أول الشهر: الـWrapped بيفتح لوحده وبعده اقتراح الميزانية — مرة واحدة في الشهر.
  scheduleMonthStart();
  if (cartMergedOnLoad) commitChanges(`نقلنا ${cartMergedOnLoad} من سلة المشتريات لأهداف الادخار.`);
  if (recurringAlignedOnLoad) commitChanges('الحركة اللي اتسجلت من القالب المتكرر اتبعتت نوعه الجديد.');
  // المصروف المتكرر مابيتسجلش لوحده: في يومه بنسأله «هتدفع النهاردة؟»، وقبلها بيومين بننبهه.
  extended?.askRecurringDue();
  const normalizedLocal = normalizeCategoryIcons(state.categories);
  if (normalizedLocal.changed) {
    state.categories = normalizedLocal.categories;
    commitChanges('');
  }
  // من غير مفتاح: التطبيق بيفتح عادي، والمزامنة بس هي اللي واقفة، والحالة دي
  // مكتوبة في الإعدادات وفي سطر الاتصال. مفيش شاشة بتقفل التطبيق.
  const pending = readOutbox();
  if (pending) {
    setConnection(navigator.onLine ? 'في انتظار إرسال تغييرات محفوظة' : 'بدون إنترنت — التغييرات محفوظة محلياً', navigator.onLine ? 'idle' : 'bad');
    if (navigator.onLine) scheduleSync(500);
  } else {
    const last = localStorage.getItem(LAST_SYNC_KEY);
    if (last) {
      byId('lastSyncLabel').textContent = formatSyncTime(last);
      setConnection(formatSyncTime(last), 'good');
    }
  }
  // متجر فاضي فعلاً بيجيب نسخة الشيت لوحده أول ما يفتح. أي بيانات محلية حقيقية بتمنع التحميل التلقائي،
  // فمفيش نسخة شيت أقدم بتمسح شغل موجود على الجهاز.
  if (!hasLocalData() && !readOutbox() && navigator.onLine) void loadFromSheets({ silent: false, confirmReplace: false });
  if (!hasAccessKey()) setConnection('المزامنة محتاجة مفتاح الوصول — اكتبه من الإعدادات', 'idle');
  startRemoteWatch();
  // نفس الحكاية لو مفيش تحميل من الشيت: السعر بيتجاب من المتصفح لو عدّى ٧ ساعات.
  void refreshUsdRateFromMarket();
}

init();
