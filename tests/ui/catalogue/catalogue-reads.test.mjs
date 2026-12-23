/*
 * How often a Refresh or a save of the catalogue asks for the administrator flag and the plants.
 * The screens read the catalogue's queries in the order the app mounts them: the translations
 * first, as every screen shows catalogue names, then the flag and the plants of the catalogue page.
 */

import assert from 'node:assert/strict';
import { after, afterEach, test } from 'node:test';

import { QueryObserver } from '@tanstack/react-query';

import { cleanupModules, loadModule } from '../../support/loader.mjs';
import { catalogueFixture } from '../../support/stand-ins/fixtureBuilders.ts';
import { standInPlugin } from '../../support/stand-ins/plugin.mjs';
import { fixture } from '../../support/ui/catalogue.mjs';

const {
  administratorQuery,
  catalogueSaved,
  fetchWithPlantCatalogue,
  mulchRead,
  plantCatalogueQuery,
  referenceRead,
  reloadCatalogue,
  translationsQuery,
} = await loadModule('src/features/catalogue/api/queries.ts', 'catalogue-queries', { plugins: [standInPlugin()] });

const { createQueryClient } = await loadModule('src/app/queryClient.ts', 'query-client');

after(cleanupModules);

const stops = [];
let client;

afterEach(() => {
  for (const stop of stops.splice(0)) stop();
  client?.clear();
});

// Lets the answers arrive.
const settle = () => new Promise((resolve) => setTimeout(resolve, 10));

// A store with the catalogue page's reads on screen, in the order the app mounts them.
async function onScreen() {
  globalThis.__fixture = catalogueFixture(fixture());
  client = createQueryClient({ retries: false });
  for (const query of [translationsQuery, administratorQuery, plantCatalogueQuery])
    stops.push(new QueryObserver(client, query).subscribe(() => {}));
  await settle();
  globalThis.__fixture.reads.length = 0;
}

const flagReads = () => globalThis.__fixture.reads.filter((name) => name === 'administrator').length;

test('a Refresh of the catalogue asks for the administrator flag once', async () => {
  await onScreen();
  await reloadCatalogue(client);
  assert.equal(flagReads(), 1);
});

test('a catalogue save asks for the administrator flag once', async () => {
  await onScreen();
  await catalogueSaved(client);
  assert.equal(flagReads(), 1);
});

test('the reference data takes the plant catalogue from its query, which is read once', async () => {
  globalThis.__fixture = catalogueFixture(fixture());
  client = createQueryClient({ retries: false });
  // The crop editor's reference data, with the Crops list on screen.
  for (const query of [referenceRead.rows, plantCatalogueQuery])
    stops.push(new QueryObserver(client, query).subscribe(() => {}));
  await settle();
  assert.equal(globalThis.__fixture.reads.filter((name) => name === 'plants').length, 1);
  const reference = await fetchWithPlantCatalogue(client, referenceRead);
  assert.equal(reference.plantCatalogue, client.getQueryData(plantCatalogueQuery.queryKey));
});

test('a catalogue save asks for the plants once, also when the reads that use them came first', async () => {
  globalThis.__fixture = catalogueFixture(fixture());
  client = createQueryClient({ retries: false });
  // The planner's reference data and the bed editor's mulch materials, then the Crops list.
  for (const query of [administratorQuery, referenceRead.rows, mulchRead.rows, plantCatalogueQuery])
    stops.push(new QueryObserver(client, query).subscribe(() => {}));
  await settle();
  globalThis.__fixture.reads.length = 0;
  await catalogueSaved(client);
  assert.equal(globalThis.__fixture.reads.filter((name) => name === 'plants').length, 1);
});
