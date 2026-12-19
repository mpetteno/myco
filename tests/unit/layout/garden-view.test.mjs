/*
 * What the garden editor shows, as one reducer of named events: the selection, the bed being
 * resized, the bed open in its editor with the advice it was opened for, the open panel, the
 * draft history, the pan mode and a refused resize's message. Each rule the editor's handlers
 * and parts wrote by hand is an event here.
 */

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';

const todo = { todo: 'red: the garden editor view as one reducer (Stage 6)' };

const { gardenViewReducer, startGardenView } = await loadModule(
  'tests/unit/layout/garden-view-modules.ts',
  'garden-view',
).catch(() => ({}));

after(cleanupModules);

// The view after each event in turn, from a garden editor opened on no bed, or on the state given.
function viewAfter(events, state = startGardenView(null)) {
  return events.reduce(gardenViewReducer, state);
}

const pick = (id, target = 'bed', activate = false) => ({ type: 'selected', id, target, activate });

test('an editor opened on a bed selects it and has it open; one opened on the garden has neither', todo, () => {
  assert.deepEqual(startGardenView('bed-a'), {
    selectedId: 'bed-a',
    resizingId: null,
    editingBedId: 'bed-a',
    bedAdvice: undefined,
    adviceSelection: undefined,
    panel: null,
    historyOpen: false,
    panning: false,
    resizeError: null,
  });
  assert.equal(startGardenView(null).selectedId, null);
  assert.equal(startGardenView(null).editingBedId, null);
});

test('another bed selected ends a resize and closes a composter; the same one keeps them', todo, () => {
  const resizing = viewAfter([pick('bed-a'), { type: 'resizeToggled' }]);
  assert.equal(resizing.resizingId, 'bed-a');
  assert.equal(viewAfter([pick('bed-a')], resizing).resizingId, 'bed-a');
  assert.equal(viewAfter([pick('bed-b')], resizing).resizingId, null);
  const composter = viewAfter([pick('bin-a', 'composter', true)]);
  assert.equal(composter.panel, 'composter');
  assert.equal(viewAfter([pick('bin-a', 'composter')], composter).panel, 'composter');
  assert.equal(viewAfter([pick('bed-a')], composter).panel, null);
});

test(
  'the garden summary and the add panels close once something is selected; the bed summary once it is not a bed',
  todo,
  () => {
    for (const panel of ['recap', 'add', 'add-composter']) {
      const open = viewAfter([{ type: 'panelToggled', panel }]);
      assert.equal(open.panel, panel);
      assert.equal(viewAfter([pick('bed-a')], open).panel, null, panel);
      assert.equal(viewAfter([pick(null, undefined)], open).panel, panel, `${panel} stays with nothing selected`);
    }
    const bedRecap = viewAfter([pick('bed-a'), { type: 'panelToggled', panel: 'bed-recap' }]);
    assert.equal(viewAfter([pick('bed-b')], bedRecap).panel, 'bed-recap');
    assert.equal(viewAfter([pick('bin-a', 'composter')], bedRecap).panel, null);
    assert.equal(viewAfter([pick(null, undefined)], bedRecap).panel, null);
  },
);

test(
  'a composter chosen on the canvas opens its panel and closes the history; one only selected does not',
  todo,
  () => {
    const history = viewAfter([{ type: 'historyToggled' }]);
    const chosen = viewAfter([pick('bin-a', 'composter', true)], history);
    assert.deepEqual([chosen.panel, chosen.historyOpen], ['composter', false]);
    const selected = viewAfter([pick('bin-a', 'composter')], history);
    assert.deepEqual([selected.panel, selected.historyOpen], [null, true]);
    assert.equal(viewAfter([pick('bed-a', 'bed', true)], history).panel, null, 'a bed chosen opens no panel');
  },
);

