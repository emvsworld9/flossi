// ╔══════════════════════════════════════════════════════════════════╗
// ║          فلوسي — Google Apps Script  (Code.gs)  v13             ║
// ║                                                                  ║
// ║  💵 v12: سعر الدولار بيتجاب لوحده ٣ مرات في اليوم من مصادر     ║
// ║     سوق مفتوحة، والتريجر هو اللي بيشغّله (setupRateTriggers).   ║
// ║  🛡️ v13: حماية المزامنة — جهاز بحالة قديمة أو فاضية مش قادر يمسح  ║
// ║     حالة أحدث، وكل مزامنة بتحفظ اللي قبلها في ورقة «نسخ احتياطية». ║
// ║                                                                  ║
// ║  🔒 v11: كل طلب (قراءة أو كتابة) لازم ييجي معاه مفتاح الوصول.  ║
// ║     المفتاح في Script Properties باسم WEB_APP_KEY، مش في الكود. ║
// ║                                                                  ║
// ║  🔧 الإصلاح في v8:                                              ║
// ║   • إضافة شيت "سلة المشتريات" (shoppingList)                   ║
// ║   • doPost/_processData يقرأ ويكتب shoppingList                ║
// ║   • _writeBudget يقرأ b.limit||b.total (v7)                     ║
// ╚══════════════════════════════════════════════════════════════════╝

var SHEET_NAMES = {
  transactions  : "المعاملات",
  wallets       : "المحافظ",
  debts         : "الديون",
  goals         : "الأهداف",
  investments   : "الاستثمارات",
  budget        : "الميزانية الشهرية",
  weeklyBudgets : "الميزانية الأسبوعية",
  categories    : "الفئات",
  shoppingList  : "سلة المشتريات",
  recurring     : "المصاريف المتكررة",
  profile       : "الملف الشخصي",
  summary       : "ملخص",
  log           : "سجل المزامنة"
};

var COLORS = {
  blue   : "#1a73e8",
  green  : "#34a853",
  red    : "#ea4335",
  amber  : "#fbbc04",
  purple : "#9c27b0",
  teal   : "#009688",
  pink   : "#e91e63",
  cyan   : "#00bcd4",
  dark   : "#1c2d4f",
  header : "#0d1628"
};

// ══════════════════════════════════════════════════════════════════
//  مفتاح الوصول — الحارس على كل مسار
// ══════════════════════════════════════════════════════════════════
// المفتاح بيتخزن في Project Settings > Script properties باسم WEB_APP_KEY.
// مش في الكود، ومش في الموقع، ومش في الشيت. تغيير المفتاح = تعديل الخاصية دي بس،
// من غير أي تعديل كود ولا نشر جديد. لو الخاصية مش موجودة، كل الطلبات بتترفض (قفل آمن).
var ACCESS_KEY_PROPERTY = "WEB_APP_KEY";

function _expectedAccessKey() {
  try { return String(PropertiesService.getScriptProperties().getProperty(ACCESS_KEY_PROPERTY) || ""); }
  catch (err) { return ""; }
}

function _requestAccessKey(e) {
  if (!e || !e.parameter) return "";
  var key = e.parameter.key;
  if (key === undefined || key === null || key === "") key = e.parameter.access_key;
  return String(key || "");
}

/** مقارنة بوقت ثابت: مفيش رجوع بدري عند أول حرف مختلف. */
function _sameAccessKey(given, expected) {
  var a = String(given || ""), b = String(expected || "");
  if (!a || !b || a.length !== b.length) return false;
  var diff = 0;
  for (var i = 0; i < b.length; i++) diff |= (a.charCodeAt(i) ^ b.charCodeAt(i));
  return diff === 0;
}

/** كل مسار بيعدي من هنا قبل ما يقرا أو يكتب أي حاجة. */
function _authorized(e) {
  return _sameAccessKey(_requestAccessKey(e), _expectedAccessKey());
}

function _unauthorized(callback) {
  return _respJsonp({
    status: "unauthorized",
    message: "مفتاح الوصول مطلوب أو غير صحيح."
  }, callback);
}

// ══════════════════════════════════════════════════════════════════
//  سعر الدولار التلقائي (v12)
// ══════════════════════════════════════════════════════════════════
// السعر بيتجاب من مصادر سوق مفتوحة (مش سعر شراء ولا بيع، ومفيش مفتاح API)،
// وبيتاخد وسيط المصادر اللي اتفقت في حدود ٣٪ عشان مصدر بايظ لوحده مايغيّرش الرقم.
// لو كل المصادر وقعت، السعر القديم بيفضل زي ما هو: مفيش صفر ولا قيمة وهمية بتتحفظ.
var FX_TRIGGER_HOURS = [0, 8, 16]; // بتوقيت القاهرة: نص الليل، ٨ الصبح، ٤ العصر
// كل مصدر بيرجّع جدول «كام وحدة من كل عملة للدولار الواحد»، ومنه بنطلع سعر الجنيه
// للريال واليورو كمان — نفس المصادر، من غير مفتاح API ولا مصدر جديد.
var FX_SOURCES = [
  { name: "open.er-api.com", url: "https://open.er-api.com/v6/latest/USD", path: ["rates"] },
  { name: "currency-api",    url: "https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.json", path: ["usd"], lower: true },
  { name: "coinbase",        url: "https://api.coinbase.com/v2/exchange-rates?currency=USD", path: ["data", "rates"] }
];

function _fxRead(obj, path) {
  var cur = obj;
  for (var i = 0; i < path.length; i++) {
    if (!cur || typeof cur !== "object") return null;
    cur = cur[path[i]];
  }
  return cur;
}

/** سعر معقول للدولار بالجنيه: بين ٢٠ و١٢٠. أي حاجة برة المدى ده بترفض. */
function _saneEgpRate(value) {
  var n = Number(value);
  if (!isFinite(n) || n < 20 || n > 120) return null;
  return Math.round(n * 100) / 100;
}

/** سعر معقول لعملة تانية بالجنيه (ريال/يورو…): رقم موجب ومعقول. */
function _saneCrossRate(value) {
  var n = Number(value);
  if (!isFinite(n) || n <= 0 || n > 500) return null;
  return Math.round(n * 10000) / 10000;
}

/** كام جنيه للوحدة من كل عملة، من جدول «كام وحدة للدولار» اللي راجع من المصدر. */
function _fxCross(units, egpPerUsd) {
  var out = {};
  if (!units || typeof units !== "object") return out;
  for (var code in units) {
    if (!Object.prototype.hasOwnProperty.call(units, code)) continue;
    var key = String(code || "").toUpperCase();
    if (!key || key === "EGP" || key === "USD") continue;
    var perUsd = Number(units[code]);
    if (!isFinite(perUsd) || perUsd <= 0) continue;
    var rate = _saneCrossRate(egpPerUsd / perUsd);
    if (rate) out[key] = rate;
  }
  return out;
}

function _fxFetchRate(source) {
  var res = UrlFetchApp.fetch(source.url, { muteHttpExceptions: true, followRedirects: true });
  if (res.getResponseCode() !== 200) throw new Error("HTTP " + res.getResponseCode());
  var units = _fxRead(JSON.parse(res.getContentText()), source.path);
  // مصدر بيرجّع أكواد العملات بحروف صغيرة (usd/egp) — بنوحّدها قبل ما نقرا.
  if (units && source.lower) {
    var normalized = {};
    for (var key in units) if (Object.prototype.hasOwnProperty.call(units, key)) normalized[String(key).toUpperCase()] = units[key];
    units = normalized;
  }
  var rate = _saneEgpRate(units && units.EGP);
  if (!rate) return null;
  return { rate: rate, cross: _fxCross(units, rate) };
}

/** سعر السوق دلوقتي، أو null لو كل المصادر وقعت. */
function _median(values) {
  var sorted = values.slice().sort(function(a, b) { return a - b; });
  return sorted.length % 2
    ? sorted[(sorted.length - 1) / 2]
    : (sorted[sorted.length / 2 - 1] + sorted[sorted.length / 2]) / 2;
}

/** سعر السوق دلوقتي للدولار والعملات التانية، أو null لو كل المصادر وقعت. */
function fetchUsdEgp() {
  var got = [];
  for (var i = 0; i < FX_SOURCES.length; i++) {
    try {
      var fresh = _fxFetchRate(FX_SOURCES[i]);
      if (fresh) got.push({ name: FX_SOURCES[i].name, rate: fresh.rate, cross: fresh.cross || {} });
    } catch (err) { /* مصدر وقع — الباقي بيكمّل */ }
  }
  if (!got.length) return null;
  var mid = _median(got.map(function(item) { return item.rate; }));
  var agreed = got.filter(function(item) { return Math.abs(item.rate - mid) / mid <= 0.03; });
  var used = agreed.length ? agreed : got;
  // كل عملة بسعرها: وسيط المصادر اللي اتفقت على الدولار، عشان مصدر بايظ لوحده مايحرّكش الرقم.
  var cross = {};
  var codes = {};
  for (var j = 0; j < used.length; j++) {
    for (var code in used[j].cross) if (Object.prototype.hasOwnProperty.call(used[j].cross, code)) codes[code] = true;
  }
  for (var key in codes) {
    if (!Object.prototype.hasOwnProperty.call(codes, key)) continue;
    var values = [];
    for (var k = 0; k < used.length; k++) {
      var value = Number(used[k].cross[key]);
      if (isFinite(value) && value > 0) values.push(value);
    }
    if (values.length) cross[key] = Math.round(_median(values) * 10000) / 10000;
  }
  return {
    USD: Math.round(mid * 100) / 100,
    at: new Date().toISOString(),
    source: used.map(function(item) { return item.name; }).join(" + "),
    sources: used.map(function(item) { return item.name; }),
    cross: cross
  };
}

