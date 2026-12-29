import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import {
  DEFAULT_USD_RATE,
  normalizeAutoRate,
  normalizeManualRate,
  normalizeRates,
  rateAutoDue,
  rateAutoStale,
  walletUsdRate,
} from '../src/finance.js';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const app = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
const source = readFileSync(new URL('../apps-script/Code.gs', import.meta.url), 'utf8');
const version = JSON.parse(readFileSync(new URL('../version.json', import.meta.url), 'utf8'));

const DAY = 24 * 60 * 60 * 1000;

/** Code.gs في صندوق رملي: نفس اللي بيحصل في جوجل، من غير شبكة ولا شيت. */
function appsScript(fetchImpl) {
  const props = {};
  const context = {
    Utilities: { formatDate: () => '2026-12-28' },
    UrlFetchApp: { fetch: fetchImpl },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: key => (key in props ? props[key] : null),
        setProperty: (key, value) => { props[key] = String(value); },
        deleteProperty: key => { delete props[key]; },
      }),
    },
    SpreadsheetApp: { getActiveSpreadsheet: () => { throw new Error('الشيت مش موجود في الاختبار'); } },
    Session: { getScriptTimeZone: () => 'Africa/Cairo' },
    ScriptApp: {
      getProjectTriggers: () => [],
      newTrigger: () => ({
        timeBased: () => ({
          atHour: () => ({ nearMinute: () => ({ everyDays: () => ({ create: () => ({}) }) }) }),
        }),
      }),
    },
    ContentService: { createTextOutput: () => ({ setMimeType() {}, getContent() { return ''; } }), MimeType: { JSON: 'json', JAVASCRIPT: 'js' } },
    HtmlService: { createHtmlOutput: () => ({}) },
  };
  vm.createContext(context);
  vm.runInContext(source, context, { filename: 'Code.gs' });
  context.__props = props;
  return context;
}

const reply = body => ({ getResponseCode: () => 200, getContentText: () => JSON.stringify(body) });
const marketReply = url => {
  if (url.includes('open.er-api.com')) return reply({ result: 'success', rates: { EGP: 53.88 } });
  if (url.includes('currency-api')) return reply({ date: '2026-12-27', usd: { egp: 53.87 } });
  return reply({ data: { rates: { EGP: 53.87 } } });
};

test('السعر اليدوي بيكسب، وبعده التلقائي، وبعده آخر سعر محفوظ', () => {
  const auto = { USD: 53.87, at: '2026-12-28T08:05:00.000Z', source: 'open.er-api.com', sources: ['open.er-api.com'] };
  const manual = { USD: 51.27, at: '2026-12-28T09:00:00.000Z' };

  const both = normalizeRates({ USD: 40, airtmSpread: 2, auto, manual });
  assert.equal(both.USD, 51.27);
  assert.equal(both.auto.USD, 53.87);
  assert.equal(both.manual.USD, 51.27);

  const autoOnly = normalizeRates({ USD: 40, airtmSpread: 2, auto, manual: null });
  assert.equal(autoOnly.USD, 53.87);
  assert.equal(autoOnly.manual, null);

  const plain = normalizeRates({ USD: 51.27, airtmSpread: 2 });
  assert.equal(plain.USD, 51.27);
  assert.equal(plain.auto, null);
  assert.equal(normalizeRates({}).USD, DEFAULT_USD_RATE);
});

test('السعر التلقائي البايظ أو القديم بيتقفل ومايتاخدش', () => {
  assert.equal(normalizeAutoRate({ USD: 0, at: '2026-12-28T08:00:00.000Z' }), null);
  assert.equal(normalizeAutoRate({ USD: 53.8 }), null, 'من غير وقت مفيش سعر تلقائي');
  assert.equal(normalizeAutoRate({ USD: 5000, at: '2026-12-28T08:00:00.000Z' }), null);
  assert.equal(normalizeManualRate({ USD: -3 }), null);

  const fresh = { auto: { USD: 53.87, at: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString() } };
  const old = { auto: { USD: 53.87, at: new Date(Date.now() - 30 * 60 * 60 * 1000).toISOString() } };
  assert.equal(rateAutoStale(fresh), false);
  assert.equal(rateAutoStale(old), true);
  assert.equal(rateAutoStale({}), true);
});

test('فرق Airtm بيتخصم من السعر اللي شغال، سواء تلقائي أو يدوي', () => {
  const auto = { USD: 53.87, at: '2026-12-28T08:05:00.000Z' };
  const rates = normalizeRates({ airtmSpread: 2, auto, manual: null });
  assert.equal(walletUsdRate({ type: 'airtm' }, rates), 51.87);
  const manualRates = normalizeRates({ airtmSpread: 2, auto, manual: { USD: 52, at: '2026-12-28T09:00:00.000Z' } });
  assert.equal(walletUsdRate({ type: 'airtm' }, manualRates), 50);
});

test('سعر السوق = وسيط المصادر، ومصدر بايظ لوحده مايغيّرش الرقم', () => {
  const context = appsScript(url => {
    if (url.includes('coinbase')) return reply({ data: { rates: { EGP: 1 } } });
    return marketReply(url);
  });
  const fresh = context.fetchUsdEgp();
  assert.equal(fresh.USD, 53.88);
  assert.equal(Array.from(fresh.sources).join(','), 'open.er-api.com,currency-api');
});

test('لو كل المصادر وقعت مفيش سعر جديد خالص', () => {
  const context = appsScript(() => { throw new Error('شبكة واقعة'); });
  assert.equal(context.fetchUsdEgp(), null);
  const broken = appsScript(() => ({ getResponseCode: () => 500, getContentText: () => 'oops' }));
  assert.equal(broken.fetchUsdEgp(), null);
});

