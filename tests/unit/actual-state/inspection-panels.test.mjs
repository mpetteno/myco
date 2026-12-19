/*
 * The panels of the Actual state page as one reducer: what is open, what is selected, the
 * camera, the seedbed crop and the tool of the inspected bed, each changed by a named event.
 */

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';

const { inspectionPanelsReducer, inspectionPanelsStart } = await loadModule(
  'src/features/actual-state/utils/inspectionPanels.ts',
  'inspection-panels',
);

after(cleanupModules);

const apply = (state, ...events) => events.reduce(inspectionPanelsReducer, state);

const start = () => inspectionPanelsStart(undefined);

test('the page opens with nothing open, and a composter from the phone recap opens with its panel', () => {
  assert.deepEqual(start(), {
    panel: undefined,
    selected: null,
    seedbedCrop: undefined,
    removeError: null,
    command: undefined,
    panning: false,
    newComposterId: null,
    bedTool: undefined,
    noteArea: undefined,
  });
  const direct = inspectionPanelsStart('bin-a');
  assert.equal(direct.selected, 'bin-a');
  assert.equal(direct.panel, 'composter');
});

test('another inspection starts the panels afresh and keeps the bed tool and the new composter id', () => {
  const busy = apply(
    start(),
    { type: 'composterStarted', id: 'bin-new' },
    { type: 'objectSelected', id: 'bed-a', activate: false, opensComposter: false },
    { type: 'seedbedCropChosen', key: 'basil' },
    { type: 'removeAnswered', error: 'Refused' },
    { type: 'panToggled' },
    { type: 'cameraMoved', action: 'fit' },
    { type: 'bedToolShown', key: 'bed-a', tool: 'area', open: true },
  );
  const next = apply(busy, { type: 'sceneChanged', directComposterId: undefined });
  assert.deepEqual(next, {
    ...start(),
    newComposterId: 'bin-new',
    bedTool: { key: 'bed-a', tool: 'area', open: true },
  });
  assert.equal(apply(busy, { type: 'sceneChanged', directComposterId: 'bin-b' }).panel, 'composter');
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
  const opened = apply(start(), { type: 'objectSelected', id: 'bin-a', activate: true, opensComposter: true });
  assert.equal(opened.panel, 'composter');
  assert.equal(opened.selected, 'bin-a');
  for (const panel of ['composter', 'edit-composter', 'add-composter']) {
    const next = apply(
      { ...start(), panel, selected: 'bin-a' },
      { type: 'objectSelected', id: 'bed-a', activate: false, opensComposter: false },
    );
    assert.equal(next.panel, undefined, panel);
    assert.equal(next.selected, 'bed-a');
  }
  const settings = apply(
    { ...start(), panel: 'settings', selected: 'bed-a' },
    { type: 'objectSelected', id: 'bed-b', activate: false, opensComposter: false },
  );
  assert.equal(settings.panel, 'settings');
});

test('the garden summary closes when a selection starts or ends, not when it moves', () => {
  const summary = { ...start(), panel: 'summary' };
  const select = (state, id) => apply(state, { type: 'objectSelected', id, activate: false, opensComposter: false });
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

test('adding a composter takes its id as state, clears the selection and stops panning', () => {
  const panning = apply(
    start(),
    { type: 'objectSelected', id: 'bed-a', activate: false, opensComposter: false },
    { type: 'panToggled' },
  );
  const adding = apply(panning, { type: 'composterStarted', id: 'bin-new' });
  assert.equal(adding.newComposterId, 'bin-new');
  assert.equal(adding.selected, null);
  assert.equal(adding.panning, false);
  assert.equal(adding.panel, 'add-composter');
});

test('editing a composter clears its last refusal; a removal answer keeps the refusal or clears it', () => {
  const refused = apply(
    { ...start(), panel: 'composter', selected: 'bin-a' },
    { type: 'removeAnswered', error: 'Refused' },
  );
  assert.equal(refused.removeError, 'Refused');
  const editing = apply(refused, { type: 'composterEditStarted' });
  assert.equal(editing.panel, 'edit-composter');
  assert.equal(editing.removeError, null);
  assert.equal(apply(refused, { type: 'removeAnswered', error: null }).removeError, null, 'a retry clears the refusal');
  // Closing the editor goes back to the composter it edited, or to nothing after adding one.
  assert.equal(apply(editing, { type: 'editorClosed', editing: true }).panel, 'composter');
  assert.equal(
    apply({ ...start(), panel: 'add-composter' }, { type: 'editorClosed', editing: false }).panel,
    undefined,
  );
});

test(
  'adding a composter after a refused removal shows no refusal',
  { todo: 'red: a new composter starts without the last refusal (Stage 6)' },
  () => {
    const refused = apply(
      { ...start(), panel: 'edit-composter', selected: 'bin-a' },
      { type: 'removeAnswered', error: 'Refused' },
      { type: 'editorClosed', editing: true },
    );
    assert.equal(apply(refused, { type: 'composterStarted', id: 'bin-b' }).removeError, null);
  },
);

test('a camera move aims at the selection with the next revision; panning toggles', () => {
  const first = apply(
    start(),
    { type: 'objectSelected', id: 'bed-a', activate: false, opensComposter: false },
    { type: 'cameraMoved', action: 'focus' },
  );
  assert.deepEqual(first.command, { action: 'focus', targetId: 'bed-a', revision: 1 });
  const second = apply(
    first,
    { type: 'objectSelected', id: null, activate: false, opensComposter: false },
    {
      type: 'cameraMoved',
      action: 'fit',
    },
  );
  assert.deepEqual(second.command, { action: 'fit', targetId: undefined, revision: 2 });
  assert.equal(apply(start(), { type: 'panToggled' }).panning, true);
  assert.equal(apply(start(), { type: 'panToggled' }, { type: 'panToggled' }).panning, false);
});

test('a seedbed crop is chosen and cleared', () => {
  const chosen = apply(start(), { type: 'seedbedCropChosen', key: 'basil' });
  assert.equal(chosen.seedbedCrop, 'basil');
  assert.equal(apply(chosen, { type: 'seedbedCropChosen', key: undefined }).seedbedCrop, undefined);
});