/** تحديث واحد للسعر: بيتشغّل من التريجر ٣ مرات في اليوم، ومن زر «جيب السعر دلوقتي». */
function refreshUsdRate() {
  var lock = LockService.getScriptLock();
  try { lock.waitLock(30000); } catch (e) { return { status: "busy", message: "في طلب شغال دلوقتي، جرب بعد شوية" }; }
  try {
    var props = PropertiesService.getScriptProperties();
    var data = _loadFromProperties();
    if (!data) return { status: "empty", message: "مفيش بيانات محفوظة في الشيت لسه" };
    var now = new Date().toISOString();
    var rates = data.rates || {};
    var fresh = fetchUsdEgp();
    if (!fresh) {
      rates.autoAttemptAt = now;
      rates.autoError = "كل المصادر وقعت";
      data.rates = rates;
      _saveToProperties(data, props.getProperty("DATA_SAVED_AT") || now);
      return { status: "failed", auto: rates.auto || null, rates: rates, message: "مفيش مصدر رجّع سعر — السعر القديم زي ما هو" };
    }
    rates.auto = { USD: fresh.USD, at: fresh.at, source: fresh.source, sources: fresh.sources, cross: fresh.cross || {} };
    rates.autoAttemptAt = fresh.at;
    rates.autoError = "";
    var manual = _cleanRate(rates.manual);
    if (!manual) rates.USD = fresh.USD;
    data.rates = rates;
    try { _processData(SpreadsheetApp.getActiveSpreadsheet(), data); } catch (mirrorErr) { /* الشيت بيتحدّث في المزامنة الجاية */ }
    _saveToProperties(data, now);
    return { status: "ok", auto: rates.auto, applied: !manual, rates: rates };
  } catch (err) {
    return { status: "error", message: err.message };
  } finally { try { lock.releaseLock(); } catch (ignore) {} }
}

/** تثبيت ٣ مواعيد يومية (بتوقيت القاهرة) للتحديث. تتشغّل مرة واحدة من المحرر. */
function setupRateTriggers() {
  var existing = ScriptApp.getProjectTriggers();
  for (var i = 0; i < existing.length; i++) {
    if (existing[i].getHandlerFunction() === "refreshUsdRate") ScriptApp.deleteTrigger(existing[i]);
  }
  var tz = Session.getScriptTimeZone() || "Africa/Cairo";
  var now = new Date();
  var shift = Number(Utilities.formatDate(now, "Africa/Cairo", "H")) - Number(Utilities.formatDate(now, tz, "H"));
  for (var h = 0; h < FX_TRIGGER_HOURS.length; h++) {
    var hour = (FX_TRIGGER_HOURS[h] + shift + 24) % 24;
    ScriptApp.newTrigger("refreshUsdRate").timeBased().atHour(hour).nearMinute(5).everyDays(1).create();
  }
  return FX_TRIGGER_HOURS.length;
}

/** أسعار العملات التانية اللي جاية مع السعر: كام جنيه للوحدة. أي رقم مش منطقي بيتشال. */
function _cleanCross(value) {
  var out = {};
  if (!value || typeof value !== "object") return out;
  for (var code in value) {
    if (!Object.prototype.hasOwnProperty.call(value, code)) continue;
    var key = String(code || "").toUpperCase();
    if (!key || key === "EGP" || key === "USD") continue;
    var rate = _saneCrossRate(value[code]);
    if (rate) out[key] = rate;
  }
  return out;
}

function _cleanRate(value) {
  if (!value || typeof value !== "object") return null;
  var USD = Number(value.USD);
  if (!isFinite(USD) || USD <= 0 || USD > 999) return null;
  return { USD: Math.round(USD * 100) / 100, at: String(value.at || ""), cross: _cleanCross(value.cross) };
}

/** السعر التلقائي بياخد الأحدث من الاتنين: السكريبت أو جهاز جاب سعر أحدث منه. */
function _mergeRates(previous, incoming) {
  previous = previous || {};
  incoming = incoming || {};
  var prevAuto = _cleanRate(previous.auto);
  var incAuto = _cleanRate(incoming.auto);
  var auto = null;
  var autoFromIncoming = !!(incAuto && (!prevAuto || Date.parse(incAuto.at || "") > Date.parse(prevAuto.at || "")));
  // أسعار الريال/اليورو: الأحدث بياخدها، ولو جاية فاضية من جهاز قديم بنحتفظ باللي عندنا
  // بدل ما نمسحها — نفس منطق سعر الدولار نفسه.
  var prevCross = _cleanCross(previous.auto && previous.auto.cross);
  var incCross = _cleanCross(incoming.auto && incoming.auto.cross);
  var hasIncCross = Object.keys(incCross).length > 0;
  if (autoFromIncoming) auto = { USD: incAuto.USD, at: incAuto.at, source: String(incoming.auto.source || ""), sources: incoming.auto.sources || [], cross: hasIncCross ? incCross : prevCross };
  else if (prevAuto) auto = { USD: prevAuto.USD, at: prevAuto.at, source: String(previous.auto.source || ""), sources: previous.auto.sources || [], cross: prevCross };
  var manual;
  if (Object.prototype.hasOwnProperty.call(incoming, "manual")) manual = _cleanRate(incoming.manual);
  else manual = _cleanRate(previous.manual);
  var spread = Number(incoming.airtmSpread !== undefined ? incoming.airtmSpread : previous.airtmSpread);
  if (!isFinite(spread) || spread < 0 || spread > 50) spread = Number(previous.airtmSpread);
  if (!isFinite(spread) || spread < 0 || spread > 50) spread = 2;
  var USD = manual ? manual.USD : (auto ? auto.USD : Number(incoming.USD !== undefined ? incoming.USD : previous.USD));
  if (!isFinite(USD) || USD <= 0 || USD > 999) USD = 49.15;
  var out = { USD: Math.round(USD * 100) / 100, airtmSpread: spread, auto: auto, manual: manual };
  var attempt = autoFromIncoming ? incoming.autoAttemptAt : previous.autoAttemptAt;
  if (attempt) out.autoAttemptAt = String(attempt);
  var autoError = autoFromIncoming ? incoming.autoError : previous.autoError;
  if (autoError) out.autoError = String(autoError);
  return out;
}

// ══════════════════════════════════════════════════════════════════
//  doPost — استقبال البيانات من التطبيق
// ══════════════════════════════════════════════════════════════════
// ══════════════════════════════════════════════════════════════════
//  حماية المزامنة (v13)
// ══════════════════════════════════════════════════════════════════
// كل جهاز بيبعت حالته كاملة. جهاز قديم أو فاضي كان بيستبدل المعاملات
// والمحافظ على السيرفر ويمسح بيانات أحدث. هنا بنرفض أي نقص من غير:
//  • allowShrink=true: التطبيق بيبعتها لما المستخدم يحذف حركة بنفسه.
//  • basedOn = آخر savedAt شافه الجهاز: لو مطابق للحالي يبقى الجهاز محدّث،
//    فالحذف حقيقي مش مزامنة قديمة.
var BACKUP_TAB = "نسخ احتياطية";
var BACKUP_COUNT = 5;
var BACKUP_CHUNK = 4500;
var LAST_REJECT_PROPERTY = "LAST_REJECT";

function _syncGuard(previous, incoming, savedAt) {
  if (!previous || typeof previous !== "object") return { ok: true };
  var meta = (incoming && incoming.sync) || {};
  var allow = meta.allowShrink === true;
  var basedOn = String(meta.basedOn || "");
  var fresh = !!(basedOn && savedAt && basedOn === savedAt);
  var pTx = Array.isArray(previous.transactions) ? previous.transactions : null;
  var iTx = Array.isArray(incoming.transactions) ? incoming.transactions : null;
  if (pTx && iTx && !allow) {
    var lost = pTx.length - iTx.length;
    if (lost > 0 && !fresh) {
      return { block: true, reason: "الطلب فيه " + iTx.length + " حركة، والمحفوظ " + pTx.length + ". الجهاز مش محدّث، فالمزامنة دي كانت هتمسح " + lost + " حركة — اترفضت." };
    }
    if (lost > 0 && pTx.length >= 5 && iTx.length === 0) {
      return { block: true, reason: "طلب فاضي فوق " + pTx.length + " حركة محفوظة — اترفض." };
    }
  }
  var pW = Array.isArray(previous.wallets) ? previous.wallets : null;
  var iW = Array.isArray(incoming.wallets) ? incoming.wallets : null;
  if (pW && iW && !allow && !fresh && iW.length < pW.length) {
    return { block: true, reason: "الطلب بيشيل محفظة (" + pW.length + " → " + iW.length + ") والجهاز مش محدّث — اترفض." };
  }
  return { ok: true };
}

function _readLastReject(props) {
  try { var raw = props.getProperty(LAST_REJECT_PROPERTY); return raw ? JSON.parse(raw) : null; } catch (err) { return null; }
}

