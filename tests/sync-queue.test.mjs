import test from 'node:test';
import assert from 'node:assert/strict';
import { createSyncQueue } from '../src/sync-queue.js';

class MemoryStorage {
  #values = new Map();
  getItem(key) { return this.#values.has(key) ? this.#values.get(key) : null; }
  setItem(key, value) { this.#values.set(key, String(value)); }
  removeItem(key) { this.#values.delete(key); }
}

function deferred() {
  let resolve;
  const promise = new Promise(done => { resolve = done; });
  return { promise, resolve };
}

function makeQueue(options = {}) {
  const storage = options.storage || new MemoryStorage();
  const current = options.current || { transactions: [] };
  const sent = options.sent || [];
  const queue = createSyncQueue({
    storage,
    getClientId: () => 'test-device',
    makePayload: sync => ({ ...structuredClone(current), sync }),
    send: options.send || (async item => { sent.push(item); }),
    verify: options.verify || (async () => true),
    isOnline: options.isOnline || (() => true),
    debounceMs: 60000,
    onStatus: options.onStatus,
    onSuccess: options.onSuccess,
    onRetry: options.onRetry,
  });
  return { queue, storage, current, sent };
}

test('rapid edits before a flush coalesce to the newest complete snapshot', async () => {
  const { queue, current, sent } = makeQueue();
  current.transactions = [{ id: 1 }, { id: 2 }];
  const first = queue.enqueue();
  current.transactions = [{ id: 1 }, { id: 2 }, { id: 3 }];
  const latest = queue.enqueue();

  assert.equal(first.revision, 1);
  assert.equal(latest.revision, 2);
  assert.ok(first.requestId);
  assert.notEqual(first.requestId, latest.requestId);
  assert.equal(latest.payload.sync.requestId, latest.requestId);
  assert.deepEqual(queue.pending().payload.transactions, [{ id: 1 }, { id: 2 }, { id: 3 }]);

  await queue.flush();
  assert.equal(sent.length, 1, 'only the newest queued snapshot should be sent');
  assert.deepEqual(sent[0].payload.transactions, [{ id: 1 }, { id: 2 }, { id: 3 }]);
  assert.equal(queue.pending(), null, 'confirmed revisions are removed from the durable outbox');
  queue.dispose();
});

test('an edit during an active request is sent afterwards, never in parallel', async () => {
  const firstStarted = deferred();
  const releaseFirst = deferred();
  let active = 0;
  let maxActive = 0;
  const sent = [];
  const current = { transactions: [{ id: 1 }] };
  const { queue } = makeQueue({
    current,
    sent,
    send: async item => {
      active += 1;
      maxActive = Math.max(maxActive, active);
      sent.push(item);
      if (item.revision === 1) {
        firstStarted.resolve();
        await releaseFirst.promise;
      }
      active -= 1;
    },
  });

  queue.enqueue();
  const flushing = queue.flush();
  await firstStarted.promise;
  current.transactions = [{ id: 1 }, { id: 2 }];
  queue.enqueue();
  void queue.flush();
  releaseFirst.resolve();
  await flushing;

  assert.deepEqual(sent.map(item => item.revision), [1, 2]);
  assert.equal(maxActive, 1, 'the sender must serialize network writes');
  assert.equal(queue.pending(), null);
  queue.dispose();
});

test('offline edits remain in localStorage until an online flush is confirmed', async () => {
  let online = false;
  const sent = [];
  const { queue, storage } = makeQueue({ isOnline: () => online, sent });
  const item = queue.enqueue();
  assert.equal(queue.pending().revision, item.revision);
  assert.equal(sent.length, 0);
  assert.equal(await queue.flush(), false);
  assert.ok(storage.getItem('floosi_sync_outbox_v1'));

  online = true;
  await queue.flush();
  assert.equal(sent.length, 1);
  assert.equal(queue.pending(), null);
  queue.dispose();
});

test('failed POST or missing server acknowledgement keeps the outbox and increments retry state', async () => {
  let attempts = 0;
  const { queue, storage } = makeQueue({
    send: async () => { attempts += 1; throw new Error('offline'); },
  });
  queue.enqueue();
  assert.equal(await queue.flush(), false);
  const saved = JSON.parse(storage.getItem('floosi_sync_outbox_v1'));
  assert.equal(attempts, 1);
  assert.equal(saved.attempts, 1);
  assert.equal(saved.lastError, 'offline');
  queue.dispose();
});

test('an unverified snapshot is not removed from the outbox', async () => {
  const { queue, storage } = makeQueue({ verify: async () => false });
  queue.enqueue();
  assert.equal(await queue.flush(), false);
  const saved = JSON.parse(storage.getItem('floosi_sync_outbox_v1'));
  assert.equal(saved.revision, 1);
  assert.equal(saved.attempts, 1);
  queue.dispose();
});
