/*
 * The navigation model of the garden workspace, src/features/garden-workspace/utils/workspaceModel.ts:
 * where the workspace starts, what each move changes, which screen shows and what the address says.
 * Each case is a move the workspace makes today, written as the event it sends.
 */

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';

after(cleanupModules);

let loading;

// Loaded inside each test: until the module exists, each test fails on its own.
const load = () => (loading ??= loadModule('src/features/garden-workspace/utils/workspaceModel.ts', 'workspace-model'));

const today = '2026-12-18';
const bed = (id) => ({ id, name: `Bed ${id}` });

const recorded = (date, beds = [], record = {}) => ({
  kind: 'recorded',
  date,
  record: { id: `record-${date}`, version: 1, date, scene: { name: 'Garden', beds }, ...record },
});

const planned = (date, activityType, activity = {}) => ({
  kind: 'planned',
  date,
  activity: { id: `activity-${date}`, activityType, plannedDate: date, ...activity },
});

const action = (kind, surface) => ({ kind, surface, garden: { id: 'g1' }, title: 'Draft', date: today });

async function start(values = {}, { phoneLayout = false } = {}) {
  const model = await load();
  return { model, at: { ...model.startingModel(undefined, { phoneLayout, today }), ...values } };
}

const sendAll = (model, at, ...events) => events.reduce(model.workspaceReducer, at);

test('a workspace starts on the page, view and draft its address names, else on the page before', async () => {
  const model = await load();
  const place = { screen: 'garden', gardenId: 'g1', page: 'drafts', view: 'layout', draftId: 'd1' };
  const calendar = { screen: 'calendar', gardenId: 'g1' };
  assert.deepEqual(model.startingView(place, undefined, 'g1'), { page: 'drafts', view: 'layout', draftId: 'd1' });
  assert.deepEqual(model.startingView(calendar, place, 'g1'), { page: 'drafts', view: 'layout', draftId: 'd1' });
  assert.equal(model.startingView(calendar, { ...place, gardenId: 'g2' }, 'g1'), undefined);
  assert.equal(model.startingView(calendar, undefined, 'g1'), undefined);

  const fresh = model.startingModel(undefined, { phoneLayout: false, today });
  assert.equal(fresh.page, 'actualState');
  assert.equal(fresh.gardenView, 'layout');
  assert.deepEqual(fresh.shownState, { kind: 'empty', date: today });
  assert.equal(fresh.draftListOpen, false);
  assert.equal(fresh.action, undefined);
  assert.equal(model.startingModel({ page: 'drafts', view: 'seedbed' }, { phoneLayout: false, today }).page, 'drafts');
});

test("on a phone the seedbed's address opens its screen, and any other starts on the recap", async () => {
  const model = await load();
  const seedbed = { page: 'actualState', view: 'seedbed' };
  assert.deepEqual(model.startingModel(seedbed, { phoneLayout: true, today }).phoneFocus, {});
  assert.equal(model.startingModel(seedbed, { phoneLayout: false, today }).phoneFocus, undefined);
  assert.equal(
    model.startingModel({ page: 'actualState', view: 'layout' }, { phoneLayout: true, today }).phoneFocus,
    undefined,
  );
  assert.equal(
    model.startingModel({ page: 'drafts', view: 'seedbed' }, { phoneLayout: true, today }).phoneFocus,
    undefined,
  );
});

test('the drafts opened from a bed open the list of drafts on that bed, and leave the phone screens', async () => {
  const { model, at } = await start({
    phoneFocus: { bedId: 'b1' },
    phoneBedEdit: bed('b2'),
    bedDraftError: { key: 'draft.missingBed', values: { name: 'x' } },
  });
  const next = model.workspaceReducer(at, { type: 'draftsOpened', bedId: 'b1' });
  assert.equal(next.page, 'drafts');
  assert.equal(next.draftListOpen, true);
  assert.equal(next.bedIdForNextDraft, 'b1');
  assert.equal(next.phoneFocus, undefined);
  assert.equal(next.phoneBedEdit, undefined);
  assert.equal(next.bedDraftError, undefined);
  assert.equal(model.workspaceReducer(at, { type: 'draftsOpened' }).bedIdForNextDraft, undefined);
});

