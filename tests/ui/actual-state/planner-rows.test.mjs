/*
 * The stand-ins for the planner's rows of a draft, held to what the database does before the
 * planner screen uses them: a save for a draft that is gone, closed, changed or recorded is
 * refused, recording the whole draft empties its list, and the list keeps the rows as the
 * repository sends them.
 */

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';
import { workspaceFixture } from '../../support/stand-ins/fixtureBuilders.ts';
import { standInPlugin } from '../../support/stand-ins/plugin.mjs';
// The stand-ins run in the page every UI test runs in.
import '../../support/ui/dom.mjs';

const m = await loadModule('tests/ui/actual-state/planner-rows-modules.ts', 'planner-rows', {
  plugins: [standInPlugin(['draftRepository', 'timelineRepository'])],
});

after(cleanupModules);

const garden = { id: 'garden', name: 'Garden', dimensions: { widthCm: 500, lengthCm: 500 }, beds: [], version: 1 };

const draft = {
  id: 'draft',
  gardenId: 'garden',
  title: 'Spring',
  version: 2,
  createdBy: 'owner-a',
  createdAt: '2026-11-24T12:00:00Z',
  updatedAt: '2026-11-24',
  document: { name: 'Garden', dimensions: garden.dimensions, beds: [] },
};

const row = {
  id: 'row',
  activityType: 'care',
  plannedDate: '2026-04-02',
  title: 'Water',
  notes: '',
  workItems: [
    { id: 'one', text: 'Water the beans', done: false },
    { id: 'two', text: '  ', done: false },
  ],
};

const source = { draftId: 'draft', version: 2, title: 'Spring', garden };
const details = { date: '2026-11-24', title: 'Spring', notes: '' };

const refusedWith = (key) => (error) => error.translationKey === key;

test(
  'a planner save for a draft that is gone, closed, changed or recorded is refused as the database refuses it',
  { todo: 'red: the stand-in checks only the list version (Stage 4 review)' },
  async () => {
    globalThis.__fixture = workspaceFixture({ drafts: [{ ...draft }], draftActivities: {} });
    await assert.rejects(
      m.saveDraftActivities({ ...draft, id: 'gone' }, undefined, [row]),
      refusedWith('timeline.denied'),
    );
    await assert.rejects(m.saveDraftActivities({ ...draft, version: 1 }, undefined, [row]), (error) => error.conflict);
    globalThis.__fixture.drafts[0].closedAt = '2026-11-24T12:00:00Z';
    await assert.rejects(m.saveDraftActivities(draft, undefined, [row]), refusedWith('workspace.draftReopenRequired'));
    globalThis.__fixture.drafts[0].closedAt = undefined;
    await m.recordDraft(source, details, { recordId: 'record', requestId: 'request' });
    await assert.rejects(m.saveDraftActivities(draft, undefined, [row]), refusedWith('timeline.draftVersionRecorded'));
  },
);

test(
  'the list keeps rows as the repository sends them, and recording the whole draft empties it',
  { todo: 'red: the stand-ins keep empty checklist items and the recorded list (Stage 4 review)' },
  async () => {
    globalThis.__fixture = workspaceFixture({ drafts: [{ ...draft }], draftActivities: {} });
    const kept = { ...row, workItems: [row.workItems[0]] };
    const saved = await m.saveDraftActivities(draft, undefined, [{ ...row, suggestion: { type: 'care' } }]);
    assert.deepEqual(saved, { version: 1, rows: [kept] });
    await m.recordDraft(source, details, { bedId: 'bed', recordId: 'bed-record', requestId: 'bed-request' });
    assert.deepEqual(await m.loadDraftActivities('draft'), { version: 1, rows: [kept] });
    await m.recordDraft(source, details, { recordId: 'record', requestId: 'request' });
    assert.deepEqual(await m.loadDraftActivities('draft'), { version: 2, rows: [] });
  },
);
