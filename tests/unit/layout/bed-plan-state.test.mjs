/*
 * The bed editor's editing core as one reducer: the plan with its Undo history, the selected
 * area, the area showing resize handles, the problem the last action left, and the bed size on
 * each side of a resize. Each operation is one event, which makes every reset it needs.
 */

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { areaPlan, rows } from '../../support/fixtures/areas.mjs';
import { cleanupModules, loadModule } from '../../support/loader.mjs';

const model = await loadModule('src/features/layout-editor/bed/utils/bedPlanState.ts', 'bed-plan-state');

// A refused change the editor shows; the state keeps it as it came.
const refusal = (message) => new Error(message);

after(cleanupModules);

const first = rows({ id: 'first' });
const second = rows({ id: 'second', xCm: 100 });
const plan = areaPlan(first);

// Wider than long: its areas are numbered from the left.
const bed = { widthCm: 400, lengthCm: 200 };

const open = (opened, initialAreaId) => model.startBedPlan(opened, bed, initialAreaId);
const play = (state, ...events) => events.reduce(model.bedPlanReducer, state);
const planOf = (state) => state.history.present;
const ids = (state) => planOf(state).areas.map((area) => area.id);

test('the editor starts on the area it was opened for, when the plan has it', () => {
  const state = open(plan, 'first');
  assert.equal(state.selectedId, 'first');
  assert.equal(state.resizingId, null);
  assert.equal(state.error, null);
  assert.equal(planOf(state), plan);
  assert.equal(open(plan, 'missing').selectedId, null);
  assert.equal(open(plan).selectedId, null);
});

test('an added area is selected with handles; a pasted one without; the error goes with an add', () => {
  const failed = play(open(plan), { type: 'errorShown', error: refusal('Too many areas') });
  const added = play(failed, { type: 'areaAdded', area: second });
  assert.deepEqual(ids(added), ['first', 'second']);
  assert.equal(added.selectedId, 'second');
  assert.equal(added.resizingId, 'second');
  assert.equal(added.error, null);
  const pasted = play(open(plan, 'first'), { type: 'resizingSet', active: true }, { type: 'areaPasted', area: second });
  assert.equal(pasted.selectedId, 'second');
  assert.equal(pasted.resizingId, null);
});

test('selecting another area hides the handles; the same one keeps them', () => {
  const resizing = play(open(areaPlan(first, second), 'first'), { type: 'resizingSet', active: true });
  assert.equal(resizing.resizingId, 'first');
  assert.equal(play(resizing, { type: 'selected', id: 'first' }).resizingId, 'first');
  const other = play(resizing, { type: 'selected', id: 'second' });
  assert.equal(other.selectedId, 'second');
  assert.equal(other.resizingId, null);
  assert.equal(play(other, { type: 'resizingSet', active: false }).resizingId, null);
});

test('a split selects the new piece; removing one area or all leaves nothing selected', () => {
  const start = play(open(plan, 'first'), { type: 'resizingSet', active: true });
  const split = play(start, { type: 'areaSplit', plan: areaPlan(first, second), selectedId: 'second' });
  assert.equal(split.selectedId, 'second');
  assert.equal(split.resizingId, null);
  const removed = play(split, { type: 'errorShown', error: refusal('Problem') }, { type: 'areaRemoved' });
  assert.deepEqual(ids(removed), ['first']);
  assert.equal(removed.selectedId, null);
  assert.equal(removed.error, null);
  const failed = play(
    open(areaPlan(first, second), 'first'),
    { type: 'resizingSet', active: true },
    { type: 'errorShown', error: refusal('Problem') },
  );
  assert.equal(play(failed, { type: 'areaSplit', plan: areaPlan(first, second), selectedId: 'second' }).error, null);
  const cleared = play(failed, { type: 'allRemoved' });
  assert.deepEqual(ids(cleared), []);
  assert.equal(cleared.selectedId, null);
  assert.equal(cleared.resizingId, null);
  assert.equal(cleared.error, null);
  assert.equal(cleared.history.past.length, 1, 'removing every area can be undone');
});

