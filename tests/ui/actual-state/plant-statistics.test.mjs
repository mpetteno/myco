/* The plant statistics of a garden, bed or area: each crop named once, over its cultivars. */

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { editorFixturePlugin } from '../../support/editor.mjs';
import { cleanupModules, loadModule } from '../../support/loader.mjs';
import { workspaceFixture } from '../../support/stand-ins/fixtureBuilders.ts';
import { createElement as h, render } from '../../support/ui/dom.mjs';

const m = await loadModule('tests/ui/actual-state/plant-statistics-modules.ts', 'plant-statistics', {
  plugins: [editorFixturePlugin()],
  external: ['react', 'react-dom', 'react/jsx-runtime'],
});

after(cleanupModules);

const counts = {
  sown: 0,
  transplanted: 6,
  harvested: 0,
  dead: 0,
  finished: 0,
  picked: 0,
  weightGrams: 0,
  sharedWeightGrams: null,
};

const planted = (id, name, cultivarName) => ({
  ...counts,
  crop: {
    id,
    name,
    typeVersion: 1,
    ...(cultivarName && { cultivarId: cultivarName, cultivarName, cultivarVersion: 1 }),
  },
});

test('the statistics name each crop once, over its cultivars', async () => {
  globalThis.__fixture = workspaceFixture();
  const crops = [
    planted('tomato', 'Tomato', 'Roma'),
    planted('basil', 'Basil'),
    planted('tomato', 'Tomato', 'Datterino'),
  ];
  await render(
    h(
      m.I18nProvider,
      { locale: 'en' },
      h(m.PlantStatistics, { statistics: { totals: counts, crops }, incomplete: false }),
    ),
  );
  assert.deepEqual(
    [...document.querySelectorAll('h4, h5')].map(({ tagName, textContent }) => `${tagName} ${textContent}`),
    ['H4 Basil', 'H4 Tomato', 'H5 Datterino', 'H5 Roma'],
  );
});

test('in Italian, the statistics write a weight of thousands of grams as Italian does', async () => {
  globalThis.__fixture = workspaceFixture();
  const totals = { ...counts, weightGrams: 12500 };
  const crops = [{ ...planted('tomato', 'Tomato'), weightGrams: 12500 }];
  await render(
    h(m.I18nProvider, { locale: 'it' }, h(m.PlantStatistics, { statistics: { totals, crops }, incomplete: false })),
  );
  const weight = [...document.querySelectorAll('dt')].find((term) => term.textContent === 'Peso del raccolto');
  assert.equal(weight.nextElementSibling.textContent, '12.500 g');
});
