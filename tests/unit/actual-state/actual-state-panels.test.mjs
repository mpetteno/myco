/*
 * The panels of the Actual state page as one reducer: what is open, what is selected, whether a
 * drag pans, the seedbed crop and the tool of the bed shown, each changed by a named event.
 */

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';

const { actualStatePanelsReducer, actualStatePanelsStart } = await loadModule(
  'src/features/actual-state/utils/actualStatePanels.ts',
  'actual-state-panels',
);

after(cleanupModules);

const apply = (state, ...events) => events.reduce(actualStatePanelsReducer, state);

const start = () => actualStatePanelsStart(undefined);

test('the page opens with nothing open, and a composter from the phone recap opens with its panel', () => {
  assert.deepEqual(start(), {
    panel: undefined,
    selected: null,
    seedbedCrop: undefined,
    panning: false,
    bedTool: undefined,
    noteArea: undefined,
  });
  const direct = actualStatePanelsStart('bin-a');
  assert.equal(direct.selected, 'bin-a');
  assert.equal(direct.panel, 'composter');
});

test('another state shown starts the panels afresh and keeps the bed tool', () => {
  const busy = apply(
    start(),
    { type: 'objectSelected', id: 'bed-a', openDetails: false, opensComposter: false },
    { type: 'seedbedCropChosen', key: 'basil' },
    { type: 'panToggled' },
    { type: 'bedToolShown', key: 'bed-a', tool: 'area', open: true },
  );
  const next = apply(busy, { type: 'shownStateChanged', directComposterId: undefined });
  assert.deepEqual(next, {
    ...start(),
    bedTool: { key: 'bed-a', tool: 'area', open: true },
  });
  assert.equal(apply(busy, { type: 'shownStateChanged', directComposterId: 'bin-b' }).panel, 'composter');
});

test('another bed starts its tool and its note area afresh', () => {
  const area = { kind: 'area', id: 'area-a', label: 'Area 1' };
  const shown = apply(
    start(),
    { type: 'bedToolShown', key: 'bed-a', tool: 'area', open: true },
    { type: 'noteAreaChosen', key: 'bed-a', target: area },
  );
  assert.deepEqual(shown.noteArea, { key: 'bed-a', target: area });
  const cleared = apply(shown, { type: 'bedChanged' });
  assert.equal(cleared.bedTool, undefined);
  assert.equal(cleared.noteArea, undefined);
  assert.equal(apply(shown, { type: 'bedToolCleared' }).bedTool, undefined);
  assert.equal(apply(shown, { type: 'noteAreaChosen', key: 'bed-a', target: undefined }).noteArea, undefined);
});

test('a composter activated opens its panel; another selection closes a composter panel', () => {
  const opened = apply(start(), { type: 'objectSelected', id: 'bin-a', openDetails: true, opensComposter: true });
  assert.equal(opened.panel, 'composter');
  assert.equal(opened.selected, 'bin-a');
  const next = apply(opened, { type: 'objectSelected', id: 'bed-a', openDetails: false, opensComposter: false });
  assert.equal(next.panel, undefined);
  assert.equal(next.selected, 'bed-a');
  const settings = apply(
    { ...start(), panel: 'settings', selected: 'bed-a' },
    { type: 'objectSelected', id: 'bed-b', openDetails: false, opensComposter: false },
  );
  assert.equal(settings.panel, 'settings');
});

test('the garden summary closes when a selection starts or ends, not when it moves', () => {
  const summary = { ...start(), panel: 'summary' };
  const select = (state, id) => apply(state, { type: 'objectSelected', id, openDetails: false, opensComposter: false });
  assert.equal(select(summary, 'bed-a').panel, undefined);
  assert.equal(select({ ...summary, selected: 'bed-a' }, 'bed-b').panel, 'summary');
  assert.equal(select({ ...summary, selected: 'bed-a' }, null).panel, undefined);
});

test('Summary and Settings toggle; More, a bed opened and Close leave one panel or none', () => {
  const summary = apply(start(), { type: 'summaryToggled' });
  assert.equal(summary.panel, 'summary');
  assert.equal(apply(summary, { type: 'summaryToggled' }).panel, undefined);
  const settings = apply(summary, { type: 'settingsToggled' });
  assert.equal(settings.panel, 'settings');
  assert.equal(apply(settings, { type: 'settingsToggled' }).panel, undefined);
  assert.equal(apply(settings, { type: 'moreOpened' }).panel, 'more');
  assert.equal(apply(settings, { type: 'panelClosed' }).panel, undefined);
});

test('panning toggles', () => {
  assert.equal(apply(start(), { type: 'panToggled' }).panning, true);
  assert.equal(apply(start(), { type: 'panToggled' }, { type: 'panToggled' }).panning, false);
});

test('a seedbed crop is chosen and cleared', () => {
  const chosen = apply(start(), { type: 'seedbedCropChosen', key: 'basil' });
  assert.equal(chosen.seedbedCrop, 'basil');
  assert.equal(apply(chosen, { type: 'seedbedCropChosen', key: undefined }).seedbedCrop, undefined);
});