test('a phone bed edited opens the draft on it when the draft has it, else the list of drafts for it', async () => {
  const { model, at } = await start({
    gardenView: 'seedbed',
    phoneFocus: { bedId: 'b1' },
    bedDraftError: { key: 'draft.missingBed', values: { name: 'x' } },
  });
  const inDraft = model.workspaceReducer(at, { type: 'phoneBedEdited', bed: bed('b1'), inDraft: true });
  assert.equal(inDraft.page, 'drafts');
  assert.equal(inDraft.gardenView, 'layout');
  assert.equal(inDraft.draftListOpen, false);
  assert.equal(inDraft.bedIdForNextDraft, undefined);
  assert.deepEqual(inDraft.phoneBedEdit, bed('b1'));
  assert.equal(inDraft.phoneFocus, undefined);
  assert.equal(inDraft.bedDraftError, undefined);
  const elsewhere = model.workspaceReducer(at, { type: 'phoneBedEdited', bed: bed('b1'), inDraft: false });
  assert.equal(elsewhere.draftListOpen, true);
  assert.equal(elsewhere.bedIdForNextDraft, 'b1');
});

test('a draft without the phone bed keeps the list of drafts open with the message; a draft chosen closes it', async () => {
  const { model, at } = await start({
    page: 'drafts',
    draftListOpen: true,
    bedIdForNextDraft: 'b1',
    phoneBedEdit: bed('b1'),
  });
  const message = { key: 'draft.missingBed', values: { name: 'b1' } };
  const missing = model.workspaceReducer(at, { type: 'bedMissing', message });
  assert.equal(missing.draftListOpen, true);
  assert.equal(missing.bedIdForNextDraft, 'b1');
  assert.deepEqual(missing.bedDraftError, message);
  const chosen = model.workspaceReducer(missing, { type: 'draftChosen' });
  assert.equal(chosen.draftListOpen, false);
  assert.equal(chosen.bedIdForNextDraft, undefined);
  assert.equal(chosen.bedDraftError, undefined);
  assert.deepEqual(chosen.phoneBedEdit, bed('b1'));
});

test('back to the phone recap clears the list of drafts, its bed, the phone bed and its message', async () => {
  const { model, at } = await start(
    {
      page: 'drafts',
      draftListOpen: true,
      bedIdForNextDraft: 'b1',
      phoneBedEdit: bed('b1'),
      bedDraftError: { key: 'draft.missingBed', values: { name: 'x' } },
    },
    { phoneLayout: true },
  );
  const next = model.workspaceReducer(at, { type: 'phoneRecapReturned' });
  assert.equal(next.page, 'actualState');
  assert.equal(next.draftListOpen, false);
  assert.equal(next.bedIdForNextDraft, undefined);
  assert.equal(next.phoneBedEdit, undefined);
  assert.equal(next.bedDraftError, undefined);
});

test("Actual state opened on a bed starts on today's empty state, in the layout", async () => {
  const { model, at } = await start({
    page: 'drafts',
    gardenView: 'seedbed',
    shownState: recorded('2026-11-02'),
    draftListOpen: true,
    bedIdForNextDraft: 'b2',
    requestedPlan: { date: today },
    phoneBedEdit: bed('b2'),
    bedDraftError: { key: 'draft.missingBed', values: { name: 'x' } },
  });
  const onBed = model.workspaceReducer(at, { type: 'actualStatePageShown', bed: bed('b1'), today });
  assert.equal(onBed.page, 'actualState');
  assert.equal(onBed.gardenView, 'layout');
  assert.deepEqual(onBed.shownState, { kind: 'empty', date: today });
  assert.deepEqual(onBed.focusedBed, bed('b1'));
  for (const name of ['bedIdForNextDraft', 'requestedPlan', 'phoneBedEdit', 'bedDraftError'])
    assert.equal(onBed[name], undefined);
  assert.equal(onBed.draftListOpen, false);
  const plain = model.workspaceReducer(at, { type: 'actualStatePageShown', today });
  assert.equal(plain.gardenView, 'seedbed');
  assert.deepEqual(plain.shownState, recorded('2026-11-02'));
  assert.equal(plain.focusedBed, undefined);
});

