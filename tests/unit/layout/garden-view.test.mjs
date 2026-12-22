/*
 * What the garden editor shows, as one reducer of named events: the selection, the bed being
 * resized, the bed open in its editor with the advice it was opened for, the open panel, the
 * draft history, the pan mode and a refused resize's message. Each rule the editor's handlers
 * and parts wrote by hand is an event here.
 */

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';

const { gardenViewReducer, startGardenView } = await loadModule(
  'tests/unit/layout/garden-view-modules.ts',
  'garden-view',
);

after(cleanupModules);

// The view after each event in turn, from a garden editor opened on no bed, or on the state given.
function viewAfter(events, state = startGardenView(null)) {
  return events.reduce(gardenViewReducer, state);
}

const pick = (id, target = id === null ? undefined : 'bed', openDetails = false) => ({
  type: 'selected',
  id,
  target,
  openDetails,
});

test('an editor opened on a bed selects it and has it open; one opened on the garden has neither', () => {
  assert.deepEqual(startGardenView('bed-a'), {
    selectedId: 'bed-a',
    resizingId: null,
    editingBedId: 'bed-a',
    adviceOrigin: undefined,
    adviceSelection: undefined,
    panel: null,
    historyOpen: false,
    panning: false,
    resizeError: null,
  });
  assert.equal(startGardenView(null).selectedId, null);
  assert.equal(startGardenView(null).editingBedId, null);
});

test('another bed selected ends a resize and closes a composter; the same one keeps them', () => {
  const resizing = viewAfter([pick('bed-a'), { type: 'resizeToggled' }]);
  assert.equal(resizing.resizingId, 'bed-a');
  assert.equal(viewAfter([pick('bed-a')], resizing).resizingId, 'bed-a');
  assert.equal(viewAfter([pick('bed-b')], resizing).resizingId, null);
  const composter = viewAfter([pick('bin-a', 'composter', true)]);
  assert.equal(composter.panel, 'composter');
  assert.equal(viewAfter([pick('bin-a', 'composter')], composter).panel, 'composter');
  assert.equal(viewAfter([pick('bed-a')], composter).panel, null);
});

test('the garden summary and the add panels close once something is selected; the bed summary once it is not a bed', () => {
  for (const panel of ['summary', 'add-bed', 'add-composter']) {
    const open = viewAfter([{ type: 'panelToggled', panel }]);
    assert.equal(open.panel, panel);
    assert.equal(viewAfter([pick('bed-a')], open).panel, null, panel);
    assert.equal(viewAfter([pick(null)], open).panel, panel, `${panel} stays with nothing selected`);
  }
  const summaryBed = viewAfter([pick('bed-a'), { type: 'panelToggled', panel: 'bed-summary' }]);
  assert.equal(viewAfter([pick('bed-b')], summaryBed).panel, 'bed-summary');
  assert.equal(viewAfter([pick('bin-a', 'composter')], summaryBed).panel, null);
  assert.equal(viewAfter([pick(null)], summaryBed).panel, null);
});

test('a composter chosen on the canvas opens its panel and closes the history; one only selected does not', () => {
  const history = viewAfter([{ type: 'historyToggled' }]);
  const chosen = viewAfter([pick('bin-a', 'composter', true)], history);
  assert.deepEqual([chosen.panel, chosen.historyOpen], ['composter', false]);
  const selected = viewAfter([pick('bin-a', 'composter')], history);
  assert.deepEqual([selected.panel, selected.historyOpen], [null, true]);
  assert.equal(viewAfter([pick('bed-a', 'bed', true)], history).panel, null, 'a bed chosen opens no panel');
});

test('a bed opened from Advice keeps what it was opened for; closing it reopens Advice, with its selection', () => {
  const advice = { areaId: 'area-a', date: '2026-04-01' };
  const shown = viewAfter([
    { type: 'panelToggled', panel: 'advice' },
    { type: 'bedShown', id: 'bed-a', advice },
  ]);
  assert.deepEqual(
    [shown.selectedId, shown.editingBedId, shown.panel, shown.adviceOrigin],
    ['bed-a', 'bed-a', null, advice],
  );
  assert.deepEqual(shown.adviceSelection, { bedId: 'bed-a', ...advice });
  const closed = viewAfter([{ type: 'bedClosed' }], shown);
  assert.deepEqual([closed.editingBedId, closed.panel, closed.adviceOrigin], [null, 'advice', undefined]);
  assert.deepEqual(closed.adviceSelection, { bedId: 'bed-a', ...advice }, 'the selection outlives the bed');
  assert.equal(viewAfter([{ type: 'panelToggled', panel: 'advice' }], closed).panel, null);
  const reopened = viewAfter([{ type: 'panelToggled', panel: 'advice' }], viewAfter([{ type: 'panelClosed' }], closed));
  assert.equal(reopened.adviceSelection, undefined, 'opening Advice starts a new selection');
});

