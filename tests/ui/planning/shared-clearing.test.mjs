/*
 * Work on several areas of a bed as one card in the plan of a draft: the plants that go from them,
 * and the ground a layout prepares area by area, with the dressing each group of areas asks for.
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { patternArea, patternPlan } from '../../support/fixtures/patterns.mjs';
import { settle } from '../../support/ui/work-calendar.mjs';
import {
  act,
  activityGroups,
  activityRow,
  change,
  choosePlanDate,
  click,
  currentForm,
  draft,
  editDraft,
  emulatePhone,
  f,
  field,
  garden,
  open,
  record,
  rowButton,
  tick,
} from '../../support/ui/workspace.mjs';

const ids = ['a', 'b', 'c', 'd'];

// One row of three plants in each area, one area under the other.
const planted = (id, values = {}) => {
  const place = { id, xCm: 0, yCm: ids.indexOf(id) * 40, widthCm: 50, lengthCm: 40, rowCount: 1 };
  const area = patternArea('single', { ...place, ...values });
  return {
    ...area,
    pattern: { ...area.pattern, crop: { ...area.pattern.crop, id: `crop-${id}`, name: `Crop ${id}` } },
  };
};

const bedOf = (...areas) => ({ ...garden.beds[0], areaPlan: patternPlan(...areas) });
const bed = bedOf();
const bounds = ({ xCm, yCm, widthCm, lengthCm }) => ({ xCm, yCm, widthCm, lengthCm });

const ground = (area) => ({
  type: 'layout',
  bedId: bed.id,
  areaId: area.id,
  changes: [{ facet: 'area', bed: bed.id, area: area.id, before: null, after: bounds(area) }],
});

// The recorded bed has four planted areas. The draft takes a plant from the first, empties the second
// and puts two new areas where the last two were.
function cleared() {
  const [first] = ['0:0:0'];
  const added = [planted('n', { yCm: 80 }), planted('m', { yCm: 120 })];
  const { id: _id, name: _name, xCm: _x, yCm: _y, widthCm: _w, lengthCm: _l, mulch: _mulch, ...crop } = planted('a');
  const emptied = { ...bounds(planted('b')), id: 'b', name: '', kind: 'unplanted', purpose: 'crop', mulch: [] };
  const next = bedOf(planted('a', { removedPlantPositions: [first] }), { ...emptied, prepared: true }, ...added);
  const plantsOut = (area, values = {}) => ({
    type: 'planting',
    bedId: bed.id,
    areaId: area,
    changes: [{ facet: 'crop', bed: bed.id, area, before: { kind: 'rows' }, after: null, ...values }],
  });
  const some = { facet: 'plant-removal', bed: bed.id, area: 'a', positions: [first], before: crop, after: crop };
  return {
    drafts: [draft('draft-a', 'Autumn', { ...garden, beds: [next] })],
    records: [record('existing', '2026-01-01', { ...garden, beds: [bedOf(...ids.map((id) => planted(id)))] })],
    activityProposals: [
      ...added.map(ground),
      { type: 'planting', bedId: bed.id, areaId: 'a', changes: [some] },
      plantsOut('b'),
      plantsOut('c', { leaves: true }),
      plantsOut('d', { leaves: true }),
    ],
  };
}

async function openPlan(t, fixture = cleared()) {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  await open(fixture);
  await editDraft();
  await click('Plan draft');
  await settle();
}

const titles = () =>
  [...activityGroups()[0].querySelectorAll('li fieldset[id] > legend')].map((legend) => legend.textContent);

const press = (row, label) => act(async () => rowButton(row, label).click());

test('the plants that go from a bed are one card, which says area by area what to take out', async (t) => {
  await openPlan(t);
  assert.deepEqual(titles(), ['Remove the plants · Areas 1–4', 'Layout work']);
  const text = activityRow('Remove the plants').textContent;
  assert.match(text, /Take 1 plant out of Herbs · Area 1 \(Crop a\)\. The others stay\./);
  assert.match(text, /Take all the plants out of Herbs · Area 2 \(Crop b\)\./);
  assert.match(text, /Take all the plants out of Herbs · Area 3 \(Crop c\), as numbered until now\./);
  assert.match(text, /Take all the plants out of Herbs · Area 4 \(Crop d\), as numbered until now\./);
  await choosePlanDate(activityRow('Remove the plants'), '2026-03-12');
  await press(activityRow('Remove the plants'), 'Schedule');
  const { details } = f().planWrites[0];
  assert.deepEqual(
    [details.activityType, details.areaId, details.areaIds, details.plantRemoval],
    ['planting', undefined, ['a', 'b', 'c', 'd'], true],
  );
  const [planned] = f().activities.filter(({ status }) => status === 'planned');
  assert.deepEqual(
    planned.activityChanges.map(({ area, facet }) => [area, facet]),
    [
      ['a', 'plant-removal'],
      ['b', 'crop'],
      ['c', 'crop'],
      ['d', 'crop'],
    ],
  );
  // Planned, it is not proposed again, whole or area by area.
  assert.deepEqual(titles(), ['Layout work']);
});

test('the ground of several areas is one card with their dressing, which waits for the plants to go', async (t) => {
  await openPlan(t);
  const layout = () => activityRow('Layout work');
  assert.match(layout().textContent, /Prepare areas 3 and 4 of Herbs\./);
  assert.match(layout().querySelector('[aria-label="Base dressing"]').textContent, /areas 3 and 4/);
  assert.equal(rowButton(layout(), 'Record done').disabled, true);
  assert.match(layout().textContent, /An area that goes still holds plants or mulch here/);
  await choosePlanDate(layout(), '2026-03-14');
  await press(layout(), 'Schedule');
  const { details } = f().planWrites[0];
  assert.deepEqual([details.activityType, details.areaId, details.areaIds], ['layout', undefined, ['n', 'm']]);
  assert.equal('plantRemoval' in details, false);
});

test('recorded together, the plants go before the ground is laid out', async (t) => {
  await openPlan(t);
  await tick('Select all (2)');
  await click('Record selected');
  await click('Record 2 activities');
  await change(field('Date'), '2026-03-01');
  await tick('I confirm all this work is done');
  await click('Record 2 activities');
  const done = f().activities.filter(({ status }) => status === 'completed');
  // Saved, a title holds the mark of the numbers, and the work keeps the numbers.
  assert.deepEqual(
    done.map(({ title, areaNumbers }) => [title, areaNumbers]),
    [
      ['Remove the plants · Areas {#}', '1–4'],
      ['Layout work', undefined],
    ],
  );
});

test('on a phone the plants that go from a bed are scheduled as one activity, for all their areas', async (t) => {
  t.after(emulatePhone());
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  await open(cleared());
  // A phone has the drafts in a page of their own.
  await click('Drafts');
  await click('Go to draft');
  await click('Plan draft');
  await settle();
  assert.deepEqual(titles(), ['Remove the plants · Areas 1–4', 'Layout work']);
  await choosePlanDate(activityRow('Remove the plants'), '2026-03-12');
  await press(activityRow('Remove the plants'), 'Schedule');
  assert.deepEqual(f().planWrites[0].details.areaIds, ['a', 'b', 'c', 'd']);
  assert.deepEqual(titles(), ['Layout work']);
});

test('in Italian work on several areas says what to do in each, one plant or all of them, with the numbers in words', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  await open({ ...cleared(), locale: 'it' });
  await editDraft('draft-a', 'Vai alla bozza');
  await click('Pianifica bozza');
  await settle();
  const said = currentForm().textContent;
  assert.match(said, /Rimuovi le piante · Aree 1–4/);
  assert.match(said, /Togli 1 pianta da Herbs · Area 1 \(Crop a\)\. Le altre restano\./);
  assert.match(said, /Rimuovi tutte le piante da Herbs · Area 2 \(Crop b\)\./);
  assert.match(said, /Prepara le aree 3 e 4 di Herbs\./);
});
