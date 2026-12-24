import test from 'node:test';
import assert from 'node:assert/strict';
import { assignLegacyRecurringIds } from '../src/extended.js';

test('legacy recurring templates receive a saved ID that remains stable on later passes', () => {
  let sequence = 0;
  const source = [{ desc: 'اشتراك شهري', amount: 250, day: 5 }, { id: 'existing-id', desc: 'قالب قديم' }];
  const first = assignLegacyRecurringIds(source, () => `stable-${++sequence}`);
  assert.equal(first.changed, true);
  assert.equal(first.items[0].id, 'stable-1');
  assert.equal(first.items[1].id, 'existing-id');

  const second = assignLegacyRecurringIds(first.items, () => `unexpected-${++sequence}`);
  assert.equal(second.changed, false);
  assert.deepEqual(second.items, first.items);
  assert.equal(sequence, 1, 'an already assigned template must never get an index-derived or new ID');
});