/** بتحفظ نسخة من الحالة اللي قبل المزامنة في ورقة «نسخ احتياطية»، آخر ٥ نسخ. */
function _pushBackup(ss, json) {
  try {
    if (!json || json.length < 20) return;
    var sh = ss.getSheetByName(BACKUP_TAB);
    if (!sh) {
      sh = ss.insertSheet(BACKUP_TAB);
      sh.getRange(1, 1, 1, 2).setValues([["الوقت", "نسخة من الحالة قبل المزامنة"]]);
    }
    var chunks = _chunkString(json, BACKUP_CHUNK);
    var width = chunks.length + 2;
    var rows = [[new Date().toISOString(), chunks.length].concat(chunks)];
    var last = sh.getLastRow();
    if (last >= 2) {
      var take = Math.min(BACKUP_COUNT - 1, last - 1);
      var prevRows = sh.getRange(2, 1, take, Math.max(width, sh.getLastColumn())).getValues();
      for (var i = 0; i < prevRows.length; i++) rows.push(prevRows[i]);
    }
    var grid = rows.map(function (row) {
      var out = [];
      for (var c = 0; c < width; c++) out.push(row[c] === undefined ? "" : row[c]);
      return out;
    });
    sh.clearContents();
    sh.getRange(1, 1, 1, 2).setValues([["الوقت", "نسخة من الحالة قبل المزامنة"]]);
    sh.getRange(2, 1, grid.length, width).setValues(grid);
  } catch (err) { /* النسخة الاحتياطية ما توقفش المزامنة */ }
}

/** من محرر Apps Script: استرجاع نسخة احتياطية. row = 2 لأحدث نسخة. */
function restoreFromBackup(row) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(BACKUP_TAB);
  if (!sh) throw new Error("مفيش ورقة «" + BACKUP_TAB + "»");
  var r = Number(row) || 2;
  var values = sh.getRange(r, 1, 1, sh.getLastColumn()).getValues()[0];
  var count = Number(values[1]) || 0;
  var json = "";
  for (var i = 0; i < count; i++) json += String(values[i + 2] || "");
  var data = JSON.parse(json);
  _processData(ss, data);
  _saveToProperties(data, new Date().toISOString());
  return "تم استرجاع نسخة " + values[0];
}

function doPost(e) {
  if (!_authorized(e)) return _unauthorized("");
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(30000);
    var req = _readRequest(e);
    if (req.action === "ping") return _resp({status:"ok", message:"pong"});
    var incoming = req.data || {};
    var meta = _requestMeta(incoming);
    var props = PropertiesService.getScriptProperties();
    var revisions = _loadRevisionMap(props);
    var clientId = meta.clientId;
    var revision = meta.revision;
    if (clientId && revision !== null) {
      var old = revisions[clientId];
      if (old && meta.requestId && String(old.requestId || "") === String(meta.requestId) && Number(old.revision) === revision) {
        return _resp({status:"ok", duplicate:true, message:"تم تأكيد الطلب السابق بدون إعادة كتابة", syncRevisions:revisions, metadata:meta});
      }
      if (old && revision < Number(old.revision)) return _resp({status:"stale", conflict:true, message:"revision أقدم من المحفوظ — لم تتم الكتابة", syncRevisions:revisions, metadata:meta});
      if (old && revision === Number(old.revision) && String(old.requestId || "") !== String(meta.requestId || "")) return _resp({status:"conflict", conflict:true, message:"نفس revision مع requestId مختلف — لم تتم الكتابة", syncRevisions:revisions, metadata:meta});
    }
    var previous = _loadFromProperties() || {};
    var guard = _syncGuard(previous, incoming, props.getProperty("DATA_SAVED_AT") || "");
    if (guard.block) {
      try { props.setProperty(LAST_REJECT_PROPERTY, JSON.stringify({ clientId: clientId, revision: revision, requestId: meta.requestId || "", at: new Date().toISOString(), reason: guard.reason })); } catch (ignoreReject) {}
      return _resp({ status: "blocked", conflict: true, message: guard.reason, syncRevisions: revisions, metadata: meta });
    }
    var merged = _deepMerge(previous, incoming);
    // ميزانيات الأسابيع بتتبعت كاملة من كل جهاز، والدمج العادي بيستبدل المصفوفة كلها —
    // فجهاز ناقصه صف كان بيمسح صف جهاز تاني. هنا بنضم صفوف الطرفين بمفتاح (البداية والنهاية)،
    // والصف اللي جاي في الطلب بيفوز، فمسح السقف بيتم بصف قيمته صفر مش بحذف الصف.
    if (incoming.weeklyBudgets !== undefined) merged.weeklyBudgets = _mergeWeeklyBudgets(previous.weeklyBudgets, incoming.weeklyBudgets);
    // ونفس الحكاية للفئات: فئة اتشالت مبتترجعش من نسخة قديمة على جهاز تاني.
    if (incoming.categories !== undefined || incoming.hiddenCategories !== undefined || incoming.restoreCategories !== undefined) {
      var cats = _mergeCategories(previous, incoming);
      merged.categories = cats.categories;
      merged.hiddenCategories = cats.hiddenCategories;
      delete merged.restoreCategories;
    }
    _pruneCategoryData(merged);
    merged.rates = _mergeRates(previous.rates, incoming.rates);
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    _pushBackup(ss, JSON.stringify(previous));
    _processData(ss, merged);
    var savedAt = new Date().toISOString();
    _saveToProperties(merged, savedAt);
    if (clientId && revision !== null) {
      revisions[clientId] = {revision:revision, requestId:meta.requestId || "", savedAt:savedAt};
      props.setProperty("SYNC_REVISIONS", JSON.stringify(revisions));
    }
    _logSync(ss, savedAt, "نجاح ✅" + (clientId ? " — " + clientId + " r" + revision : ""));
    return _resp({status:"ok", message:"تمت المزامنة الكاملة", savedAt:savedAt, syncRevisions:revisions, metadata:meta});
  } catch(err) {
    try { _logSync(SpreadsheetApp.getActiveSpreadsheet(), new Date().toISOString(), "خطأ ❌ — " + err.message); } catch(x) {}
    return _resp({status:"error", message:err.message});
  } finally { try { lock.releaseLock(); } catch(ignore) {} }
}

function _readRequest(e) {
  var raw = "{}", action = (e && e.parameter && e.parameter.action) || "";
  if (e && e.parameter && e.parameter.data) raw = e.parameter.data;
  else if (e && e.postData && e.postData.contents) {
    var c=e.postData.contents; raw=c.indexOf("data=")===0 ? decodeURIComponent(c.slice(5).replace(/\+/g," ")) : c;
  }
  var data=JSON.parse(raw || "{}");
  return {data:data, action:action};
}
function _requestMeta(data) {
  var m=data && (data.sync || data.metadata || {}), clientId=m.clientId || data.clientId || "";
  var r=(m.revision !== undefined ? m.revision : data.revision);
  r=(r === undefined || r === null || r === "") ? null : Number(r);
  return {clientId:String(clientId || ""), revision:(r !== null && isFinite(r)) ? r : null, requestId:String(m.requestId || data.requestId || "")};
}
/** دمج صفوف ميزانية الأسابيع: صفوف الأساس اللي مش في الطلب بتفضل، وصف الطلب بيفوز لو نفس الفترة. */
function _mergeWeeklyBudgets(base, patch) {
  var key = function(row) { return String((row && row.start) || "") + "|" + String((row && row.end) || ""); };
  var out = [], seen = {};
  (Array.isArray(base) ? base : []).forEach(function(row) {
    var k = key(row);
    if (!row || k === "|") return;
    seen[k] = out.length;
    out.push(row);
  });
  (Array.isArray(patch) ? patch : []).forEach(function(row) {
    var k = key(row);
    if (!row || k === "|") return;
    if (seen[k] !== undefined) out[seen[k]] = row;
    else { seen[k] = out.length; out.push(row); }
  });
  return JSON.parse(JSON.stringify(out));
}

/**
 * الفئات: شاهد الحذف بيكسب.
 * جهاز فيه نسخة قديمة كان بيرجّع الفئات اللي اتشالت ويمسح شواهد الحذف كلها،
 * فالمرة دي الشواهد بتتضم (القديمة والجديدة) وأي فئة ليها شاهد حذف مبتتحفظش كحياة.
 * الرجوع الوحيد المسموح: الطلب يقول صراحةً restoreCategories فيه مفتاح الفئة.
 */
function _mergeCategories(base, patch) {
  var key = function(row) { return String((row && row.key) || ""); };
  var tombstones = {}, order = [];
  var addTomb = function(row) {
    var k = key(row);
    if (!k) return;
    if (!tombstones[k]) { tombstones[k] = row; order.push(k); }
  };
  ((base && Array.isArray(base.hiddenCategories)) ? base.hiddenCategories : []).forEach(addTomb);
  ((patch && Array.isArray(patch.hiddenCategories)) ? patch.hiddenCategories : []).forEach(addTomb);
  ((patch && Array.isArray(patch.restoreCategories)) ? patch.restoreCategories : []).forEach(function(k) {
    k = String(k || "");
    if (tombstones[k]) { delete tombstones[k]; order = order.filter(function(x){ return x !== k; }); }
  });
  var live = Array.isArray(patch && patch.categories) ? patch.categories
    : ((base && Array.isArray(base.categories)) ? base.categories : []);
  var liveOut = [], seen = {};
  live.forEach(function(row) {
    var k = key(row);
    if (!k || tombstones[k] || seen[k]) return;
    seen[k] = 1;
    liveOut.push(row);
  });
  return {
    categories: liveOut,
    hiddenCategories: order.map(function(k) { return tombstones[k]; })
  };
}

/**
 * سقوف الفئات وصفوف الميزانية: مفتاح مش موجود في فئاته الحالية مش بيتحفظ.
 * كده سقف فئة قديمة أو فئة اتمسحت مش بيفضل معلّق في البيانات للأبد.
 */
