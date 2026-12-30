/*
 * What the workspace hands to the screens of other features: the garden a draft's editor and
 * planner work on, a bed summed up as a garden, the garden a correction starts from, what a
 * dialog's fields start with and where the notes open on a phone.
 */

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';

const {
  bedAsGarden,
  correctedGarden,
  dialogStart,
  draftGarden,
  noteOpening,
  planSource,
  recordStart,
  savedDraftSource,
} = await loadModule('tests/unit/garden-workspace/hand-over-modules.ts', 'hand-over');

after(cleanupModules);

const bed = (id, values = {}) => ({ id, name: `Bed ${id}`, xCm: 0, yCm: 0, widthCm: 100, lengthCm: 200, ...values });

const garden = {
  id: 'garden-1',
  version: 7,
  name: 'Kitchen garden',
  dimensions: { widthCm: 500, lengthCm: 400 },
  beds: [bed('a'), bed('b')],
  location: { latitude: 45, longitude: 9 },
};

const draft = {
  id: 'draft-1',
  title: 'Spring',
  version: 3,
  document: { name: 'Kitchen garden', dimensions: { widthCm: 600, lengthCm: 400 }, beds: [bed('c')] },
};

test("a draft's garden is the garden with the draft's design, at the draft's version", () => {
  const designed = draftGarden(draft, garden);

  assert.deepEqual(designed, { ...garden, dimensions: { widthCm: 600, lengthCm: 400 }, beds: [bed('c')], version: 3 });
  assert.deepEqual(savedDraftSource(draft, garden), {
    draftId: 'draft-1',
    title: 'Spring',
    version: 3,
    garden: designed,
  });
});

test('the planner opened from an action plans the garden of that action, at its version', () => {
  const edited = { ...garden, version: 4, beds: [bed('d')] };

  assert.deepEqual(planSource(draft, { garden: edited }), {
    draftId: 'draft-1',
    version: 4,
    title: 'Spring',
    garden: edited,
  });
});

test("a bed as a garden has the bed's name and size and the bed alone, and keeps the rest", () => {
  const wide = bed('b', { name: 'Tomatoes', widthCm: 120 });

  const alone = bedAsGarden({ ...garden, beds: [bed('a'), wide] }, wide);

  assert.equal(alone.name, 'Tomatoes');
  assert.deepEqual(alone.beds, [wide]);
  assert.equal(alone.dimensions.widthCm, 120);
  assert.equal(alone.dimensions.lengthCm, 200);
  assert.equal(alone.id, 'garden-1');
  assert.deepEqual(alone.location, garden.location);
});

test("a correction starts from the garden with the record's layout, at version 1", () => {
  const scene = { name: 'Kitchen garden', dimensions: { widthCm: 300, lengthCm: 300 }, beds: [bed('z')] };

  const corrected = correctedGarden(garden, { record: { scene } });

  assert.deepEqual(corrected, { ...garden, ...scene, version: 1 });
});

test('a dialog starts with what its action holds', () => {
  const action = {
    title: 'Weeding · Area {#}',
    areaNumbers: '2',
    date: '2026-12-24',
    notes: 'By the fence',
    bedId: 'a',
  };

  assert.deepEqual(dialogStart({ ...action, garden }), action);
});

test('a record of planned work starts with the day it is done', () => {
  const activity = {
    title: 'Sow carrots · Area {#}',
    areaNumbers: '3',
    notes: 'Two rows',
    scheduledDate: '2026-12-20',
  };

  assert.deepEqual(recordStart(activity, '2026-12-25'), {
    date: '2026-12-25',
    title: 'Sow carrots · Area {#}',
    areaNumbers: '3',
    notes: 'Two rows',
  });
});

test('a new note from a phone opens the form on the place', () => {
  const target = { kind: 'bed', bedId: 'a', name: 'Bed a' };

  assert.deepEqual(noteOpening({ target, mode: 'create' }, 'Recap'), {
    startInForm: true,
    defaultTarget: target,
    target: undefined,
    backLabel: 'Recap',
  });
});

test('the notes of a place open on its list', () => {
  const target = { kind: 'bed', bedId: 'a', name: 'Bed a' };

  assert.deepEqual(noteOpening({ target, mode: 'view' }, undefined), {
    startInForm: false,
    defaultTarget: target,
    target,
    backLabel: undefined,
  });
});