test("a dialog's result shows in Actual state, in its view and on its bed", async () => {
  const { model, at } = await start({ page: 'drafts', activityReturn: { date: today, view: 'layout' } });
  const sowing = model.workspaceReducer(at, { type: 'resultShown', shownState: planned(today, 'seedbed_sowing') });
  assert.equal(sowing.page, 'actualState');
  assert.equal(sowing.gardenView, 'seedbed');
  assert.equal(sowing.activityReturn, undefined);
  assert.equal(sowing.focusedBed, undefined);
  const outcome = recorded(today, [bed('b1'), bed('b2')], { plantOutcome: { groups: [] }, bedId: 'b2' });
  const onBed = model.workspaceReducer(at, { type: 'resultShown', shownState: outcome });
  assert.equal(onBed.gardenView, 'layout');
  assert.deepEqual(onBed.focusedBed, bed('b2'));
  assert.deepEqual(onBed.shownState, outcome);
});

test('an activity opened from the calendar remembers the day once, and the way back restores it', async () => {
  const day = recorded('2026-12-01', [bed('b1')]);
  const { model, at } = await start({ gardenView: 'layout', shownState: day, focusedBed: bed('b1') });
  const sowing = planned('2026-12-05', 'seedbed_sowing');
  const activity = planned('2026-12-06', 'planting', {
    areaId: 'a1',
    bedId: 'b2',
    plannedSnapshot: { beds: [bed('b2')] },
  });
  const first = model.workspaceReducer(at, {
    type: 'activityShown',
    shownState: sowing,
    activity: 'seedbed_sowing',
    fromCalendar: true,
  });
  assert.deepEqual(first.activityReturn, { date: '2026-12-01', view: 'layout', bed: bed('b1') });
  assert.equal(first.gardenView, 'seedbed');
  assert.equal(first.focusedBed, undefined);
  const second = model.workspaceReducer(first, {
    type: 'activityShown',
    shownState: activity,
    activity: 'planting',
    fromCalendar: true,
  });
  assert.deepEqual(second.activityReturn, first.activityReturn);
  assert.equal(second.gardenView, 'layout');
  assert.deepEqual(second.focusedBed, bed('b2'));
  const back = model.workspaceReducer(second, { type: 'calendarDayReturned', shownState: day });
  assert.equal(back.activityReturn, undefined);
  assert.equal(back.gardenView, 'layout');
  assert.deepEqual(back.focusedBed, bed('b1'));
  assert.deepEqual(back.shownState, day);
  const elsewhere = model.workspaceReducer(first, {
    type: 'activityShown',
    shownState: activity,
    activity: 'planting',
  });
  assert.equal(elsewhere.activityReturn, undefined);
});

test('an activity keeps the bed it was opened on when its layout has it', async () => {
  const { model, at } = await start();
  const activity = planned(today, 'planting', { plannedSnapshot: { beds: [bed('b1'), bed('b3')] } });
  const kept = model.workspaceReducer(at, {
    type: 'activityShown',
    shownState: activity,
    activity: 'planting',
    keepBedId: 'b3',
  });
  assert.deepEqual(kept.focusedBed, bed('b3'));
  const gone = model.workspaceReducer(at, {
    type: 'activityShown',
    shownState: activity,
    activity: 'planting',
    keepBedId: 'b9',
  });
  assert.equal(gone.focusedBed, undefined);
});

test('a day shown forgets the day to go back to; a read answered changes only the state shown', async () => {
  const { model, at } = await start({ gardenView: 'seedbed', activityReturn: { date: today, view: 'layout' } });
  const day = model.workspaceReducer(at, { type: 'dayShown', shownState: recorded('2026-12-02') });
  assert.equal(day.activityReturn, undefined);
  assert.equal(day.gardenView, 'seedbed');
  const read = model.workspaceReducer(at, { type: 'stateShown', shownState: recorded('2026-12-02') });
  assert.deepEqual(read, { ...at, shownState: recorded('2026-12-02') });
});

test('the seedbed view drops the bed shown; the layout keeps it', async () => {
  const { model, at } = await start({ focusedBed: bed('b1'), activityReturn: { date: today, view: 'layout' } });
  const seedbed = model.workspaceReducer(at, { type: 'viewChanged', view: 'seedbed' });
  assert.equal(seedbed.gardenView, 'seedbed');
  assert.equal(seedbed.focusedBed, undefined);
  assert.equal(seedbed.activityReturn, undefined);
  const layout = model.workspaceReducer({ ...at, gardenView: 'seedbed' }, { type: 'viewChanged', view: 'layout' });
  assert.deepEqual(layout.focusedBed, bed('b1'));
});