function _pruneCategoryData(data) {
  if (!data || typeof data !== "object") return data;
  var live = {};
  (Array.isArray(data.categories) ? data.categories : []).forEach(function(c) {
    if (c && c.key && !c.hidden) live[String(c.key)] = 1;
  });
  if (data.coreBudget && typeof data.coreBudget === "object") {
    var core = {};
    Object.keys(data.coreBudget).forEach(function(k) { if (live[String(k)]) core[String(k)] = data.coreBudget[k]; });
    data.coreBudget = core;
  }
  if (Array.isArray(data.budget)) {
    data.budget = data.budget.filter(function(row) {
      var k = String((row && (row.catKey || row.cat || row.category)) || "");
      return k && live[k];
    });
  }
  return data;
}

function _loadRevisionMap(props) { try { return JSON.parse(props.getProperty("SYNC_REVISIONS") || "{}"); } catch(e) { return {}; } }
function _deepMerge(base, patch) {
  if (Array.isArray(patch)) return JSON.parse(JSON.stringify(patch));
  if (!patch || typeof patch !== "object") return patch;
  var out = (base && typeof base === "object" && !Array.isArray(base)) ? JSON.parse(JSON.stringify(base)) : {};
  Object.keys(patch).forEach(function(k) { out[k] = (patch[k] && typeof patch[k]==="object" && !Array.isArray(patch[k])) ? _deepMerge(out[k], patch[k]) : (Array.isArray(patch[k]) ? JSON.parse(JSON.stringify(patch[k])) : patch[k]); });
  return out;
}

// ══════════════════════════════════════════════════════════════════
//  doGet — ping + getdata + restore + fallback
// ══════════════════════════════════════════════════════════════════
function doGet(e) {
  var action=(e&&e.parameter&&e.parameter.action)||"", callback=(e&&e.parameter&&e.parameter.callback)||"";
  if (!_authorized(e)) return _unauthorized(callback);
  if (action === "ping") return _respJsonp({status:"ok",message:"فلوسي جاهز 🎉"},callback);
  if (action === "getdata") {
    try {
      var saved=_loadFromProperties(), props=PropertiesService.getScriptProperties(), revisions=_loadRevisionMap(props);
      if (saved) return _respJsonp({status:"ok",data:saved,savedAt:props.getProperty("DATA_SAVED_AT")||"",syncRevisions:revisions,lastReject:_readLastReject(props),metadata:{clientId:props.getProperty("LAST_CLIENT_ID")||"",revision:props.getProperty("LAST_REVISION")||null,requestId:props.getProperty("LAST_REQUEST_ID")||""}},callback);
      return _respJsonp({status:"empty",message:"لا توجد بيانات محفوظة — ابعت مزامنة أولاً من التطبيق",syncRevisions:revisions},callback);
    } catch(err) { return _respJsonp({status:"error",message:err.message},callback); }
  }
  if (action === "restore") {
    var lock=LockService.getScriptLock(); try { lock.waitLock(30000); var saved2=_loadFromProperties(); if (!saved2) return _respJsonp({status:"empty",message:"لا توجد بيانات محفوظة"},callback); _processData(SpreadsheetApp.getActiveSpreadsheet(),saved2); return _respJsonp({status:"ok",data:saved2,message:"تم استعادة البيانات ✅"},callback); } catch(err2) { return _respJsonp({status:"error",message:err2.message},callback); } finally { try { lock.releaseLock(); } catch(ignore) {} }
  }
  if (action === "refreshrate") {
    var rateOut = refreshUsdRate();
    var rateNow = _loadFromProperties() || {};
    return _respJsonp({status: rateOut.status, auto: rateOut.auto || null, applied: !!rateOut.applied, message: rateOut.message || "", rates: (rateNow.rates || rateOut.rates || {})}, callback);
  }
  if (e && e.parameter && e.parameter.data) { try { var req=_readRequest(e), incoming=req.data, prev=_loadFromProperties()||{}; var _g=_syncGuard(prev,incoming,PropertiesService.getScriptProperties().getProperty("DATA_SAVED_AT")||""); if (_g.block) return _resp({status:"blocked",message:_g.reason}); var merged=_deepMerge(prev,incoming); if (incoming.categories !== undefined || incoming.hiddenCategories !== undefined || incoming.restoreCategories !== undefined) { var cats2=_mergeCategories(prev,incoming); merged.categories=cats2.categories; merged.hiddenCategories=cats2.hiddenCategories; delete merged.restoreCategories; } _pruneCategoryData(merged); var lock2=LockService.getScriptLock(); lock2.waitLock(30000); _processData(SpreadsheetApp.getActiveSpreadsheet(),merged); _saveToProperties(merged,new Date().toISOString()); lock2.releaseLock(); } catch(ignore2) {} }
  return HtmlService.createHtmlOutput("<h2 style='font-family:Arial;direction:rtl;color:green'>✅ فلوسي Apps Script شغال! (v12)</h2><p style='font-family:Arial;direction:rtl'>Endpoints:<br>• ?action=ping<br>• ?action=getdata<br>• ?action=restore<br>• ?action=refreshrate<br>• ?action=sync (POST)<br><br>كل المسارات دي محتاجة مفتاح الوصول (?key=…).</p>");
}

// ══════════════════════════════════════════════════════════════════
//  _respJsonp
// ══════════════════════════════════════════════════════════════════
function _respJsonp(obj, callback) {
  var json = JSON.stringify(obj);
  if (callback) {
    var output = ContentService.createTextOutput(callback + "(" + json + ")");
    output.setMimeType(ContentService.MimeType.JAVASCRIPT);
    return output;
  }
  return _resp(obj);
}

// ══════════════════════════════════════════════════════════════════
//  PropertiesService
// ══════════════════════════════════════════════════════════════════
function _saveToProperties(data, savedAt) {
  var props=PropertiesService.getScriptProperties(), json=JSON.stringify(data), chunks=_chunkString(json,2500), oldCount=parseInt(props.getProperty("DATA_CHUNKS")||"0",10);
  props.setProperty("DATA_CHUNKS",String(chunks.length));
  for (var i=0;i<chunks.length;i++) props.setProperty("DATA_"+i,chunks[i]);
  for (var j=chunks.length;j<oldCount;j++) props.deleteProperty("DATA_"+j);
  props.setProperty("DATA_SAVED_AT",savedAt || new Date().toISOString());
  var m=_requestMeta(data); if(m.clientId) props.setProperty("LAST_CLIENT_ID",m.clientId); if(m.revision!==null) props.setProperty("LAST_REVISION",String(m.revision)); if(m.requestId) props.setProperty("LAST_REQUEST_ID",m.requestId);
}
function _loadFromProperties() {
  var props=PropertiesService.getScriptProperties(), count=parseInt(props.getProperty("DATA_CHUNKS")||"0",10); if(!count) return null;
  var json=""; for(var i=0;i<count;i++){var part=props.getProperty("DATA_"+i); if(part===null) throw new Error("بيانات Properties ناقصة عند chunk "+i); json+=part;}
  return JSON.parse(json);
}
function _chunkString(str,size){var a=[];for(var i=0;i<str.length;i+=size)a.push(str.substring(i,i+size));return a;}

// ══════════════════════════════════════════════════════════════════
//  _processData
// ══════════════════════════════════════════════════════════════════
function _processData(ss, data) {
  if (data.transactions  !== undefined) _writeTransactions(ss,  data.transactions  || []);
  if (data.wallets       !== undefined) _writeWallets(ss,       data.wallets       || [], data.rates || {});
  if (data.investments   !== undefined) _writeInvestments(ss,   data.investments   || []);
  if (data.goals         !== undefined) _writeGoals(ss,         data.goals         || []);

  if (data.debts !== undefined) {
    var flat = _flatDebts(data.debts);
    _writeDebts(ss, flat);
  }

  if (data.budget !== undefined) {
    // ✅ بنحسب الـ spent الحقيقي من المعاملات ونبعته للـ write function
    var spentByCat = _calcSpentByCat(data.transactions || [], data.rates || {});
    _writeBudget(ss, data.budget || [], spentByCat);
  }

  if (data.weeklyBudgets !== undefined || data.weeklyBudget !== undefined) {
    var weeklyInput = data.weeklyBudgets !== undefined ? data.weeklyBudgets : data.weeklyBudget;
    var weeklyRows = Array.isArray(weeklyInput) ? weeklyInput : (weeklyInput ? [weeklyInput] : []);
    var wkBuds = _calcWeeklySpent(weeklyRows, data.transactions || [], data.rates || {});
    _writeWeeklyBudgets(ss, wkBuds);
  }

  if (data.categories    !== undefined) _writeCategories(ss,    data.categories    || []);
  if (data.shoppingList  !== undefined) _writeShoppingList(ss,  data.shoppingList  || []);
  if (data.recurring    !== undefined) _writeRecurring(ss, data.recurring || []);
  if (data.profile       !== undefined) _writeProfile(ss,       data.profile       || {}, data.rates || {});

  _writeSummary(ss, data);
  _logSync(ss, data.exportedAt || new Date().toISOString(), "نجاح ✅");
}

// ══════════════════════════════════════════════════════════════════
//  حساب المنصرف الفعلي من المعاملات لكل فئة (الشهر الحالي)
// ══════════════════════════════════════════════════════════════════
function _calcSpentByCat(transactions, rates) {
  var ym = Utilities.formatDate(new Date(), "Africa/Cairo", "yyyy-MM");
  var result = {};
  transactions.forEach(function(t) {
    if (t.type === "expense" && t.date && t.date.indexOf(ym) === 0) {
      var key = String(t.catKey || t.cat || t.category || "");
      result[key] = (result[key] || 0) + _egp(t.amount, t.currency, rates);
    }
  });
  return result;
}

