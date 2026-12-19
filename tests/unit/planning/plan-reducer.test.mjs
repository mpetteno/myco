import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';

// Red until Part 6n writes the reducer: the file still runs while it is missing.
const red = { todo: 'red: the plan draft as one reducer of named events (Stage 6)' };
const reducer = await loadModule('src/features/planning/utils/planReducer.ts', 'plan-reducer').catch(() => ({}));
const { openedPlan, planReducer } = reducer;
const { activityKey } = await loadModule('src/domain/activities/draftActivityPlan.ts', 'plan-reducer-keys');
after(cleanupModules);

const link = { bedId: 'bed-a', areaId: 'area-a', cropKey: 'basil' };

const garden = {
  id: 'garden',
  version: 3,
  beds: [],
  seedbed: { links: [{ ...link, transplantOnly: true }], manual: [] },
};

const context = { source: { draftId: 'draft', version: 3, title: 'Spring', garden }, review: {}, proposals: [] };

const row = (id, details = {}) => ({
  id,
  activityType: 'other',
  bedId: '',
  title: id,
  notes: '',
  plannedDate: '',
  ...details,
});

const proposal = (bedId, type = 'other') => ({ type, bedId, changes: [] });

const plan = (details = {}) => ({
  ...openedPlan({ context, activityFocus: undefined, initialRows: [], overviewDefaults: new Map() }),
  ...details,
});

const apply = (model, ...events) => events.reduce(planReducer, model);

const ids = (rows) => rows.map((item) => item.id);

test('a plan opens with its rows as the baseline and nothing to say', red, () => {
  const opened = openedPlan({ context, activityFocus: 'key', initialRows: [row('a')], overviewDefaults: new Map() });
  assert.deepEqual(ids(opened.rows), ['a']);
  assert.equal(opened.rows, opened.initialRows);
  assert.equal(opened.saved, false);
  assert.equal(opened.activityFocus, 'key');
  assert.equal(opened.seedbedChanges.size, 0);
});

test('a row change clears the notices, and a hidden activity joins the rows and the baseline once', red, () => {
  const hidden = row('hidden', { title: 'Hidden' });
  const before = plan({ rows: [row('a')], saved: true, unplannedTitle: 'Old', activityStatus: { key: 'k' } });
  const changed = apply(
    before,
    { type: 'rowChanged', id: 'hidden', change: { plannedDate: '2027-04-01' }, hidden },
    { type: 'rowChanged', id: 'hidden', change: { notes: 'More' }, hidden },
  );
  assert.deepEqual(ids(changed.rows), ['a', 'hidden']);
  assert.deepEqual(ids(changed.initialRows), ['hidden']);
  assert.equal(changed.rows[1].plannedDate, '2027-04-01');
  assert.equal(changed.rows[1].notes, 'More');
  assert.equal(changed.initialRows[0].plannedDate, '');
  assert.equal(changed.saved, false);
  assert.equal(changed.unplannedTitle, '');
  assert.equal(changed.activityStatus, undefined);
});

test('a change to a green manure cut is copied onto the draft of its sowing', red, () => {
  const sowing = row('sowing', {
    activityType: 'planting',
    greenManureDraft: { profile: 'autumn', cutDate: '', cutDetails: {} },
  });
  const cut = row('sowing-cut', {
    activityType: 'mulch',
    cutParentId: 'sowing',
    greenManureCut: { profile: 'autumn' },
  });
  const changed = apply(plan({ rows: [sowing] }), {
    type: 'rowChanged',
    id: 'sowing-cut',
    change: { plannedDate: '2027-09-01', notes: 'Cut low' },
    cut,
  });
  assert.equal(changed.rows[0].greenManureDraft.cutDate, '2027-09-01');
  assert.equal(changed.rows[0].greenManureDraft.cutDetails.notes, 'Cut low');
  assert.equal(changed.rows[0].greenManureDraft.profile, 'autumn');
});

