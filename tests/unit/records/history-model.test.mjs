import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';

const model = await loadModule('tests/support/modules/history.ts', 'history-model');
after(cleanupModules);

test('date handling rejects impossible dates and uses the local calendar day instead of UTC truncation', () => {
  assert.equal(model.parseDay('2026-02-29'), null);
  assert.ok(model.parseDay('2024-02-29'));
  assert.ok(model.parseDay('0001-01-01'));
  assert.equal(model.parseDay('2026-2-1'), null);
  const value = { getFullYear: () => 2026, getMonth: () => 0, getDate: () => 2 };
  assert.equal(model.dayKey(value), '2026-01-02');
  assert.ok(model.validateEventDetails({ date: '2026-02-30', title: 'Entry', notes: '' }));
  assert.ok(model.validateEventDetails({ date: '2026-02-10', title: '  ', notes: '' }));
});

test('a focused area fills the viewport without changing its bed-relative coordinates in either orientation', () => {
  const area = { xCm: 150, yCm: 50, widthCm: 40, lengthCm: 80 };
  for (const size of [
    { width: 900, height: 500 },
    { width: 360, height: 740 },
  ]) {
    const view = model.getAreaViewport(area, size),
      scale = view.pixelsPerCm;
    for (const [x, y] of [
      [150, 50],
      [190, 50],
      [150, 130],
      [190, 130],
    ]) {
      const px = view.xPx + (view.rotationDeg === 90 ? -y : x) * scale;
      const py = view.yPx + (view.rotationDeg === 90 ? x : y) * scale;
      assert.ok(px >= 18 - 1e-6 && px <= size.width - 18 + 1e-6);
      assert.ok(py >= 18 - 1e-6 && py <= size.height - 18 + 1e-6);
    }
  }
  assert.deepEqual(area, { xCm: 150, yCm: 50, widthCm: 40, lengthCm: 80 });
});