test('التحديث التلقائي بيكتب السعر في البيانات ويحافظ على السعر القديم لو فشل', () => {
  const context = appsScript(marketReply);
  context._saveToProperties({ rates: { USD: 51.27, airtmSpread: 2 }, transactions: [] }, '2026-12-28T00:00:00.000Z');

  const ok = context.refreshUsdRate();
  assert.equal(ok.status, 'ok');
  assert.equal(ok.applied, true);
  const saved = context._loadFromProperties();
  assert.equal(saved.rates.USD, 53.87);
  assert.equal(saved.rates.auto.USD, 53.87);
  assert.equal(saved.rates.auto.at.length > 10, true);
  assert.equal(saved.rates.autoError, '');
  assert.equal(saved.rates.airtmSpread, 2);

  const failing = appsScript(() => { throw new Error('واقعة'); });
  failing._saveToProperties({ rates: { USD: 53.88, airtmSpread: 2, auto: { USD: 53.88, at: '2026-12-28T08:05:00.000Z', source: 'x' } } }, '2026-12-28T00:00:00.000Z');
  const failed = failing.refreshUsdRate();
  assert.equal(failed.status, 'failed');
  const after = failing._loadFromProperties();
  assert.equal(after.rates.USD, 53.88, 'السعر القديم بيفضل، مفيش صفر');
  assert.equal(after.rates.auto.USD, 53.88);
  assert.equal(after.rates.autoError.length > 0, true);
});

test('السعر اليدوي بيمنع التحديث التلقائي من تغيير الرقم اللي شغال', () => {
  const context = appsScript(marketReply);
  context._saveToProperties({
    rates: { USD: 51.27, airtmSpread: 2, manual: { USD: 51.27, at: '2026-12-28T09:00:00.000Z' } },
  }, '2026-12-28T00:00:00.000Z');
  const out = context.refreshUsdRate();
  assert.equal(out.status, 'ok');
  assert.equal(out.applied, false);
  const saved = context._loadFromProperties();
  assert.equal(saved.rates.USD, 51.27);
  assert.equal(saved.rates.auto.USD, 53.87);
});

test('جهاز قديم مابيمسحش السعر التلقائي، واليدوي بيتغير ويتشال', () => {
  const context = appsScript(marketReply);
  const previous = { USD: 53.88, airtmSpread: 2, auto: { USD: 53.88, at: '2026-12-28T08:05:00.000Z', source: 'open.er-api.com' } };

  const staleDevice = context._mergeRates(previous, { USD: 51.27, airtmSpread: 2, auto: null, manual: null });
  assert.equal(staleDevice.USD, 53.88, 'جهاز لسه معاه سعر قديم مايرجّعش السعر لورا');
  assert.equal(staleDevice.auto.USD, 53.88);

  const withManual = context._mergeRates(previous, { USD: 52, airtmSpread: 3, manual: { USD: 52, at: '2026-12-28T10:00:00.000Z' } });
  assert.equal(withManual.USD, 52);
  assert.equal(withManual.airtmSpread, 3);
  assert.equal(withManual.auto.USD, 53.88);

  const fresher = context._mergeRates(previous, { USD: 54.2, airtmSpread: 2, auto: { USD: 54.2, at: '2026-12-28T14:00:00.000Z', source: 'currency-api' }, manual: null });
  assert.equal(fresher.USD, 54.2, 'جهاز جاب سعر أحدث بيكسب');

  const older = context._mergeRates(previous, { USD: 53.1, airtmSpread: 2, auto: { USD: 53.1, at: '2026-12-27T08:00:00.000Z', source: 'x' }, manual: null });
  assert.equal(older.USD, 53.88, 'سعر أقدم مايرجعش بالسعر لورا');

  const cleared = context._mergeRates(withManual, { USD: 52, airtmSpread: 3, manual: null });
  assert.equal(cleared.manual, null);
  assert.equal(cleared.USD, 53.88, 'بعد مسح اليدوي السعر التلقائي بيرجع');

  const empty = context._mergeRates({}, { USD: 0, airtmSpread: 'x' });
  assert.equal(empty.USD, DEFAULT_USD_RATE);
  assert.equal(empty.airtmSpread, 2);
});

test('السعر التلقائي بيتجاب من المتصفح لو عدّى ٧ ساعات', () => {
  const fresh = { auto: { USD: 53.87, at: new Date(Date.now() - 60 * 60 * 1000).toISOString() } };
  const due = { auto: { USD: 53.87, at: new Date(Date.now() - 8 * 60 * 60 * 1000).toISOString() } };
  assert.equal(rateAutoDue(fresh), false);
  assert.equal(rateAutoDue(due), true);
  assert.equal(rateAutoDue({}), true);
  assert.match(app, /refreshUsdRateFromMarket/);
  assert.match(app, /FX_BROWSER_SOURCES/);
});

test('الشاشة فيها زر السحب والرجوع وحالة السعر التلقائي، والبناء اتغيّر', () => {
  assert.match(html, /id="usdRateAutoStatus"/);
  assert.match(html, /id="refreshUsdRateBtn"/);
  assert.match(html, /id="clearUsdRateManualBtn"/);
  assert.match(app, /'refreshrate'/);
  assert.match(app, /function clearUsdRateManual/);
  assert.match(app, /normalizeRates\(/);
  assert.match(source, /function refreshUsdRate/);
  assert.match(source, /function setupRateTriggers/);
  assert.match(source, /merged\.rates = _mergeRates\(previous\.rates, incoming\.rates\)/);
  assert.equal(version.build, '20261229b');
});
