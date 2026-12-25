import {
  DEFAULT_STATE,
  LEGACY_CATEGORY_ALIASES,
  LEGACY_STORAGE_KEY,
  calculateDailyRollover,
  calculateMonthMetrics,
  calculateWeeklyRollover,
  categoryCapOverview,
  categoryCapStatus,
  categoryEmoji,
  categoryMonthSpent,
  categoryTotals,
  currentMonthKey,
  dailyExpectationCopy,
  dailyExpectationSummary,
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
  splitCategoriesForSheet,
  resolveCoreCategory,
  totalBudgetedCaps,
  toEGP,
  weeklyLineCopy,
} from './finance.js?v=20261224zj';
import { createSyncQueue, DEFAULT_OUTBOX_KEY } from './sync-queue.js?v=20261224zj';
import { mountExtendedFeatures } from './extended.js?v=20261224zj';
import { mountDatePickers } from './datepicker.js?v=20261224zj';
import {
  enrollFaceId,
  faceIdSupported,
  forgetFaceId,
  hasFaceId,
  platformAuthenticatorAvailable,
  unlockWithFaceId,
} from './faceid.js?v=20261224zj';

// Same Apps Script Web App URL used by the uploaded app.
const SHEETS_HARDCODED_URL = 'https://script.google.com/macros/s/AKfycbzZVRo77cvGeB34_Isf8eApsyOVbcraW071B6d38aX8d38MLimnRi4LyVME0kvis0Gg4A/exec';
const OUTBOX_KEY = DEFAULT_OUTBOX_KEY;
const CLIENT_ID_KEY = 'floosi_sync_client_id_v1';
// مفتاح الوصول بتاع السكريبت. بيتحفظ على الجهاز ده بس — مش في الكود ولا في الموقع.
const ACCESS_KEY_STORAGE = 'floosi_access_key_v1';
const LAST_SYNC_KEY = 'floosi_lastSync';
const REMOTE_REV_KEY = 'floosi_remote_saved_at';
const REMOTE_POLL_MS = 25000;
const REMOTE_POLL_MAX_MS = 300000;
const PAGE_META = {
  dashboard: ['نظرة عامة', 'ملخصك المالي'],
  transactions: ['المعاملات', 'دخل ومصروف واضحين'],
  wallets: ['المحافظ', 'سيولتك في مكان واحد'],
  budget: ['الميزانية', 'خطة الشهر وحدّ اليوم'],
  weekly: ['ميزانية الأسابيع', 'قسّم الشهر أسبوع أسبوع'],
  debts: ['الديون', 'اللي عليك واللي ليك'],
  investments: ['الاستثمارات', 'قيمة أصولك الحالية'],
  goals: ['أهداف الادخار', 'كل خطوة بتقرّبك'],
  insights: ['تحليلاتي', 'صورة أوضح عن عاداتك'],
  categories: ['الفئات', 'صنّفها بطريقتك'],
  shopping: ['سلة المشتريات', 'خطط قبل ما تشتري'],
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
let state = loadState();
let syncQueue = null;
let remotePollTimer = null;
let remotePollDelay = REMOTE_POLL_MS;
let remoteCheckBusy = false;
let sheetLoadInFlight = false;
let extended = null;
let activePage = 'dashboard';
let toastTimer = null;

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
    rates: { ...DEFAULT_STATE.rates, USD: normalizeUsdRate(saved.rates?.USD) },
    sheets: { ...DEFAULT_STATE.sheets, ...(saved.sheets || {}) },
    monthlyPlans: plans,
    dailyExpectations: saved.dailyExpectations && typeof saved.dailyExpectations === 'object' && !Array.isArray(saved.dailyExpectations) ? saved.dailyExpectations : {},
    coreBudget: getCoreBudgetMap({ coreBudget: saved.coreBudget || {}, budget: saved.budget || [], categories: saved.categories || [] }),
  };
  if (!next.sheets.url) next.sheets.url = SHEETS_HARDCODED_URL;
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
  if (!PAGE_META[page]) page = 'dashboard';
  activePage = page;
  document.querySelectorAll('.page-view').forEach(view => view.classList.toggle('is-active', view.dataset.view === page));
  document.querySelectorAll('.nav-link[data-page]').forEach(button => button.classList.toggle('is-active', button.dataset.page === page));
  setMoreMenuOpen(false);
  const moreToggle = byId('mobileMoreToggle');
  if (moreToggle) moreToggle.classList.toggle('is-active', ['weekly', 'debts', 'investments', 'insights', 'categories', 'shopping', 'recurring', 'settings'].includes(page));
  byId('pageTitle').textContent = PAGE_META[page][0];
  byId('topbarEyebrow').textContent = PAGE_META[page][1];
  if (push) {
    const url = new URL(location.href);
    url.searchParams.set('page', page);
    history.pushState({ page }, '', `${url.pathname}${url.search}${url.hash}`);
  }
  if (page === 'budget') renderBudget();
  if (page === 'transactions') renderTransactions();
  if (page === 'goals') renderGoals();
  if (page === 'insights') renderAnalytics();
  if (page === 'settings') renderSettings();
  if (['wallets', 'weekly', 'debts', 'investments', 'categories', 'shopping', 'recurring'].includes(page)) extended?.renderPage(page);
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
    ordered.forEach(month => choices.push(`<option value="${month}">${escapeHTML(formatMonth(month))}</option>`));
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
  dailyBar.style.background = dailyNegative ? 'linear-gradient(90deg,#ea7786,#f2a0a1)' : rollover.todayProgress >= .8 ? 'linear-gradient(90deg,#dfb568,#efd39b)' : '';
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
  monthBar.style.background = metric.monthlyRemaining < 0 ? 'linear-gradient(90deg,#e27a84,#f2a0a1)' : '';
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
  const assets = state.wallets.reduce((sum, wallet) => sum + toEGP(wallet.balance, wallet.currency, state.rates), 0);
  byId('metricAssets').textContent = money(assets);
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
  bar.style.background = summary.hasExpectation && summary.ratio > 1 ? 'linear-gradient(90deg,#ea7786,#f2a0a1)' : '';
  byId('todayExpectCopy').textContent = dailyExpectationCopy(summary, money);
}

