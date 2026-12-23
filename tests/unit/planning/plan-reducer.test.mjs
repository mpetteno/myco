import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';

const { openedPlan, planReducer } = await loadModule('src/features/planning/utils/planReducer.ts', 'plan-reducer');
const { activityKey } = await loadModule('src/domain/activities/activityProposals.ts', 'plan-reducer-keys');
after(cleanupModules);

const link = { bedId: 'bed-a', areaId: 'area-a', cropKey: 'basil' };

const garden = {
  id: 'garden',
  version: 3,
  beds: [],
  seedbed: { links: [{ ...link, transplantOnly: true }], manual: [] },
};

const reviewed = { source: { draftId: 'draft', version: 3, title: 'Spring', garden }, review: {}, proposals: [] };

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
  ...openedPlan({ reviewed, activityFocus: undefined, savedRows: [], editedRows: [], hiddenDefaultRows: new Map() }),
  ...details,
});

const apply = (model, ...events) => events.reduce(planReducer, model);

const ids = (rows) => rows.map((item) => item.id);

test('a plan opens with its rows and nothing to say', () => {
  const rows = { savedRows: [row('a')], editedRows: [row('a', { notes: 'Typed before a reload' })] };
  const opened = openedPlan({ reviewed, activityFocus: 'key', ...rows, hiddenDefaultRows: new Map() });
  assert.equal(opened.editedRows, rows.editedRows);
  assert.equal(opened.savedRows, rows.savedRows);
  assert.equal(opened.saved, false);
  assert.equal(opened.activityFocus, 'key');
  assert.equal(opened.seedbedChanges.size, 0);
});

test('a row change clears the notices, and a hidden activity joins the rows and the baseline once', () => {
  const hidden = row('hidden', { title: 'Hidden' });
  const before = plan({ editedRows: [row('a')], saved: true, unplannedTitle: 'Old', activityStatus: { key: 'k' } });
  const changed = apply(
    before,
    { type: 'rowChanged', id: 'hidden', change: { plannedDate: '2027-04-01' }, hidden },
    { type: 'rowChanged', id: 'hidden', change: { notes: 'More' }, hidden },
  );
  assert.deepEqual(ids(changed.editedRows), ['a', 'hidden']);
  assert.deepEqual(ids(changed.savedRows), ['hidden']);
  assert.equal(changed.editedRows[1].plannedDate, '2027-04-01');
  assert.equal(changed.editedRows[1].notes, 'More');
  assert.equal(changed.savedRows[0].plannedDate, '');
  assert.equal(changed.saved, false);
  assert.equal(changed.unplannedTitle, '');
  assert.equal(changed.activityStatus, undefined);
});

test('a change to a green manure cut is copied onto the draft of its sowing', () => {
  const sowing = row('sowing', {
    activityType: 'planting',
    greenManureDraft: { profile: 'autumn', cutDate: '', cutDetails: {} },
  });
  const cut = row('sowing-cut', {
    activityType: 'mulch',
    cutParentId: 'sowing',
    greenManureCut: { profile: 'autumn' },
  });
  const changed = apply(plan({ editedRows: [sowing] }), {
    type: 'rowChanged',
    id: 'sowing-cut',
    change: { plannedDate: '2027-09-01', notes: 'Cut low' },
    cut,
  });
  assert.equal(changed.editedRows[0].greenManureDraft.cutDate, '2027-09-01');
  assert.equal(changed.editedRows[0].greenManureDraft.cutDetails.notes, 'Cut low');
  assert.equal(changed.editedRows[0].greenManureDraft.profile, 'autumn');
});

test('a staged removal takes its row out until it is undone; an unknown undo changes nothing', () => {
  const staged = apply(plan({ editedRows: [row('a'), row('b')], activityStatus: { key: 'k' } }), {
    type: 'removalStaged',
    removal: { row: row('a') },
  });
  assert.deepEqual(ids(staged.editedRows), ['b']);
  assert.equal(staged.stagedRemovals.length, 1);
  assert.equal(staged.activityStatus, undefined);
  assert.equal(planReducer(staged, { type: 'removalUndone', id: 'missing' }), staged);
  const undone = planReducer(staged, { type: 'removalUndone', id: 'a' });
  assert.deepEqual(ids(undone.editedRows), ['b', 'a']);
  assert.deepEqual(undone.stagedRemovals, []);
});