test('a change records one step, an unchanged plan none, and areas change in turn', () => {
  const start = open(plan, 'first');
  const same = play(start, { type: 'planChanged', plan: structuredClone(plan) });
  assert.equal(same.history, start.history);
  const moved = play(start, { type: 'planChanged', plan: areaPlan({ ...first, xCm: 50 }) });
  assert.equal(moved.history.past.length, 1);
  const updated = play(
    start,
    { type: 'areaUpdated', id: 'first', values: { name: 'North' } },
    { type: 'areaUpdated', id: 'first', values: { xCm: 25 } },
  );
  assert.equal(planOf(updated).areas[0].name, 'North');
  assert.equal(planOf(updated).areas[0].xCm, 25);
  assert.equal(updated.history.past.length, 2);
  const replaced = play(start, { type: 'areaReplaced', id: 'first', area: { ...first, name: 'South' } });
  assert.equal(planOf(replaced).areas[0].name, 'South');
});

test('Undo and Redo keep a selection whose area is still there, and drop the handles', () => {
  const added = play(open(plan, 'first'), { type: 'areaAdded', area: second });
  const undone = play(added, { type: 'restored', direction: 'undo' });
  assert.deepEqual(ids(undone), ['first']);
  assert.equal(undone.selectedId, null, 'the added area is gone');
  assert.equal(undone.resizingId, null);
  const redone = play(undone, { type: 'selected', id: 'first' }, { type: 'restored', direction: 'redo' });
  assert.deepEqual(ids(redone), ['first', 'second']);
  assert.equal(redone.selectedId, 'first');
  assert.equal(play(open(plan), { type: 'restored', direction: 'undo' }).history.past.length, 0);
  assert.equal(model.steppedPlan(added, 'undo'), plan);
  assert.equal(model.steppedPlan(open(plan), 'redo'), null);
});

test('Undo with the selected area kept hides its handles and drops the problem shown', () => {
  const moved = play(
    open(areaPlan(first, second), 'first'),
    { type: 'resizingSet', active: true },
    { type: 'planChanged', plan: areaPlan({ ...first, xCm: 0, widthCm: 50 }, second) },
    { type: 'errorShown', error: refusal('This area cannot move there.') },
  );
  assert.equal(moved.resizingId, 'first');
  const undone = play(moved, { type: 'restored', direction: 'undo' });
  assert.equal(undone.selectedId, 'first', 'the area is still there');
  assert.equal(undone.resizingId, null);
  assert.equal(undone.error, null);
  const redone = play(
    undone,
    { type: 'resizingSet', active: true },
    { type: 'errorShown', error: refusal('Saved without its size') },
    { type: 'restored', direction: 'redo' },
  );
  assert.equal(redone.resizingId, null);
  assert.equal(redone.error, null);
});

test('replacing the plan from the bed forgets the history, the selection and the sizes', () => {
  const size = { widthCm: 200, lengthCm: 100 };
  const edited = play(
    open(plan, 'first'),
    { type: 'resized', plan: areaPlan({ ...first, widthCm: 150 }), before: size, after: size },
    { type: 'areaAdded', area: second },
    { type: 'restored', direction: 'undo' },
    { type: 'errorShown', error: refusal('Problem') },
  );
  assert.equal(edited.history.future.length, 1);
  assert.equal(edited.sizes.size, 2);
  const replaced = play(edited, { type: 'replacedFromBed', plan: areaPlan(second), bed });
  assert.deepEqual(ids(replaced), ['second']);
  assert.equal(replaced.error, null);
  assert.equal(replaced.history.past.length, 0);
  assert.equal(replaced.history.future.length, 0);
  assert.equal(replaced.selectedId, null);
  assert.equal(replaced.sizes.size, 0);
});

