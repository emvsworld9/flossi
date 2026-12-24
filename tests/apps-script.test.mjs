import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const source = fs.readFileSync(new URL('../apps-script/Code.gs', import.meta.url), 'utf8');
const context = {
  Utilities: {
    formatDate(_date, zone, pattern) {
      assert.equal(zone, 'Africa/Cairo');
      return pattern === 'yyyy-MM' ? '2025-04' : '2025-04-10';
    },
  },
};
vm.createContext(context);
vm.runInContext(source, context, { filename: 'Code.gs' });

test('Apps Script monthly spending uses Cairo month and EGP-converted USD with category fallbacks', () => {
  const result = context._calcSpentByCat([
    { type: 'expense', catKey: 'transport', amount: 2, currency: 'USD', date: '2025-04-01' },
    { type: 'expense', category: 'medicine', amount: 30, currency: 'EGP', date: '2025-04-02' },
    { type: 'expense', cat: 'gym', amount: 5, currency: 'USD', date: '2025-03-31' },
  ], { USD: 50 });
  assert.equal(result.transport, 100);
  assert.equal(result.medicine, 30);
  assert.equal(result.gym, undefined, 'transactions outside Cairo current month are excluded');
});

test('Apps Script weekly spending converts mixed currencies and refreshes stale saved totals', () => {
  const result = context._calcWeeklySpent(
    [{ start: '2025-04-01', end: '2025-04-07', limit: 200, spent: 999 }],
    [
      { type: 'expense', amount: 2, currency: 'USD', date: '2025-04-01' },
      { type: 'expense', amount: 20, currency: 'EGP', date: '2025-04-07' },
      { type: 'income', amount: 500, currency: 'EGP', date: '2025-04-03' },
    ],
    { USD: 50 },
  );
  assert.equal(result[0].spent, 120);
});

test('Apps Script keeps negative budget remainder and includes receivables in net worth', () => {
  assert.match(source, /var rem\s*=\s*lim\s*-\s*realSpent/);
  assert.match(source, /var left\s*=\s*lim\s*-\s*sp/);
  assert.match(source, /var netWorth\s*=\s*walT\s*\+\s*invT\s*\+\s*lent\s*-\s*owe/);
});

test('a device that is missing a week cannot delete it from the sheet', () => {
  const stored = [
    { start: '2026-12-22', end: '2026-12-28', limit: 600 },
    { start: '2026-12-29', end: '2026-12-31', limit: 360 },
    { start: '2026-07-22', end: '2026-07-28', limit: 1100 },
  ];
  // جهاز معاه أسبوع واحد بس، زي ما حصل فعلًا لما الموبايل مسح أسابيع ديسمبر.
  const incoming = [{ start: '2026-07-22', end: '2026-07-28', limit: 1100 }];
  const merged = context._mergeWeeklyBudgets(stored, incoming);
  assert.equal(merged.map(row => row.start).sort().join(','), '2026-07-22,2026-12-22,2026-12-29');
  assert.equal(merged.find(row => row.start === '2026-12-22').limit, 600);
});

test('the row that arrives wins, and clearing a cap is a zero row, not a missing one', () => {
  const stored = [{ start: '2026-12-22', end: '2026-12-28', limit: 600 }];
  const merged = context._mergeWeeklyBudgets(stored, [{ start: '2026-12-22', end: '2026-12-28', limit: 0 }]);
  assert.equal(merged.length, 1);
  assert.equal(merged[0].limit, 0, 'المسح المقصود بيوصل كصفر');
  const raised = context._mergeWeeklyBudgets(merged, [{ start: '2026-12-22', end: '2026-12-28', limit: 700 }]);
  assert.equal(raised[0].limit, 700, 'التعديل بيفوز على المحفوظ');
});

test('rows without a period are ignored instead of corrupting the list', () => {
  const merged = context._mergeWeeklyBudgets([{ start: '2026-12-22', end: '2026-12-28', limit: 600 }], [{ limit: 900 }, null, { start: '', end: '' }]);
  assert.equal(merged.length, 1);
  assert.equal(merged[0].start, '2026-12-22');
});

test('a deleted category cannot come back from an old device that still lists it', () => {
  const previous = {
    categories: [{ key: 'اكل_1', name: 'اكل' }, { key: 'مواصلات_2', name: 'مواصلات' }],
    hiddenCategories: [{ key: 'هديه_3', name: 'هديه' }],
  };
  const stale = {
    categories: [{ key: 'اكل_1', name: 'اكل' }, { key: 'هديه_3', name: 'هديه' }, { key: 'مواصلات_2', name: 'مواصلات' }],
    hiddenCategories: [],
  };
  const merged = context._mergeCategories(previous, stale);
  assert.equal(merged.categories.map(row => row.key).join(','), 'اكل_1,مواصلات_2', 'the deleted one stays out');
  assert.equal(merged.hiddenCategories.map(row => row.key).join(','), 'هديه_3', 'and its tombstone survives an empty list');
});

test('a device that deletes a category adds its tombstone without losing older ones', () => {
  const previous = { categories: [{ key: 'اكل_1', name: 'اكل' }, { key: 'خروج_4', name: 'خروج' }], hiddenCategories: [{ key: 'هديه_3', name: 'هديه' }] };
  const patch = { categories: [{ key: 'اكل_1', name: 'اكل' }], hiddenCategories: [{ key: 'خروج_4', name: 'خروج' }] };
  const merged = context._mergeCategories(previous, patch);
  assert.equal(merged.categories.map(row => row.key).join(','), 'اكل_1');
  assert.equal(merged.hiddenCategories.map(row => row.key).sort().join(','), 'خروج_4,هديه_3');
});

