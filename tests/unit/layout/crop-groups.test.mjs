import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';

const { groupByCrop } = await loadModule('src/domain/layout/cropGroups.ts', 'crop-groups');
after(cleanupModules);

const names = { crop: ({ name }) => name.toUpperCase(), cultivar: ({ cultivarName }) => cultivarName };

const planted = (id, cultivarName) => ({
  crop: { id, name: id, typeVersion: 1, ...(cultivarName && { cultivarId: cultivarName, cultivarName }) },
});

test('plants are grouped by crop, then by cultivar, each in the order of their names', () => {
  const plants = [
    planted('tomato', 'Roma'),
    planted('basil'),
    planted('tomato', 'Datterino'),
    planted('melon', 'Retato'),
    planted('tomato'),
  ];
  assert.deepEqual(
    groupByCrop(plants, names, 'en').map(({ id, name, entries }) => [id, name, entries.map((entry) => entry.cultivar)]),
    [
      ['basil', 'BASIL', [undefined]],
      ['melon', 'MELON', ['Retato']],
      ['tomato', 'TOMATO', [undefined, 'Datterino', 'Roma']],
    ],
  );
  assert.deepEqual(groupByCrop([], names), []);
});