test("a phone's map opens on a bed and closes Actual state's calendar", async () => {
  const { model, at } = await start({ actualStateCalendar: true }, { phoneLayout: true });
  const next = model.workspaceReducer(at, { type: 'phoneMapOpened', view: 'layout', bedId: 'b1', bed: bed('b1') });
  assert.deepEqual(next.phoneFocus, { bedId: 'b1' });
  assert.deepEqual(next.focusedBed, bed('b1'));
  assert.equal(next.actualStateCalendar, false);
  const seedbed = model.workspaceReducer(at, { type: 'phoneMapOpened', view: 'seedbed' });
  assert.deepEqual(seedbed.phoneFocus, { bedId: undefined });
  assert.equal(seedbed.gardenView, 'seedbed');
});

test("a phone's composter shows the garden as recorded today, with no bed and no day to go back to", async () => {
  const { model, at } = await start(
    {
      gardenView: 'seedbed',
      focusedBed: bed('b1'),
      actualStateCalendar: true,
      activityReturn: { date: today, view: 'layout' },
    },
    { phoneLayout: true },
  );
  const latest = recorded(today);
  const next = model.workspaceReducer(at, { type: 'phoneComposterOpened', composterId: 'c1', shownState: latest });
  assert.deepEqual(next.phoneFocus, { composterId: 'c1' });
  assert.deepEqual(next.shownState, latest);
  assert.equal(next.gardenView, 'layout');
  assert.equal(next.focusedBed, undefined);
  assert.equal(next.actualStateCalendar, false);
  assert.equal(next.activityReturn, undefined);
  assert.equal(model.workspaceReducer(next, { type: 'phoneFocusClosed' }).phoneFocus, undefined);
});

test('a plan asked from the full calendar without a draft opens the list of drafts, and the draft chosen plans it', async () => {
  const { model, at } = await start({ bedIdForNextDraft: 'b1' });
  const asked = model.workspaceReducer(at, { type: 'planRequested', date: '2026-12-20', title: 'Sow' });
  assert.equal(asked.page, 'drafts');
  assert.equal(asked.draftListOpen, true);
  assert.equal(asked.bedIdForNextDraft, undefined);
  assert.deepEqual(asked.requestedPlan, { date: '2026-12-20', title: 'Sow' });
  const plan = action('plan');
  const chosen = model.workspaceReducer(asked, { type: 'draftChosen', plan });
  assert.equal(chosen.draftListOpen, false);
  assert.equal(chosen.requestedPlan, undefined);
  assert.deepEqual(chosen.action, plan);
  assert.equal(model.workspaceReducer(asked, { type: 'requestedPlanCancelled' }).requestedPlan, undefined);
  const copied = model.workspaceReducer(asked, { type: 'requestedPlanOpened', action: plan });
  assert.deepEqual([copied.action, copied.requestedPlan], [plan, undefined]);
});

test('closing the full calendar closes its own dialog only', async () => {
  const { model, at } = await start();
  const full = { ...at, action: action('revise', 'fullCalendar') };
  assert.equal(model.workspaceReducer(full, { type: 'fullCalendarClosed' }).action, undefined);
  const shownState = { ...at, action: action('revise', 'actualState') };
  assert.deepEqual(model.workspaceReducer(shownState, { type: 'fullCalendarClosed' }), shownState);
});

test("closing Actual state's calendar closes the dialog opened on it, and no other", async () => {
  const { model, at } = await start();
  const opened = model.workspaceReducer(at, { type: 'actualStateCalendarOpened' });
  assert.equal(opened.actualStateCalendar, true);
  const onIt = model.workspaceReducer(
    { ...opened, action: action('revise', 'actualState') },
    { type: 'actualStateCalendarClosed' },
  );
  assert.equal(onIt.actualStateCalendar, false);
  assert.equal(onIt.action, undefined);
  const other = model.workspaceReducer(
    { ...opened, action: action('rename', 'draftList') },
    { type: 'actualStateCalendarClosed' },
  );
  assert.deepEqual(other.action, action('rename', 'draftList'));
});

