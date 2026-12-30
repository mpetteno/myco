/*
 * Dividing a planting that was done all at once into turns, from the plan of its draft: what the
 * question shows, what stays done, what is to do again, and what stops it.
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { patternArea, patternPlan } from '../../support/fixtures/patterns.mjs';
import { shownAsPage } from '../../support/ui/dom.mjs';
import {
  act,
  click,
  change,
  currentForm,
  editDraft,
  emulatePhone,
  escape,
  f,
  open,
  openDialogs,
  record,
  rowButton,
  transplantReadinessFixture,
} from '../../support/ui/workspace.mjs';

const card = () =>
  [...document.querySelectorAll('details[data-draft-activity-card]')].find((item) =>
    /^(Transplant|Trapianto)/.test(item.querySelector(':scope > summary').textContent),
  );

const dialog = () => document.querySelector('dialog[open]');
const turns = () => [...card().querySelectorAll('section[aria-label="Turns"] ol > li')];

const confirm = (label = 'Divide into turns') =>
  act(async () => [...dialog().querySelectorAll('button')].find((item) => item.textContent === label).click());

/* Twenty plants, all put in on April 4 as one planting of the draft. */
function planted({ succession } = {}) {
  const fixture = transplantReadinessFixture();
  const area = patternArea('single', { lengthCm: 125, rowCount: 5 });
  const bed = { ...fixture.bed, lengthCm: 150, areaPlan: patternPlan(area) };
  const garden = { ...fixture.garden, beds: [bed] };
  Object.assign(fixture.drafts[0].document, {
    beds: [{ ...bed, areaPlan: patternPlan({ ...area, ...(succession && { succession }) }) }],
    seedbed: { links: [], manual: [] },
  });
  fixture.references.plant_guidance.at(-1).succession_days = 14;
  const activity = {
    id: 'lettuce',
    gardenId: garden.id,
    bedId: bed.id,
    areaId: area.id,
    status: 'completed',
    sourceDraftId: 'draft-a',
    plannedSourceVersion: 1,
    activityType: 'planting',
    title: 'Transplant · Type A · Area 1',
    notes: '',
    version: 2,
    order: 1,
    plannedDate: '2026-04-04',
    completedDate: '2026-04-04',
    completionRecordId: 'planted',
    recordsLayout: true,
    activityChanges: [{ facet: 'crop', bed: bed.id, area: area.id, before: null, after: { pattern: area.pattern } }],
    workItems: [
      { id: `auto:planting:${area.id}:0`, text: 'Plant the 20 plants', done: false },
      { id: 'water', text: 'Water well', done: true },
    ],
  };
  return {
    ...fixture,
    garden,
    activityProposals: [],
    activities: [activity],
    records: [{ ...record('planted', '2026-04-04', garden), kind: 'bed', bedId: bed.id }],
  };
}

async function openPlan(t, fixture = planted(), press = 'Divide into turns') {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-04-09T10:00:00Z') });
  await open(fixture);
  await editDraft();
  await click('Plan draft');
  if (press) await click(press);
}

// What the review proposes once the later turns are out of the ground: the planting of the area.
const proposeAgain = () => {
  const [{ activityChanges, bedId, areaId }] = f().activities;
  f().activityProposals = [{ type: 'planting', bedId, areaId, changes: activityChanges }];
};

