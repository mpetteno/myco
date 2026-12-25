import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';

const { composterInstructions, composterTitle, proposalComposter } = await loadModule(
  'src/domain/activities/composterWork.ts',
  'composter-work',
);

const { createI18n } = await loadModule('src/shared/i18n/i18n.ts', 'composter-work-words');

after(cleanupModules);

const i18n = createI18n('en');
const cube = { id: crypto.randomUUID(), name: 'Bin', shape: 'cube', sideCm: 50, xCm: 0, yCm: 0 };
const round = { ...cube, shape: 'cylinder', radiusCm: 25, heightCm: 80, sideCm: undefined };
const change = (before, after) => ({ facet: 'composter', bed: null, area: null, composter: cube.id, before, after });
const steps = (before, after) => composterInstructions(change(before, after), i18n);

test('the title says what is done to the composter', () => {
  const title = (before, after) => composterTitle(change(before, after), i18n);
  assert.equal(title(null, cube), 'Add composter · Bin');
  assert.equal(title(cube, null), 'Remove composter · Bin');
  assert.equal(title(cube, { ...cube, xCm: 50 }), 'Move composter · Bin');
  assert.equal(title(cube, { ...cube, xCm: 50, name: 'Big bin' }), 'Edit composter · Big bin');
});

test('the steps list each thing to do, with the sizes to build', () => {
  assert.equal(steps(null, cube).length, 1);
  assert.match(steps(null, cube)[0], /Bin.*50/);
  assert.match(steps(null, round)[0], /25.*80/);
  assert.equal(steps(cube, { ...cube, xCm: 50 }).length, 1);
  assert.equal(steps(cube, { ...cube, name: 'Big bin', sideCm: 60, yCm: 50 }).length, 3);
  assert.deepEqual(steps(cube, cube), []);
});

test('only composter work is about a composter', () => {
  assert.equal(proposalComposter({ type: 'composter', changes: [change(null, cube)] }), cube.id);
  assert.equal(proposalComposter({ type: 'layout', changes: [change(null, cube)] }), undefined);
});