test('a copy opens its dialog in the list of drafts, a duplicate on the open draft', async () => {
  const { model, at } = await start({ bedDraftError: { key: 'draft.missingBed', values: { name: 'x' } } });
  const copy = model.workspaceReducer(at, {
    type: 'copyStarted',
    action: action('copy', 'draftList'),
    inDraftList: true,
  });
  assert.deepEqual([copy.page, copy.draftListOpen, copy.bedDraftError], ['drafts', true, undefined]);
  assert.deepEqual(copy.action, action('copy', 'draftList'));
  const duplicate = model.workspaceReducer(at, { type: 'copyStarted', action: action('copy'), inDraftList: false });
  assert.deepEqual([duplicate.page, duplicate.draftListOpen], ['drafts', false]);
  const saved = model.workspaceReducer({ ...copy, bedIdForNextDraft: 'b1' }, { type: 'draftCopied' });
  assert.deepEqual([saved.page, saved.draftListOpen, saved.bedIdForNextDraft], ['drafts', false, undefined]);
});

test('a correction starts on the drafts page from its record, and its editor closes to Actual state', async () => {
  const { model, at } = await start({ activityReturn: { date: today, view: 'layout' } });
  const record = recorded('2026-12-03');
  const started = model.workspaceReducer(at, { type: 'correctionStarted', shownState: record });
  assert.deepEqual([started.page, started.activityReturn], ['drafts', undefined]);
  assert.deepEqual(started.shownState, record);
  assert.equal(model.workspaceReducer(started, { type: 'correctionEditorClosed' }).page, 'actualState');
});

test('the dialogs, the draft actions, the list of drafts and the discard question open and close', async () => {
  const { model, at } = await start({ bedDraftError: { key: 'draft.missingBed', values: { name: 'x' } } });
  const run = () => {};
  const steps = [
    [{ type: 'dialogOpened', action: action('rename') }, { action: action('rename') }],
    [{ type: 'dialogClosed' }, { action: undefined }],
    [{ type: 'draftActionsOpened' }, { draftActionsOpen: true }],
    [{ type: 'draftActionsClosed' }, { draftActionsOpen: false }],
    [
      { type: 'draftListOpened', bedId: 'b4' },
      { draftListOpen: true, bedIdForNextDraft: 'b4', bedDraftError: undefined },
    ],
    [{ type: 'discardAsked', run }, { discard: { run } }],
    [{ type: 'discardAnswered' }, { discard: undefined }],
    [{ type: 'bedFocused', bed: bed('b5') }, { focusedBed: bed('b5') }],
  ];
  let current = at;
  for (const [event, changed] of steps) {
    const next = model.workspaceReducer(current, event);
    assert.deepEqual(next, { ...current, ...changed }, event.type);
    current = next;
  }
  const closed = sendAll(model, { ...at, draftListOpen: false }, { type: 'draftClosedElsewhere' });
  assert.equal(closed.draftListOpen, true);
});

test('the drafts page opened on a bed of the open draft closes the list of drafts, in the layout', async () => {
  const { model, at } = await start({ gardenView: 'seedbed', draftListOpen: true });
  const next = model.workspaceReducer(at, { type: 'draftBedEntered' });
  assert.deepEqual([next.page, next.gardenView, next.draftListOpen], ['drafts', 'layout', false]);
});

// What lies outside the model.
const around = { phoneLayout: false, active: true, fullCalendarOpen: false, busy: false };

const draft = (id, values = {}) => ({
  id,
  title: `Draft ${id}`,
  version: 1,
  document: { name: 'Garden', beds: [bed('b1')] },
  ...values,
});

const open = (id) => ({ opened: draft(id), saved: draft(id) });
const correcting = { correction: { key: 'c1', record: recorded(today).record } };
const notes = { notes: {} };

// A workspace with the draft d1 open, and nothing over it.
const startOpen = (values = {}, options = {}) => start({ openDraft: open('d1'), ...values }, options);

