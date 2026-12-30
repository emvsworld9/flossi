/**
 * تحليلات أهداف الادخار: إجمالي المطلوب، المطلوب تحوشه الشهر ده لكل هدف حسب موعده،
 * ومقارنة تراكمية بين اللي ادخره لكل بند واللي صرفه عليه فعلاً.
 *
 * الدالة هنا بتحسب أرقام بس — من غير DOM ومن غير حالة التطبيق — عشان تتختبر لوحدها.
 * المعاملات بتيجي جاهزة بالجنيه (amountEGP) ومعاها اسم الفئة (category) والوصف (desc).
 */

const MONTH_RE = /^(\d{4})-(\d{2})/;

/** نفس تطبيع النص المستخدم في finance.js، مكرر هنا عشان الملف يفضل مستقل في الاختبارات. */
function normalize(value) {
  return String(value ?? '').toLowerCase().normalize('NFKD')
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
    .replace(/[\s_-]+/g, ' ').trim();
}

function dateKey(value) {
  const text = String(value ?? '').slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(text) ? text : '';
}

/**
 * كام شهر فاضل لموعد الهدف، بالشهر الحالي نفسه.
 * هدف موعده الشهر الجاي = شهرين (الشهر ده واللي جاي) عشان التحويش يبدأ من دلوقتي.
 * موعد فات بيرجّع 1، يعني المتبقي كله مطلوب حالاً.
 */
export function monthsUntil(deadline, today) {
  const end = MONTH_RE.exec(String(deadline ?? ''));
  const start = MONTH_RE.exec(String(today ?? ''));
  if (!end || !start) return null;
  const months = (Number(end[1]) - Number(start[1])) * 12 + (Number(end[2]) - Number(start[2])) + 1;
  return Math.max(1, months);
}

/** الموعد عدّى وخلاص؟ (مقارنة نصية على yyyy-mm-dd) */
export function isOverdue(deadline, today) {
  const end = dateKey(deadline);
  const now = dateKey(today);
  return Boolean(end && now && end < now);
}

/**
 * تحليل كامل لكل الأهداف.
 * @param {object} input
 * @param {Array} input.goals أهداف الادخار كما هي محفوظة (name, target, saved, deadline, item)
 * @param {Array} input.transactions مصروفات بالجنيه: {desc, category, amountEGP, date}
 * @param {string} input.today تاريخ النهارده yyyy-mm-dd
 * @param {string} input.month الشهر الحالي yyyy-mm
 */
export function goalAnalytics({ goals = [], transactions = [], today = '', month = '' } = {}) {
  const rows = (Array.isArray(goals) ? goals : []).map(goal => {
    const target = Math.max(0, Number(goal?.target) || 0);
    const saved = Math.max(0, Number(goal?.saved) || 0);
    const remaining = Math.max(0, target - saved);
    const deadline = dateKey(goal?.deadline || goal?.date);
    // الهدف اللي خلص واتحفظ في المكتمل بيفضل في التحليلات: أرقامه سجل،
    // بس مايتحسبش عليه متبقي ولا تحويش شهري.
    const done = Boolean(goal?.done) || Boolean(goal?.archived);
    // هدف من غير مبلغ مستهدف (حاجة من السلة لسه من غير سعر) مش بيتحسب «خلص».
    const achieved = done || Boolean(goal?.achieved) || (target > 0 && remaining <= 0);
    const months = deadline ? monthsUntil(deadline, today) : null;
    const overdue = !achieved && isOverdue(deadline, today);
    const monthly = !achieved && months ? remaining / months : 0;
    const item = String(goal?.item || '').trim();
    return {
      name: String(goal?.name || '').trim() || 'هدف ادخار',
      item,
      groupLabel: item || String(goal?.name || '').trim() || 'هدف ادخار',
      target,
      saved,
      remaining,
      deadline,
      months,
      monthly,
      overdue,
      achieved,
      done,
      doneAt: dateKey(goal?.doneAt) || '',
      ratio: target > 0 ? Math.min(100, saved / target * 100) : 0,
    };
  });

  const totals = { target: 0, saved: 0, remaining: 0, monthly: 0, active: 0, achieved: 0, done: 0, overdue: 0, monthlyCount: 0 };
  const groups = new Map();
  for (const row of rows) {
    totals.target += row.target;
    totals.saved += row.saved;
    if (row.done) totals.done += 1;
    if (row.achieved) totals.achieved += 1;
    else {
      totals.active += 1;
      totals.remaining += row.remaining;
      totals.monthly += row.monthly;
      if (row.monthly > 0) totals.monthlyCount += 1;
      if (row.overdue) totals.overdue += 1;
    }
    const key = normalize(row.groupLabel);
    if (!groups.has(key)) groups.set(key, { key, label: row.groupLabel, saved: 0, monthly: 0, remaining: 0, targets: 0, goals: 0 });
    const group = groups.get(key);
    group.saved += row.saved;
    group.targets += row.target;
    group.goals += 1;
    if (!row.achieved) {
      group.monthly += row.monthly;
      group.remaining += row.remaining;
    }
  }

  const list = (Array.isArray(transactions) ? transactions : []).map(tx => ({
    desc: normalize(tx?.desc),
    category: normalize(tx?.category),
    amount: Math.max(0, Number(tx?.amountEGP) || 0),
    date: dateKey(tx?.date),
  }));

  const items = [...groups.values()].map(group => {
    const key = group.key;
    const words = key.split(' ').filter(Boolean);
    let spentMonth = 0;
    let spentTotal = 0;
    for (const tx of list) {
      const byCategory = tx.category && tx.category === key;
      const byDescription = words.length > 0 && words.every(word => word.length >= 2 && tx.desc.includes(word));
      if (!byCategory && !byDescription) continue;
      spentTotal += tx.amount;
      if (month && tx.date.startsWith(month)) spentMonth += tx.amount;
    }
    return {
      label: group.label,
      goals: group.goals,
      saved: group.saved,
      remaining: group.remaining,
      monthly: group.monthly,
      spentMonth,
      spentTotal,
      difference: group.saved - spentTotal,
      ratio: spentTotal > 0 ? Math.min(100, group.saved / spentTotal * 100) : (group.saved > 0 ? 100 : 0),
    };
  }).sort((a, b) => (b.saved + b.spentTotal) - (a.saved + a.spentTotal));

  return { rows, items, totals };
}