// ══════════════════════════════════════════════════════════════════
//  حساب spent لكل أسبوع
// ══════════════════════════════════════════════════════════════════
function _calcWeeklySpent(weeklyBudgets, transactions, rates) {
  return weeklyBudgets.map(function(wk) {
    var wkCopy = JSON.parse(JSON.stringify(wk));
    var spent = (transactions || [])
      .filter(function(t) { return t.type === "expense" && t.date >= wk.start && t.date <= wk.end; })
      .reduce(function(sum, t) { return sum + _egp(t.amount, t.currency, rates); }, 0);
    wkCopy.spent = spent;
    return wkCopy;
  });
}

// ══════════════════════════════════════════════════════════════════
//  تسطيح الديون
// ══════════════════════════════════════════════════════════════════
function _flatDebts(debts) {
  if (Array.isArray(debts)) return debts;
  if (debts && typeof debts === "object") {
    var owe  = (debts.owe  || []).map(function(d){ d.dir="owe";  return d; });
    var lent = (debts.lent || []).map(function(d){ d.dir="lent"; return d; });
    return owe.concat(lent);
  }
  return [];
}

// ══════════════════════════════════════════════════════════════════
//  المعاملات
// ══════════════════════════════════════════════════════════════════
function _writeTransactions(ss, rows) {
  var sh = _sheet(ss, SHEET_NAMES.transactions);
  sh.clearContents();
  var H = ["#","المعرّف","التاريخ","الوصف","النوع","الفئة","المبلغ","العملة","المحفظة","إلى محفظة","ملاحظة"];
  _hdr(sh, H, COLORS.blue);
  if (!rows || !rows.length) { _resize(sh, H.length); return; }

  var data = rows.map(function(t, i) {
    return [i+1, t.id||"", t.date||"", t.desc||"", _txLbl(t.type), t.catKey||t.cat||t.category||"",
            t.amount||0, t.currency||"EGP", t.wallet||"", t.toWallet||"", t.note||""];
  });
  sh.getRange(2, 1, data.length, H.length).setValues(data);
  _fmt(sh, data.length, H.length, 2);
  sh.getRange(2, 7, data.length, 1).setNumberFormat('#,##0.00');

  for (var i = 0; i < data.length; i++) {
    var c = sh.getRange(i+2, 4), t = rows[i].type;
    if      (t === "income")   c.setBackground("#e6f4ea").setFontColor("#137333");
    else if (t === "expense")  c.setBackground("#fce8e6").setFontColor("#c5221f");
    else if (t === "transfer") c.setBackground("#e8f0fe").setFontColor("#1a73e8");
    else if (t === "withdrawal") c.setBackground("#fef7e0").setFontColor("#b06000");
  }
  _resize(sh, H.length);
}

// ══════════════════════════════════════════════════════════════════
//  المحافظ
// ══════════════════════════════════════════════════════════════════
function _writeWallets(ss, rows, rates) {
  var sh = _sheet(ss, SHEET_NAMES.wallets);
  sh.clearContents();
  var H = ["#","الأيقونة","الاسم","النوع","الرصيد","العملة","المفتاح"];
  _hdr(sh, H, COLORS.green);
  if (!rows || !rows.length) { _resize(sh, H.length); return; }

  // كاش العملات الأجنبية ليه قسمه لوحده: بره إجمالي الأصول، وليه إجماليه بالجنيه
  // (طلب أيمن، ٢٨ ديسمبر ٢٠٢٦).
  var isFx = function(w) { return String((w && w.type) || "").toLowerCase() === "cashfx"; };
  var main = rows.filter(function(w) { return !isFx(w); });
  var fx = rows.filter(isFx);

  var data = main.map(function(w, i) {
    return [i+1, w.icon||"🏦", w.name||"", _walletLbl(w.type), w.balance||0, w.currency||"EGP", w.key||""];
  });
  var cursor = 2;
  if (data.length) {
    sh.getRange(cursor, 1, data.length, H.length).setValues(data);
    _fmt(sh, data.length, H.length, cursor);
    sh.getRange(cursor, 5, data.length, 1).setNumberFormat('#,##0.00');
    cursor += data.length;
  }

  var egp = main.reduce(function(s, w) { return s + _egp(w.balance, w.currency, rates); }, 0);
  cursor += 1;
  sh.getRange(cursor, 4).setValue("إجمالي الأصول (EGP)").setFontWeight("bold").setFontColor(COLORS.green);
  sh.getRange(cursor, 5).setValue(egp).setNumberFormat('#,##0.00').setFontWeight("bold");
  cursor += 2;

  if (fx.length) {
    sh.getRange(cursor, 1, 1, H.length).setValues([["#","الأيقونة","الاسم","النوع","الرصيد","العملة","المفتاح"]]);
    sh.getRange(cursor, 1, 1, H.length).setFontWeight("bold").setFontColor(COLORS.amber);
    var fxData = fx.map(function(w, i) {
      return [i+1, w.icon||"💵", w.name||"", _walletLbl(w.type), w.balance||0, w.currency||"", w.key||""];
    });
    cursor += 1;
    sh.getRange(cursor, 1, fxData.length, H.length).setValues(fxData);
    _fmt(sh, fxData.length, H.length, cursor);
    sh.getRange(cursor, 5, fxData.length, 1).setNumberFormat('#,##0.00');
    cursor += fxData.length + 1;
    var fxEgp = fx.reduce(function(s, w) { return s + _egp(w.balance, w.currency, rates); }, 0);
    sh.getRange(cursor, 4).setValue("كاش العملات الأجنبية (EGP)").setFontWeight("bold").setFontColor(COLORS.amber);
    sh.getRange(cursor, 5).setValue(fxEgp).setNumberFormat('#,##0.00').setFontWeight("bold");
  }
  _resize(sh, H.length);
}

// ══════════════════════════════════════════════════════════════════
//  الديون
// ══════════════════════════════════════════════════════════════════
function _writeDebts(ss, rows) {
  var sh = _sheet(ss, SHEET_NAMES.debts);
  sh.clearContents();
  var H = ["#","الشخص","الاتجاه","المبلغ","العملة","تاريخ الاستحقاق","السبب","الحالة","المبلغ الأصلي","ملاحظة"];
  _hdr(sh, H, COLORS.amber);
  if (!rows || !rows.length) { _resize(sh, H.length); return; }

  var data = rows.map(function(d, i) {
    return [i+1, d.name||"", d.dir==="owe"?"عليّ":"ليّ",
            d.amount||0, d.currency||"EGP", d.dueDate||d.date||"", d.reason||"", _debtLbl(d.status), d.originalAmount||d.amount||0, d.note||""];
  });
  sh.getRange(2, 1, data.length, H.length).setValues(data);
  _fmt(sh, data.length, H.length, 2);
  sh.getRange(2, 4, data.length, 1).setNumberFormat('#,##0.00');

  for (var i = 0; i < rows.length; i++) {
    var c = sh.getRange(i+2, 3);
    if (rows[i].dir === "owe") c.setBackground("#fce8e6").setFontColor("#c5221f");
    else                       c.setBackground("#e6f4ea").setFontColor("#137333");
  }

  var owe  = rows.filter(function(d){return d.dir==="owe"; }).reduce(function(s,d){return s+(d.amount||0);},0);
  var lent = rows.filter(function(d){return d.dir!=="owe";}).reduce(function(s,d){return s+(d.amount||0);},0);
  var net  = lent - owe;
  var r    = data.length + 3;
  [["عليّ إجمالاً",owe,"#c5221f"],["ليّ إجمالاً",lent,"#137333"],["الصافي",net,net>=0?"#137333":"#c5221f"]].forEach(function(row, i) {
    sh.getRange(r+i, 2).setValue(row[0]).setFontWeight("bold");
    sh.getRange(r+i, 4).setValue(row[1]).setNumberFormat('#,##0.00').setFontWeight("bold").setFontColor(row[2]);
  });
  _resize(sh, H.length);
}

// ══════════════════════════════════════════════════════════════════
//  الأهداف
// ══════════════════════════════════════════════════════════════════
function _writeGoals(ss, rows) {
  var sh = _sheet(ss, SHEET_NAMES.goals);
  sh.clearContents();
  var H = ["#","الهدف","الأيقونة","المطلوب","المدخور","المتبقي","النسبة %","الموعد","اللون"];
  _hdr(sh, H, COLORS.teal);
  if (!rows || !rows.length) { _resize(sh, H.length); return; }

  var data = rows.map(function(g, i) {
    var t = g.target||0, s = g.saved||0;
    return [i+1, g.name||"", g.icon||"", t, s, Math.max(0,t-s),
            t>0?Math.round(s/t*100):0, g.deadline||"", g.color||""];
  });
  sh.getRange(2, 1, data.length, H.length).setValues(data);
  _fmt(sh, data.length, H.length, 2);
  sh.getRange(2, 4, data.length, 3).setNumberFormat('#,##0.00');
  sh.getRange(2, 7, data.length, 1).setNumberFormat('0"%"');
  _resize(sh, H.length);
}

// ══════════════════════════════════════════════════════════════════
//  الاستثمارات
// ══════════════════════════════════════════════════════════════════
function _writeInvestments(ss, rows) {
  var sh = _sheet(ss, SHEET_NAMES.investments);
  sh.clearContents();
  var H = ["#","الاسم","النوع","القيمة الحالية","العملة","التكلفة/الأصل","عدد الوحدات","سعر الوحدة","العائد %","ملاحظة"];
  _hdr(sh, H, COLORS.purple);
  if (!rows || !rows.length) { _resize(sh, H.length); return; }

  var data = rows.map(function(inv, i) {
    var cost = inv.cost !== undefined && inv.cost !== null ? inv.cost : (inv.originalAmount !== undefined && inv.originalAmount !== null ? inv.originalAmount : inv.value||0);
    return [i+1, inv.name||"", _invLbl(inv.type), inv.value||0, inv.currency||"EGP", cost||0, inv.shares||0, inv.pricePerShare||0, inv.returnPct||0, inv.note||""];
  });
  sh.getRange(2, 1, data.length, H.length).setValues(data);
  _fmt(sh, data.length, H.length, 2);
  sh.getRange(2, 4, data.length, 1).setNumberFormat('#,##0.00');
  sh.getRange(2, 6, data.length, 3).setNumberFormat('#,##0.00');
  sh.getRange(2, 9, data.length, 1).setNumberFormat('0.0"%"');
  _resize(sh, H.length);
}