test("on a phone the recap shows on Actual state's page until a bed, the seedbed or a composter opens", async () => {
  const { model, at } = await startOpen({}, { phoneLayout: true });
  const phone = { ...around, phoneLayout: true };
  assert.equal(model.shown(at, phone).phoneVisible, true);
  assert.equal(model.shown(at, phone).actualStateVisible, false);
  const map = { ...at, phoneFocus: { bedId: 'b1' } };
  assert.deepEqual([model.shown(map, phone).phoneVisible, model.shown(map, phone).actualStateVisible], [false, true]);
  assert.equal(model.shown({ ...at, ...notes }, phone).phoneVisible, false);
  assert.equal(model.shown(at, { ...phone, fullCalendarOpen: true }).phoneVisible, false);
  assert.equal(model.shown(at, around).phoneVisible, false);
  assert.equal(model.shown(at, around).actualStateVisible, true);
});

test('the notes and the full calendar cover the pages; the planner alone covers them too', async () => {
  const { model, at } = await startOpen({ page: 'drafts' });
  assert.equal(model.shown(at, around).draftVisible, true);
  assert.equal(model.shown({ ...at, ...notes }, around).draftVisible, false);
  assert.equal(model.shown(at, { ...around, fullCalendarOpen: true }).draftVisible, false);
  const planning = { ...at, action: action('plan') };
  assert.equal(model.shown(planning, around).draftPlanVisible, true);
  assert.equal(model.shown(planning, around).draftVisible, false);
  assert.equal(model.shown({ ...planning, openDraft: undefined }, around).draftPlanVisible, false);
  const fromFull = { ...at, action: action('plan', 'fullCalendar') };
  assert.equal(model.shown(fromFull, around).draftPlanVisible, false);
  assert.equal(model.shown(fromFull, { ...around, fullCalendarOpen: true }).draftPlanVisible, true);
});

test('the editor is active on the drafts page with nothing over it, and hidden under a dialog', async () => {
  const { model, at } = await startOpen({ page: 'drafts' });
  assert.equal(model.shown(at, around).editorActive, true);
  assert.equal(model.shown(at, around).editorHidden, false);
  for (const covered of [{ draftListOpen: true }, { action: action('rename') }, { discard: { run() {} } }]) {
    assert.equal(model.shown({ ...at, ...covered }, around).editorActive, false);
    assert.equal(model.shown({ ...at, ...covered }, around).editorHidden, true);
  }
  for (const outside of [{ busy: true }, { active: false }, { fullCalendarOpen: true }])
    assert.equal(model.shown(at, { ...around, ...outside }).editorActive, false);
  for (const inside of [correcting, notes]) assert.equal(model.shown({ ...at, ...inside }, around).editorActive, false);
  assert.equal(model.shown({ ...at, page: 'actualState' }, around).editorActive, false);
});

test('a copy, a rename and a revision show inside the screen they were opened on', async () => {
  const { model, at } = await startOpen();
  assert.equal(model.shown({ ...at, action: action('copy', 'draftList') }, around).inlineDialogSurface, 'draftList');
  assert.equal(
    model.shown({ ...at, action: action('revise', 'actualState') }, around).inlineDialogSurface,
    'actualState',
  );
  assert.equal(model.shown({ ...at, action: action('done', 'actualState') }, around).inlineDialogSurface, undefined);
  assert.equal(model.shown({ ...at, action: action('rename') }, around).inlineDialogSurface, undefined);
});

test('the editor underneath is the drafts page with a draft or a correction and no list of drafts', async () => {
  const { model, at } = await startOpen({ page: 'drafts' });
  assert.equal(model.shown(at, around).editorUnderneath, true);
  assert.equal(model.shown({ ...at, openDraft: undefined }, around).editorUnderneath, false);
  assert.equal(model.shown({ ...at, openDraft: undefined, ...correcting }, around).editorUnderneath, true);
  assert.equal(model.shown({ ...at, draftListOpen: true }, around).editorUnderneath, false);
  // The view is Actual state's: it says nothing of a draft.
  assert.equal(model.shown({ ...at, gardenView: 'seedbed' }, around).editorUnderneath, true);
});

test('the drafts show their list while the list of drafts is open or no draft is, unless a record is corrected', async () => {
  const { model, at } = await startOpen({ page: 'drafts' });
  assert.equal(model.shown(at, around).draftListShown, false);
  assert.equal(model.shown({ ...at, draftListOpen: true }, around).draftListShown, true);
  assert.equal(model.shown({ ...at, openDraft: undefined }, around).draftListShown, true);
  assert.equal(model.shown({ ...at, draftListOpen: true, ...correcting }, around).draftListShown, false);
});

