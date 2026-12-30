/*
 * The read-only preview of a calendar entry, shown beside the full calendar and
 * on a phone's activity page: what it shows for each kind of entry.
 */

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { canvasProps, editorFixturePlugin } from '../../support/editor.mjs';
import { bed, patternArea, patternPlan } from '../../support/fixtures/patterns.mjs';
import { snapshot } from '../../support/fixtures/planting.mjs';
import { cleanupModules, loadModule } from '../../support/loader.mjs';
import { workspaceFixture } from '../../support/stand-ins/fixtureBuilders.ts';
import { act, createElement as h, queries, render } from '../../support/ui/dom.mjs';

const m = await loadModule('tests/ui/actual-state/shown-state-preview-modules.ts', 'shown-state-preview', {
  plugins: [editorFixturePlugin()],
  external: ['react', 'react-dom', 'react/jsx-runtime'],
});

after(cleanupModules);

const leek = { ...snapshot, id: 'leek', name: 'Leek' };
const rows = patternArea('single', { id: 'rows', pattern: { kind: 'single', crop: leek, plantSpacingCm: 30 } });

const garden = {
  name: 'Garden',
  dimensions: { widthCm: 500, lengthCm: 500 },
  beds: [{ ...bed, areaPlan: patternPlan(rows) }],
};

const activity = (values = {}) => ({
  id: 'activity',
  gardenId: 'garden',
  activityType: 'care',
  plannedDate: '2026-04-02',
  title: 'Water the leeks',
  notes: '',
  status: 'planned',
  version: 1,
  ...values,
});

const record = (values = {}) => ({
  id: 'record',
  gardenId: 'garden',
  date: '2026-03-01',
  kind: 'layout',
  title: 'First layout',
  notes: '',
  version: 1,
  scene: garden,
  ...values,
});

async function preview(shownState, props = {}) {
  globalThis.__fixture = workspaceFixture({});
  await render(h(m.I18nProvider, { locale: 'en' }, h(m.ShownStatePreview, { shownState, ...props })));
  return document.querySelector('section[aria-label="Read-only preview"]');
}

test('the preview names the day and the title of a recorded entry', async () => {
  const shown = await preview({ kind: 'recorded', date: '2026-03-05', record: record() });
  assert.equal(shown.querySelector('p').textContent, 'Read-only preview · Mar 5, 2026 · First layout');
});

test('a day with no recorded state says so', async () => {
  const shown = await preview({ kind: 'empty', date: '2026-03-05' });
  assert.match(shown.textContent, /No completed garden state has been recorded/);
});

test('a planned activity without a draft shows in words: its day, its place and its notes', async () => {
  const shown = await preview({ kind: 'planned', date: '2026-04-02', activity: activity({ notes: 'At dusk' }) });
  assert.match(shown.textContent, /Planned · Apr 2, 2026 · Whole garden/);
  assert.match(shown.textContent, /At dusk/);
});

test('a recorded entry previewed on a bed it does not hold says the bed is missing', async () => {
  const shown = await preview({ kind: 'recorded', date: '2026-03-05', record: record() }, { bedId: 'gone' });
  assert.match(shown.textContent, /This bed is not present in this recorded layout/);
});

test('a planned transplant shows how many of its plants are home-grown and how many bought', async () => {
  const transplantBatch = {
    cropKey: 'leek',
    source: 'seedbed',
    positions: ['0:0:0', '0:0:1', '0:0:2'],
    seedbedCount: 1,
  };
  const planned = activity({
    activityType: 'transplant',
    bedId: bed.id,
    areaId: 'rows',
    plannedSnapshot: garden,
    transplantBatch,
  });
  const shown = await preview({ kind: 'planned', date: '2026-04-02', activity: planned });
  assert.match(shown.textContent, /1 home-grown · 2 purchased/);
});

test('the title of a planned transplant is as high as the title of completed work', async () => {
  const transplantBatch = { cropKey: 'leek', source: 'external', positions: ['0:0:0'], seedbedCount: 0 };
  const scope = { activityType: 'transplant', bedId: bed.id, areaId: 'rows' };
  const planned = activity({ ...scope, plannedSnapshot: garden, transplantBatch });
  const shown = await preview({ kind: 'planned', date: '2026-04-02', activity: planned });
  assert.equal(shown.querySelector('h2')?.textContent, 'Transplant positions');
});

test('a recorded transplant says its positions are the planned arrangement, as Actual state does', async () => {
  const transplanted = { id: 'sowing-event', layoutRecordId: 'record', changes: [] };
  const shown = await preview(
    { kind: 'recorded', date: '2026-03-05', record: record() },
    { bedId: bed.id, seedbedEvents: [transplanted] },
  );
  assert.match(shown.textContent, /Plant positions show the planned arrangement/);
});