// ══════════════════════════════════════════════════════════════════
//  الميزانية الشهرية
//  بيقرأ b.limit || b.total
//  ويستخدم spentByCat من المعاملات الحقيقية
// ══════════════════════════════════════════════════════════════════
function _writeBudget(ss, rows, spentByCat) {
  var sh = _sheet(ss, SHEET_NAMES.budget);
  sh.clearContents();
  var H = ["#","الفئة","الأيقونة","اللون","الحد الشهري","المُنفق","المتبقي","النسبة %"];
  _hdr(sh, H, COLORS.red);
  if (!rows || !rows.length) { _resize(sh, H.length); return; }

  spentByCat = spentByCat || {};

  var data = rows.map(function(b, i) {
    var lim = Number(b.limit !== undefined && b.limit !== null ? b.limit : (b.total || 0)) || 0;
    var catKey = String(b.catKey || b.cat || b.category || "");
    var spentKey = b.cat || b.category || "";
    var realSpent = Object.prototype.hasOwnProperty.call(spentByCat, catKey) ? spentByCat[catKey]
      : (Object.prototype.hasOwnProperty.call(spentByCat, spentKey) ? spentByCat[spentKey] : (b.spent || 0));
    realSpent = Math.round(realSpent);
    var rem = lim - realSpent;
    var pct = lim > 0 ? Math.round(realSpent / lim * 100) : 0;
    return [i+1, b.cat||b.name||"", b.icon||"", b.color||"",
            lim, realSpent, rem, pct];
  });

  sh.getRange(2, 1, data.length, H.length).setValues(data);
  _fmt(sh, data.length, H.length, 2);
  sh.getRange(2, 5, data.length, 3).setNumberFormat('#,##0.00');
  sh.getRange(2, 8, data.length, 1).setNumberFormat('0"%"');

  for (var i = 0; i < data.length; i++) {
    var pct = data[i][7];
    var c   = sh.getRange(i+2, 8);
    if      (pct >= 90) c.setBackground("#fce8e6").setFontColor("#c5221f");
    else if (pct >= 70) c.setBackground("#fef9e1").setFontColor("#b06000");
    else                c.setBackground("#e6f4ea").setFontColor("#137333");
  }

  var totRow = data.length + 3;
  var totLim = data.reduce(function(s,r){return s+r[4];},0);
  var totSp  = data.reduce(function(s,r){return s+r[5];},0);
  sh.getRange(totRow, 2).setValue("الإجمالي").setFontWeight("bold");
  sh.getRange(totRow, 5).setValue(totLim).setNumberFormat('#,##0.00').setFontWeight("bold").setFontColor(COLORS.blue);
  sh.getRange(totRow, 6).setValue(totSp).setNumberFormat('#,##0.00').setFontWeight("bold").setFontColor(COLORS.red);
  sh.getRange(totRow, 7).setValue(totLim-totSp).setNumberFormat('#,##0.00').setFontWeight("bold").setFontColor(totLim>=totSp?COLORS.green:COLORS.red);
  _resize(sh, H.length);
}

// ══════════════════════════════════════════════════════════════════
//  الميزانية الأسبوعية
// ══════════════════════════════════════════════════════════════════
function _writeWeeklyBudgets(ss, rows) {
  var sh = _sheet(ss, SHEET_NAMES.weeklyBudgets);
  sh.clearContents();
  var H = ["#","من","إلى","الميزانية (EGP)","المنصرف (EGP)","المتبقي (EGP)","النسبة %","الحالة","آخر تحديث"];
  _hdr(sh, H, COLORS.amber);
  if (!rows || !rows.length) { _resize(sh, H.length); return; }

  var todayStr = Utilities.formatDate(new Date(), "Africa/Cairo", "yyyy-MM-dd");

  var data = rows.map(function(w, i) {
    var lim    = w.limit  || 0;
    var sp     = w.spent  || 0;
    var left   = lim - sp;
    var pct    = lim > 0 ? Math.round(sp / lim * 100) : 0;
    var status = pct >= 100 ? "🔴 تجاوز"
               : pct >= 90  ? "⚠️ تحذير"
               : pct >= 70  ? "🟡 انتبه"
               : "✅ ممتاز";
    var isCurrent = (w.start <= todayStr && todayStr <= w.end);
    if (isCurrent) status = "📍 " + status;
    return [i+1, w.start||"", w.end||"", lim, sp, left, pct, status,
            w.updatedAt || new Date().toLocaleString("ar-EG")];
  });

  sh.getRange(2, 1, data.length, H.length).setValues(data);
  _fmt(sh, data.length, H.length, 2);
  sh.getRange(2, 4, data.length, 3).setNumberFormat('#,##0.00');
  sh.getRange(2, 7, data.length, 1).setNumberFormat('0"%"');

  for (var i = 0; i < data.length; i++) {
    var pct = data[i][6];
    var c   = sh.getRange(i+2, 8);
    if      (pct >= 100) c.setBackground("#fce8e6").setFontColor("#c5221f").setFontWeight("bold");
    else if (pct >= 90)  c.setBackground("#fce8e6").setFontColor("#c5221f");
    else if (pct >= 70)  c.setBackground("#fef9e1").setFontColor("#b06000");
    else                 c.setBackground("#e6f4ea").setFontColor("#137333");

    if (rows[i].start <= todayStr && todayStr <= rows[i].end) {
      sh.getRange(i+2, 1, 1, H.length).setFontWeight("bold")
        .setBorder(true,true,true,true,false,false,"#1a73e8", SpreadsheetApp.BorderStyle.MEDIUM);
    }
  }

  var totRow = data.length + 3;
  var totLim = rows.reduce(function(s,w){return s+(w.limit||0);},0);
  var totSp  = rows.reduce(function(s,w){return s+(w.spent||0);},0);
  sh.getRange(totRow, 2).setValue("إجمالي كل الأسابيع").setFontWeight("bold");
  sh.getRange(totRow, 4).setValue(totLim).setNumberFormat('#,##0.00').setFontWeight("bold").setFontColor(COLORS.blue);
  sh.getRange(totRow, 5).setValue(totSp).setNumberFormat('#,##0.00').setFontWeight("bold").setFontColor(COLORS.red);
  sh.getRange(totRow, 6).setValue(totLim-totSp).setNumberFormat('#,##0.00').setFontWeight("bold").setFontColor(totLim>=totSp?COLORS.green:COLORS.red);
  _resize(sh, H.length);
}