test("the address names the page, Actual state's view and the open draft", async () => {
  const { model, at } = await startOpen({ gardenView: 'seedbed' });
  assert.deepEqual(model.addressParts(at, around), { page: 'actualState', view: 'seedbed', draftId: undefined });
  const phone = { ...around, phoneLayout: true };
  assert.deepEqual(model.addressParts(at, phone), { page: 'actualState', view: 'layout', draftId: undefined });
  assert.equal(model.addressParts({ ...at, phoneFocus: {} }, phone).view, 'seedbed');
  const drafts = { ...at, page: 'drafts' };
  assert.deepEqual(model.addressParts(drafts, around), { page: 'drafts', view: 'layout', draftId: 'd1' });
  assert.equal(model.addressParts({ ...drafts, draftListOpen: true }, around).draftId, undefined);
  assert.equal(model.addressParts({ ...drafts, ...correcting }, around).draftId, undefined);
});

test('a workspace starts with no draft open, no correction and the notes closed', async () => {
  const { at } = await start();
  assert.deepEqual(
    [at.openDraft, at.bedToOpen, at.editorRevision, at.correction, at.correctionDirty, at.notes],
    [undefined, undefined, 0, undefined, false, undefined],
  );
});

test('a draft opens in a new editor, on the bed asked for when the draft has it', async () => {
  const { model, at } = await start();
  const first = model.workspaceReducer(at, { type: 'draftOpened', draft: draft('d1'), bedId: 'b1' });
  assert.deepEqual(first.openDraft, { opened: draft('d1'), saved: draft('d1') });
  assert.deepEqual([first.bedToOpen, first.editorRevision], [{ id: 'b1' }, 1]);

  const missing = model.workspaceReducer(first, { type: 'draftOpened', draft: draft('d2'), bedId: 'b9' });
  assert.deepEqual([missing.openDraft.opened.id, missing.bedToOpen, missing.editorRevision], ['d2', undefined, 2]);

  // The same draft opened again starts its editor again, on the garden.
  const again = model.workspaceReducer(missing, { type: 'draftOpened', draft: draft('d2') });
  assert.deepEqual([again.bedToOpen, again.editorRevision], [undefined, 3]);
});

test('a save of the open draft is what it was last saved as; the editor keeps the draft it opened', async () => {
  const { model, at } = await start();
  const opened = model.workspaceReducer(at, { type: 'draftOpened', draft: draft('d1'), bedId: 'b1' });
  const saved = draft('d1', { version: 2, document: { name: 'Garden', beds: [] } });

  const next = model.workspaceReducer(opened, { type: 'openDraftSaved', draft: saved });
  assert.equal(next.openDraft.saved, saved);
  assert.equal(next.openDraft.opened, opened.openDraft.opened);
  assert.deepEqual([next.bedToOpen, next.editorRevision], [{ id: 'b1' }, 1]);

  // A rename shows its title, and nothing else of the save.
  const renamed = draft('d1', { version: 3, title: 'Spring', document: { name: 'Garden', beds: [] } });
  const titled = model.workspaceReducer(next, { type: 'openDraftSaved', draft: renamed });
  assert.equal(titled.openDraft.saved, renamed);
  assert.deepEqual(titled.openDraft.opened, draft('d1', { title: 'Spring' }));
  assert.equal(titled.editorRevision, 1);
});

test('a save of another draft, or with no draft open, changes nothing', async () => {
  const { model, at } = await start();
  const opened = model.workspaceReducer(at, { type: 'draftOpened', draft: draft('d1') });
  assert.equal(model.workspaceReducer(opened, { type: 'openDraftSaved', draft: draft('d2', { version: 5 }) }), opened);
  assert.equal(model.workspaceReducer(at, { type: 'openDraftSaved', draft: draft('d1') }), at);
});

test('the open draft closed or removed closes the editor and forgets its bed', async () => {
  const { model, at } = await start();
  const opened = model.workspaceReducer(at, { type: 'draftOpened', draft: draft('d1'), bedId: 'b1' });
  const gone = model.workspaceReducer(opened, { type: 'openDraftGone' });
  assert.deepEqual([gone.openDraft, gone.bedToOpen, gone.editorRevision], [undefined, undefined, 1]);
});

