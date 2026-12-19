import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { after, test } from 'node:test';

import { cleanupModules, loadModule, moduleDirectory as directory } from '../../support/loader.mjs';
import { catalogueFixture } from '../../support/stand-ins/fixtureBuilders.ts';
import { standInPlugin } from '../../support/stand-ins/plugin.mjs';
import { act, createElement, createRoot, setRoot, unmount } from '../../support/ui/dom.mjs';

const entry = join(directory, 'plan-view-storage.ts');

writeFileSync(
  entry,
  [
    `export {usePlanView} from ${JSON.stringify(resolve('src/features/planning/hooks/usePlanView.ts'))}`,
    `export {writeDraftPlan} from ${JSON.stringify(resolve('src/features/planning/utils/draftPlanStorage.ts'))}`,
    `export {activityKey} from ${JSON.stringify(resolve('src/domain/activities/draftActivityPlan.ts'))}`,
    `export {I18nProvider} from ${JSON.stringify(resolve('src/shared/i18n/I18nProvider.tsx'))}`,
  ].join('\n'),
);

const { usePlanView, writeDraftPlan, activityKey, I18nProvider } = await loadModule(entry, 'plan-view-storage', {
  // The view reads the references and catalogue names: those reads are answered "none".
  plugins: [standInPlugin(['translationRepository', 'catalogueRepository', 'referenceRepository'])],
  external: ['react', 'react/jsx-runtime', 'react-dom'],
});

after(cleanupModules);

const garden = { id: 'garden', version: 3, name: 'Garden', dimensions: { widthCm: 500, lengthCm: 300 }, beds: [] };
const review = { base: { beds: [] }, related: [], transplantReservations: [], proposals: [], recorded: false };
const source = { draftId: 'draft', version: 3, title: 'Spring', garden };
const focused = { type: 'other', bedId: 'bed-a', changes: [] };
const other = { type: 'other', bedId: 'bed-b', changes: [] };

const row = (id, details) => ({
  id,
  activityType: 'other',
  title: id,
  notes: '',
  plannedDate: '',
  ...details,
});

const plan = {
  userId: 'owner',
  garden,
  activityFocus: activityKey(focused),
  stagedRemovals: [],
  source,
  review,
  context: { source, review, proposals: [focused, other] },
  proposals: [focused, other],
  seedbedChanges: new Map(),
  rows: [row('focused', { suggestion: focused, bedId: 'bed-a' })],
  removedLocalBatches: new Set(),
  overviewDefaults: new Map([[activityKey(other), row('other', { suggestion: other, bedId: 'bed-b' })]]),
  today: '2026-04-01',
  pending: false,
  refreshContext: undefined,
  reviewRefreshNeeded: false,
  seedbedEdited: false,
  focusedProposals: [focused],
};

const stored = row('other-stored', { activityKey: activityKey(other), bedId: 'bed-b', plannedDate: '2026-04-20' });

test('under a focus, the hidden activities follow what this browser keeps, as soon as it changes', async () => {
  globalThis.__fixture = catalogueFixture({});
  writeDraftPlan('owner', source, [stored]);
  let view;
  function Probe() {
    view = usePlanView(plan);
    return null;
  }
  const root = setRoot(createRoot(document.getElementById('root')));
  await act(async () => root.render(createElement(I18nProvider, { locale: 'en' }, createElement(Probe))));
  assert.deepEqual(
    view.hiddenRows.map((hidden) => [hidden.id, hidden.plannedDate]),
    [['other-stored', '2026-04-20']],
  );
  // What an unplan writes before its request, which may then fail and change nothing the view reads.
  await act(async () => writeDraftPlan('owner', source, []));
  assert.deepEqual(
    view.hiddenRows.map((hidden) => [hidden.id, hidden.plannedDate]),
    [['other', '']],
  );
  await unmount();
});