// ══════════════════════════════════════════════════════════════════
//  الفئات المخصصة
// ══════════════════════════════════════════════════════════════════
function _writeCategories(ss, rows) {
  var sh = _sheet(ss, SHEET_NAMES.categories);
  sh.clearContents();
  var H = ["#","الاسم","المفتاح","الأيقونة","اللون","أساسي"];
  _hdr(sh, H, COLORS.cyan);
  if (!rows || !rows.length) { _resize(sh, H.length); return; }

  var data = rows.map(function(c, i) {
    return [i+1, c.name||"", c.key||"", c.icon||"ti-circle", c.color||"#4f9cf9", c.essential ? "نعم" : "لا"];
  });
  sh.getRange(2, 1, data.length, H.length).setValues(data);
  _fmt(sh, data.length, H.length, 2);

  for (var i = 0; i < rows.length; i++) {
    var hex = rows[i].color || "";
    if (hex && hex.match(/^#[0-9a-fA-F]{6}$/)) {
      sh.getRange(i+2, 5).setBackground(hex).setFontColor(_contrastColor(hex));
    }
  }
  _resize(sh, H.length);
}

// ══════════════════════════════════════════════════════════════════
//  🆕 سلة المشتريات
// ══════════════════════════════════════════════════════════════════
function _writeShoppingList(ss, rows) {
  var sh = _sheet(ss, SHEET_NAMES.shoppingList);
  sh.clearContents();
  var H = ["#","الحاجة","التاريخ المتوقع","السعر التقريبي","ملاحظة","الحالة"];
  _hdr(sh, H, COLORS.pink);
  if (!rows || !rows.length) { _resize(sh, H.length); return; }

  var now      = new Date();
  var todayStr = now.getFullYear()+"-"+_pad(now.getMonth()+1)+"-"+_pad(now.getDate());

  var data = rows.map(function(it, i) {
    var status = it.bought ? "✅ تم الشراء"
                : (it.date && it.date <= todayStr) ? "⏰ مستحق النهاردة"
                : "🛒 في الانتظار";
    return [i+1, it.name||"", it.date||"", it.price||0, it.note||"", status];
  });
  sh.getRange(2, 1, data.length, H.length).setValues(data);
  _fmt(sh, data.length, H.length, 2);
  sh.getRange(2, 4, data.length, 1).setNumberFormat('#,##0.00');

  for (var i = 0; i < data.length; i++) {
    var c = sh.getRange(i+2, 6);
    if      (rows[i].bought)                          c.setBackground("#e6f4ea").setFontColor("#137333");
    else if (rows[i].date && rows[i].date <= todayStr) c.setBackground("#fce8e6").setFontColor("#c5221f").setFontWeight("bold");
    else                                                c.setBackground("#fef9e1").setFontColor("#b06000");
  }
  _resize(sh, H.length);
}

// ══════════════════════════════════════════════════════════════════
//  المصاريف المتكررة
// ══════════════════════════════════════════════════════════════════
function _writeRecurring(ss, rows) {
  var sh=_sheet(ss,SHEET_NAMES.recurring); sh.clearContents();
  var H=["#","المعرّف","الوصف","المبلغ","العملة","الفئة","المحفظة","التكرار","تاريخ البدء","تاريخ الاستحقاق القادم","مفعّل","ملاحظة"];
  _hdr(sh,H,COLORS.pink); if(!rows||!rows.length){_resize(sh,H.length);return;}
  var data=rows.map(function(r,i){return [i+1,r.id||"",r.desc||r.name||"",r.amount||0,r.currency||"EGP",r.cat||"",r.wallet||"",r.frequency||r.repeat||"",r.startDate||r.start||"",r.nextDue||r.nextDate||"",r.active===false?"لا":"نعم",r.note||""];});
  sh.getRange(2,1,data.length,H.length).setValues(data); _fmt(sh,data.length,H.length,2); sh.getRange(2,4,data.length,1).setNumberFormat('#,##0.00'); _resize(sh,H.length);
}

// ══════════════════════════════════════════════════════════════════
//  الملف الشخصي
// ══════════════════════════════════════════════════════════════════
function _writeProfile(ss, profile, rates) {
  var sh = _sheet(ss, SHEET_NAMES.profile);
  sh.clearContents();
  var H = ["الإعداد","القيمة"];
  _hdr(sh, H, COLORS.dark);

  var rows = [
    ["👤 الاسم",               profile.name       || "—"],
    ["💱 العملة الافتراضية",   profile.currency   || "EGP"],
    ["💵 سعر الدولار (EGP)",   rates.USD          || 49.15],
    ["🔄 آخر تحديث تلقائي",    (rates.auto && rates.auto.at) ? (rates.auto.at + " — " + (rates.auto.source || "")) : "—"],
    ["📅 تاريخ آخر مزامنة",    new Date().toLocaleString("ar-EG")]
  ];

  sh.getRange(2, 1, rows.length, 2).setValues(rows);
  _fmt(sh, rows.length, 2, 2);
  sh.getRange(2, 1, rows.length, 1).setFontWeight("bold").setFontColor(COLORS.blue);
  sh.setColumnWidth(1, 220);
  sh.setColumnWidth(2, 200);
  _resize(sh, 2);
}

// ══════════════════════════════════════════════════════════════════
//  الملخص الشامل
// ══════════════════════════════════════════════════════════════════
function _writeSummary(ss, data) {
  var sh = _sheet(ss, SHEET_NAMES.summary);
  sh.clearContents();

  var txs   = data.transactions  || [];
  var wals  = data.wallets       || [];
  var invs  = data.investments   || [];
  var gols  = data.goals         || [];
  var bud   = data.budget        || [];
  var wkBud = data.weeklyBudgets || [];
  var shop  = data.shoppingList  || [];
  var rate  = (data.rates && Number(data.rates.USD)) ? Number(data.rates.USD) : 49.15;
  var dets  = _flatDebts(data.debts || []);

  var ym   = Utilities.formatDate(new Date(), "Africa/Cairo", "yyyy-MM");
  var todayStr = Utilities.formatDate(new Date(), "Africa/Cairo", "yyyy-MM-dd");
  var mTxs = txs.filter(function(t){ return t.date && t.date.startsWith(ym); });
  var inc  = mTxs.filter(function(t){return t.type==="income"; }).reduce(function(s,t){return s+_egp(t.amount,t.currency,rate);},0);
  var exp  = mTxs.filter(function(t){return t.type==="expense";}).reduce(function(s,t){return s+_egp(t.amount,t.currency,rate);},0);
  var walT = wals.reduce(function(s,w){return s+_egp(w.balance,w.currency,rate);},0);
  var invT = invs.reduce(function(s,i){return s+_egp(i.value,i.currency,rate);},0);
  var owe  = dets.filter(function(d){return d.dir==="owe"; }).reduce(function(s,d){return s+_egp(d.amount,d.currency,rate);},0);
  var lent = dets.filter(function(d){return d.dir!=="owe";}).reduce(function(s,d){return s+_egp(d.amount,d.currency,rate);},0);
  var netWorth = walT + invT + lent - owe;

  var budLim = bud.reduce(function(s,b){return s+(b.limit||b.total||0);},0);
  var budSp  = bud.reduce(function(s,b){return s+(b.spent||0);},0);

  var curWk    = wkBud.filter(function(w){ return todayStr>=w.start && todayStr<=w.end; })[0] || null;
  var wkLim    = curWk ? (curWk.limit||0) : 0;
  var wkSp     = curWk ? (curWk.spent||0) : 0;

  var goalsTotal = gols.reduce(function(s,g){return s+(g.target||0);},0);
  var goalsSaved = gols.reduce(function(s,g){return s+(g.saved||0);},0);

  var shopPending = shop.filter(function(it){return !it.bought;});
  var shopDue     = shopPending.filter(function(it){return it.date && it.date <= todayStr;});
  var shopTotalEst = shopPending.reduce(function(s,it){return s+(it.price||0);},0);

  sh.getRange(1,1,1,4).merge().setValue("📊 ملخص فلوسي الشامل")
    .setBackground(COLORS.header).setFontColor("#e8f0ff").setFontSize(14).setFontWeight("bold").setHorizontalAlignment("center");
  sh.getRange(2,1,1,4).merge().setValue("آخر مزامنة: " + (data.exportedAt||new Date().toISOString()))
    .setBackground("#1c2d4f").setFontColor("#7a96c4").setFontSize(10).setHorizontalAlignment("center");

  var rows = [
    ["","","",""],
    ["📅 الشهر الحالي","","",""],
    ["الدخل",                  inc,          "EGP",""],
    ["المصاريف",               exp,          "EGP",""],
    ["صافي الادخار",           inc-exp,      "EGP", inc-exp>=0?"✅":"⚠️"],
    ["نسبة الادخار",           inc>0?Math.round((inc-exp)/inc*100):0, "%",""],
    ["","","",""],
    ["🏦 الأصول والثروة","","",""],
    ["إجمالي المحافظ",         walT,         "EGP",""],
    ["الاستثمارات",            invT,         "EGP",""],
    ["مجموع الأصول",           walT+invT+lent,"EGP",""],
    ["","","",""],
    ["💳 الديون","","",""],
    ["عليّ",                   owe,          "EGP",""],
    ["ليّ",                    lent,         "EGP",""],
    ["صافي الديون",            lent-owe,     "EGP", lent-owe>=0?"✅":"⚠️"],
    ["","","",""],
    ["💰 صافي الثروة الحقيقي", netWorth,     "EGP", netWorth>=0?"✅":"⚠️"],
    ["  (محافظ + استثمارات + مستحقات − ديون عليّ)","","",""],
    ["","","",""],
    ["📋 الميزانية الشهرية","","",""],
    ["الحد الإجمالي",          budLim,       "EGP",""],
    ["المنصرف",                budSp,        "EGP",""],
    ["المتبقي",                budLim-budSp,"EGP",""],
    ["النسبة المنصرفة",        budLim>0?Math.round(budSp/budLim*100):0,"%",""],
    ["","","",""],
    ["📅 الأسبوع الحالي","","",""],
    ["ميزانية الأسبوع",        wkLim,        "EGP", curWk?"("+curWk.start+" ← "+curWk.end+")":"لم تُحدد"],
    ["المنصرف هذا الأسبوع",    wkSp,         "EGP",""],
    ["المتبقي",                wkLim-wkSp,"EGP",""],
    ["","","",""],
    ["🎯 أهداف الادخار","","",""],
    ["عدد الأهداف",            gols.length,  "",""],
    ["إجمالي المستهدف",        goalsTotal,   "EGP",""],
    ["إجمالي المدخور",         goalsSaved,   "EGP",""],
    ["نسبة الإنجاز الكلية",    goalsTotal>0?Math.round(goalsSaved/goalsTotal*100):0,"%",""],
    ["","","",""],
    ["🛒 سلة المشتريات","","",""],
    ["عناصر معلّقة",           shopPending.length, "",""],
    ["مستحقة النهاردة",        shopDue.length, "", shopDue.length>0?"⏰":"✅"],
    ["إجمالي تقديري",          shopTotalEst, "EGP",""],
    ["","","",""],
    ["📊 إحصاءات عامة","","",""],
    ["المعاملات",              txs.length,   "",""],
    ["المحافظ",                wals.length,  "",""],
    ["الاستثمارات",            invs.length,  "",""],
    ["الفئات المخصصة",         (data.categories||[]).length,"",""],
    ["أسابيع الميزانية",       wkBud.length, "",""],
    ["سعر الدولار",            rate,         "EGP",""],
  ];

  var sr = 3;
  sh.getRange(sr, 1, rows.length, 4).setValues(rows);

  var secRows = [1, 7, 12, 16, 19, 24, 29, 34, 39, 44];
  secRows.forEach(function(o) {
    if (sr+o-1 <= sr+rows.length-1)
      sh.getRange(sr+o, 1, 1, 4).setBackground("#162440").setFontColor("#4f9cf9").setFontWeight("bold");
  });

  var nwRow = sr + 16;
  sh.getRange(nwRow, 1, 1, 4)
    .setBackground(netWorth>=0?"#0a2318":"#2a0a0a")
    .setFontColor(netWorth>=0?"#34a853":"#ea4335")
    .setFontWeight("bold").setFontSize(12);

  for (var i = 0; i < rows.length; i++) {
    var r = sr + i;
    if (typeof rows[i][1] === "number") {
      if (rows[i][2] === "%") sh.getRange(r, 2).setNumberFormat('0"%"');
      else                    sh.getRange(r, 2).setNumberFormat('#,##0.00');
    }
    if (i%2===0 && r!==nwRow) sh.getRange(r, 1, 1, 4).setBackground("#0d1628");
  }

  sh.setColumnWidth(1, 260);
  sh.setColumnWidth(2, 160);
  sh.setColumnWidth(3, 60);
  sh.setColumnWidth(4, 160);
}

// ══════════════════════════════════════════════════════════════════
//  سجل المزامنة
// ══════════════════════════════════════════════════════════════════
function _logSync(ss, ts, status) {
  var sh = _sheet(ss, SHEET_NAMES.log);
  if (sh.getLastRow() === 0) _hdr(sh, ["#","التاريخ والوقت","الحالة","ملاحظات"], COLORS.dark);
  var r = sh.getLastRow() + 1;
  sh.getRange(r, 1).setValue(r - 1);
  sh.getRange(r, 2).setValue(ts);
  sh.getRange(r, 3).setValue(status);
  sh.getRange(r, 4).setValue("مزامنة كاملة — كل البيانات");
  sh.getRange(r, 1, 1, 4).setBackground(status.indexOf("نجاح")>=0 ? "#e6f4ea" : "#fce8e6");
  _resize(sh, 4);
}

// ══════════════════════════════════════════════════════════════════
//  onOpen
// ══════════════════════════════════════════════════════════════════
function onOpen() {
  var ss   = SpreadsheetApp.getActiveSpreadsheet();
  var txSh = ss.getSheetByName(SHEET_NAMES.transactions);

  if (!txSh || txSh.getLastRow() <= 1) {
    var saved = _loadFromProperties();
    if (saved) {
      _processData(ss, saved);
      SpreadsheetApp.getUi().alert(
        "✅ تم استعادة البيانات تلقائياً\n\nآخر مزامنة: " + (saved.exportedAt || "غير معروف")
      );
    }
  }

  SpreadsheetApp.getUi()
    .createMenu("🏦 فلوسي")
    .addItem("🔄 استعادة آخر بيانات", "restoreFromProperties")
    .addItem("📤 عرض الداتا (للمطورين)", "showDataJson")
    .addItem("🗑️ مسح كل البيانات", "clearAllSheets")
    .addSeparator()
    .addItem("ℹ️ معلومات عن النسخة", "showVersion")
    .addToUi();
}

// ══════════════════════════════════════════════════════════════════
//  دوال القايمة
// ══════════════════════════════════════════════════════════════════
function restoreFromProperties() {
  var saved = _loadFromProperties();
  if (saved) {
    _processData(SpreadsheetApp.getActiveSpreadsheet(), saved);
    var savedAt = PropertiesService.getScriptProperties().getProperty("DATA_SAVED_AT") || "غير معروف";
    SpreadsheetApp.getUi().alert("✅ تم الاستعادة بنجاح!\n\nحُفظت في: " + savedAt);
  } else {
    SpreadsheetApp.getUi().alert("❌ لا توجد بيانات محفوظة.\n\nافتح التطبيق وابعت مزامنة أولاً.");
  }
}

function showDataJson() {
  var saved = _loadFromProperties();
  if (!saved) { SpreadsheetApp.getUi().alert("❌ لا توجد بيانات محفوظة."); return; }
  var summary = "البيانات المحفوظة:\n" +
    "• المعاملات: " + (saved.transactions||[]).length + "\n" +
    "• المحافظ: "   + (saved.wallets||[]).length + "\n" +
    "• الأهداف: "   + (saved.goals||[]).length + "\n" +
    "• الميزانية: " + (saved.budget||[]).length + " فئات\n" +
    "• سلة المشتريات: " + (saved.shoppingList||[]).length + " عنصر\n" +
    "• آخر تصدير: " + (saved.exportedAt||"غير محدد");
  SpreadsheetApp.getUi().alert(summary);
}

function clearAllSheets() {
  var ui  = SpreadsheetApp.getUi();
  var res = ui.alert("تأكيد الحذف", "هتتمسح كل الداتا من الشيت — هتعمل كده؟", ui.ButtonSet.YES_NO);
  if (res !== ui.Button.YES) return;
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  Object.values(SHEET_NAMES).forEach(function(name) {
    var sh = ss.getSheetByName(name);
    if (sh) sh.clearContents();
  });
  ui.alert("✅ تم مسح كل البيانات.");
}

function showVersion() {
  var savedAt = PropertiesService.getScriptProperties().getProperty("DATA_SAVED_AT") || "لم تتم مزامنة بعد";
  SpreadsheetApp.getUi().alert(
    "فلوسي Apps Script v8\n\n" +
    "آخر مزامنة محفوظة: " + savedAt + "\n\n" +
    "الإصلاح في v8:\n" +
    "• إضافة شيت سلة المشتريات\n" +
    "• الملخص يعرض عدد العناصر المعلّقة والمستحقة"
  );
}

// ══════════════════════════════════════════════════════════════════
//  Helpers
// ══════════════════════════════════════════════════════════════════
function _sheet(ss, name) {
  var sh = ss.getSheetByName(name);
  if (!sh) { sh = ss.insertSheet(name); sh.setRightToLeft(true); sh.setTabColor(_tabClr(name)); }
  return sh;
}
function _tabClr(n) {
  var m = {};
  m[SHEET_NAMES.transactions]  = "#1a73e8";
  m[SHEET_NAMES.wallets]       = "#34a853";
  m[SHEET_NAMES.debts]         = "#fbbc04";
  m[SHEET_NAMES.goals]         = "#009688";
  m[SHEET_NAMES.investments]   = "#9c27b0";
  m[SHEET_NAMES.budget]        = "#ea4335";
  m[SHEET_NAMES.weeklyBudgets] = "#ff9800";
  m[SHEET_NAMES.categories]    = "#00bcd4";
  m[SHEET_NAMES.shoppingList]  = "#e91e63";
  m[SHEET_NAMES.recurring]     = "#ff4081";
  m[SHEET_NAMES.profile]       = "#607d8b";
  m[SHEET_NAMES.summary]       = "#f44336";
  m[SHEET_NAMES.log]           = "#9e9e9e";
  return m[n] || "#000000";
}
function _hdr(sh, H, bg) {
  var r = sh.getRange(1, 1, 1, H.length);
  r.setValues([H]);
  r.setBackground(bg||"#1c2d4f").setFontColor("#fff").setFontWeight("bold");
  r.setFontSize(11).setHorizontalAlignment("center").setVerticalAlignment("middle");
  sh.setFrozenRows(1);
  sh.setRowHeight(1, 34);
}
function _fmt(sh, rows, cols, start) {
  var rng = sh.getRange(start, 1, rows, cols);
  rng.setHorizontalAlignment("right").setVerticalAlignment("middle");
  rng.setBorder(true,true,true,true,true,true,"#e0e0e0",SpreadsheetApp.BorderStyle.SOLID_THIN);
  for (var i = 0; i < rows; i++) {
    sh.getRange(start+i, 1, 1, cols).setBackground(i%2===0 ? "#f8f9fa" : "#ffffff");
    sh.setRowHeight(start+i, 28);
  }
}
function _resize(sh, n)  { try { sh.autoResizeColumns(1, n); } catch(e) {} }
/** قيمة بالجنيه. r ممكن يكون سعر الدولار (رقم) أو كائن rates كامل عشان أسعار الريال/اليورو. */
function _egp(a, c, r) {
  var amount = Number(a) || 0;
  var code = String(c || "EGP").toUpperCase();
  if (code === "EGP") return amount;
  var isObj = r && typeof r === "object";
  var usd = isObj ? Number(r.USD) : Number(r);
  if (!isFinite(usd) || usd <= 0) usd = 49.15;
  if (code === "USD") return amount * usd;
  var cross = isObj ? _cleanCross((r.auto && r.auto.cross) || r.cross) : {};
  var rate = cross[code];
  return rate ? amount * rate : amount;
}
function _pad(n)          { return n < 10 ? "0"+n : ""+n; }
function _resp(o)         { var x=ContentService.createTextOutput(JSON.stringify(o)); x.setMimeType(ContentService.MimeType.JSON); return x; }
function _txLbl(t)        { return t==="income"?"دخل":t==="expense"?"مصروف":t==="transfer"?"تحويل":t==="withdrawal"?"سحب":t||""; }
function _walletLbl(t)    { return {bank:"بنك",cash:"كاش",mobile:"محفظة موبايل",digital:"رقمية",crypto:"كريبتو",airtm:"Airtm",cashfx:"كاش عملات أجنبية"}[t]||t||""; }
function _debtLbl(s)      { return {ok:"مرتاح",soon:"قريباً",late:"متأخر"}[s]||s||""; }
function _invLbl(t)       { return {gold:"ذهب",stocks:"أسهم",crypto:"كريبتو",cert:"شهادات",real:"عقارات",other:"أخرى"}[t]||t||""; }
function _contrastColor(hex) {
  var r=parseInt(hex.slice(1,3),16), g=parseInt(hex.slice(3,5),16), b=parseInt(hex.slice(5,7),16);
  var lum = (0.299*r + 0.587*g + 0.114*b) / 255;
  return lum > 0.5 ? "#000000" : "#ffffff";
}

// ══════════════════════════════════════════════════════════════════
//  اختبار يدوي
// ══════════════════════════════════════════════════════════════════
function fixCache(){
  PropertiesService.getScriptProperties().deleteAllProperties();
}