test('a bed opened without advice closes the panel and ends a resize; closing it reopens nothing', () => {
  const resizing = viewAfter([
    pick('bed-a'),
    { type: 'resizeToggled' },
    { type: 'panelToggled', panel: 'bed-summary' },
  ]);
  const shown = viewAfter([{ type: 'bedShown', id: 'bed-b' }], resizing);
  assert.deepEqual(
    [shown.selectedId, shown.editingBedId, shown.resizingId, shown.panel, shown.adviceOrigin],
    ['bed-b', 'bed-b', null, null, undefined],
  );
  assert.equal(viewAfter([{ type: 'bedClosed' }], shown).panel, null);
  const editing = viewAfter([{ type: 'bedShown', id: 'bed-b' }], viewAfter([pick('bed-a'), { type: 'resizeToggled' }]));
  assert.equal(editing.resizingId, null, 'a resize running when the bed opens ends');
});

test('a bed removed drops the selection, the panel and the open bed; restoring selects it again', () => {
  const removed = viewAfter([pick('bed-a'), { type: 'resizeToggled' }, { type: 'bedRemoved' }]);
  assert.deepEqual(
    [removed.selectedId, removed.resizingId, removed.panel, removed.editingBedId],
    [null, null, null, null],
  );
  const open = viewAfter([
    { type: 'bedShown', id: 'bed-a' },
    { type: 'panelToggled', panel: 'more' },
  ]);
  const gone = viewAfter([{ type: 'bedRemoved' }], open);
  assert.deepEqual([gone.panel, gone.editingBedId], [null, null], 'removed while open, with its sheet open');
  const summary = viewAfter([{ type: 'panelToggled', panel: 'summary' }], removed);
  const restored = viewAfter([{ type: 'bedRestored', id: 'bed-a' }], summary);
  assert.deepEqual([restored.selectedId, restored.panel], ['bed-a', 'summary'], 'the panel open since stays');
});

test('a new bed is selected for resizing and its panel closes; a new composter opens its own', () => {
  const bed = viewAfter([
    { type: 'panelToggled', panel: 'add-bed' },
    { type: 'bedAdded', id: 'bed-b' },
  ]);
  assert.deepEqual([bed.selectedId, bed.resizingId, bed.panel], ['bed-b', 'bed-b', null]);
  const composter = viewAfter([
    { type: 'panelToggled', panel: 'add-composter' },
    { type: 'composterAdded', id: 'bin-a' },
  ]);
  assert.deepEqual([composter.selectedId, composter.panel], ['bin-a', 'composter']);
});

test('a panel toggles, closes the history and ends a resize; Add drops the selection and stops panning', () => {
  const busy = viewAfter([pick('bed-a'), { type: 'resizeToggled' }, { type: 'historyToggled' }]);
  const summary = viewAfter([{ type: 'panelToggled', panel: 'bed-summary' }], busy);
  assert.deepEqual([summary.panel, summary.historyOpen], ['bed-summary', false]);
  const resizing = viewAfter([pick('bed-a'), { type: 'resizeToggled' }]);
  assert.equal(viewAfter([{ type: 'panelToggled', panel: 'bed-summary' }], resizing).resizingId, null, 'a resize ends');
  assert.equal(
    viewAfter([{ type: 'panelToggled', panel: 'bed-summary' }], summary).panel,
    null,
    'pressed again it closes',
  );
  const panning = viewAfter([pick('bed-a'), { type: 'panToggled' }]);
  for (const panel of ['add-bed', 'add-composter']) {
    const add = viewAfter([{ type: 'panelToggled', panel }], panning);
    assert.deepEqual([add.selectedId, add.panning], [null, false], panel);
  }
  const settings = viewAfter([{ type: 'panelToggled', panel: 'settings' }], panning);
  assert.deepEqual([settings.selectedId, settings.panning], ['bed-a', true]);
});

test('Resize toggles on the selected bed, closing the panel and the history and stopping a pan', () => {
  const busy = viewAfter([pick('bed-a'), { type: 'panToggled' }, { type: 'panelToggled', panel: 'bed-summary' }]);
  const resizing = viewAfter([{ type: 'resizeToggled' }], viewAfter([{ type: 'historyToggled' }], busy));
  assert.deepEqual(
    [resizing.resizingId, resizing.panel, resizing.historyOpen, resizing.panning],
    ['bed-a', null, false, false],
  );
  assert.equal(viewAfter([{ type: 'resizeToggled' }], resizing).resizingId, null);
  const summary = viewAfter([{ type: 'resizeToggled' }], busy);
  assert.deepEqual([summary.resizingId, summary.panel], ['bed-a', null], 'the open panel closes');
});