test('a recorded bed is previewed with the turns of the drafts once the list of its garden is loaded, and without them before', async () => {
  const drafted = { ...garden, beds: [{ ...bed, areaPlan: patternPlan({ ...rows, succession: { turns: 3 } }) }] };
  const draft = {
    id: 'draft',
    gardenId: 'garden',
    title: 'Spring',
    createdBy: 'owner-a',
    version: 1,
    createdAt: '2026-02-01T12:00:00Z',
    updatedAt: '2026-02-01T12:00:00Z',
    document: drafted,
  };
  const shownState = { kind: 'recorded', date: '2026-03-05', record: record() };
  globalThis.__fixture = workspaceFixture({ drafts: [draft] });
  await render(h(m.I18nProvider, { locale: 'en' }, h(m.ShownStatePreview, { shownState, bedId: bed.id })));
  assert.equal(canvasProps().plan.areas[0].succession, undefined);
  assert.equal(globalThis.__fixture.gardenTurnsReads, undefined, 'the preview reads no list of drafts itself');
  await act(async () => queries().setQueryData(['garden', 'garden', 'drafts'], [draft]));
  await act(async () => {});
  assert.deepEqual(canvasProps().plan.areas[0].succession, { turns: 3 });
  assert.equal(globalThis.__fixture.gardenTurnsReads, 1);
});

const sown = {
  id: 'sown',
  activityId: 'sow',
  order: 1,
  date: '2026-03-01',
  notes: '',
  kind: 'seedbed_sowing',
  changes: [{ crop: leek, sown: 6, transplanted: 0, lost: 0, discarded: 0 }],
};

const sowing = {
  kind: 'seedbed',
  date: '2026-03-01',
  activity: activity({ id: 'sow', gardenId: 'other', activityType: 'seedbed_sowing', status: 'completed' }),
};

test("a seedbed entry of another garden is read from that garden's seedbed, once", async () => {
  globalThis.__fixture = workspaceFixture({ seedbedEvents: [{ ...sown, gardenId: 'other' }] });
  await render(h(m.I18nProvider, { locale: 'en' }, h(m.ShownStatePreview, { shownState: sowing })));
  const shown = document.querySelector('section[aria-label="Read-only preview"]');
  assert.doesNotMatch(shown.textContent, /Could not load the recorded seedbed|Loading garden arrangement/);
  assert.match(shown.textContent, /Leek/);
  assert.equal(globalThis.__fixture.seedbedReads, 1);
});

test('a seedbed entry of the garden shown reads no seedbed of its own', async () => {
  globalThis.__fixture = workspaceFixture({});
  await render(
    h(m.I18nProvider, { locale: 'en' }, h(m.ShownStatePreview, { shownState: sowing, seedbedEvents: [sown] })),
  );
  const shown = document.querySelector('section[aria-label="Read-only preview"]');
  assert.match(shown.textContent, /Leek/);
  assert.equal(globalThis.__fixture.seedbedReads, undefined);
});

test('completed work of a bed that is gone names the bed as removed', async () => {
  const done = activity({ bedId: 'gone', status: 'completed', completedDate: '2026-04-02' });
  const shown = await preview({ kind: 'work', date: '2026-04-02', activity: done });
  assert.match(shown.textContent, /Removed bed/);
  assert.doesNotMatch(shown.textContent, /Whole garden/);
});

test('a seedbed entry whose record is gone says so, not that its load failed', async () => {
  globalThis.__fixture = workspaceFixture({});
  await render(h(m.I18nProvider, { locale: 'en' }, h(m.ShownStatePreview, { shownState: sowing, seedbedEvents: [] })));
  const shown = document.querySelector('section[aria-label="Read-only preview"]');
  assert.match(shown.textContent, /The seedbed record of this activity is no longer there\./);
});

test('a seedbed entry of another garden says the seedbed is loading', async () => {
  let answer;
  globalThis.__fixture = workspaceFixture({
    seedbedLoad: () =>
      new Promise((resolve) => {
        answer = resolve;
      }),
  });
  await render(h(m.I18nProvider, { locale: 'en' }, h(m.ShownStatePreview, { shownState: sowing })));
  const shown = document.querySelector('section[aria-label="Read-only preview"]');
  assert.match(shown.textContent, /Loading the seedbed…/);
  await act(async () => answer());
});

test('a seedbed entry missing from an old copy is no longer there only once the read says so', async () => {
  let answer;
  const waiting = () => new Promise((resolve, reject) => (answer = { resolve, reject }));
  globalThis.__fixture = workspaceFixture({ seedbedEvents: [] });
  queries().setQueryData(['garden', 'other', 'seedbed'], [], { updatedAt: 1 });
  globalThis.__fixture.seedbedLoad = waiting;
  await render(h(m.I18nProvider, { locale: 'en' }, h(m.ShownStatePreview, { shownState: sowing })));
  const shown = () => document.querySelector('section[aria-label="Read-only preview"]').textContent;
  assert.match(shown(), /Loading the seedbed…/);
  await act(async () => answer.reject(new Error('Refused')));
  assert.match(shown(), /Could not load the recorded seedbed\./);
});