test('an explicit restore is the only way a tombstoned key becomes live again', () => {
  const previous = { categories: [{ key: 'اكل_1', name: 'اكل' }], hiddenCategories: [{ key: 'مواصلات_2', name: 'مواصلات' }] };
  const patch = { categories: [{ key: 'اكل_1', name: 'اكل' }, { key: 'مواصلات_2', name: 'مواصلات' }], hiddenCategories: [], restoreCategories: ['مواصلات_2'] };
  const merged = context._mergeCategories(previous, patch);
  assert.equal(merged.categories.map(row => row.key).join(','), 'اكل_1,مواصلات_2');
  assert.equal(merged.hiddenCategories.length, 0);
});

test('a cap or budget row for a category he no longer has is dropped on save', () => {
  const data = {
    categories: [{ key: 'اكل_1', name: 'اكل' }, { key: 'هديه_3', name: 'هديه', hidden: true }],
    coreBudget: { 'اكل_1': 500, 'هديه_3': 200, transport: 1400 },
    budget: [{ catKey: 'اكل_1', cat: 'اكل', limit: 500 }, { catKey: 'transport', cat: 'المواصلات', limit: 1400 }],
  };
  context._pruneCategoryData(data);
  assert.equal(Object.keys(data.coreBudget).join(','), 'اكل_1');
  assert.equal(data.budget.length, 1);
  assert.equal(data.budget[0].catKey, 'اكل_1');
});

/* ── مفتاح الوصول: السكريبت بيرفض أي طلب من غيره ─────────────────── */
function accessContext(properties = {}) {
  const store = { ...properties };
  const textOutput = text => ({
    text: String(text),
    mime: null,
    setMimeType(mime) { this.mime = mime; return this; },
    getContent() { return this.text; },
  });
  const context = {
    Utilities: { formatDate: () => '2025-04-10' },
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: key => (key in store ? store[key] : null),
        setProperty: (key, value) => { store[key] = String(value); },
        deleteProperty: key => { delete store[key]; },
      }),
    },
    ContentService: {
      createTextOutput: text => textOutput(text),
      MimeType: { JSON: 'json', JAVASCRIPT: 'javascript' },
    },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    SpreadsheetApp: { getActiveSpreadsheet: () => ({}) },
    HtmlService: { createHtmlOutput: text => textOutput(text) },
  };
  vm.createContext(context);
  vm.runInContext(source, context, { filename: 'Code.gs' });
  return { context, store };
}

const readStatus = result => JSON.parse(result.text).status;

test('every GET route refuses a request that carries no access key', () => {
  const { context } = accessContext({ WEB_APP_KEY: 'the-real-key-1234' });
  for (const action of ['getdata', 'restore', 'ping', '']) {
    const result = context.doGet({ parameter: action ? { action } : {} });
    assert.equal(readStatus(result), 'unauthorized', `action "${action}" must be refused`);
  }
});

test('a wrong key is refused the same way as no key', () => {
  const { context } = accessContext({ WEB_APP_KEY: 'the-real-key-1234' });
  assert.equal(readStatus(context.doGet({ parameter: { action: 'getdata', key: 'the-real-key-123' } })), 'unauthorized');
  assert.equal(readStatus(context.doGet({ parameter: { action: 'getdata', key: 'the-real-key-12345' } })), 'unauthorized');
  assert.equal(readStatus(context.doGet({ parameter: { action: 'getdata', key: 'THE-REAL-KEY-1234' } })), 'unauthorized');
});

test('the right key still gets through, including the JSONP shape the app uses', () => {
  const { context } = accessContext({ WEB_APP_KEY: 'the-real-key-1234' });
  assert.equal(readStatus(context.doGet({ parameter: { action: 'ping', key: 'the-real-key-1234' } })), 'ok');
  assert.equal(readStatus(context.doGet({ parameter: { action: 'getdata', key: 'the-real-key-1234' } })), 'empty');
  const jsonp = context.doGet({ parameter: { action: 'getdata', key: 'the-real-key-1234', callback: '__floosi_cb__' } });
  assert.match(jsonp.text, /^__floosi_cb__\(\{/);
  const refused = context.doGet({ parameter: { action: 'getdata', callback: '__floosi_cb__' } });
  assert.match(refused.text, /^__floosi_cb__\(\{"status":"unauthorized"/);
});

test('a write without the key is refused before anything is written', () => {
  const { context, store } = accessContext({ WEB_APP_KEY: 'the-real-key-1234' });
  const result = context.doPost({ parameter: { action: 'sync' }, postData: { contents: 'data=' + encodeURIComponent(JSON.stringify({ transactions: [] })) } });
  assert.equal(readStatus(result), 'unauthorized');
  assert.equal(store.DATA_CHUNKS, undefined, 'nothing reached storage');
  const ping = context.doPost({ parameter: { action: 'ping', key: 'the-real-key-1234' } });
  assert.equal(readStatus(ping), 'ok', 'the same route works with the key');
});

test('no key configured on the server means everything stays shut', () => {
  const { context } = accessContext({});
  assert.equal(readStatus(context.doGet({ parameter: { action: 'getdata' } })), 'unauthorized');
  assert.equal(readStatus(context.doGet({ parameter: { action: 'getdata', key: '' } })), 'unauthorized');
});

test('the key lives in script properties, never in the code', () => {
  assert.equal(source.includes('WEB_APP_KEY'), true);
  assert.match(source, /PropertiesService\.getScriptProperties\(\)\.getProperty\(ACCESS_KEY_PROPERTY\)/);
  assert.equal(/var\s+WEB_APP_KEY\s*=\s*["']/.test(source), false, 'no hardcoded key value');
  assert.equal(/key\s*=\s*["'][A-Za-z0-9_-]{12,}["']/.test(source), false, 'no literal key anywhere');
});