test('the editor is sent to a bed with a new value each time', async () => {
  const { model, at } = await startOpen();
  const first = model.workspaceReducer(at, { type: 'bedOpened', id: 'b1' });
  const again = model.workspaceReducer(first, { type: 'bedOpened', id: 'b1' });
  assert.deepEqual([first.bedToOpen, again.bedToOpen], [{ id: 'b1' }, { id: 'b1' }]);
  // The same bed asked for again opens again: the editor tells by the value, not by the id.
  assert.notEqual(again.bedToOpen, first.bedToOpen);
  assert.equal(again.openDraft, at.openDraft);
});

test('the editor is sent to the garden with no bed to open', async () => {
  const { model, at } = await startOpen();
  const onBed = model.workspaceReducer(at, { type: 'bedOpened', id: 'b1' });
  assert.equal(model.workspaceReducer(onBed, { type: 'bedOpened' }).bedToOpen, undefined);
});

// A correction of a record with one bed, just opened.
async function startCorrection() {
  const { model, at } = await start();
  const { record } = recorded(today, [bed('b1')]);
  const opened = model.workspaceReducer(at, { type: 'correctionOpened', correction: { key: 'c1', record } });
  return { model, record, opened };
}

test('a correction starts with nothing changed', async () => {
  const { record, opened } = await startCorrection();
  assert.deepEqual([opened.correction, opened.correctionDirty], [{ key: 'c1', record }, false]);
});

test('a correction has changes while its garden differs from the record', async () => {
  const { model, record, opened } = await startCorrection();

  const changed = model.workspaceReducer(opened, {
    type: 'correctionSaved',
    garden: { id: 'g1', version: 4, name: 'Garden', beds: [bed('b1'), bed('b2')] },
  });
  assert.equal(changed.correctionDirty, true);
  assert.equal(changed.correction, opened.correction);

  // Put back as the record holds it: nothing is left to lose. The garden's id and version are not compared.
  const back = model.workspaceReducer(changed, {
    type: 'correctionSaved',
    garden: { id: 'g1', version: 5, name: 'Garden', beds: [bed('b1')] },
  });
  assert.equal(back.correctionDirty, false);
  // A save that leaves it as it was gives the same model.
  assert.equal(model.workspaceReducer(back, { type: 'correctionSaved', garden: { ...record.scene } }), back);
});

// A correction with a change: its garden has lost the bed of the record.
async function startChangedCorrection() {
  const { model, record, opened } = await startCorrection();
  const dirty = model.workspaceReducer(opened, { type: 'correctionSaved', garden: { name: 'Garden', beds: [] } });
  assert.equal(dirty.correctionDirty, true);
  return { model, record, dirty };
}

test('a correction read again starts afresh', async () => {
  const { model, record, dirty } = await startChangedCorrection();

  const read = model.workspaceReducer(dirty, { type: 'correctionOpened', correction: { key: 'c2', record } });
  assert.deepEqual([read.correction.key, read.correctionDirty], ['c2', false]);
});

test('a correction that ended leaves nothing to lose', async () => {
  const { model, dirty } = await startChangedCorrection();

  const cleared = model.workspaceReducer(dirty, { type: 'correctionCleared' });
  assert.deepEqual([cleared.correction, cleared.correctionDirty], [undefined, false]);
  // The editor's last save, arriving after the correction ended, is nothing to lose.
  const late = model.workspaceReducer(cleared, { type: 'correctionSaved', garden: { name: 'Garden', beds: [] } });
  assert.equal(late, cleared);
});

test('the notes open on a place and close, and nothing else moves', async () => {
  const { model, at } = await startOpen({ page: 'drafts' });
  const location = { target: { kind: 'garden' }, startInForm: true, backLabel: 'Recap' };
  const opened = model.workspaceReducer(at, { type: 'notesOpened', location });
  assert.equal(opened.notes, location);
  assert.deepEqual({ ...opened, notes: undefined }, at);
  assert.deepEqual(model.workspaceReducer(opened, { type: 'notesClosed' }), at);
});