test('a transplant day kept in the browser stays off its card once dropped', () => {
  const kept = row('day', { activityType: 'transplant' });
  const dropped = apply(
    plan({ editedRows: [kept, row('fresh')], saved: true }),
    { type: 'rowDropped', row: kept, stored: true },
    { type: 'rowDropped', row: row('fresh'), stored: false },
  );
  assert.deepEqual(ids(dropped.editedRows), []);
  assert.deepEqual([...dropped.removedStoredRowKeys], ['manual:day']);
  assert.equal(dropped.saved, false);
});

test('a revealed activity brings its hidden row with the day asked for, and a date clears the notices', () => {
  const parent = row('hidden');
  const revealed = apply(plan({ saved: true }), {
    type: 'activityRevealed',
    id: 'hidden',
    parent,
    date: '2027-05-02',
  });
  assert.deepEqual(ids(revealed.editedRows), ['hidden']);
  assert.equal(revealed.editedRows[0].plannedDate, '2027-05-02');
  assert.deepEqual(ids(revealed.savedRows), ['hidden']);
  assert.equal(revealed.savedRows[0].plannedDate, '');
  assert.equal(revealed.saved, false);
  const shown = apply(plan({ saved: true, editedRows: [row('a', { plannedDate: '2027-01-01' })] }), {
    type: 'activityRevealed',
    id: 'a',
  });
  assert.equal(shown.saved, true, 'opening a shown activity without a day changes nothing');
});