test('a resize is one step with the bed size on both sides, and none when no area changed', () => {
  const before = { widthCm: 200, lengthCm: 100 },
    after = { widthCm: 300, lengthCm: 100 };
  const start = open(plan, 'first');
  const resized = play(start, { type: 'resized', plan: areaPlan({ ...first, widthCm: 150 }), before, after });
  assert.equal(resized.history.past.length, 1);
  assert.deepEqual(resized.sizes.get(plan), before);
  assert.deepEqual(resized.sizes.get(planOf(resized)), after);
  assert.equal(resized.selectedId, 'first', 'a resize keeps the selected area');
  const handles = play(start, { type: 'resizingSet', active: true }, { type: 'errorShown', error: refusal('Problem') });
  const fromSettings = play(handles, { type: 'resized', plan: areaPlan({ ...first, widthCm: 150 }), before, after });
  assert.equal(fromSettings.resizingId, null);
  assert.equal(fromSettings.error, null);
  const unchanged = play(start, { type: 'resized', plan: structuredClone(plan), before, after });
  assert.equal(unchanged.history.past.length, 0);
  assert.deepEqual(unchanged.sizes.get(planOf(unchanged)), after, 'the plan shown takes the new size');
});

test('only the last 20 steps can be undone, and the sizes keep only plans of the history', () => {
  let state = open(plan);
  for (let step = 1; step <= 21; step += 1)
    state = play(state, { type: 'planChanged', plan: areaPlan({ ...first, xCm: step * 5 }) });
  assert.equal(state.history.past.length, 20);
  const size = { widthCm: 200, lengthCm: 100 };
  let resized = open(plan);
  for (let step = 1; step <= 21; step += 1)
    resized = play(resized, {
      type: 'resized',
      plan: areaPlan({ ...first, xCm: step * 5 }),
      before: size,
      after: size,
    });
  assert.equal(resized.sizes.has(plan), false, 'a plan Undo can no longer reach loses its size');
  const kept = [...resized.history.past, resized.history.present, ...resized.history.future];
  assert.equal(resized.sizes.size, kept.length);
});

test('removing with nothing selected, or removing all from an empty plan, gives the same state back', () => {
  const unselected = open(plan);
  assert.equal(play(unselected, { type: 'areaRemoved' }), unselected);
  const empty = open(areaPlan());
  assert.equal(play(empty, { type: 'allRemoved' }), empty);
});

test('the plan opened counts as saved; a change does not, and saved marks the present plan', () => {
  const opened = open(plan);
  assert.equal(model.planUnsaved(opened), false);
  const refused = play(opened, { type: 'areaAdded', area: second }, { type: 'errorShown', error: refusal('Refused') });
  assert.equal(model.planUnsaved(refused), true);
  const saved = play(refused, { type: 'saved' });
  assert.equal(model.planUnsaved(saved), false);
  assert.equal(saved.error, null, 'a save drops the problem shown');
  assert.equal(planOf(saved), planOf(refused));
  assert.equal(play(saved, { type: 'saved' }), saved, 'a plan already saved gives the same state back');
});

test('Undo back to the saved plan is saved again, and Redo off it is not', () => {
  const changed = play(open(plan), { type: 'areaAdded', area: second });
  const back = play(changed, { type: 'restored', direction: 'undo' });
  assert.equal(model.planUnsaved(back), false);
  assert.equal(model.planUnsaved(play(back, { type: 'restored', direction: 'redo' })), true);
});

test('replacing the plan from the bed and a resize take their plan as saved', () => {
  const changed = play(open(plan), { type: 'areaAdded', area: second });
  assert.equal(model.planUnsaved(play(changed, { type: 'replacedFromBed', plan: areaPlan(first), bed })), false);
  const size = { widthCm: 100, lengthCm: 200 };
  const resized = play(open(plan), {
    type: 'resized',
    plan: areaPlan(rows({ id: 'first', lengthCm: 100 })),
    before: size,
    after: { widthCm: 100, lengthCm: 100 },
  });
  assert.equal(model.planUnsaved(resized), false);
  const undone = play(resized, { type: 'restored', direction: 'undo' });
  assert.equal(model.planUnsaved(undone), true, 'the plan before a resize waits to be saved at its own size');
});

