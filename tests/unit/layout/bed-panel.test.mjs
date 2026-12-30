/*
 * The bed editor's side panel as one reducer: which tool shows (the summary, the bed's settings, an
 * area's fields or advice), whether the panel is open, closed or follows the screen width, and
 * what the page reads from it. A deselection always leaves an area's fields, so the arrow keys to
 * another area never bring them back.
 */

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';

const model = await loadModule('src/features/layout-editor/bed/utils/bedPanel.ts', 'bed-panel');

after(cleanupModules);

const wide = { wide: true, phoneLayout: false, selected: false };
const phone = { wide: false, phoneLayout: true, selected: false };
const selectedOn = (screen) => ({ ...screen, selected: true });

// Sends the events in turn from a panel.
const play = (panel, ...events) => events.reduce(model.bedPanelReducer, panel);

test('the panel starts on the summary following the screen width, or open on advice', () => {
  assert.deepEqual(model.startBedPanel(false), { tool: 'summary', shown: 'width' });
  assert.deepEqual(model.startBedPanel(true), { tool: 'suggestions', shown: 'open' });
  const view = model.bedPanelView(model.startBedPanel(false), wide);
  assert.equal(view.inspectorOpen, true);
  assert.equal(view.open, undefined, 'the inspector follows the width');
  assert.equal(model.bedPanelView(model.startBedPanel(false), phone).inspectorOpen, false);
});

test('pressing a tool opens it, and pressing the tool shown closes the panel', () => {
  const start = model.startBedPanel(false);
  const bed = play(start, { type: 'toolPressed', tool: 'bed', screen: wide });
  assert.deepEqual(bed, { tool: 'bed', shown: 'open' });
  assert.equal(model.bedPanelView(bed, wide).settingsOpen, true);
  assert.equal(model.bedPanelView(bed, wide).pressedTool, 'bed');
  const closed = play(bed, { type: 'toolPressed', tool: 'bed', screen: wide });
  assert.equal(closed.shown, 'closed');
  assert.equal(model.bedPanelView(closed, wide).pressedTool, null);
  assert.equal(model.bedPanelView(closed, wide).settingsOpen, false);
});

test('selecting an area opens its fields on a wide screen, but not on a phone', () => {
  const start = model.startBedPanel(false);
  const selected = play(start, { type: 'areaSelected', openDetails: true, screen: wide });
  assert.deepEqual(selected, { tool: 'area', shown: 'open' });
  assert.equal(play(start, { type: 'areaSelected', openDetails: false, screen: wide }), start);
  assert.equal(play(start, { type: 'areaSelected', openDetails: true, screen: phone }), start);
});

test('a deselection leaves the area’s fields for the summary, which follows the width again', () => {
  const area = play(model.startBedPanel(false), { type: 'areaSelected', openDetails: true, screen: wide });
  assert.deepEqual(play(area, { type: 'deselected' }), { tool: 'summary', shown: 'width' });
  const settings = play(area, { type: 'toolPressed', tool: 'bed', screen: selectedOn(wide) });
  assert.equal(play(settings, { type: 'deselected' }), settings, 'another tool stays');
  assert.equal(model.bedPanelView(area, wide).tool, 'summary', 'with no area selected, the fields show the summary');
  assert.equal(model.bedPanelView(area, selectedOn(wide)).tool, 'area');
});

test('an added area opens its fields; Back to bed and Close on a phone close them', () => {
  const added = play(model.startBedPanel(false), { type: 'fieldsOpened' });
  assert.deepEqual(added, { tool: 'area', shown: 'open' });
  const view = model.bedPanelView(added, selectedOn(phone));
  assert.equal(view.editingArea, true);
  assert.equal(view.editAreaShown, false);
  assert.deepEqual(play(added, { type: 'backToBed' }), { tool: 'summary', shown: 'closed' });
  assert.deepEqual(play(added, { type: 'closed', screen: selectedOn(phone) }), play(added, { type: 'backToBed' }));
  assert.deepEqual(play(added, { type: 'closed', screen: selectedOn(wide) }), { ...added, shown: 'closed' });
});

test('the Edit area button shows only on a phone, away from the fields', () => {
  for (const panel of [model.startBedPanel(true), model.startBedPanel(false)]) {
    assert.equal(model.bedPanelView(panel, selectedOn(wide)).editAreaShown, false);
    assert.equal(model.bedPanelView(panel, selectedOn(phone)).editAreaShown, true);
    assert.equal(model.bedPanelView(panel, phone).editAreaShown, false, 'only with an area selected');
  }
});

test('an area chosen on the drawing opens its fields from advice as from the summary, but not on a phone', () => {
  for (const openedForAdvice of [true, false]) {
    const panel = model.startBedPanel(openedForAdvice);
    const chosen = play(panel, { type: 'areaSelected', openDetails: true, screen: wide });
    assert.deepEqual(chosen, { tool: 'area', shown: 'open' });
    assert.equal(play(panel, { type: 'areaSelected', openDetails: false, screen: wide }), panel, 'the arrow keys');
    assert.equal(play(panel, { type: 'areaSelected', openDetails: true, screen: phone }), panel);
  }
});

test('choosing several areas for a tool opens its form, on a phone under the drawing', () => {
  const start = model.startBedPanel(false);
  const chosen = play(start, { type: 'choosingStarted', tool: 'mulch', screen: wide });
  assert.deepEqual(chosen, { tool: 'mulch', shown: 'open' });
  assert.equal(model.bedPanelView(chosen, wide).choosing, 'mulch');
  const onPhone = play(start, { type: 'choosingStarted', tool: 'mulch', screen: phone });
  assert.equal(model.bedPanelView(onPhone, phone).inspectorOpen, false);
  assert.equal(model.bedPanelView(onPhone, phone).choosing, 'mulch', 'the drawing chooses with the form closed');
  const opened = play(onPhone, { type: 'toolPressed', tool: 'mulch', screen: phone });
  assert.equal(model.bedPanelView(opened, phone).inspectorOpen, true);
});

test('areas are no longer chosen together once the form is left, but a phone goes back to the drawing first', () => {
  const chosen = play(model.startBedPanel(false), { type: 'choosingStarted', tool: 'mulch', screen: wide });
  const summary = { tool: 'summary', shown: 'width' };
  assert.deepEqual(play(chosen, { type: 'deselected' }), summary);
  assert.deepEqual(play(chosen, { type: 'areaSelected', openDetails: false, screen: wide }), summary);
  assert.equal(play(chosen, { type: 'areaSelected', openDetails: true, screen: wide }).tool, 'area');
  assert.equal(play(chosen, { type: 'toolPressed', tool: 'bed', screen: wide }).tool, 'bed');
  assert.equal(play(chosen, { type: 'closed', screen: wide }).tool, 'summary');
  const onPhone = play(chosen, { type: 'closed', screen: phone });
  assert.deepEqual(onPhone, { tool: 'mulch', shown: 'closed' });
});

test('going from one tool for several areas to the other keeps choosing', () => {
  const mulch = play(model.startBedPanel(false), { type: 'choosingStarted', tool: 'mulch', screen: wide });
  const turns = play(mulch, { type: 'choosingStarted', tool: 'turns', screen: wide });
  assert.equal(model.bedPanelView(turns, wide).choosing, 'turns');
  assert.equal(play(turns, { type: 'closed', screen: wide }).tool, 'summary');
  const selected = model.bedPanelView(turns, selectedOn(wide));
  assert.equal(selected.editAreaShown, false);
});