test('a staged removal takes its row out until it is undone; an unknown undo changes nothing', red, () => {
  const staged = apply(plan({ rows: [row('a'), row('b')], activityStatus: { key: 'k' } }), {
    type: 'removalStaged',
    removal: { row: row('a') },
  });
  assert.deepEqual(ids(staged.rows), ['b']);
  assert.equal(staged.stagedRemovals.length, 1);
  assert.equal(staged.activityStatus, undefined);
  assert.equal(planReducer(staged, { type: 'removalUndone', id: 'missing' }), staged);
  const undone = planReducer(staged, { type: 'removalUndone', id: 'a' });
  assert.deepEqual(ids(undone.rows), ['b', 'a']);
  assert.deepEqual(undone.stagedRemovals, []);
});

test('a transplant day kept in the browser stays off its card once dropped', red, () => {
  const kept = row('day', { activityType: 'transplant' });
  const dropped = apply(
    plan({ rows: [kept, row('fresh')], saved: true }),
    { type: 'rowDropped', row: kept, stored: true },
    { type: 'rowDropped', row: row('fresh'), stored: false },
  );
  assert.deepEqual(ids(dropped.rows), []);
  assert.deepEqual([...dropped.removedLocalBatches], ['manual:day']);
  assert.equal(dropped.saved, false);
});

test('a revealed activity brings its hidden row with the day asked for, and a date clears the notices', red, () => {
  const parent = row('hidden');
  const revealed = apply(plan({ saved: true }), {
    type: 'activityRevealed',
    id: 'hidden',
    parent,
    date: '2027-05-02',
  });
  assert.deepEqual(ids(revealed.rows), ['hidden']);
  assert.equal(revealed.rows[0].plannedDate, '2027-05-02');
  assert.deepEqual(ids(revealed.initialRows), ['hidden']);
  assert.equal(revealed.initialRows[0].plannedDate, '');
  assert.equal(revealed.saved, false);
  const shown = apply(plan({ saved: true, rows: [row('a', { plannedDate: '2027-01-01' })] }), {
    type: 'activityRevealed',
    id: 'a',
  });
  assert.equal(shown.saved, true, 'opening a shown activity without a day changes nothing');
});

test('a transplant added by hand takes a link the draft lacks, keeps its own, and gives it back', red, () => {
  const other = { bedId: 'bed-a', areaId: 'area-b', cropKey: 'basil' };
  const chosen = apply(
    plan(),
    { type: 'manualTransplantChosen', id: 'manual', link },
    { type: 'manualTransplantChosen', id: 'second', link: other },
  );
  assert.equal(chosen.seedbedChanges.size, 1, 'a link the draft already has is no change');
  const [[key, change]] = [...chosen.seedbedChanges];
  assert.equal(change.manualTransplantId, 'second');
  const again = planReducer(chosen, { type: 'manualTransplantChosen', id: 'second', link: other });
  assert.equal(again.seedbedChanges.get(key), change);
  assert.equal(planReducer(again, { type: 'manualTransplantReleased', id: 'second' }).seedbedChanges.size, 0);
});

test(
  'the review read after a record keeps each row its proposal, adds new ones and the positions no row plans',
  red,
  () => {
    const [kept, gone, fresh] = [proposal('bed-a'), proposal('bed-b'), proposal('bed-c')];
    const replacement = { ...kept, changes: [{ facet: 'bed' }] };
    const position = { type: 'transplant', bedId: 'bed-a', transplantCropKey: 'basil' };
    const batch = row('batch', { suggestion: kept, sowingBatchId: 'batch', seedbedPlan: ['own'] });
    const read = apply(
      plan({
        rows: [row('a', { suggestion: kept }), row('b', { suggestion: gone }), batch, row('manual')],
        reviewRefreshNeeded: true,
      }),
      {
        type: 'reviewRead',
        context: { ...context, proposals: [replacement, fresh, position] },
        reviewed: new Map([[activityKey(kept), replacement]]),
        added: [row('c', { suggestion: fresh })],
        positions: [row('p', { suggestion: position }), row('q', { suggestion: replacement })],
      },
    );
    assert.deepEqual(ids(read.rows), ['a', 'batch', 'manual', 'c', 'p']);
    assert.equal(read.rows[0].suggestion, replacement);
    assert.deepEqual(read.rows[1].seedbedPlan, ['own'], 'a sowing batch keeps its seed plan');
    assert.deepEqual(ids(read.initialRows), ['c', 'p', 'q'], 'the empty baseline plans neither position');
    assert.equal(read.reviewRefreshNeeded, false);
  },
);

