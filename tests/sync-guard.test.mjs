import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const source = fs.readFileSync(new URL('../apps-script/Code.gs', import.meta.url), 'utf8');
const app = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
const context = {};
vm.createContext(context);
vm.runInContext(source, context, { filename: 'Code.gs' });

const tx = (id) => ({ id, date: '2026-12-28', type: 'expense', amount: 10 });

test('a device that never saw the latest state cannot drop transactions', () => {
  const previous = { transactions: [tx('a'), tx('b'), tx('c')] };
  const incoming = { transactions: [tx('a')], sync: { basedOn: '2026-12-28T17:27:37.821Z' } };
  const result = context._syncGuard(previous, incoming, '2026-12-28T18:15:07.662Z');
  assert.equal(result.block, true);
  assert.match(result.reason, /هتمسح 2 حركة/);
});

test('a device that was up to date can still delete a transaction', () => {
  const previous = { transactions: [tx('a'), tx('b')] };
  const incoming = { transactions: [tx('a')], sync: { basedOn: '2026-12-28T18:15:07.662Z' } };
  const result = context._syncGuard(previous, incoming, '2026-12-28T18:15:07.662Z');
  assert.equal(result.block, undefined);
});

test('an explicit delete from the app is allowed even without a fresh baseline', () => {
  const previous = { transactions: [tx('a'), tx('b')] };
  const incoming = { transactions: [tx('a')], sync: { allowShrink: true } };
  assert.equal(context._syncGuard(previous, incoming, 'anything').block, undefined);
});

test('an empty snapshot cannot wipe a full state, even from a fresh device', () => {
  const previous = { transactions: [tx('a'), tx('b'), tx('c'), tx('d'), tx('e')] };
  const stale = context._syncGuard(previous, { transactions: [], sync: {} }, '2026-12-28T18:15:07.662Z');
  assert.equal(stale.block, true);
  assert.match(stale.reason, /5 حركة/);
  const fresh = context._syncGuard(previous, { transactions: [], sync: { basedOn: '2026-12-28T18:15:07.662Z' } }, '2026-12-28T18:15:07.662Z');
  assert.equal(fresh.block, true);
  assert.match(fresh.reason, /طلب فاضي/);
});

test('a stale device cannot drop a wallet', () => {
  const previous = { wallets: [{ key: 'w1' }, { key: 'w2' }] };
  const incoming = { wallets: [{ key: 'w1' }], sync: { basedOn: 'old' } };
  const result = context._syncGuard(previous, incoming, 'new');
  assert.equal(result.block, true);
});

test('the first sync ever, and a snapshot that only grows, pass', () => {
  assert.equal(context._syncGuard(null, { transactions: [] }, '').block, undefined);
  const previous = { transactions: [tx('a')] };
  assert.equal(context._syncGuard(previous, { transactions: [tx('a'), tx('b')] }, 'x').block, undefined);
});

test('the app asks before shrinking, and tells the server what it based the snapshot on', () => {
  assert.match(app, /function knownRemoteTxCount/);
  assert.match(app, /لو بعت من هنا هيمسح/);
  assert.match(app, /basedOn: remoteBaseline\(\), allowShrink: shrinkAllowed === true/);
  assert.match(app, /shrinkAllowed = true;/);
  assert.match(app, /rejected\.requestId === item\.requestId/);
});