test(
  'a bed opened from Advice keeps what it was opened for; closing it reopens Advice, with its selection',
  todo,
  () => {
    const advice = { areaId: 'area-a', date: '2026-04-01' };
    const shown = viewAfter([
      { type: 'panelToggled', panel: 'advice' },
      { type: 'bedShown', id: 'bed-a', advice },
    ]);
    assert.deepEqual(
      [shown.selectedId, shown.editingBedId, shown.panel, shown.bedAdvice],
      ['bed-a', 'bed-a', null, advice],
    );
    assert.deepEqual(shown.adviceSelection, { bedId: 'bed-a', ...advice });
    const closed = viewAfter([{ type: 'bedClosed' }], shown);
    assert.deepEqual([closed.editingBedId, closed.panel, closed.bedAdvice], [null, 'advice', undefined]);
    assert.deepEqual(closed.adviceSelection, { bedId: 'bed-a', ...advice }, 'the selection outlives the bed');
    assert.equal(viewAfter([{ type: 'panelToggled', panel: 'advice' }], closed).panel, null);
    const reopened = viewAfter(
      [{ type: 'panelToggled', panel: 'advice' }],
      viewAfter([{ type: 'panelClosed' }], closed),
    );
    assert.equal(reopened.adviceSelection, undefined, 'opening Advice starts a new selection');
  },
);

test('a bed opened without advice closes the panel and ends a resize; closing it reopens nothing', todo, () => {
  const resizing = viewAfter([pick('bed-a'), { type: 'resizeToggled' }, { type: 'panelToggled', panel: 'bed-recap' }]);
  const shown = viewAfter([{ type: 'bedShown', id: 'bed-b' }], resizing);
  assert.deepEqual(
    [shown.selectedId, shown.editingBedId, shown.resizingId, shown.panel, shown.bedAdvice],
    ['bed-b', 'bed-b', null, null, undefined],
  );
  assert.equal(viewAfter([{ type: 'bedClosed' }], shown).panel, null);
});

test('a bed removed drops the selection, the panel and the open bed; restoring selects it again', todo, () => {
  const removed = viewAfter([pick('bed-a'), { type: 'resizeToggled' }, { type: 'bedRemoved' }]);
  assert.deepEqual(
    [removed.selectedId, removed.resizingId, removed.panel, removed.editingBedId],
    [null, null, null, null],
  );
  const recap = viewAfter([{ type: 'panelToggled', panel: 'recap' }], removed);
  const restored = viewAfter([{ type: 'bedRestored', id: 'bed-a' }], recap);
  assert.deepEqual([restored.selectedId, restored.panel], ['bed-a', 'recap'], 'the panel open since stays');
});

test('a new bed is selected for resizing and its panel closes; a new composter opens its own', todo, () => {
  const bed = viewAfter([
    { type: 'panelToggled', panel: 'add' },
    { type: 'bedAdded', id: 'bed-b' },
  ]);
  assert.deepEqual([bed.selectedId, bed.resizingId, bed.panel], ['bed-b', 'bed-b', null]);
  const bin = viewAfter([
    { type: 'panelToggled', panel: 'add-composter' },
    { type: 'composterAdded', id: 'bin-a' },
  ]);
  assert.deepEqual([bin.selectedId, bin.panel], ['bin-a', 'composter']);
});

test('a panel toggles, closes the history and ends a resize; Add drops the selection and stops panning', todo, () => {
  const busy = viewAfter([pick('bed-a'), { type: 'resizeToggled' }, { type: 'historyToggled' }]);
  const summary = viewAfter([{ type: 'panelToggled', panel: 'bed-recap' }], busy);
  assert.deepEqual([summary.panel, summary.historyOpen, summary.resizingId], ['bed-recap', false, null]);
  assert.equal(
    viewAfter([{ type: 'panelToggled', panel: 'bed-recap' }], summary).panel,
    null,
    'pressed again it closes',
  );
  const panning = viewAfter([pick('bed-a'), { type: 'panToggled' }]);
  for (const panel of ['add', 'add-composter']) {
    const add = viewAfter([{ type: 'panelToggled', panel }], panning);
    assert.deepEqual([add.selectedId, add.panning], [null, false], panel);
  }
  const settings = viewAfter([{ type: 'panelToggled', panel: 'settings' }], panning);
  assert.deepEqual([settings.selectedId, settings.panning], ['bed-a', true]);
});

