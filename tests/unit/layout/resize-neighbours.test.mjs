import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';

const model = await loadModule('tests/unit/layout/planting-modules.ts', 'resize-neighbours');
after(cleanupModules);
const bounds = (xCm, yCm, widthCm, lengthCm) => ({ xCm, yCm, widthCm, lengthCm });

test('mulch areas retain layer ordering and stop at a 5 cm rectangle, independently of planting', () => {
  const areas = [
    { id: 'first', ...bounds(0, 0, 50, 100), layers: [{ id: 'straw' }, { id: 'chips' }] },
    { id: 'next', ...bounds(50, 0, 50, 100), layers: [{ id: 'leaves' }] },
  ];
  const next = model.resizeAreas(areas, 'first', bounds(0, 0, 95, 100), { widthCm: 100, lengthCm: 100 });
  assert.equal(next[1].widthCm, 5);
  assert.equal(next[1].xCm, 95);
  assert.deepEqual(
    next.map((item) => item.layers),
    areas.map((item) => item.layers),
  );
  assert.equal(model.resizeAreas(areas, 'first', bounds(0, 0, 100, 100), { widthCm: 100, lengthCm: 100 }), null);
});