test('Undo and Redo drop the problem shown: the save that follows reports its own', () => {
  const refused = play(
    open(plan),
    { type: 'areaAdded', area: second },
    { type: 'errorShown', error: refusal('Refused') },
  );
  assert.equal(play(refused, { type: 'restored', direction: 'undo' }).error, null);
});

test('a change back to the saved content is the saved plan itself, one more step', () => {
  const changed = play(open(plan), {
    type: 'planChanged',
    plan: areaPlan({ ...first, name: 'North' }),
  });
  const back = play(changed, { type: 'planChanged', plan: structuredClone(plan) });
  assert.equal(planOf(back), plan);
  assert.equal(model.planUnsaved(back), false);
  assert.equal(back.history.past.length, 2);
});

test("a draft's new crop is planted in full where the last one was harvested; a correction keeps the record's plants", () => {
  const harvested = rows({ id: 'first', occupiedPlantPositions: [] });
  const pattern = { ...harvested.pattern, crop: { ...harvested.pattern.crop, id: 'garlic', name: 'Garlic' } };
  const start = open(areaPlan(harvested), 'first');
  const replantedIn = { widthCm: 200, lengthCm: 200 };
  const changed = { type: 'areaUpdated', id: 'first', values: { pattern } };
  const [draft] = planOf(play(start, { ...changed, replantedIn })).areas;
  assert.equal(draft.pattern.crop.id, 'garlic');
  assert.equal(draft.occupiedPlantPositions, undefined);
  const [corrected] = planOf(play(start, changed)).areas;
  assert.equal(corrected.pattern.crop.id, 'garlic');
  assert.deepEqual(corrected.occupiedPlantPositions, []);
});

test('Undo brings back the harvested area a new crop replaced', () => {
  const harvested = rows({ id: 'first', occupiedPlantPositions: [] });
  const start = open(areaPlan(harvested), 'first');
  const replantedIn = { widthCm: 200, lengthCm: 200 };
  const replanted = play(start, { type: 'areaUpdated', id: 'first', values: { rowCount: 3 }, replantedIn });
  const [area] = planOf(play(replanted, { type: 'restored', direction: 'undo' })).areas;
  assert.deepEqual(area, harvested);
});

test('areas are numbered by where they are, through a move, an addition, a resize and Undo', () => {
  const start = open(areaPlan(first, second), 'first');
  const moved = play(start, { type: 'areaUpdated', id: 'first', values: { xCm: 250 } });
  assert.deepEqual(ids(moved), ['second', 'first']);
  assert.equal(moved.selectedId, 'first', 'the area moved stays selected');
  assert.deepEqual(ids(play(moved, { type: 'restored', direction: 'undo' })), ['first', 'second']);
  const added = play(start, { type: 'areaAdded', area: rows({ id: 'between', xCm: 50 }) });
  assert.deepEqual(ids(added), ['first', 'between', 'second']);

  // The same places read from the top once the bed is longer than wide, and from the left again after Undo.
  const below = rows({ id: 'below', yCm: 100 });
  const long = play(open(areaPlan(first, below, second)), {
    type: 'resized',
    plan: areaPlan(first, below, second),
    before: bed,
    after: { widthCm: 200, lengthCm: 400 },
  });
  assert.deepEqual(ids(long), ['first', 'second', 'below']);
  const wide = play(long, { type: 'restored', direction: 'undo' });
  assert.deepEqual(ids(wide), ['first', 'below', 'second']);
  const last = play(wide, { type: 'areaUpdated', id: 'below', values: { xCm: 250 } });
  assert.deepEqual(ids(last), ['first', 'second', 'below']);
});