test('History opening closes the panel and ends a resize; closing it keeps them', () => {
  const busy = viewAfter([pick('bed-a'), { type: 'resizeToggled' }]);
  assert.equal(viewAfter([{ type: 'historyToggled' }], busy).resizingId, null, 'a resize ends');
  const open = viewAfter([{ type: 'historyToggled' }], viewAfter([{ type: 'panelToggled', panel: 'settings' }], busy));
  assert.deepEqual([open.historyOpen, open.panel], [true, null]);
  // In the bed page the history stays open while the bed closes and Advice opens again.
  const advice = viewAfter([
    { type: 'bedShown', id: 'bed-a', advice: { date: '2026-04-01' } },
    { type: 'historyToggled' },
    { type: 'bedClosed' },
  ]);
  assert.deepEqual([advice.historyOpen, advice.panel], [true, 'advice']);
  for (const event of [{ type: 'historyToggled' }, { type: 'historyClosed' }]) {
    const closed = viewAfter([event], advice);
    assert.deepEqual([closed.historyOpen, closed.panel], [false, 'advice'], `${event.type} keeps the panel`);
  }
  const resized = viewAfter([{ type: 'resizeToggled' }], viewAfter([pick('bed-a')], open));
  assert.equal(resized.historyOpen, false, 'Resize closes it');
  const again = viewAfter([{ type: 'historyToggled' }], busy);
  assert.equal(viewAfter([{ type: 'historyToggled' }], again).historyOpen, false);
  assert.equal(viewAfter([{ type: 'historyClosed' }], again).historyOpen, false);
});

test('Pan toggles and ends a resize', () => {
  const resizing = viewAfter([pick('bed-a'), { type: 'resizeToggled' }]);
  const panning = viewAfter([{ type: 'panToggled' }], resizing);
  assert.deepEqual([panning.panning, panning.resizingId], [true, null]);
  assert.equal(viewAfter([{ type: 'panToggled' }], panning).panning, false);
});

test('Undo or Redo drops the selection and ends a resize; the bed summary and a composter panel close', () => {
  const resizing = viewAfter([pick('bed-a'), { type: 'resizeToggled' }]);
  const stepped = viewAfter([{ type: 'historyStepped' }], resizing);
  assert.deepEqual([stepped.selectedId, stepped.resizingId], [null, null]);
  for (const opened of [
    [pick('bed-a'), { type: 'panelToggled', panel: 'bed-summary' }],
    [pick('bin-a', 'composter', true)],
  ])
    assert.equal(viewAfter([{ type: 'historyStepped' }], viewAfter(opened)).panel, null);
  const settings = viewAfter([pick('bed-a'), { type: 'panelToggled', panel: 'settings' }]);
  assert.equal(viewAfter([{ type: 'historyStepped' }], settings).panel, 'settings');
});

test('a paste closes the panel and the history', () => {
  assert.equal(viewAfter([{ type: 'historyToggled' }, { type: 'pasted' }]).historyOpen, false);
  assert.equal(viewAfter([{ type: 'panelToggled', panel: 'summary' }, { type: 'pasted' }]).panel, null);
});

// Why a resize was refused, made anew each time the handle moves.
const overlap = () => ({ key: 'planting.validation.resizeFit', values: { error: { key: 'editor.bedOverlap' } } });

test("a refused resize's message stays until the selection or the bed being resized changes", () => {
  const refused = viewAfter([pick('bed-a'), { type: 'resizeToggled' }, { type: 'resizeRefused', message: overlap() }]);
  assert.deepEqual(refused.resizeError, overlap());
  assert.equal(
    viewAfter([{ type: 'panelToggled', panel: 'settings' }, { type: 'panelClosed' }], refused).resizeError,
    null,
  );
  assert.deepEqual(viewAfter([{ type: 'historyClosed' }], refused).resizeError, overlap());
  assert.deepEqual(viewAfter([pick('bed-a')], refused).resizeError, overlap());
  assert.equal(viewAfter([pick('bed-b')], refused).resizeError, null);
  assert.equal(viewAfter([{ type: 'resizeToggled' }], refused).resizeError, null);
});

test('the same refusal again, as a handle moves on, gives the same state back', () => {
  const refused = viewAfter([pick('bed-a'), { type: 'resizeToggled' }, { type: 'resizeRefused', message: overlap() }]);
  assert.equal(gardenViewReducer(refused, { type: 'resizeRefused', message: overlap() }), refused);
  const other = { key: 'planting.validation.resizeFit', values: { error: { key: 'editor.bedOutside' } } };
  assert.deepEqual(gardenViewReducer(refused, { type: 'resizeRefused', message: other }).resizeError, other);
  assert.equal(gardenViewReducer(refused, { type: 'resizeRefused', message: null }).resizeError, null);
});

test('a hidden editor ends a resize; an event that changes nothing gives the same state back', () => {
  const resizing = viewAfter([pick('bed-a'), { type: 'resizeToggled' }]);
  assert.equal(viewAfter([{ type: 'hidden' }], resizing).resizingId, null);
  const still = startGardenView(null);
  for (const event of [{ type: 'panelClosed' }, { type: 'historyClosed' }, { type: 'hidden' }, pick(null)])
    assert.equal(gardenViewReducer(still, event), still, event.type);
});
