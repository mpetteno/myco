/*
 * An area with several crops in the plan of a draft: each crop has its own planting method, its own
 * day and its own activity.
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { patternArea, patternPlan } from '../../support/fixtures/patterns.mjs';
import {
  act,
  button,
  canvasProps,
  change,
  choosePlanDate,
  click,
  currentForm,
  draft,
  editDraft,
  emulatePhone,
  f,
  garden,
  open,
  planCards,
  plantingProposalsFor,
  planRows,
  rowButton,
} from '../../support/ui/workspace.mjs';

const area = patternArea('alternating', { lengthCm: 100 });
const bed = { ...garden.beds[0], areaPlan: patternPlan(area) };

const link = (cropKey) => ({ bedId: bed.id, areaId: area.id, cropKey, transplantOnly: true });

// A draft whose area has two crops: those named are transplanted, the others sown in place.
function twoCrops(...transplanted) {
  const saved = draft('draft-a', 'Autumn', { ...garden, beds: [bed] });
  saved.document.seedbed = { links: transplanted.map(link), manual: [] };
  return { drafts: [saved], activityProposals: plantingProposalsFor };
}

async function openPlan(t, ...transplanted) {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  await open(twoCrops(...transplanted));
  await editDraft();
  await click('Plan draft');
}

const titles = () =>
  planCards('').map((card) => card.querySelector(':scope > summary > span > span').textContent.split(' · Area')[0]);

const linked = () => f().drafts[0].document.seedbed.links.map(({ cropKey }) => cropKey);
const press = (card, label) => act(async () => rowButton(card, label).click());
const sowingRow = (crop) => planRows().find((row) => row.querySelector('legend').textContent.includes(crop));

test('one crop of an area is switched to direct sowing while the other stays a transplant', async (t) => {
  await openPlan(t, 'crop-a', 'crop-b');
  assert.deepEqual(titles(), ['Transplant · Crop a', 'Transplant · Crop b']);
  await press(planCards('Transplant · Crop a')[0], 'Direct sowing');
  assert.deepEqual(linked(), ['crop-b']);
  assert.deepEqual(titles(), ['Direct sowing · Crop a', 'Transplant · Crop b']);
  assert.equal(document.activeElement, sowingRow('Crop a'));
  assert.equal(rowButton(sowingRow('Crop a'), 'Direct sowing').getAttribute('aria-pressed'), 'true');
  assert.match(sowingRow('Crop a').textContent, /Plant 4 Crop a plants in Herbs · Area 1/);
  assert.doesNotMatch(sowingRow('Crop a').textContent, /Crop b/);
});

test('a crop sown in place is switched back to a transplant, beside the other', async (t) => {
  await openPlan(t, 'crop-b');
  await press(sowingRow('Crop a'), 'Transplant');
  assert.deepEqual(linked().sort(), ['crop-a', 'crop-b']);
  assert.deepEqual(titles(), ['Transplant · Crop a', 'Transplant · Crop b']);
});

test('a crop switched to direct sowing in the bed editor has its sowing in the plan, the other its transplant', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  const saved = draft('draft-a', 'Autumn', { ...garden, beds: [bed] });
  saved.document.seedbed = { links: [link('crop-a'), link('crop-b')], manual: [] };
  await open({ drafts: [saved], activityProposals: plantingProposalsFor });
  await editDraft();
  await click('Select fixture bed');
  await click('Edit bed');
  await act(async () => canvasProps().selection.onSelect(area.id));
  await change(document.getElementById('pattern-method-a'), 'direct');
  assert.deepEqual(linked(), ['crop-b'], 'saved with the draft');
  await click('Back to garden');
  await click('Plan draft');
  assert.deepEqual(titles(), ['Direct sowing · Crop a', 'Transplant · Crop b']);
  assert.equal(rowButton(sowingRow('Crop a'), 'Direct sowing').getAttribute('aria-pressed'), 'true');
});

// The plan with Crop a sown in place and its sowing on the calendar, Crop b a transplant without a day.
async function scheduleSowing(t) {
  await openPlan(t, 'crop-b');
  await choosePlanDate(sowingRow('Crop a'), '2026-03-24');
  await press(sowingRow('Crop a'), 'Schedule');
}

test('the sowing of a crop goes on the calendar with its crop', async (t) => {
  await scheduleSowing(t);
  const [write] = f().planWrites;
  assert.equal(write.details.sownCropKey, 'crop-a');
  assert.equal(write.details.transplantBatch, undefined);
  const [activity] = f().activities;
  assert.match(activity.title, /^Direct sowing · Crop a/);
  assert.equal(activity.activityChanges[0].facet, 'crop-sowing');
  assert.equal(planRows().length, 0);
  // The other crop is planted by its own work, whatever happened to this one.
  assert.ok(rowButton(planCards('Transplant · Crop b')[0], 'Direct sowing'));
});

test('the sowing of a crop taken off the calendar comes back as it was', async (t) => {
  await scheduleSowing(t);
  await press(planCards('Direct sowing · Crop a')[0], 'Move back to draft');
  assert.deepEqual(f().activities, []);
  assert.deepEqual(titles().sort(), ['Direct sowing · Crop a', 'Transplant · Crop b']);
});

test('removing the sowing of a crop from the draft leaves the other in the area', async (t) => {
  await openPlan(t, 'crop-b');
  await press(sowingRow('Crop a'), 'Remove from draft');
  await click('Save draft changes');
  const [left] = f().drafts[0].document.beds[0].areaPlan.areas;
  assert.deepEqual([left.pattern.kind, left.pattern.crop.id], ['single', 'crop-b']);
  assert.deepEqual(titles(), ['Transplant · Crop b']);
});

test('on a phone one crop of an area is switched to direct sowing while the other stays a transplant', async (t) => {
  t.after(emulatePhone());
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  await open(twoCrops('crop-a', 'crop-b'));
  // A phone has the drafts in a page of their own.
  await click('Drafts');
  await click('Go to draft');
  await click('Plan draft');
  await press(planCards('Transplant · Crop a')[0], 'Direct sowing');
  assert.deepEqual(linked(), ['crop-b']);
  assert.deepEqual(titles(), ['Direct sowing · Crop a', 'Transplant · Crop b']);
});

test('in Italian each crop of an area has its own work, which says how many of its plants go where', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  await open({ ...twoCrops('crop-b'), locale: 'it' });
  await editDraft('draft-a', 'Vai alla bozza');
  await click('Pianifica bozza');
  assert.ok(button('Semina diretta · Crop a · Area 1'));
  assert.ok(button('Trapianto · Crop b · Area 1'));
  assert.match(currentForm().textContent, /Pianta 4 piante di Crop a in Herbs · Area 1\. In una fila, una pianta ogni/);
});