test('a planting is divided into turns: the first stays done on its day, the others are to do', async (t) => {
  await openPlan(t);
  assert.match(dialog().textContent, /Transplant · Type A · Area 1 · Apr 4, 2026/);
  assert.match(dialog().textContent, /20 plants in 3 turns: 7, 7, 6/, 'the turns and days of the catalogue');
  proposeAgain();
  await confirm();
  assert.equal(dialog(), null);

  const [area] = f().drafts[0].document.beds[0].areaPlan.areas;
  assert.equal(area.succession.turns, 3);
  assert.equal(f().drafts[0].document.seedbed.links.length, 1, 'its crop is transplanted');
  const [{ positions, title, workItems, version }] = f().splitWrites;
  assert.equal(version, 2);
  assert.equal(positions.length, 7);
  assert.equal(title, 'Transplant · Type A · Area {#} · turn 1 of 3', 'saved with the mark of the area number');
  assert.deepEqual(
    workItems.map(({ text, done }) => [/ · Area \{#\}: turn 1 of 3/.test(text) || text, done]),
    [
      [true, false],
      ['Water well', true],
    ],
    'the line of the whole planting is that of its first turn, and the others stay',
  );
  assert.match(currentForm().textContent, /is now the first turn: the others are in the work to do/);

  await act(async () => card().querySelector(':scope > summary').click());
  assert.deepEqual(
    turns().map((turn) => /^Turn \d of 3 · \d plants( · Completed)?/.exec(turn.textContent)[0]),
    ['Turn 1 of 3 · 7 plants · Completed', 'Turn 2 of 3 · 7 plants', 'Turn 3 of 3 · 6 plants'],
  );
});

// The planting of an area that already has turns written in it: four, three weeks apart.
const withTurns = () => planted({ succession: { turns: 4, intervalDays: 21 } });

test('the turns and the days written in the area are proposed first', async (t) => {
  await openPlan(t, withTurns());
  assert.match(dialog().textContent, /20 plants in 4 turns: 5, 5, 5, 5/);
  assert.equal(document.querySelector('#planting-turn-days').value, '21');
});

test('one turn divides nothing', async (t) => {
  await openPlan(t, withTurns());
  await change(document.querySelector('#planting-turns'), '1');
  await confirm();
  assert.equal(f().splitWrites, undefined, 'one turn divides nothing');
});

test('a planting is divided into the turns chosen in the question', async (t) => {
  await openPlan(t, withTurns());
  await change(document.querySelector('#planting-turns'), '2');
  await click('Lay the turns the other way');
  proposeAgain();
  await confirm();
  assert.equal(f().splitWrites[0].positions.length, 10);
  assert.equal(f().draftWrites.length, 1);
});

test('a refused division says why and leaves the planting whole', async (t) => {
  await openPlan(t);
  f().failing('split', { code: 'P4527', details: JSON.stringify({ title: 'Harvest', date: '2026-04-08' }) });
  await confirm();
  assert.match(dialog().querySelector('[role="alert"]').textContent, /“Harvest” \(Apr 8, 2026\)/);
  assert.equal(f().activities[0].activityType, 'planting');
  assert.equal(f().activities[0].completedTransplantPositions, undefined);
});

test('a division whose answer was lost is asked again and divides once', async (t) => {
  await openPlan(t);
  proposeAgain();
  f().losing('splitPlanting');
  await confirm();
  assert.ok(dialog().querySelector('[role="alert"]'), 'the question stays and says it failed');
  await confirm();
  assert.equal(dialog(), null);
  const [first, again] = f().splitWrites;
  assert.equal(again.request, first.request, 'the same request is sent again');
  assert.equal(f().activities[0].version, 3, 'divided once');
  assert.equal(f().records[0].version, 2);
  assert.equal(f().records[0].title, 'Transplant · Type A · Area {#} · turn 1 of 3');
  assert.equal(f().records[0].scene.beds[0].areaPlan.areas[0].occupiedPlantPositions.length, 7);
});

test('the question closed with its turns changed asks first, and Stay keeps them', async (t) => {
  await openPlan(t);
  await change(document.querySelector('#planting-turns'), '2');
  await escape();
  assert.deepEqual(openDialogs(), ['Divide into turns', 'Unsaved changes']);
  await click('Stay');
  assert.deepEqual(openDialogs(), ['Divide into turns']);
  assert.equal(document.querySelector('#planting-turns').value, '2');
  assert.equal(f().splitWrites, undefined);
});

test('the question closed as it opened asks nothing', async (t) => {
  await openPlan(t);
  await escape();
  assert.deepEqual(openDialogs(), []);
  assert.equal(f().splitWrites, undefined);
});

test('only a planting done all at once can be divided', async (t) => {
  const fixture = planted();
  fixture.activities[0].completedTransplantPositions = ['0:0:0', '1:0:0'];
  await openPlan(t, fixture, '');
  assert.equal(rowButton(currentForm(), 'Divide into turns'), undefined);
  assert.ok(rowButton(currentForm(), 'Undo activity'));
});

test('it is in Italian, on a phone too', async (t) => {
  t.after(emulatePhone());
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-04-09T10:00:00Z') });
  await open({ ...planted(), locale: 'it' });
  await click('Bozze');
  await click('Vai alla bozza');
  await click('Pianifica bozza');
  await click('Dividi in turni');
  assert.ok(shownAsPage(dialog()), 'the question fills a phone');
  assert.match(dialog().textContent, /resta fatto nel suo giorno con le piante del primo turno/);
  proposeAgain();
  await confirm('Dividi in turni');
  assert.match(currentForm().textContent, /ora è il primo turno: gli altri sono fra i lavori da fare/);
});
