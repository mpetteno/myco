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
  assert.equal(model.localDay(value), '2026-01-02');
  assert.ok(model.validateRecordDetails({ date: '2026-02-30', title: 'Entry', notes: '' }));
  assert.ok(model.validateRecordDetails({ date: '2026-02-10', title: '  ', notes: '' }));
});
