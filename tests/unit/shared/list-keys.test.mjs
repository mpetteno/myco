import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';

const { keyedByText } = await loadModule('src/shared/ui/listKeys.ts', 'list-keys');
after(cleanupModules);

test('an item is keyed by its text and keeps its place in the list', () => {
  assert.deepEqual(
    keyedByText(['Bed 1', 'Bed 2'], (scope) => scope),
    [
      { key: 'Bed 1', item: 'Bed 1' },
      { key: 'Bed 2', item: 'Bed 2' },
    ],
  );
});

test('a text that comes again is numbered, so no key repeats', () => {
  const keys = keyedByText(['Bed 1', 'Bed 2', 'Bed 1', 'Bed 1'], (scope) => scope).map((entry) => entry.key);
  assert.deepEqual(keys, ['Bed 1', 'Bed 2', 'Bed 1 #2', 'Bed 1 #3']);
  assert.equal(new Set(keys).size, keys.length);
});

test('an item keeps its key when another is removed before it', () => {
  const crop = (id) => ({ id });
  const before = keyedByText([crop('leek'), crop('chard'), crop('kale')], (item) => item.id);
  const after = keyedByText([crop('chard'), crop('kale')], (item) => item.id);
  assert.deepEqual(
    after.map((entry) => entry.key),
    before.slice(1).map((entry) => entry.key),
  );
});
