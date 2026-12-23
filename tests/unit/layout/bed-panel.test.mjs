/*
 * The bed editor's side panel as one reducer: which tool shows (the summary, the bed's settings, an
 * area's fields or advice), whether the panel is open, closed or follows the screen width, and
 * what the page reads from it. A deselection always leaves an area's fields, so the arrow keys to
 * another area never bring them back (the Stage 2 fix).
 */

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';

const model = await loadModule('src/features/layout-editor/bed/utils/bedPanel.ts', 'bed-panel');

after(cleanupModules);

const wide = { wide: true, phoneLayout: false, historyOpen: false, selected: false };
const phone = { wide: false, phoneLayout: true, historyOpen: false, selected: false };
const selectedOn = (screen) => ({ ...screen, selected: true });

// Sends the events in turn from a panel.
const play = (panel, ...events) => events.reduce(model.bedPanelReducer, panel);

test('the panel starts on the summary following the screen width, or open on advice', () => {
  assert.deepEqual(model.startBedPanel(false), { tool: 'summary', shown: 'width', adviceView: 'upcoming' });
  assert.deepEqual(model.startBedPanel(true), { tool: 'suggestions', shown: 'open', adviceView: 'cropIdeas' });
  const view = model.bedPanelView(model.startBedPanel(false), wide);
  assert.equal(view.inspectorOpen, true);
  assert.equal(view.open, undefined, 'the inspector follows the width');
  assert.equal(model.bedPanelView(model.startBedPanel(false), phone).inspectorOpen, false);
});

test('pressing a tool opens it, and pressing the tool shown closes the panel', () => {
  const start = model.startBedPanel(false);
  const bed = play(start, { type: 'toolPressed', tool: 'bed', screen: wide });
  assert.deepEqual(bed, { tool: 'bed', shown: 'open', adviceView: 'upcoming' });
  assert.equal(model.bedPanelView(bed, wide).settingsOpen, true);
  assert.equal(model.bedPanelView(bed, wide).pressedTool, 'bed');
  const closed = play(bed, { type: 'toolPressed', tool: 'bed', screen: wide });
  assert.equal(closed.shown, 'closed');
  assert.equal(model.bedPanelView(closed, wide).pressedTool, null);
  assert.equal(model.bedPanelView(closed, wide).settingsOpen, false);
  const covered = { ...wide, historyOpen: true };
  assert.equal(play(bed, { type: 'toolPressed', tool: 'bed', screen: covered }).shown, 'open');
  assert.equal(model.bedPanelView(bed, covered).pressedTool, null, 'the history panel covers the tools');
  assert.equal(model.bedPanelView(bed, covered).settingsOpen, false);
});

test('selecting an area opens its fields on a wide screen, but not on a phone or over advice', () => {
  const start = model.startBedPanel(false);
  const selected = play(start, { type: 'areaSelected', openDetails: true, screen: wide });
  assert.deepEqual(selected, { tool: 'area', shown: 'open', adviceView: 'upcoming' });
  assert.equal(play(start, { type: 'areaSelected', openDetails: false, screen: wide }), start);
  assert.equal(play(start, { type: 'areaSelected', openDetails: true, screen: phone }), start);
  const advice = model.startBedPanel(true);
  assert.equal(play(advice, { type: 'areaSelected', openDetails: true, screen: wide }), advice);
  const covered = { ...wide, historyOpen: true };
  assert.equal(
    play(start, { type: 'areaSelected', openDetails: true, screen: covered }),
    start,
    'nor under the history',
  );
});

test('a deselection leaves the area’s fields for the summary, which follows the width again', () => {
  const area = play(model.startBedPanel(false), { type: 'areaSelected', openDetails: true, screen: wide });
  assert.deepEqual(play(area, { type: 'deselected' }), { tool: 'summary', shown: 'width', adviceView: 'upcoming' });
  const settings = play(area, { type: 'toolPressed', tool: 'bed', screen: selectedOn(wide) });
  assert.equal(play(settings, { type: 'deselected' }), settings, 'another tool stays');
  assert.equal(model.bedPanelView(area, wide).tool, 'summary', 'with no area selected, the fields show the summary');
  assert.equal(model.bedPanelView(area, selectedOn(wide)).tool, 'area');
});

test('an added area opens its fields; Back to bed and Close on a phone close them', () => {
  const added = play(model.startBedPanel(false), { type: 'fieldsOpened' });
  assert.deepEqual(added, { tool: 'area', shown: 'open', adviceView: 'upcoming' });
  const view = model.bedPanelView(added, selectedOn(phone));
  assert.equal(view.editingArea, true);
  assert.equal(view.editAreaShown, false);
  assert.deepEqual(play(added, { type: 'backToBed' }), { tool: 'summary', shown: 'closed', adviceView: 'upcoming' });
  assert.deepEqual(play(added, { type: 'closed', screen: selectedOn(phone) }), play(added, { type: 'backToBed' }));
  assert.deepEqual(play(added, { type: 'closed', screen: selectedOn(wide) }), { ...added, shown: 'closed' });
});

test('the Edit area button shows over advice, the history and on a phone away from the fields', () => {
  const advice = model.startBedPanel(true);
  assert.equal(model.bedPanelView(advice, selectedOn(wide)).adviceOpen, true);
  assert.equal(model.bedPanelView(advice, selectedOn(wide)).editAreaShown, true);
  assert.equal(model.bedPanelView(advice, wide).editAreaShown, false, 'only with an area selected');
  const summary = model.startBedPanel(false);
  assert.equal(model.bedPanelView(summary, selectedOn(wide)).editAreaShown, false);
  assert.equal(model.bedPanelView(summary, selectedOn({ ...wide, historyOpen: true })).editAreaShown, true);
  assert.equal(model.bedPanelView(summary, selectedOn(phone)).editAreaShown, true);
  assert.equal(model.bedPanelView(advice, { ...wide, historyOpen: true }).adviceOpen, false);
});

test('the advice view is kept as the person chooses it', () => {
  const panel = play(model.startBedPanel(false), { type: 'adviceViewChosen', view: 'cropIdeas' });
  assert.equal(panel.adviceView, 'cropIdeas');
  assert.equal(play(panel, { type: 'deselected' }).adviceView, 'cropIdeas');
});

test('the view carries the advice view too', () => {
  const panel = play(model.startBedPanel(false), { type: 'adviceViewChosen', view: 'cropIdeas' });
  assert.equal(model.bedPanelView(panel, wide).adviceView, 'cropIdeas');
});