test('Resize toggles on the selected bed, closing the panel and the history and stopping a pan', todo, () => {
  const busy = viewAfter([pick('bed-a'), { type: 'panToggled' }, { type: 'panelToggled', panel: 'bed-recap' }]);
  const resizing = viewAfter([{ type: 'resizeToggled' }], viewAfter([{ type: 'historyToggled' }], busy));
  assert.deepEqual(
    [resizing.resizingId, resizing.panel, resizing.historyOpen, resizing.panning],
    ['bed-a', null, false, false],
  );
  assert.equal(viewAfter([{ type: 'resizeToggled' }], resizing).resizingId, null);
});

test('History opening closes the panel and ends a resize; closing it keeps them', todo, () => {
  const busy = viewAfter([pick('bed-a'), { type: 'resizeToggled' }]);
  const open = viewAfter([{ type: 'historyToggled' }], viewAfter([{ type: 'panelToggled', panel: 'settings' }], busy));
  assert.deepEqual([open.historyOpen, open.panel, open.resizingId], [true, null, null]);
  const resized = viewAfter([{ type: 'resizeToggled' }], viewAfter([pick('bed-a')], open));
  assert.equal(resized.historyOpen, false, 'Resize closes it');
  const again = viewAfter([{ type: 'historyToggled' }], busy);
  assert.equal(viewAfter([{ type: 'historyToggled' }], again).historyOpen, false);
  assert.equal(viewAfter([{ type: 'historyClosed' }], again).historyOpen, false);
});

test('Pan toggles and ends a resize', todo, () => {
  const resizing = viewAfter([pick('bed-a'), { type: 'resizeToggled' }]);
  const panning = viewAfter([{ type: 'panToggled' }], resizing);
  assert.deepEqual([panning.panning, panning.resizingId], [true, null]);
  assert.equal(viewAfter([{ type: 'panToggled' }], panning).panning, false);
});

test('Undo or Redo drops the selection and ends a resize; the bed summary and a composter panel close', todo, () => {
  const resizing = viewAfter([pick('bed-a'), { type: 'resizeToggled' }]);
  const stepped = viewAfter([{ type: 'historyStepped' }], resizing);
  assert.deepEqual([stepped.selectedId, stepped.resizingId], [null, null]);
  for (const opened of [
    [pick('bed-a'), { type: 'panelToggled', panel: 'bed-recap' }],
    [pick('bin-a', 'composter', true)],
  ])
    assert.equal(viewAfter([{ type: 'historyStepped' }], viewAfter(opened)).panel, null);
  const settings = viewAfter([pick('bed-a'), { type: 'panelToggled', panel: 'settings' }]);
  assert.equal(viewAfter([{ type: 'historyStepped' }], settings).panel, 'settings');
});

test('a paste closes the panel and the history', todo, () => {
  const open = viewAfter([{ type: 'panelToggled', panel: 'recap' }, { type: 'historyToggled' }]);
  const reopened = viewAfter([{ type: 'panelToggled', panel: 'recap' }], open);
  const pasted = viewAfter([{ type: 'pasted' }], reopened);
  assert.deepEqual([pasted.panel, pasted.historyOpen], [null, false]);
});

test("a refused resize's message stays until the selection or the bed being resized changes", todo, () => {
  const refused = viewAfter([pick('bed-a'), { type: 'resizeToggled' }, { type: 'resizeRefused', message: 'Too big' }]);
  assert.equal(refused.resizeError, 'Too big');
  assert.equal(
    viewAfter([{ type: 'panelToggled', panel: 'settings' }, { type: 'panelClosed' }], refused).resizeError,
    null,
  );
  assert.equal(viewAfter([{ type: 'historyClosed' }], refused).resizeError, 'Too big');
  assert.equal(viewAfter([pick('bed-a')], refused).resizeError, 'Too big');
  assert.equal(viewAfter([pick('bed-b')], refused).resizeError, null);
  assert.equal(viewAfter([{ type: 'resizeToggled' }], refused).resizeError, null);
});

test('a hidden editor ends a resize; an event that changes nothing gives the same state back', todo, () => {
  const resizing = viewAfter([pick('bed-a'), { type: 'resizeToggled' }]);
  assert.equal(viewAfter([{ type: 'hidden' }], resizing).resizingId, null);
  const still = startGardenView(null);
  for (const event of [{ type: 'panelClosed' }, { type: 'historyClosed' }, { type: 'hidden' }, pick(null, undefined)])
    assert.equal(gardenViewReducer(still, event), still, event.type);
});
