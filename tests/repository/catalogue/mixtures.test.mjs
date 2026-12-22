import assert from 'node:assert/strict';
import { test, after } from 'node:test';

import { functionRow } from '../../support/fixtures/function-rows.mjs';
import { cleanupModules, loadModule } from '../../support/loader.mjs';
import { cappedTables, fakeSupabase } from '../../support/supabase-client.mjs';
const repo = await loadModule('tests/repository/catalogue/mixture-modules.ts', 'mixture-repository');
after(cleanupModules);

const details = {
  name: ' Cover mix ',
  notes: ' Notes ',
  components: [{ cropId: 'crop', cultivarId: null, percentage: 100 }],
};

test('mixtures load crop/cultivar components in composition order and save atomically with the parent revision', async () => {
  fakeSupabase(({ url }) => ({
    data: url.pathname.endsWith('seed_mixtures')
      ? [{ id: 'mix', name: 'Mix', notes: '', version: 4 }]
      : [{ id: 'component', mixture_id: 'mix', crop_id: 'crop', cultivar_id: 'cultivar', weight_percent: '100' }],
  }));
  const mixtures = await repo.loadSeedMixtures();
  assert.equal(mixtures[0].version, 4);
  assert.deepEqual(mixtures[0].components, [{ cropId: 'crop', cultivarId: 'cultivar', percentage: 100 }]);
  const { requests } = fakeSupabase(() => ({ data: functionRow('seed_mixtures', { id: 'mix', version: 5 }) }));
  assert.equal(await repo.saveSeedMixture(details, { id: 'mix', version: 4 }), 'mix');
  assert.equal(requests.length, 1);
  assert.equal(requests[0].url.pathname, '/rest/v1/rpc/save_seed_mixture');
  assert.deepEqual(requests[0].body, {
    p_mixture_id: 'mix',
    p_expected_version: 4,
    p_details: { name: 'Cover mix', notes: 'Notes' },
    p_components: [{ crop_id: 'crop', cultivar_id: null, weight_percent: 100 }],
  });
});

const createdMixture = { todo: 'red: a new mixture is saved under its id and answers the mixture (Stage 6zg)' };

test(
  'a new mixture is saved under the id the app gives it and answers the mixture as sent',
  createdMixture,
  async () => {
    const row = functionRow('seed_mixtures', { id: 'mix-new', name: 'Cover mix', notes: 'Notes', version: 1 });
    const { requests } = fakeSupabase(() => ({ data: row }));
    const saved = await repo.saveSeedMixture(details, undefined, 'mix-new');
    assert.equal(requests[0].body.p_mixture_id, 'mix-new');
    assert.equal(requests[0].body.p_expected_version, null);
    assert.deepEqual(saved, {
      id: 'mix-new',
      name: 'Cover mix',
      notes: 'Notes',
      version: 1,
      components: details.components,
    });
  },
);

test('invalid totals make no request; conflicts, revoked permissions and missing data surface to the form', async () => {
  const { requests } = fakeSupabase(() => ({ data: null }));
  await assert.rejects(
    repo.saveSeedMixture({ ...details, components: [{ ...details.components[0], percentage: 80 }] }),
    /100%/,
  );
  assert.equal(requests.length, 0);
  for (const [code, message] of [
    ['42501', /administrators/],
    ['40001', /changed/],
    ['23503', /no longer available/],
  ]) {
    fakeSupabase(() => ({ data: { code }, status: 400 }));
    await assert.rejects(repo.saveSeedMixture(details), message);
  }
});

test('mixtures keep every component past the 1,000 rows of one answer', async () => {
  const components = Array.from({ length: 1001 }, (_, index) => ({
    id: `component-${index}`,
    mixture_id: index < 1000 ? 'first' : 'last',
    crop_id: 'crop',
    cultivar_id: null,
    weight_percent: '100',
  }));
  fakeSupabase(
    cappedTables({
      seed_mixtures: [
        { id: 'first', name: 'First', notes: '', version: 1 },
        { id: 'last', name: 'Last', notes: '', version: 1 },
      ],
      seed_mixture_components: components,
    }),
  );
  const mixtures = await repo.loadSeedMixtures();
  assert.equal(mixtures.find((mixture) => mixture.id === 'last').components.length, 1);
});
