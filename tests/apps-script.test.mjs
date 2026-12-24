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
