import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildDebtHistory } from '../src/finance.js';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const extended = readFileSync(new URL('../src/extended.js', import.meta.url), 'utf8');

const owe = {
  name: 'محمود', amount: 700, originalAmount: 1200, currency: 'EGP', dir: 'owe',
  date: '2026-12-01', dueDate: '2026-12-20', reason: 'سلفة',
  payments: [
    { date: '2026-12-10', amount: 300, currency: 'EGP', dir: 'owe', wallet: 'cash', walletName: 'كاش', walletAmount: 300 },
    { date: '2026-12-18', amount: 200, currency: 'EGP', dir: 'owe', wallet: 'bank', walletName: 'البنك', walletAmount: 200 },
  ],
};

const lent = {
  name: 'سارة', amount: 500, originalAmount: 800, currency: 'EGP', dir: 'lent',
  date: '2026-12-05', lendWallet: 'cash', lendWalletName: 'كاش', lendWalletAmount: 800,
  payments: [{ date: '2026-12-20', amount: 300, currency: 'EGP', dir: 'lent', wallet: 'cash', walletName: 'كاش', walletAmount: 300 }],
};

test('كل دين وكل دفعة بيتسجلوا في الهيستري — من الأحدث للأقدم', () => {
  const history = buildDebtHistory({ owe: [owe], lent: [lent] });
  assert.equal(history.length, 5, 'دينين + ٣ دفعات = ٥ حركات');
  assert.deepEqual(history.map(entry => entry.date), ['2026-12-20', '2026-12-18', '2026-12-10', '2026-12-05', '2026-12-01']);
  assert.deepEqual(history.map(entry => entry.kind), ['collected', 'paid', 'paid', 'created', 'created']);
});

test('الفاضل بعد كل حركة بيتحسب صح، وآخر حركة بتسيب المتبقي الحالي', () => {
  const history = buildDebtHistory({ owe: [owe], lent: [lent] });
  const oweEntries = history.filter(entry => entry.dir === 'owe');
  // من الأحدث: سداد ٢٠٠ → فاضل ٧٠٠، سداد ٣٠٠ → فاضل ٩٠٠، والتسجيل ١٢٠٠.
  assert.deepEqual(oweEntries.map(entry => [entry.kind, entry.amount, entry.left]), [
    ['paid', 200, 700],
    ['paid', 300, 900],
    ['created', 1200, 1200],
  ]);
  const lentEntries = history.filter(entry => entry.dir === 'lent');
  assert.deepEqual(lentEntries.map(entry => [entry.kind, entry.amount, entry.left]), [
    ['collected', 300, 500],
    ['created', 800, 800],
  ]);
});

test('المحفظة اللي اتحرك منها أو ليها بتتحفظ على كل حركة', () => {
  const history = buildDebtHistory({ owe: [owe], lent: [lent] });
  const paid = history.find(entry => entry.kind === 'paid' && entry.amount === 300);
  assert.equal(paid.walletName, 'كاش');
  assert.equal(history.find(entry => entry.kind === 'paid' && entry.amount === 200).walletName, 'البنك');
  const collected = history.find(entry => entry.kind === 'collected');
  assert.equal(collected.walletName, 'كاش');
  const created = history.find(entry => entry.dir === 'lent' && entry.kind === 'created');
  assert.equal(created.walletName, 'كاش', 'السلفة بتورّي المحفظة اللي خرجت منها');
});

test('الدين اللي اتسدد كله بيسيب صفر، والديون القديمة اللي مفيهاش دفعات بتظهر بتسجيلها بس', () => {
  const full = { name: 'حسن', amount: 0, originalAmount: 400, currency: 'EGP', date: '2026-11-02', payments: [{ date: '2026-11-20', amount: 400, walletName: 'كاش' }] };
  const old = { name: 'نور', amount: 250, currency: 'USD', date: '2026-10-11' };
  const history = buildDebtHistory({ owe: [full], lent: [old] });
  assert.equal(history.length, 3);
  const last = history.find(entry => entry.kind === 'paid');
  assert.equal(last.left, 0);
  const oldEntry = history.find(entry => entry.name === 'نور');
  assert.equal(oldEntry.kind, 'created');
  assert.equal(oldEntry.amount, 250);
  assert.equal(oldEntry.currency, 'USD');
  assert.equal(oldEntry.walletName, '');
});

test('لو مبلغ الدين اتعدّل بعد الدفعات، الهيستري بتفضل متسقة مع المتبقي الحالي', () => {
  const edited = { name: 'كريم', amount: 300, originalAmount: 1000, currency: 'EGP', date: '2026-12-02', payments: [{ date: '2026-12-08', amount: 200, walletName: 'كاش' }] };
  const history = buildDebtHistory({ owe: [edited] });
  assert.equal(history.find(entry => entry.kind === 'created').amount, 500, '٥٠٠ = ٣٠٠ المتبقي + ٢٠٠ المدفوع');
  assert.equal(history.find(entry => entry.kind === 'paid').left, 300);
});

test('صفحة الديون فيها قسم الهيستري والفلاتر، والرسم بيقرا من buildDebtHistory', () => {
  assert.match(html, /id="debtHistoryList"/, 'قائمة الهيستري في صفحة الديون');
  assert.match(html, /id="debtHistorySummary"/);
  assert.match(html, /data-action="debt-history-filter" data-filter="owe"/);
  assert.match(html, /data-action="debt-history-filter" data-filter="lent"/);
  assert.match(extended, /buildDebtHistory\(\{ owe: list\(state\(\)\.debts\?\.owe\), lent: list\(state\(\)\.debts\?\.lent\) \}\)/);
  assert.match(extended, /renderDebts\(\); renderDebtHistory\(\);/, 'الهيستري بتترسم مع صفحة الديون');
  assert.match(extended, /action === 'debt-history-filter'/, 'الفلاتر شغالة');
});
