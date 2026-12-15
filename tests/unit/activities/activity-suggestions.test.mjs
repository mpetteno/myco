import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { bed, patternArea, patternPlan } from '../../support/fixtures/patterns.mjs';
import { snapshot } from '../../support/fixtures/planting.mjs';
import { cleanupModules, loadModule } from '../../support/loader.mjs';

const { activitySuggestions } = await loadModule(
  'src/domain/activities/activitySuggestions.ts',
  'activity-suggestions',
);

const { transplantArea } = await loadModule('src/domain/activities/transplantPositions.ts', 'suggestion-positions');

after(cleanupModules);

const leek = { ...snapshot, id: 'leek', name: 'Leek' };
const leekPattern = { kind: 'single', plant: leek, plantSpacingCm: 30 };
const leekArea = patternArea('single', { id: 'rows-1', pattern: leekPattern });

const garden = ({ areas = [leekArea], links = [], version = 4 } = {}) => ({
  id: 'garden',
  version,
  name: 'Garden',
  dimensions: { widthCm: 500, lengthCm: 500 },
  beds: [{ ...bed, areaPlan: patternPlan(...areas) }],
  seedbed: { links, manual: [] },
});

const link = { bedId: bed.id, areaId: 'rows-1', cropKey: 'leek', transplantOnly: true };

const planting = {
  type: 'planting',
  bedId: bed.id,
  areaId: 'rows-1',
  changes: [{ facet: 'crop', bed: bed.id, area: 'rows-1', before: null, after: { pattern: leekPattern } }],
};

const review = (values = {}) => ({
  base: garden({ areas: [] }),
  baseId: 'record',
  baseVersion: 1,
  proposals: [planting],
  related: [],
  transplantReservations: [],
  ...values,
});

const types = (rows) => rows.map((row) => row.type);

test('a planting the seedbed does not feed is proposed as it is', () => {
  assert.deepEqual(activitySuggestions(garden(), review()), [planting]);
});

test('a planting fed by the seedbed becomes a transplant of its crop, and a manual sowing a sowing', () => {
  const draft = { ...garden({ links: [link] }), seedbed: { links: [link], manual: [{ plant: leek, seeds: 5 }] } };
  const [transplant, sowing, ...rest] = activitySuggestions(draft, review());
  assert.equal(transplant.type, 'transplant');
  assert.equal(transplant.transplantCropKey, 'leek');
  assert.deepEqual(
    transplant.changes.map((change) => change.facet),
    ['transplant-positions'],
  );
  assert.equal(sowing.type, 'seedbed_sowing');
  assert.deepEqual(
    sowing.seedbedPlan.map((line) => [line.plant.id, line.planned, line.sources]),
    [['leek', 5, []]],
  );
  assert.deepEqual(rest, []);
});

test('a crop gets a transplant while a position is free, and none once scheduled transplants reserve them all', () => {
  const draft = garden({ links: [link] });
  const positions = transplantArea(draft, planting).points.map((point) => point.positionId);
  const reserving = (reserved) =>
    review({
      transplantReservations: [
        {
          id: 'transplant',
          changes: [
            { facet: 'transplant-positions', bed: bed.id, area: 'rows-1', transplantBatch: { positions: reserved } },
          ],
        },
      ],
    });
  assert.deepEqual(types(activitySuggestions(draft, reserving(positions.slice(1)))), ['transplant']);
  assert.deepEqual(activitySuggestions(draft, reserving(positions)), []);
});

test('a change that a planned activity already makes is not proposed again', () => {
  const planned = {
    id: 'planned',
    title: 'Plant',
    date: '2026-04-01',
    status: 'planned',
    sourceVersion: 4,
    ...planting,
  };
  assert.deepEqual(activitySuggestions(garden(), review({ related: [planned] })), []);
});

test('a planting covered by a green manure cut done in this version of the garden is not proposed', () => {
  const cut = (sourceVersion) => ({
    id: 'cut',
    type: 'mulch',
    title: 'Cut',
    date: '2026-03-01',
    status: 'completed',
    sourceVersion,
    bedId: bed.id,
    areaId: 'rows-1',
    greenManureCut: { profile: 'autumn', sowingId: 'sowing' },
  });
  assert.deepEqual(activitySuggestions(garden(), review({ related: [cut(4)] })), []);
  assert.deepEqual(activitySuggestions(garden(), review({ related: [cut(3)] })), [planting]);
});

test('a sowing that a planned sowing already covers is not proposed again', () => {
  const draft = garden({ links: [link] });
  const [, sowing] = activitySuggestions(draft, review());
  const planned = { ...sowing, id: 'sowing', title: 'Sow', date: '2026-03-01', status: 'planned', sourceVersion: 4 };
  assert.deepEqual(types(activitySuggestions(draft, review({ related: [planned] }))), ['transplant']);
});