function dateOffset(dateKey, offset) {
  const date = new Date(`${dateKey}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + offset);
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}`;
}

function expenseOn(dateKey) {
  return state.transactions.filter(tx => tx.type === 'expense' && tx.date === dateKey)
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

function renderMonthWeekChart(container, monthKey) {
  if (!container) return;
  const totals = [0, 0, 0, 0, 0];
  state.transactions.forEach(tx => {
    if (tx.type !== 'expense' || !String(tx.date || '').startsWith(monthKey)) return;
    const day = Number(String(tx.date).slice(8, 10));
    if (day >= 1 && day <= 31) totals[Math.min(4, Math.floor((day - 1) / 7))] += toEGP(tx.amount, tx.currency, state.rates);
  });
  const max = Math.max(...totals, 1);
  container.innerHTML = totals.map((value, index) => {
    const height = value > 0 ? Math.max(7, value / max * 100) : 3;
    return `<div class="chart-day" title="الأسبوع ${index + 1}: ${escapeHTML(money(value))}"><span class="chart-day-amount">${value > 0 ? escapeHTML(numberFormat.format(Math.round(value))) : ''}</span><div class="chart-bar-wrap"><span class="chart-bar${value === 0 ? ' is-empty' : ''}" style="height:${height}%"></span></div><span class="chart-day-label">الأسبوع ${index + 1}</span></div>`;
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
    const type = tx.type === 'income' ? 'income' : tx.type === 'transfer' ? 'transfer' : 'expense';
    const categoryKey = getTransactionCategoryKey(tx);
    const label = type === 'income' ? 'دخل' : type === 'transfer' ? 'تحويل' : getCategoryName(categoryKey);
    const amount = toEGP(tx.amount, tx.currency, state.rates);
    const rawAmount = `${type === 'income' ? '+' : type === 'expense' ? '−' : ''}${preciseFormat.format(Math.abs(Number(tx.amount) || 0))} ${escapeHTML(tx.currency || 'EGP')}`;
    const icon = type === 'income' ? '↙' : type === 'transfer' ? '⇄' : getCategoryIcon(categoryKey);
    const id = escapeHTML(tx.id ?? '');
    return `<div class="tx-row"><span class="tx-icon">${escapeHTML(icon)}</span><span class="tx-main"><strong class="tx-title">${escapeHTML(tx.desc || label || 'حركة مالية')}</strong><small class="tx-meta">${escapeHTML(label)} · ${escapeHTML(formatDate(tx.date))}${tx.note ? ` · ${escapeHTML(tx.note)}` : ''}${tx.auto ? ' · <span class="auto-tag">تلقائي</span>' : ''}</small></span><span class="tx-side"><strong class="tx-amount${type === 'income' ? ' is-income' : type === 'expense' ? ' is-expense' : ''}" title="${escapeHTML(money(amount))}">${rawAmount}</strong><span class="tx-actions"><button class="tx-action" type="button" data-action="edit-transaction" data-id="${id}" aria-label="تعديل"><span data-icon="edit"></span></button><button class="tx-action danger" type="button" data-action="delete-transaction" data-id="${id}" aria-label="حذف"><span data-icon="trash"></span></button></span></span></div>`;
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
      const haystack = `${tx.desc || ''} ${tx.note || ''} ${getCategoryName(getTransactionCategoryKey(tx))} ${tx.type || ''}`.toLocaleLowerCase();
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
  todayRatio.style.background = rollover.remainingToday < 0 ? 'linear-gradient(90deg,#e27a84,#f2a0a1)' : '';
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
    const color = ratio > 1 ? '#ee8992' : category.color;
    const remain = limit - amount;
    return `<div class="budget-spent-row"><span class="budget-spent-name"><span class="category-emoji">${escapeHTML(category.icon || '🧾')}</span>${escapeHTML(category.name)}</span><span class="category-meter"><span style="width:${Math.max(amount > 0 ? 3 : 0, Math.min(100, ratio * 100))}%;--category-color:${escapeHTML(color)}"></span></span><span class="budget-spent-values"><strong>${escapeHTML(money(amount))}</strong> / ${limit > 0 ? escapeHTML(money(limit)) : 'بدون حد'}${limit > 0 ? ` · ${remain >= 0 ? 'باقي' : 'زيادة'} ${escapeHTML(money(Math.abs(remain)))}` : ''}</span></div>`;
  }).join('');
}

function renderGoalPreview() {
  const goals = (state.goals || []).filter(goal => !goal.achieved).slice(0, 3);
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
  const goals = state.goals || [];
  const savedTotal = goals.reduce((sum, goal) => sum + (Number(goal.saved) || 0), 0);
  const targetTotal = goals.reduce((sum, goal) => sum + (Number(goal.target) || 0), 0);
  byId('goalActiveCount').textContent = String(goals.filter(goal => !goal.achieved).length);
  byId('goalSavedTotal').textContent = money(savedTotal);
  byId('goalTargetTotal').textContent = money(targetTotal);
  const grid = byId('goalGrid');
  if (!goals.length) {
    grid.innerHTML = '<div class="panel empty-state" style="grid-column:1/-1">مفيش أهداف لسه. ابدأ بهدف صغير وواضح — حتى لو مبلغ بسيط.</div>';
    return;
  }
  grid.innerHTML = goals.map((goal, index) => {
    const target = Number(goal.target) || 0;
    const saved = Number(goal.saved) || 0;
    const ratio = target > 0 ? Math.min(100, saved / target * 100) : 0;
    const remaining = Math.max(0, target - saved);
    const date = goal.deadline || goal.date;
    return `<article class="goal-card"><div class="goal-card-top"><div class="goal-card-title"><span class="goal-icon">${escapeHTML(goal.icon || '🎯')}</span><span><h3>${escapeHTML(goal.name || 'هدف ادخار')}</h3><p class="goal-deadline">${date ? `الموعد ${escapeHTML(formatDate(date))}` : 'موعدك مفتوح — استمر'}</p></span></div><span class="goal-card-actions"><button class="tx-action" type="button" data-action="edit-goal" data-index="${index}" aria-label="تعديل الهدف"><span data-icon="edit"></span></button><button class="tx-action danger" type="button" data-action="delete-goal" data-index="${index}" aria-label="حذف الهدف"><span data-icon="trash"></span></button></span></div><div class="goal-progress-caption"><span>المدخر <strong>${escapeHTML(money(saved))}</strong></span><strong>${Math.round(ratio)}%</strong></div><div class="meter-track"><span style="width:${ratio}%"></span></div><div class="goal-card-foot"><span>المتبقي ${escapeHTML(money(remaining))}</span><span>من ${escapeHTML(money(target))}</span></div></article>`;
  }).join('');
  injectIcons(grid);
}

function renderAnalytics() {
  updateMonthSelects();
  const select = byId('analyticsMonth');
  const month = select?.value || currentMonthKey();
  const metric = monthMetrics(month);
  byId('analysisSpent').textContent = money(metric.expenses);
  byId('analysisForecast').textContent = money(metric.projectedMonthExpenses);
  byId('analysisSavingRate').textContent = percent(metric.savingRate);
  byId('analysisDaysLeft').textContent = String(metric.daysRemaining);
  byId('analysisForecastNote').textContent = metric.hasExpectedMonthly
    ? `الخطة ${money(metric.expectedMonthly)} · المتوقع ${metric.projectedMonthExpenses > metric.expectedMonthly ? 'يتجاوزها' : 'داخلها'}`
    : 'حدد سقوف فئاتك لمقارنة أدق';
  byId('analysisMonthLabel').textContent = formatMonth(month);
  renderMonthWeekChart(byId('monthWeekChart'), month);
  renderCategoryBreakdown(byId('analysisCategories'), month, 8);
  const title = byId('insightTitle');
  const text = byId('insightText');
  if (!state.transactions.some(tx => String(tx.date || '').startsWith(month))) {
    title.textContent = 'ابدأ بالتسجيل';
    text.textContent = 'سجّل أول معاملة في الشهر عشان تشوف اتجاه مصاريفك بصورة أدق.';
  } else if (metric.hasExpectedMonthly && metric.monthlyRemaining < 0) {
    title.textContent = 'مصاريفك عدّت الخطة';
    text.textContent = `التجاوز الحالي ${money(Math.abs(metric.monthlyRemaining))}. راجع أعلى فئة صرف وعدّل سقوف فئاتك لو أولوياتك اتغيرت.`;
  } else if (metric.hasExpectedMonthly && metric.projectedMonthExpenses > metric.expectedMonthly) {
    title.textContent = 'خفّف الإيقاع شوية';
    text.textContent = `لو استمر الصرف بنفس المعدل، ممكن توصل إلى ${money(metric.projectedMonthExpenses)} قبل نهاية الشهر.`;
  } else if (metric.income > 0 && metric.savingRate >= 20) {
    title.textContent = 'معدل ادخار قوي';
    text.textContent = `أنت مدخر تقريباً ${percent(metric.savingRate)} من دخلك المسجل. حافظ على نفس العادة.`;
  } else if (metric.income > 0 && metric.savings < 0) {
    title.textContent = 'المصروف أعلى من الدخل';
    text.textContent = `الفرق المسجل ${money(Math.abs(metric.savings))}. ابدأ بمراجعة المصاريف المتكررة والفئات الأعلى.`;
  } else {
    title.textContent = 'تابع خطتك بهدوء';
    text.textContent = 'تسجيل المصاريف أولاً بأول يخلّي توقع نهاية الشهر أقرب للواقع.';
  }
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
  const last = localStorage.getItem(LAST_SYNC_KEY);
  byId('syncSettingsStatus').textContent = last ? formatSyncTime(last) : (readOutbox() ? 'في انتظار الإرسال' : 'لم تتم المزامنة بعد');
  const keyStatus = byId('accessKeyStatus');
  if (keyStatus) {
    keyStatus.textContent = hasAccessKey()
      ? 'المفتاح متسجل على الجهاز ده'
      : 'مفيش مفتاح على الجهاز — المزامنة موقوفة لحد ما تكتبه';
  }
}

function renderAll() {
  updateMonthSelects();
  renderFaceIdSettings();
  renderDashboard();
  renderTransactions();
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
  if (revision) payload.sync = { clientId: revision.clientId, revision: revision.revision, requestId: revision.requestId, changedAt: revision.changedAt };
  return payload;
}

function readOutbox() {
  return syncQueue ? syncQueue.pending() : safeRead(OUTBOX_KEY, null);
}

function queueSync() {
  if (!syncQueue) return;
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

/* صفحة الترحيب ليها تلات أشكال بنفس العناصر ونفس السلوك، الكلام بس هو اللي بيتغير:
   أول مرة (ترحيب)، والسكريبت اللي رفض المفتاح، والرجوع للمفتاح لما البصمة ماتعرفش. */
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
  fallback: {
    eyebrow: 'مفتاح الوصول',
    title: 'اكتب مفتاح الوصول',
    lead: 'البصمة مامشيتش، والمفتاح هو اللي بيفتح التطبيق.',
    cta: 'ادخل على فلوسي',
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
  if (keyGateOpen) return;
  forgetAccessKey();
  clearTimeout(remotePollTimer);
  remotePollTimer = null;
  setConnection('السكريبت رفض المفتاح — اكتب مفتاح الوصول الجديد', 'bad');
  openKeyGate('السكريبت رفض المفتاح المحفوظ على الجهاز. اكتب مفتاح الوصول الجديد عشان المزامنة ترجع.');
}

/* ══════════════════════════════════════════════════════════════════
   قفل Face ID: فوق مفتاح الوصول، مش بداله. لو الجهاز مسجّل بصمة، التطبيق
   بيفتح على شاشة قفل صغيرة بتطلب الوش الأول. لو البصمة اتلغت أو مش متاحة،
   زرار «استخدم مفتاح الوصول» بيفتح شاشة المفتاح زي الأول.
   ══════════════════════════════════════════════════════════════════ */
let faceIdSupport = null;
let faceLockAttempt = 0;
let faceLockResolve = null;
/* فيه طلب بصمة شغال دلوقتي؟ طلب واحد بس في المرة. */
let faceLockPending = false;
/* طلب اترفض أسرع من كده يعني المتصفح مافتحش شاشة بصمة أصلاً. */
const FACE_LOCK_INSTANT_MS = 250;
/* البصمة اللي مابتفهمش: عدّاد المحاولات اللي هو عملها بنفسه، مش المحاولة اللي بتحصل لوحدها. */
let faceLockFailures = 0;
const FACE_LOCK_TRIES = 2;
const FACE_LOCK_HINT = 'دوس في أي حتة في الشاشة وهو هيسأل Face ID على طول.';

function setFaceLockHint(message) {
  const hint = byId('faceLockHint');
  if (hint) hint.textContent = message || '';
}

/* المحتوى مستخبي من أول رسم بسكريبت صغير في index.html، عشان التطبيق مايبانش لحظة
   قبل القفل. بنشيل الاستخباء ده أول ما القفل يظهر، وبنلغي شبكة الأمان بتاعة السكريبت. */
function releaseFaceLockCover() {
  try { clearTimeout(window.__flossiUncover); } catch { /* مش مهم */ }
  window.__flossiUncover = null;
  document.documentElement.classList.remove('is-face-locked');
}

function perfMark(name) {
  try { performance.mark(name); } catch { /* مش مهم */ }
}

function openFaceLock() {
  const lock = byId('faceLock');
  if (!lock) return;
  faceLockFailures = 0;
  lock.hidden = false;
  releaseFaceLockCover();
  document.body.classList.add('is-key-locked');
  setFaceLockStatus('');
  setFaceLockHint(FACE_LOCK_HINT);
  perfMark('flossi-lock-shown');
}

function closeFaceLock() {
  const lock = byId('faceLock');
  if (lock) lock.hidden = true;
  document.body.classList.remove('is-key-locked');
}

function setFaceLockStatus(message, mode = '') {
  const status = byId('faceLockStatus');
  if (!status) return;
  status.textContent = message || '';
  status.className = 'key-gate-status' + (mode ? ` is-${mode}` : '');
}

/* قفل التطبيق لحد ما الوش يعدّي، أو لحد ما يختار مفتاح الوصول.
   سفاري بيرفض طلب البصمة من غير لمسة، فالشاشة كلها بقت هي اللمسة:
   أي دوسة في أي حتة بتبدأ الطلب فوراً، والزرار الكبير لسه موجود ومكتوب عليه.
   وبنحاول كمان لوحدنا أول ما القفل يظهر: المتصفح اللي بيسمح بالطلب من غير
   لمسة (زي ما بنتمنى على الآيفون) هيفتح الوش على طول، واللي بيرفضه بيرجع
   في صمت ومفيش أي رسالة خطأ بتظهر. */
function waitForFaceId() {
  return new Promise(resolve => {
    faceLockResolve = resolve;
    openFaceLock();
    void attemptFaceId({ auto: true });
  });
}

function settleFaceLock(opened) {
  const resolve = faceLockResolve;
  faceLockResolve = null;
  faceLockPending = false;
  closeFaceLock();
  releaseFaceLockCover();
  if (resolve) resolve(opened);
}

/* اللمسة على القفل: على الموبايل اللمسة بتبدأ عند نزول الصباع مش عند رفعه،
   فالطلب بيتبعت من نفس اللحظة بدل ما يستنى الكليك. الكليك بيفضل للكيبورد
   وللمتصفحات اللي ملهاش pointer events، ولو الطلب اللي من نزول الصباع
   اترفض فوراً (المتصفح مافتحش شاشة بصمة) الكليك بيحاول تاني بنفس اللمسة. */
function startFaceIdFromTap() {
  void attemptFaceId();
}

/* المتصفح رفض الطلب قبل ما يفتح أي شاشة: مش محاولة من محاولاته، ومش خطأ يستاهل رسالة. */
function refusedWithoutAsking(reason, startedAt) {
  const instant = performance.now() - startedAt < FACE_LOCK_INSTANT_MS;
  return instant && (reason === 'NotAllowedError' || reason === 'SecurityError' || reason === 'NotSupportedError');
}

function initFaceLock() {
  const lock = byId('faceLock');
  if (!lock) return;
  // نزول الصباع بيبدأ الطلب فوراً. لو المحتوى أطول من الشاشة (موبايل صغير)
  // السحب لازم يفضل سحب، فبنرجع للكليك في الحالة دي.
  if (typeof window.PointerEvent === 'function') {
    lock.addEventListener('pointerdown', event => {
      if (event.isPrimary === false) return;
      if (lock.scrollHeight > lock.clientHeight + 4) return;
      const target = event.target instanceof Element ? event.target : null;
      if (target && target.closest('#faceLockKeyBtn')) return;
      startFaceIdFromTap();
    }, { passive: true });
  }
  const faceLockBtn = byId('faceLockBtn');
  if (faceLockBtn) faceLockBtn.addEventListener('click', () => {
    startFaceIdFromTap();
  });
  // الشاشة كلها زرار: أي دوسة برّه الزرارين بتبدأ البصمة على طول. الزرارين ليهم
  // معالجهم، فمفيش محاولتين من دوسة واحدة.
  lock.addEventListener('click', event => {
    const target = event.target instanceof Element ? event.target : null;
    if (target && target.closest('#faceLockBtn, #faceLockKeyBtn')) return;
    startFaceIdFromTap();
  });
  const faceLockKeyBtn = byId('faceLockKeyBtn');
  if (faceLockKeyBtn) faceLockKeyBtn.addEventListener('click', () => {
    settleFaceLock(false);
    openKeyGate('اكتب مفتاح الوصول عشان تفتح. تقدر تفعّل Face ID تاني من الإعدادات بعد كده.', { mode: 'fallback' });
  });
}

async function attemptFaceId({ auto = false } = {}) {
  // طلب واحد بس في المرة: اللمسة الواحدة بتعمل حدثين (نزول الصباع + كليك)،
  // ومش عايزين طلبين يتزاحموا على نفس شاشة البصمة.
  if (faceLockPending) return false;
  const attempt = ++faceLockAttempt;
  const startedAt = performance.now();
  faceLockPending = true;
  if (!auto) setFaceLockStatus('بنسأل Face ID…', 'checking');
  try {
    const result = await unlockWithFaceId();
    if (attempt !== faceLockAttempt) return false;
    if (result.ok) {
      faceLockFailures = 0;
      settleFaceLock(true);
      return true;
    }
    if (result.reason === 'missing') {
      settleFaceLock(false);
      openKeyGate('البصمة اللي على الجهاز مابقتش موجودة. اكتب مفتاح الوصول، وبعدها فعّل Face ID تاني من الإعدادات.', { mode: 'fallback' });
      return false;
    }
    if (refusedWithoutAsking(result.reason, startedAt)) {
      if (!auto) setFaceLockStatus('');
      return false;
    }
    return failFaceLock({ auto });
  } catch {
    if (attempt !== faceLockAttempt) return false;
    return failFaceLock({ auto });
  } finally {
    if (attempt === faceLockAttempt) faceLockPending = false;
  }
}

/* المحاولة اللي من غير لمسة بتترفض في صمت على الآيفون، فمش بنحسبها محاولة
   ومش بنخضّ الشاشة برسالة. اللمس هو اللي بيتحسب: مرتين وبعدهم مفتاح الوصول. */
function failFaceLock({ auto }) {
  if (auto) return false;
  faceLockFailures += 1;
  if (faceLockFailures >= FACE_LOCK_TRIES) {
    settleFaceLock(false);
    openKeyGate('Face ID مافتحش مرتين ورا بعض. اكتب مفتاح الوصول عشان تدخل.', { mode: 'fallback' });
    return false;
  }
  setFaceLockStatus('Face ID مااتعرفش. جرب تاني، أو افتح بمفتاح الوصول.', 'bad');
  setFaceLockHint(`فاضل ${FACE_LOCK_TRIES - faceLockFailures} محاولة، وبعدها هطلب مفتاح الوصول.`);
  return false;
}

/* شاشة الإعدادات: بتقول الحالة الحقيقية، ومابتوعدش بحاجة المتصفح مابيدعمهاش. */
function renderFaceIdSettings() {
  const status = byId('faceIdStatus');
  const button = byId('faceIdToggleBtn');
  const label = byId('faceIdBtnLabel');
  if (!status || !button || !label) return;
  const enrolled = hasFaceId();
  if (faceIdSupport === false) {
    status.textContent = 'المتصفح ده مابيدعمش الفتح بالبصمة — استخدم مفتاح الوصول';
    button.disabled = true;
    label.textContent = 'مش متاح هنا';
    return;
  }
  button.disabled = false;
  if (enrolled) {
    status.textContent = 'مفعّل على الجهاز ده';
    label.textContent = 'اقفل Face ID';
  } else {
    status.textContent = faceIdSupport === null ? 'بنتأكد من الجهاز…' : 'مش مفعّل';
    label.textContent = 'فعّل Face ID';
  }
}

async function refreshFaceIdSupport() {
  if (faceIdSupport === false) return;
  const available = await platformAuthenticatorAvailable();
  faceIdSupport = available;
  renderFaceIdSettings();
}

async function toggleFaceId() {
  const button = byId('faceIdToggleBtn');
  if (!button || button.disabled) return;
  if (hasFaceId()) {
    forgetFaceId();
    toast('اتقفل Face ID. التطبيق هيفتح بمفتاح الوصول.');
    renderFaceIdSettings();
    return;
  }
  if (!hasAccessKey()) {
    openKeyGate('اكتب مفتاح الوصول الأول، وبعدها فعّل Face ID من الإعدادات.', { mode: 'fallback' });
    return;
  }
  button.disabled = true;
  try {
    await enrollFaceId();
    toast('اتفعّل Face ID على الجهاز ده.');
  } catch (error) {
    const name = String(error?.name || '');
    if (name === 'NotAllowedError' || name === 'AbortError') toast('مفيش تفعيل — العملية اتلغت.', 'warning');
    else if (name === 'InvalidStateError') toast('الجهاز ده متسجل بالفعل.', 'warning');
    else if (name === 'NotSupportedError') toast('المتصفح ده مابيدعمش الفتح بالبصمة.', 'error');
    else toast('مش قادر أفعّل Face ID دلوقتي. جرب تاني.', 'error');
  } finally {
    button.disabled = false;
    renderFaceIdSettings();
  }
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
  next.rates = { ...DEFAULT_STATE.rates, ...(data.rates || {}), USD: normalizeUsdRate(data.rates?.USD) };
  next.sheets = { ...DEFAULT_STATE.sheets, ...(state.sheets || {}), ...(data.sheets || {}) };
  const hasPlans = Object.prototype.hasOwnProperty.call(data, 'monthlyPlans') || Object.prototype.hasOwnProperty.call(data.profile || {}, 'monthlyExpensePlans');
  next.monthlyPlans = hasPlans ? { ...(data.monthlyPlans || {}), ...(data.profile?.monthlyExpensePlans || {}) } : clone(DEFAULT_STATE.monthlyPlans);
  next.profile = { ...clone(DEFAULT_STATE.profile), ...(data.profile || {}), monthlyExpensePlans: { ...next.monthlyPlans } };
  next.recurring = Array.isArray(data.recurring) ? data.recurring : clone(DEFAULT_STATE.recurring);
  next.shoppingList = Array.isArray(data.shoppingList) ? data.shoppingList : clone(DEFAULT_STATE.shoppingList);
  next.coreBudget = getCoreBudgetMap({ coreBudget: data.coreBudget || {}, budget: next.budget, categories: next.categories });
  state = next;
  if (!saveLocalState()) {
    state = previousState;
    throw new Error('تعذر حفظ البيانات المستوردة على الجهاز؛ بياناتك الحالية وقائمة المزامنة لم تتغير.');
  }
  if (fromRemote) {
    if (savedAt) localStorage.setItem(REMOTE_REV_KEY, String(savedAt));
    if (data.exportedAt) localStorage.setItem(LAST_SYNC_KEY, data.exportedAt);
    syncQueue?.clearPending();
  }
  renderAll();
  if (data.exportedAt) byId('lastSyncLabel').textContent = formatSyncTime(data.exportedAt);
  if (normalizedCategories.changed || sheetStillListsDeleted) queueSync();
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
    extended?.postDueRecurring();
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
  const today = getCairoDate();
  state.dailyExpectations = { ...(state.dailyExpectations || {}) };
  state.dailyExpectations[today] = Math.round(value * 100) / 100;
  commitChanges(value > 0 ? 'اتحفظ متوقع النهارده.' : 'اتشال متوقع النهارده.');
}

function saveCoreBudget() {
  const next = {};
  for (const field of document.querySelectorAll('[data-budget-key]')) {
    const value = Number(field.value);
    if (!Number.isFinite(value) || value < 0) { toast('تأكد إن كل مخصص أكبر من أو يساوي صفر.', 'error'); return; }
    next[field.dataset.budgetKey] = value;
  }
  state.coreBudget = next;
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
  state.wallets.forEach(wallet => {
    options.push(`<option value="${escapeHTML(wallet.key)}">${escapeHTML(wallet.icon || '🏦')} ${escapeHTML(wallet.name || 'محفظة')} · ${escapeHTML(wallet.currency || 'EGP')}</option>`);
  });
  return options.join('');
}

function defaultCashWalletKey() {
  const wallet = state.wallets.find(item => String(item.type || '').toLowerCase() === 'cash' || /cash|كاش/i.test(String(item.name || '')))
    || state.wallets[0];
  return wallet?.key || '';
}

function openTransactionDialog(transaction = null) {
  const form = byId('transactionForm');
  form.reset();
  byId('transactionEditId').value = transaction ? String(transaction.id ?? '') : '';
  byId('transactionDialogTitle').textContent = transaction ? 'تعديل حركة' : 'إضافة حركة';
  byId('txType').value = transaction?.type || 'expense';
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
  byId('txWalletRow').classList.toggle('is-hidden', state.wallets.length === 0);
  toggleTransactionFields();
  renderTxCapWarning();
  byId('transactionDialog').showModal();
  setTimeout(() => byId('txAmount').focus(), 40);
}

function toggleTransactionFields() {
  const transfer = byId('txType').value === 'transfer';
  byId('txToWalletWrap').classList.toggle('is-hidden', !transfer || state.wallets.length === 0);
  byId('txCategoryLabel').classList.toggle('is-hidden', transfer);
  byId('txCategoryLabel').firstChild.textContent = byId('txType').value === 'income' ? 'مصدر الدخل' : 'الفئة';
}

function getWalletAmount(amount, transactionCurrency, walletCurrency) {
  if (!walletCurrency || transactionCurrency === walletCurrency) return Number(amount) || 0;
  const rate = normalizeUsdRate(state.rates?.USD);
  if (transactionCurrency === 'USD' && walletCurrency === 'EGP') return (Number(amount) || 0) * rate;
  if (transactionCurrency === 'EGP' && walletCurrency === 'USD') return (Number(amount) || 0) / rate;
  return Number(amount) || 0;
}

function walletFor(key) { return state.wallets.find(wallet => String(wallet.key) === String(key)); }

function canApplyWalletEffect(transaction) {
  if (!['expense', 'transfer'].includes(transaction.type) || !transaction.wallet) return true;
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

function applyWalletEffect(transaction, reverse = false) {
  const direction = reverse ? -1 : 1;
  if (transaction.type === 'expense') alterWallet(transaction.wallet, transaction.amount, transaction.currency, -direction);
  if (transaction.type === 'income') alterWallet(transaction.wallet, transaction.amount, transaction.currency, direction);
  if (transaction.type === 'transfer') {
    alterWallet(transaction.wallet, transaction.amount, transaction.currency, -direction);
    if (transaction.toWallet) alterWallet(transaction.toWallet, transaction.amount, transaction.currency, direction);
  }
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
  const cat = type === 'transfer' ? getTransactionCategoryKey(old, '') : byId('txCategory').value;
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
  commitChanges('تم حذف الحركة.');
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
  byId('goalDialog').showModal();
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
  const goal = { ...(previous || {}), name, target, saved, deadline: byId('goalDateInput').value, achieved: saved >= target };
  if (index >= 0) state.goals[index] = goal;
  else state.goals.unshift(goal);
  byId('goalDialog').close();
  commitChanges(index >= 0 ? 'تم تحديث هدفك.' : 'تم إضافة هدف الادخار.');
}

function handleAction(button) {
  const action = button.dataset.action;
  switch (action) {
    case 'new-transaction': openTransactionDialog(); return true;
    case 'edit-transaction': {
      const tx = state.transactions.find(item => String(item.id) === String(button.dataset.id));
      if (tx) openTransactionDialog(tx);
      return true;
    }
    case 'delete-transaction': deleteTransaction(button.dataset.id); return true;
    case 'new-goal': openGoalDialog(); return true;
    case 'edit-goal': openGoalDialog(Number(button.dataset.index)); return true;
    case 'delete-goal': {
      const index = Number(button.dataset.index);
      if (state.goals[index] && window.confirm(`حذف هدف «${state.goals[index].name || 'ادخار'}»؟`)) {
        state.goals.splice(index, 1);
        commitChanges('تم حذف الهدف.');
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

function saveUsdRate() {
  const input = byId('usdRateInput');
  const typed = String(input?.value ?? '').trim();
  const value = Number(typed);
  if (!typed || !Number.isFinite(value) || value <= 0 || value > 999) {
    if (input) input.value = String(normalizeUsdRate(state.rates?.USD));
    toast('اكتب سعر للدولار أكبر من صفر. السعر القديم لسه شغال.', 'error');
    return;
  }
  state.rates = { ...(state.rates || {}), USD: normalizeUsdRate(value) };
  if (!saveLocalState()) return;
  renderAll();
  queueSync();
  toast(`اتحفظ سعر الدولار: ${money(normalizeUsdRate(value), { precise: true })} للدولار.`);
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
  setupMoreMenu();
  byId('transactionForm').addEventListener('submit', saveTransaction);
  byId('goalForm').addEventListener('submit', saveGoal);
  byId('txType').addEventListener('change', toggleTransactionFields);
  for (const id of ['txAmount', 'txCategory', 'txType', 'txCurrency', 'txDate']) {
    const field = byId(id);
    if (field) field.addEventListener(id === 'txAmount' ? 'input' : 'change', renderTxCapWarning);
  }
  const saveTodayExpectBtn = byId('saveTodayExpectBtn');
  if (saveTodayExpectBtn) saveTodayExpectBtn.addEventListener('click', saveTodayExpectation);
  const todayExpectInput = byId('todayExpectInput');
  if (todayExpectInput) todayExpectInput.addEventListener('keydown', event => {
    if (event.key === 'Enter') { event.preventDefault(); saveTodayExpectation(); }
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
  // مستمعات شاشة القفل بتتظبط في initFaceLock قبل أي حاجة، عشان أول لمسة تلاقيها جاهزة.
  const faceIdToggleBtn = byId('faceIdToggleBtn');
  if (faceIdToggleBtn) faceIdToggleBtn.addEventListener('click', () => { void toggleFaceId(); });
  const changeKeyBtn = byId('changeKeyBtn');
  if (changeKeyBtn) changeKeyBtn.addEventListener('click', () => openKeyGate('اكتب مفتاح الوصول الجديد. المفتاح القديم بيتلغي لما تحفظ الجديد من ناحية الشيت.'));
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
  let distance = 0;
  let tracking = false;
  let busy = false;

  const atTop = () => (window.scrollY || document.documentElement.scrollTop || 0) <= 0;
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
    startY = event.touches[0].clientY;
    tracking = true;
    distance = 0;
    indicator.classList.add('is-pulling');
  }, { passive: true });

  document.addEventListener('touchmove', event => {
    if (!tracking || busy) return;
    if (event.touches.length !== 1) { reset(); return; }
    const delta = event.touches[0].clientY - startY;
    // سكرول عادي (فوق أو الصفحة مش في الأول) — نسيب المتصفح يعمل شغله.
    if (delta <= 0 || !atTop()) { if (distance) { distance = 0; paint(); } return; }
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
  // القفل قبل أي حاجة: شاشة القفل بتظهر في أول لحظة، وFace ID بيتبعت من أول لمسة،
  // والتطبيق بيتبني ورا القفل في نفس الوقت، فبيبقى جاهز ساعة ما الوش يعدّي.
  const needsFaceLock = hasAccessKey() && hasFaceId();
  initFaceLock();
  const faceLock = needsFaceLock ? waitForFaceId() : null;
  if (!faceLock) releaseFaceLockCover();
  initializeSyncQueue();
  injectIcons();
  extended = mountExtendedFeatures({ getState: () => state, commitChanges, notify: toast, money, formatDate, formatMonth, preciseFormat });
  initEvents();
  mountDatePickers({ today: getCairoDate });
  initPullToRefresh();
  renderAll();
  showPage(getPageFromUrl());
  perfMark('flossi-app-rendered');
  // المصروف المتكرر بيتسجل لوحده في يومه أول ما يفتح التطبيق، مرة واحدة كل شهر.
  extended?.postDueRecurring();
  const normalizedLocal = normalizeCategoryIcons(state.categories);
  if (normalizedLocal.changed) {
    state.categories = normalizedLocal.categories;
    commitChanges('');
  }
  // من غير مفتاح وصول المزامنة مش هتشتغل أصلاً: نطلب المفتاح مرة واحدة بدل ما كل طلب يفشل في صمت.
  if (!hasAccessKey()) {
    void refreshFaceIdSupport();
    openKeyGate();
    return;
  }
  // الجهاز اللي عليه بصمة مسجّلة بيفتح على شاشة القفل الأول. لو اختار مفتاح الوصول،
  // resumeAfterKey هو اللي بيكمّل، فمش بنكمل هنا.
  if (faceLock) {
    const opened = await faceLock;
    if (!opened) return;
  }
  // حالة البصمة في الإعدادات بعد القفل، عشان سؤال المتصفح عن البصمة مايزاحمش طلب الفتح نفسه.
  void refreshFaceIdSupport();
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
  startRemoteWatch();
}

init();