test('with a focus, the review read adds no new rows but gives the hidden activities their defaults', red, () => {
  const [kept, fresh] = [proposal('bed-a'), proposal('bed-c')];
  const read = apply(
    plan({
      activityFocus: activityKey(kept),
      rows: [row('a', { suggestion: kept })],
      overviewDefaults: new Map([[activityKey(kept), row('a-default', { suggestion: kept })]]),
    }),
    {
      type: 'reviewRead',
      context,
      reviewed: new Map([[activityKey(kept), kept]]),
      added: [row('c', { suggestion: fresh })],
      positions: [],
    },
  );
  assert.deepEqual(ids(read.rows), ['a']);
  assert.deepEqual([...read.overviewDefaults.keys()], [activityKey(kept), activityKey(fresh)]);
});

test('a refresh whose rows could not be kept keeps the removals and does not say saved', red, () => {
  const started = apply(
    plan({
      stagedRemovals: [{ row: row('x') }],
      removedLocalBatches: new Set(['manual:x']),
      invalidRows: new Set(['a']),
    }),
    { type: 'refreshStarted', refresh: { source: context.source } },
  );
  assert.deepEqual(started.stagedRemovals, []);
  assert.ok(started.refreshContext);
  const failed = planReducer(started, { type: 'planRefreshed', context, rows: [row('a')], baseline: [row('base')] });
  assert.deepEqual(ids(failed.initialRows), ['base']);
  assert.equal(failed.saved, false);
  assert.equal(failed.removedLocalBatches.size, 1);
  assert.equal(failed.refreshContext, undefined);
  assert.equal(failed.invalidRows.size, 0);
  const kept = planReducer(started, { type: 'planRefreshed', context, rows: [row('a')] });
  assert.deepEqual(ids(kept.initialRows), ['a']);
  assert.equal(kept.saved, true);
  assert.equal(kept.removedLocalBatches.size, 0);
});

test('adopted tasks rebuild the plan, and keep the notice when they give none', red, () => {
  const before = plan({
    seedbedChanges: new Map([['k', {}]]),
    activityStatus: { key: 'earlier' },
    saved: true,
    unplannedTitle: 'Old',
  });
  const adopted = planReducer(before, { type: 'tasksAdopted', context, rows: [row('a')], baseline: [] });
  assert.equal(adopted.seedbedChanges.size, 0);
  assert.equal(adopted.activityStatus.key, 'earlier');
  assert.equal(adopted.saved, false);
  assert.equal(adopted.unplannedTitle, '');
  const told = planReducer(before, { type: 'tasksAdopted', context, rows: [], baseline: [], notice: { key: 'now' } });
  assert.equal(told.activityStatus.key, 'now');
});

test('an unplanned activity comes back beside the seedbed changes, in place of the rows it covers', red, () => {
  const covered = row('covered', { suggestion: proposal('bed-a') });
  const before = plan({
    rows: [row('restored'), covered, row('other')],
    initialRows: [covered, row('other')],
    seedbedChanges: new Map([['k', {}]]),
  });
  const unplanned = planReducer(before, {
    type: 'activityUnplanned',
    context,
    restored: [row('restored', { plannedDate: '2027-04-01' })],
    positions: [row('p')],
    dropped: { ids: new Set(['restored']), keys: new Set([`activity:${activityKey(covered.suggestion)}`]) },
    title: 'Sow basil',
  });
  assert.deepEqual(ids(unplanned.rows), ['other', 'restored', 'p']);
  assert.deepEqual(ids(unplanned.initialRows), ['other', 'restored', 'p']);
  assert.equal(unplanned.seedbedChanges.size, 1);
  assert.equal(unplanned.unplannedTitle, 'Sow basil');
});

test('the draft kept as it was keeps the rows as the baseline and says saved', red, () => {
  const kept = planReducer(plan({ stagedRemovals: [{ row: row('x') }], removedLocalBatches: new Set(['x']) }), {
    type: 'draftKept',
    rows: [row('a')],
  });
  assert.equal(kept.rows, kept.initialRows);
  assert.equal(kept.saved, true);
  assert.deepEqual(kept.stagedRemovals, []);
  assert.equal(kept.removedLocalBatches.size, 0);
});