test('a transplant added by hand takes a link the draft lacks, keeps its own, and gives it back', () => {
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

test('the review read after a record keeps each row its proposal, adds new ones and the positions no row plans', () => {
  const [kept, gone, fresh] = [proposal('bed-a'), proposal('bed-b'), proposal('bed-c')];
  const replacement = { ...kept, changes: [{ facet: 'bed' }] };
  const position = { type: 'transplant', bedId: 'bed-a', transplantCropKey: 'basil' };
  const batch = row('batch', { proposal: kept, sowingBatchId: 'batch', seedbedLines: ['own'] });
  const read = apply(
    plan({
      editedRows: [row('a', { proposal: kept }), row('b', { proposal: gone }), batch, row('manual')],
      reviewRefreshNeeded: true,
    }),
    {
      type: 'reviewRead',
      reviewed: { ...reviewed, proposals: [replacement, fresh, position] },
      replacements: new Map([[activityKey(kept), replacement]]),
      added: [row('c', { proposal: fresh })],
      positions: [row('p', { proposal: position }), row('q', { proposal: replacement })],
    },
  );
  assert.deepEqual(ids(read.editedRows), ['a', 'batch', 'manual', 'c', 'p']);
  assert.equal(read.editedRows[0].proposal, replacement);
  assert.deepEqual(read.editedRows[1].seedbedLines, ['own'], 'a sowing batch keeps its seed plan');
  assert.deepEqual(ids(read.savedRows), ['c', 'p', 'q'], 'the empty baseline plans neither position');
  assert.equal(read.reviewRefreshNeeded, false);
});

test('with a focus, the review read adds no new rows but gives the hidden activities their defaults', () => {
  const [kept, fresh] = [proposal('bed-a'), proposal('bed-c')];
  const read = apply(
    plan({
      activityFocus: activityKey(kept),
      editedRows: [row('a', { proposal: kept })],
      hiddenDefaultRows: new Map([[activityKey(kept), row('a-default', { proposal: kept })]]),
    }),
    {
      type: 'reviewRead',
      reviewed,
      replacements: new Map([[activityKey(kept), kept]]),
      added: [row('c', { proposal: fresh })],
      positions: [],
    },
  );
  assert.deepEqual(ids(read.editedRows), ['a']);
  assert.deepEqual([...read.hiddenDefaultRows.keys()], [activityKey(kept), activityKey(fresh)]);
});

test('a refresh whose rows could not be kept keeps the removals and does not say saved', () => {
  const started = apply(
    plan({
      stagedRemovals: [{ row: row('x') }],
      removedStoredRowKeys: new Set(['manual:x']),
      invalidRows: new Set(['a']),
    }),
    { type: 'refreshStarted', refresh: { source: reviewed.source } },
  );
  assert.deepEqual(started.stagedRemovals, []);
  assert.ok(started.pendingRefresh);
  const failed = planReducer(started, { type: 'planRefreshed', reviewed, rows: [row('a')], baseline: [row('base')] });
  assert.deepEqual(ids(failed.savedRows), ['base']);
  assert.equal(failed.saved, false);
  assert.equal(failed.removedStoredRowKeys.size, 1);
  assert.equal(failed.pendingRefresh, undefined);
  assert.equal(failed.invalidRows.size, 0);
  const kept = planReducer(started, { type: 'planRefreshed', reviewed, rows: [row('a')] });
  assert.deepEqual(ids(kept.savedRows), ['a']);
  assert.equal(kept.saved, true);
  assert.equal(kept.removedStoredRowKeys.size, 0);
});

test('adopted activities rebuild the plan, and keep the notice when they give none', () => {
  const before = plan({
    seedbedChanges: new Map([['k', {}]]),
    activityStatus: { key: 'earlier' },
    saved: true,
    unplannedTitle: 'Old',
  });
  const adopted = planReducer(before, { type: 'activitiesAdopted', reviewed, rows: [row('a')], baseline: [] });
  assert.equal(adopted.seedbedChanges.size, 0);
  assert.equal(adopted.activityStatus.key, 'earlier');
  assert.equal(adopted.saved, false);
  assert.equal(adopted.unplannedTitle, '');
  const told = planReducer(before, {
    type: 'activitiesAdopted',
    reviewed,
    rows: [],
    baseline: [],
    notice: { key: 'now' },
  });
  assert.equal(told.activityStatus.key, 'now');
});

test('an unplanned activity comes back beside the seedbed changes, in place of the rows it covers', () => {
  const covered = row('covered', { proposal: proposal('bed-a') });
  const before = plan({
    editedRows: [row('restored'), covered, row('other')],
    savedRows: [covered, row('other')],
    seedbedChanges: new Map([['k', {}]]),
  });
  const unplanned = planReducer(before, {
    type: 'activityUnplanned',
    reviewed,
    restored: [row('restored', { plannedDate: '2027-04-01' })],
    positions: [row('p')],
    dropped: { ids: new Set(['restored']), keys: new Set([`activity:${activityKey(covered.proposal)}`]) },
    title: 'Sow basil',
  });
  assert.deepEqual(ids(unplanned.editedRows), ['other', 'restored', 'p']);
  assert.deepEqual(ids(unplanned.savedRows), ['other', 'restored', 'p']);
  assert.equal(unplanned.seedbedChanges.size, 1);
  assert.equal(unplanned.unplannedTitle, 'Sow basil');
});

test('the draft kept as it was keeps the rows as the baseline and says saved', () => {
  const kept = planReducer(plan({ stagedRemovals: [{ row: row('x') }], removedStoredRowKeys: new Set(['x']) }), {
    type: 'draftKept',
    rows: [row('a')],
  });
  assert.deepEqual(ids(kept.editedRows), ['a']);
  assert.equal(kept.editedRows, kept.savedRows);
  assert.equal(kept.saved, true);
  assert.deepEqual(kept.stagedRemovals, []);
  assert.equal(kept.removedStoredRowKeys.size, 0);
});

test(
  'Undo of the suggested dates takes them from an activity waiting for its removal too',
  { todo: 'red: it keeps its date' },
  () => {
    const model = apply(
      plan({ editedRows: [row('a'), row('b')] }),
      {
        type: 'suggestedDatesUsed',
        dates: new Map([
          ['a', '2027-04-01'],
          ['b', '2027-04-02'],
        ]),
      },
      { type: 'removalStaged', removal: { row: row('a', { plannedDate: '2027-04-01' }) } },
      { type: 'suggestedDatesUndone' },
      { type: 'removalUndone', id: 'a' },
    );
    assert.deepEqual(
      model.editedRows.map(({ id, plannedDate }) => [id, plannedDate]),
      [
        ['b', ''],
        ['a', ''],
      ],
    );
  },
);
