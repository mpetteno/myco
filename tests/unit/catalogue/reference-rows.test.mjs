/*
 * How the reference editor's list words its rows: a calendar profile's name and notes in the
 * reader's language, a coverage row titled by its profile and country, a search over the
 * words shown, and the cultivars of one crop.
 */

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';

const rows = await loadModule('src/features/catalogue/reference/utils/referenceRows.ts', 'reference-rows');
const text = await loadModule('src/domain/catalogue/catalogueTranslation.ts', 'reference-rows-text');
after(cleanupModules);

const profile = { id: 'central', version: 2, name: 'Central Italy', code: 'central', notes: 'Mild winters' };

const coverage = {
  id: 'lombardy',
  version: 1,
  calendar_profile_id: 'central',
  country_code: 'IT',
  region_code: 'IT-25',
};

const data = {
  calendar_profiles: [profile],
  calendar_coverage: [coverage],
  plantCatalogue: { crops: [], cultivars: [] },
};

const display = text.catalogueText(
  {
    entries: [],
    translations: [
      {
        entity: 'calendar_profiles',
        entry_id: 'central',
        locale: 'it',
        version: 1,
        source_version: 2,
        source_fields: { name: 'Central Italy', notes: 'Mild winters' },
        fields: { name: 'Italia centrale', notes: 'Inverni miti' },
      },
    ],
  },
  'it',
);

const view = (section) => ({ references: data, section, t: (key) => key, display, locale: 'it' });

test('a calendar profile is titled and searched by its name and notes in the reader’s language', () => {
  assert.equal(rows.referenceRowTitle(view('calendar_profiles'), profile), 'Italia centrale');
  assert.deepEqual(rows.visibleReferenceRows(view('calendar_profiles'), 'inverni'), [profile]);
  assert.deepEqual(rows.visibleReferenceRows(view('calendar_profiles'), 'Mild'), []);
});

test('a coverage row is titled by its profile’s name and its country', () => {
  assert.equal(rows.referenceRowTitle(view('calendar_coverage'), coverage), 'Italia centrale · catalogue.option.IT');
  assert.deepEqual(rows.visibleReferenceRows(view('calendar_coverage'), 'centrale'), [coverage]);
});

test('the cultivars are narrowed to those of a crop, together with the search; a crop that is gone narrows nothing', () => {
  const crop = (id, name) => ({ id, name, version: 1, familyId: 'family' });
  const cultivar = (id, name, cropId) => ({ id, name, cropId, version: 1, notes: '' });
  const cultivars = {
    references: {
      ...data,
      plantCatalogue: {
        crops: [crop('tomato', 'Tomato'), crop('melon', 'Melon')],
        cultivars: [
          cultivar('cherry', 'Cherry', 'tomato'),
          { ...cultivar('roma', 'Roma', 'tomato'), formats: ['Grafted', 'F1'] },
          cultivar('gaul', 'Gaul', 'melon'),
        ],
      },
    },
    section: 'plant_cultivars',
    t: (key) => key,
    display,
    locale: 'it',
  };
  const names = (search, cropId) => rows.visibleReferenceRows(cultivars, search, cropId).map((row) => row.name);
  assert.deepEqual(names('', 'tomato'), ['Cherry', 'Roma']);
  assert.deepEqual(names('ro', 'tomato'), ['Roma']);
  assert.deepEqual(names('ro', 'melon'), []);
  assert.deepEqual(names('', ''), ['Cherry', 'Gaul', 'Roma']);
  assert.deepEqual(names('', 'removed'), ['Cherry', 'Gaul', 'Roma']);
  // The search reads a cultivar's formats too, as words and not as a list's notation.
  assert.deepEqual(names('grafted, f1', ''), ['Roma']);
  assert.deepEqual(names('[', ''), []);
});
