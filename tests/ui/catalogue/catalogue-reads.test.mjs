/*
 * How often a Refresh or a save of the catalogue asks for the administrator flag. The screens
 * read the catalogue's queries in the order the app mounts them: the translations first, as
 * every screen shows catalogue names, then the flag and the plants of the catalogue page.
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
  mulchQuery,
  plantsQuery,
  referenceQuery,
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
  for (const query of [translationsQuery, administratorQuery, plantsQuery])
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

test('the reference read takes the plant catalogue from its query, which is read once', async () => {
  globalThis.__fixture = catalogueFixture(fixture());
  client = createQueryClient({ retries: false });
  // The crop editor's two reads.
  for (const query of [referenceQuery, plantsQuery]) stops.push(new QueryObserver(client, query).subscribe(() => {}));
  await settle();
  assert.equal(globalThis.__fixture.reads.filter((name) => name === 'plants').length, 1);
  assert.equal(client.getQueryData(referenceQuery.queryKey).plants, client.getQueryData(plantsQuery.queryKey));
});

test(
  'a catalogue save asks for the plants once, also when the reads that use them came first',
  { todo: 'red: the reference data and the mulch materials start a read of the plants (Stage 6)' },
  async () => {
    globalThis.__fixture = catalogueFixture(fixture());
    client = createQueryClient({ retries: false });
    // The planner's reference data and the bed editor's mulch materials, then the Crops list.
    for (const query of [administratorQuery, referenceQuery, mulchQuery, plantsQuery])
      stops.push(new QueryObserver(client, query).subscribe(() => {}));
    await settle();
    globalThis.__fixture.reads.length = 0;
    await catalogueSaved(client);
    assert.equal(globalThis.__fixture.reads.filter((name) => name === 'plants').length, 1);
  },
);
