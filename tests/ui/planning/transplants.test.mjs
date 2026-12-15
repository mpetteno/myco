import assert from 'node:assert/strict';
import { test } from 'node:test';

import { patternArea, patternPlan } from '../../support/fixtures/patterns.mjs';
import {
  act,
  activityRow,
  adviceReferences,
  assignTransplant,
  canvasProps,
  change,
  choosePlanDate,
  click,
  currentForm,
  draft,
  draftCalendar,
  editDraft,
  emulatePhone,
  f,
  field,
  garden,
  open,
  planCalendar,
  planCards,
  planDay,
  planRows,
  root,
  rowButton,
  selectedPage,
  setRoot,
  submit,
  transplantReadinessFixture,
  visible,
} from '../../support/ui/workspace.mjs';

test('Garden Advice retains its order while Plan puts each cultivar transplant before its seedbed work', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  const areas = ['Early', 'Late'].map((cultivarName, index) => {
    const area = patternArea('single', { id: `area-${index}`, yCm: index * 100, lengthCm: 100 });
    Object.assign(area.pattern.plant, { cultivarId: cultivarName.toLowerCase(), cultivarName, cultivarVersion: 1 });
    return area;
  });
  const bed = { ...garden.beds[0], lengthCm: 200, areaPlan: patternPlan(...areas) };
  const doc = {
    ...garden,
    beds: [bed],
    location: { countryCode: 'IT', regionCode: 'IT-25', displayName: 'Lombardia' },
  };
  const saved = draft('draft-a', 'Spring', doc);
  saved.document.seedbed = {
    links: areas.map(({ id, pattern: { plant } }) => ({
      bedId: bed.id,
      areaId: id,
      cropKey: `${plant.id}:${plant.cultivarId}`,
    })),
    manual: [],
  };
  const references = adviceReferences();
  references.plant_guidance.push(
    { plant_type_id: 'type-a', cultivar_id: null, seedbed_survival_percent: 60 },
    { plant_type_id: 'type-a', cultivar_id: 'early', seedbed_survival_percent: 100 },
    { plant_type_id: 'type-a', cultivar_id: 'late', seedbed_survival_percent: null },
  );
  for (const [cultivar, activity, month] of [
    ['early', 'seedbed_sowing', 5],
    ['early', 'transplant', 3],
    ['late', 'seedbed_sowing', 4],
    ['late', 'transplant', 6],
  ]) {
    const id = `${cultivar}-${activity}`;
    references.plant_calendar_entries.push({
      ...references.plant_calendar_entries[0],
      id,
      cultivar_id: cultivar,
      activity,
    });
    references.calendar_windows.push({ calendar_entry_id: id, start_month: month, end_month: month });
  }
  await open({
    garden: doc,
    drafts: [saved],
    references,
    seedbedEvents: [],
    activityProposals: areas.map((area) => ({
      type: 'planting',
      bedId: bed.id,
      areaId: area.id,
      changes: [{ facet: 'crop', bed: bed.id, area: area.id, before: null, after: { pattern: area.pattern } }],
    })),
  });
  await editDraft();
  await click('Advice');
  const cards = visible('#garden-advice article');
  assert.equal(cards.length, 4);
  assert.match(cards[0].textContent, /Seedbed sowing · Type A · Early.*May/s);
  assert.match(cards[1].textContent, /Transplanting · Type A · Early.*Mar.*0 recorded in the seedbed/s);
  assert.match(cards[2].textContent, /Seedbed sowing · Type A · Late.*Apr/s);
  assert.match(cards[3].textContent, /Transplanting · Type A · Late.*Jun/s);
  await click('Plan draft');
  assert.deepEqual(
    planCards('').map((card) => card.querySelector(':scope > summary > span > span').textContent),
    [
      'Transplant · Type A · Early · Area 1',
      'Seedbed sowing · Type A · Early',
      'Transplant · Type A · Late · Area 2',
      'Seedbed sowing · Type A · Late',
    ],
  );
  const rows = planRows();
  assert.match(rows[0].querySelector('legend').textContent, /Seedbed sowing · Type A · Early/);
  assert.match(rows[1].querySelector('legend').textContent, /Seedbed sowing · Type A · Late/);
  assert.match(rows[0].textContent, /6 seedlings needed · 100% survival · 6 seeds suggested/);
  assert.match(rows[1].textContent, /6 seedlings needed · 60% survival · 10 seeds suggested/);
  assert.ok(planCards('').every((card) => card.querySelector('section[aria-label="Month calendar"]')));
});

test('seedbed suggestions round up, allow persistent destination overrides, and leave scheduled sowings intact', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  const fixture = transplantReadinessFixture();
  fixture.area.lengthCm = 780;
  for (const doc of [fixture.garden, fixture.drafts[0].document]) {
    doc.dimensions.lengthCm = 900;
    doc.beds = [{ ...fixture.bed, lengthCm: 800, areaPlan: patternPlan(fixture.area) }];
  }
  await open(fixture);
  await editDraft();
  await click('Plan draft');
  const sowing = () => activityRow('Seedbed sowing');
  const count = () => sowing().querySelector('input[type="number"]');
  const reopen = async () => {
    await click('Back to draft');
    await click('Plan draft');
  };
  assert.match(sowing().textContent, /52 seedlings needed · 80% survival · 65 seeds suggested/);
  assert.equal(count().value, '65');
  await change(count(), '60');
  await click('Save draft changes');
  await reopen();
  assert.equal(count().value, '60');
  assert.equal(f().drafts[0].document.seedbed.links[0].sowCount, 60);
  await act(async () => rowButton(sowing(), 'Use suggested seed count').click());
  assert.equal(count().value, '65');
  await click('Save draft changes');
  assert.equal(f().drafts[0].document.seedbed.links[0].sowCount, undefined);
  await choosePlanDate(sowing(), '2026-03-22');
  await act(async () => rowButton(sowing(), 'Schedule').click());
  assert.equal(f().tasks[0].seedbedPlan[0].planned, 65);
  f().references.plant_guidance[0].seedbed_survival_percent = 100;
  await reopen();
  assert.equal(
    planRows().filter((row) => row.querySelector('legend').textContent.startsWith('Seedbed sowing')).length,
    0,
  );
  assert.equal(f().tasks[0].seedbedPlan[0].planned, 65);
});

test('one transplant card schedules multiple dates, edits in place and confirms both seedling sources', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  const fixture = transplantReadinessFixture();
  const area = patternArea('single', { lengthCm: 125, rowCount: 5 });
  const bed = { ...fixture.bed, lengthCm: 150, areaPlan: patternPlan(area) };
  fixture.garden.beds = [bed];
  fixture.drafts[0].document.beds = [bed];
  fixture.drafts[0].document.seedbed.links[0].transplantOnly = true;
  await open(fixture);
  await editDraft();
  await click('Plan draft');
  const cards = () =>
    [...document.querySelectorAll('details[data-draft-activity-card]')].filter((card) =>
      card.querySelector(':scope > summary').textContent.startsWith('Transplant'),
    );
  const card = () => cards()[0];
  const positions = (node) => [...node.querySelectorAll('button[aria-label^="Type A, row"][aria-pressed]')];
  const shiftClick = (control) =>
    act(async () => control.dispatchEvent(new window.MouseEvent('click', { bubbles: true, shiftKey: true })));
  const selected = (node) => positions(node).filter((button) => button.getAttribute('aria-pressed') === 'true');
  const plannedSource = () =>
    [...card().querySelectorAll('label')]
      .find((label) => label.textContent === 'Home-grown seedlings')
      .querySelector('input');
  assert.equal(cards().length, 1);
  assert.equal(card().open, false);
  await act(async () => card().querySelector(':scope > summary').click());
  await choosePlanDate(card(), '2026-03-09');
  assert.equal(selected(card()).length, 0);
  await act(async () => positions(card())[2].click());
  await shiftClick(positions(card())[7]);
  assert.deepEqual(selected(card()), positions(card()).slice(2, 8));
  assert.equal(plannedSource().value, '0');
  await change(plannedSource(), '');
  assert.equal(plannedSource().value, '');
  await change(plannedSource(), '3');
  assert.match(card().textContent, /3 purchased/);
  await choosePlanDate(card(), '2026-03-12');
  await shiftClick(positions(card())[11]);
  assert.equal(selected(card()).length, 1);
  await shiftClick(positions(card())[0]);
  assert.deepEqual(selected(card()), positions(card()).slice(0, 12));
  await act(async () => positions(card())[8].click());
  await shiftClick(positions(card())[1]);
  assert.equal(selected(card()).length, 4);
  assert.deepEqual(selected(card()), [positions(card())[0], ...positions(card()).slice(9, 12)]);
  await act(async () => positions(card())[1].click());
  await shiftClick(positions(card())[8]);
  assert.deepEqual(selected(card()), positions(card()).slice(0, 12));
  await choosePlanDate(card(), '2026-03-09');
  assert.equal(positions(card()).filter((button) => button.getAttribute('aria-pressed') === 'true').length, 6);
  assert.equal(plannedSource().value, '3');
  assert.equal(f().tasks.length, 0);
  assert.equal(f().drafts[0].document.seedbed.links[0].transplantOnly, true);
  await act(async () => rowButton(card(), 'Schedule').click());
  const first = f().tasks[0];
  assert.equal(first.transplantBatch.seedbedCount, 3);
  await choosePlanDate(card(), '2026-03-12');
  assert.equal(positions(card()).filter((button) => button.getAttribute('aria-pressed') === 'true').length, 12);
  await act(async () => rowButton(card(), 'Schedule').click());
  assert.equal(cards().length, 1);
  assert.equal(card().querySelectorAll('section[aria-label="Month calendar"]').length, 1);

  const stored = { ...f(), tasks: structuredClone(f().tasks) };
  await act(async () => root.unmount());
  setRoot(null);
  t.after(emulatePhone());
  await open(stored);
  assert.equal(selectedPage(), 'drafts');
  assert.ok(!canvasProps('garden').mode.readOnly);
  await click('Plan draft');
  await act(async () => card().querySelector(':scope > summary').click());
  await choosePlanDate(card(), '2026-03-09');
  await act(async () => rowButton(card(), 'Edit scheduled batch').click());
  await change(plannedSource(), '');
  assert.equal(plannedSource().value, '');
  await change(plannedSource(), '3');
  for (const control of positions(card()).filter((button) => button.getAttribute('aria-pressed') === 'false'))
    await act(async () => control.click());
  await act(async () => rowButton(card(), 'Save scheduled batch').click());
  assert.deepEqual(
    f().tasks.map((task) => [task.id, task.transplantBatch.positions.length]),
    [
      [first.id, 8],
      [stored.tasks[1].id, 12],
    ],
  );
  assert.equal(f().tasks[0].version, first.version + 1);
  await act(async () => rowButton(card(), 'Record done').click());
  await act(async () => positions(currentForm()).at(-2).click());
  await shiftClick(positions(currentForm()).at(-1));
  assert.equal(field('Home-grown seedlings transplanted').value, '');
  await change(field('Home-grown seedlings transplanted'), '2');
  assert.match(currentForm().textContent, /4 purchased seedlings transplanted/);
  await act(async () => field('I confirm').click());
  await submit();
  assert.equal(f().tasks[0].completedTransplantPositions.length, 6);
  assert.equal(f().tasks[1].status, 'planned');
  assert.equal(f().seedbedEvents[0].changes[0].transplanted, 2);
  assert.match(
    card().querySelector(':scope > summary').textContent,
    /12 scheduled · 6 transplanted · 2 awaiting a date/,
  );
});

test('one bed preparation date follows the earliest assigned transplant in the bed', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  const fixture = transplantReadinessFixture();
  const secondArea = patternArea('single', {
    id: 'second-area',
    yCm: 100,
    lengthCm: 100,
    pattern: { ...fixture.area.pattern, plant: { ...fixture.plant, id: 'second-crop', name: 'Second crop' } },
  });
  const bed = { ...fixture.bed, lengthCm: 200, areaPlan: patternPlan(fixture.area, secondArea) };
  fixture.garden.beds = [bed];
  fixture.drafts[0].document.beds = [bed];
  fixture.drafts[0].document.seedbed.links[0].transplantOnly = true;
  fixture.drafts[0].document.seedbed.links.push({
    bedId: bed.id,
    areaId: secondArea.id,
    cropKey: secondArea.pattern.plant.id,
    transplantOnly: true,
  });
  fixture.activityProposals.push(
    {
      type: 'planting',
      bedId: bed.id,
      areaId: secondArea.id,
      changes: [
        { facet: 'crop', bed: bed.id, area: secondArea.id, before: null, after: { pattern: secondArea.pattern } },
      ],
    },
    {
      type: 'prepare_ground',
      bedId: bed.id,
      preparationAreaChanges: true,
      changes: [
        { facet: 'prepare-area', bed: bed.id, area: fixture.area.id, before: fixture.area, after: fixture.area },
      ],
    },
  );
  await open(fixture);
  await editDraft();
  await click('Plan draft');
  const cards = (prefix) =>
    [...document.querySelectorAll('details[data-draft-activity-card]')].filter((card) =>
      card.querySelector(':scope > summary').textContent.startsWith(prefix),
    );
  const preparation = () => cards('Prepare ground')[0];
  const firstCrop = () => cards('Transplant · Type A')[0];
  const secondCrop = () => cards('Transplant · Second crop')[0];
  const expand = (card) => act(async () => card.querySelector(':scope > summary').click());
  const selectPlant = (card) =>
    act(async () => card.querySelector('button[aria-label*=", row "][aria-pressed="false"]').click());
  const clearPlants = (card) => act(async () => rowButton(card, 'Clear selection').click());
  const suggested = () => rowButton(preparation(), 'Use suggested date');
  await expand(preparation());
  await expand(firstCrop());
  await expand(secondCrop());
  assert.equal(cards('Prepare ground').length, 1);
  assert.equal(suggested(), undefined);
  await choosePlanDate(firstCrop(), '2026-05-05');
  assert.equal(suggested(), undefined);
  await selectPlant(firstCrop());
  assert.match(preparation().textContent, /Preparation window · Apr 20.*25/);
  await choosePlanDate(secondCrop(), '2026-04-22');
  await selectPlant(secondCrop());
  assert.match(preparation().textContent, /Preparation window · Apr 7.*12/);
  await choosePlanDate(firstCrop(), '2026-04-15');
  await selectPlant(firstCrop());
  assert.match(preparation().textContent, /Preparation window · Mar 31.*Apr 5/);
  assert.equal(cards('Prepare ground').length, 1);

  const date = '2026-04-04';
  assert.equal(suggested().textContent, 'Use suggested date · Apr 4, 2026');
  await choosePlanDate(draftCalendar(), date);
  const agenda = () => draftCalendar().querySelector('[aria-label="Activities"]');
  assert.equal(rowButton(agenda(), 'Prepare ground'), undefined);
  assert.doesNotMatch(firstCrop().textContent, /Use suggested date|Preparation window/);
  await act(async () => suggested().click());
  assert.ok(rowButton(agenda(), 'Prepare ground'));
  await clearPlants(firstCrop());
  assert.match(preparation().textContent, /Preparation window · Apr 7.*12/);
  assert.equal(planDay(preparation(), date).getAttribute('aria-pressed'), 'true');

  await click('Save draft changes');
  await click('Back to draft');
  await click('Plan draft');
  assert.match(preparation().textContent, /Preparation window · Apr 7.*12/);
  assert.equal(planDay(preparation(), date).getAttribute('aria-pressed'), 'true');
  await expand(secondCrop());
  await choosePlanDate(secondCrop(), '2026-04-22');
  await act(async () => rowButton(secondCrop(), 'Schedule').click());
  assert.deepEqual(
    f().tasks.map((task) => [task.activityType, task.plannedDate]),
    [['transplant', '2026-04-22']],
  );
  assert.match(preparation().textContent, /Preparation window · Apr 7.*12/);
  await expand(firstCrop());
  await choosePlanDate(firstCrop(), '2026-05-05');
  await clearPlants(firstCrop());
  assert.match(preparation().textContent, /Preparation window · Apr 7.*12/);
  assert.equal(planDay(preparation(), date).getAttribute('aria-pressed'), 'true');
  await choosePlanDate(secondCrop(), '2026-04-22');
  await act(async () => rowButton(secondCrop(), 'Unplan').click());
  await clearPlants(secondCrop());
  assert.equal(suggested(), undefined);
  assert.equal(planDay(preparation(), date).getAttribute('aria-pressed'), 'true');
});

test('bed preparation for direct-sown crops follows a chosen sowing date', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  const fixture = transplantReadinessFixture();
  fixture.drafts[0].document.seedbed.links = [];
  fixture.activityProposals.push({ type: 'prepare_ground', bedId: fixture.bed.id });
  await open(fixture);
  await editDraft();
  await click('Plan draft');
  const sowing = activityRow('Planting');
  const preparation = activityRow('Prepare ground');
  assert.ok(rowButton(sowing, 'Use suggested date'));
  assert.equal(rowButton(preparation, 'Use suggested date'), undefined);
  await click('Add activity');
  const manual = activityRow('Other');
  await choosePlanDate(manual, '2026-04-04');
  await choosePlanDate(sowing, '2026-04-22');
  assert.match(preparation.textContent, /Preparation window · Apr 7.*12/);
  assert.equal(planDay(manual, '2026-04-04').getAttribute('aria-pressed'), 'true');
  await act(async () => rowButton(sowing, 'Clear date').click());
  assert.equal(rowButton(preparation, 'Use suggested date'), undefined);
});

// The planner of a draft whose layout work suggests one amendment, with that work's amendment section.
async function amendmentPlanner(t) {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  const fixture = transplantReadinessFixture();
  const tomato = { ...fixture.plant, name: 'Tomato' };
  const transplant = {
    ...fixture.area,
    pattern: { ...fixture.area.pattern, plant: tomato },
    pendingTransplantCropKeys: [tomato.id],
    occupiedPlantPositions: [],
  };
  const bean = { ...tomato, id: 'bean', name: 'Bean' };
  const nearby = patternArea('single', {
    id: 'beans',
    yCm: 100,
    lengthCm: 150,
    pattern: { ...transplant.pattern, plant: bean },
  });
  const bed = { ...fixture.bed, lengthCm: 250, areaPlan: patternPlan(transplant, nearby) };
  fixture.garden.beds = [bed];
  fixture.drafts[0].document.beds = [bed];
  fixture.references.plant_guidance[0].organic_feed_level = 'abundant';
  fixture.references.plant_guidance[0].feed_in_planting_hole = true;
  fixture.references.plant_guidance.push({ plant_type_id: bean.id, cultivar_id: null, organic_feed_level: 'low' });
  fixture.activityProposals[0].changes[0].after = { pattern: transplant.pattern };
  fixture.activityProposals.push({
    type: 'layout',
    bedId: bed.id,
    changes: [{ facet: 'bed', bed: bed.id, area: null, before: null, after: bed }],
  });
  const catalogue = {
    products: [],
    rates: [],
    categories: [
      { id: 'compost', name: 'Compost', preparation_kind: 'compost', rate_amount: 1200, rate_unit: 'g' },
      { id: 'fertilizer', name: 'Fertilizer', preparation_kind: 'fertilizer', rate_amount: 100, rate_unit: 'g' },
    ],
  };
  await open({ ...fixture, groundCatalogue: catalogue });
  await editDraft();
  await click('Plan draft');
  const preparation = () => activityRow('Layout work');
  const amendments = () => preparation().querySelector('[aria-label="Soil amendments"]');
  const labelField = (root, label) =>
    [...root.querySelectorAll('label')]
      .find((item) => item.textContent.startsWith(label))
      .querySelector('input,select');
  return { preparation, amendments, labelField, nearby };
}

test('window focus keeps the amendment amount and unit typed in the planner', async (t) => {
  const { amendments, labelField } = await amendmentPlanner(t);
  await change(labelField(amendments(), 'Total amount'), '900');
  await change(labelField(amendments(), 'Unit'), 'kg');
  await act(async () => window.dispatchEvent(new window.Event('focus')));
  assert.equal(labelField(amendments(), 'Total amount').value, '900');
  assert.equal(labelField(amendments(), 'Unit').value, 'kg');
});

test('one amendment for an undated transplant and manual products stay in the preparation checklist', async (t) => {
  const { preparation, amendments, labelField, nearby } = await amendmentPlanner(t);
  assert.equal(amendments().querySelectorAll('h5').length, 1);
  assert.match(amendments().textContent, /Compost for Herbs · Area 1 · 1 m²/);
  assert.match(amendments().textContent, /feeding in the planting hole for Tomato/);
  assert.equal(labelField(amendments(), 'Total amount').value, '1200');
  await act(async () => rowButton(amendments(), 'Apply suggestion').click());
  assert.match(amendments().textContent, /Suggestion added to the checklist/);
  const manual = amendments().querySelector('details');
  await act(async () => manual.querySelector('summary').click());
  await change(labelField(manual, 'Category'), 'fertilizer');
  await change(labelField(manual, 'Treatment area'), nearby.id);
  assert.equal(labelField(manual, 'Total amount').value, '150');
  await change(labelField(manual, 'Total amount'), '30');
  await change(labelField(manual, 'Product name'), 'Local blend');
  await act(async () => {
    const enter = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
    assert.equal(labelField(manual, 'Total amount').dispatchEvent(enter), false);
  });

  const work = () => preparation().querySelector('fieldset[aria-label="Work to do"]');
  const item = (text) => [...work().querySelectorAll('ol li textarea')].find((input) => input.value.includes(text));
  assert.match(item('finished plant compost').value, /1,200 g.*Area 1/);
  assert.match(item('Local blend').value, /30 g.*Area 2/);
  const edited = 'Spread 1 kg of my compost in Area 1';
  await change(item('finished plant compost'), edited);
  await act(async () => item(edited).closest('li').querySelector('input').click());
  await act(async () => work().querySelector('button').click());
  assert.equal(item(edited).closest('li').querySelector('input').checked, true);
  assert.ok(item('Local blend'));

  await click('Save draft changes');
  await click('Back to draft');
  await click('Plan draft');
  assert.ok(item(edited));
  const date = '2026-03-10';
  await choosePlanDate(preparation(), date);
  await act(async () => rowButton(preparation(), 'Schedule').click());
  const [scheduled] = f().tasks;
  assert.ok(scheduled.workItems.some((item) => item.text === edited && item.done));
  assert.ok(scheduled.workItems.some((item) => item.text.includes('Local blend')));
  const scheduledCard = document.getElementById(scheduled.id);
  await act(async () => rowButton(scheduledCard, 'Unplan').click());
  assert.ok(item(edited));
  assert.ok(item('Local blend'));
  await act(async () => rowButton(preparation(), 'Record done').click());
  await act(async () => field('I confirm').click());
  await submit();
  assert.equal(f().tasks[0].status, 'completed');
  assert.deepEqual(f().tasks[0].workItems, scheduled.workItems);
});

test('Plan draft chooses establishment and plans only explicitly requested seedbed sowing', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  const fixture = transplantReadinessFixture();
  fixture.drafts[0].document.seedbed.links = [];
  await open(fixture);
  await editDraft();
  await click('Plan draft');
  const cards = () => [...document.querySelectorAll('details[data-draft-activity-card]')];
  await act(async () => cards()[0].querySelector('summary').click());
  await change(cards()[0].querySelector('select'), 'transplant');
  const transplant = () => cards().find((card) => card.querySelector('summary').textContent.startsWith('Transplant'));
  assert.ok(transplant());
  if (!transplant().open) await act(async () => transplant().querySelector('summary').click());
  await choosePlanDate(transplant(), '2026-03-10');
  await act(async () => rowButton(transplant(), 'Select all available').click());
  const input = [...transplant().querySelectorAll('label')]
    .find((label) => label.textContent === 'Home-grown seedlings')
    .querySelector('input');
  assert.equal(input.value, '0');
  await change(input, '');
  assert.equal(input.value, '');
  await change(input, '3');
  assert.equal(
    cards().some((card) => card.querySelector('summary').textContent.startsWith('Seedbed sowing')),
    false,
  );
  await act(async () => rowButton(transplant(), 'Plan sowing').click());
  assert.ok(cards().some((card) => card.querySelector('summary').textContent.startsWith('Seedbed sowing')));
  assert.match(activityRow('Seedbed sowing').textContent, /3 seedlings needed · 80% survival · 4 seeds suggested/);
  await click('Save draft changes');
  assert.deepEqual(f().drafts[0].document.seedbed.links, [
    { bedId: fixture.bed.id, areaId: fixture.area.id, cropKey: fixture.plant.id, transplantOnly: true },
  ]);
  assert.equal(f().tasks.length, 0);
});

test('one seedbed card saves equal batches for two transplant dates and can share an existing sowing', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  const fixture = transplantReadinessFixture();
  const area = patternArea('single', { lengthCm: 125, rowCount: 5 });
  const bed = { ...fixture.bed, lengthCm: 150, areaPlan: patternPlan(area) };
  fixture.garden.beds = [bed];
  fixture.drafts[0].document.beds = [bed];
  fixture.drafts[0].document.seedbed.links[0].transplantOnly = true;
  await open(fixture);
  await editDraft();
  await click('Plan draft');
  const cards = (prefix) =>
    [...document.querySelectorAll('details[data-draft-activity-card]')].filter((card) =>
      card.querySelector(':scope > summary').textContent.startsWith(prefix),
    );
  const transplant = () => cards('Transplant')[0];
  const sowing = () => cards('Seedbed sowing')[0];
  const sourceInput = () =>
    [...transplant().querySelectorAll('label')]
      .find((label) => label.textContent === 'Home-grown seedlings')
      .querySelector('input');
  const selectTen = async (date) => {
    await choosePlanDate(transplant(), date);
    const positions = [...transplant().querySelectorAll('button[aria-label^="Type A, row"][aria-pressed]')];
    for (const control of positions.slice(0, 10)) await act(async () => control.click());
    await change(sourceInput(), '10');
    const suggestion = transplant().querySelector(
      'section[aria-label="Seedbed sowing for this transplant"]',
    ).textContent;
    assert.match(suggestion, /Suggested sowing date/);
    await act(async () => rowButton(transplant(), 'Plan sowing').click());
    assert.equal(cards('Seedbed sowing').length, 1);
    assert.equal(sowing().open, true);
    const suggested = rowButton(sowing(), 'Use suggested date');
    assert.ok(suggested);
    const dateLabel = suggested.textContent;
    const suggestedDays = () => [
      ...planCalendar(sowing()).querySelectorAll('button[aria-label*="Suggested sowing date"]'),
    ];
    assert.equal(suggestedDays().length, 1);
    const [day] = suggestedDays();
    assert.ok(dateLabel.includes(day.getAttribute('aria-label').split('. ')[0]));
    assert.equal(day.getAttribute('aria-pressed'), 'false');
    assert.ok(planCalendar(sowing()).querySelector('button[aria-label*="Possible days"]'));
    await act(async () => suggested.click());
    assert.equal(suggestedDays().length, 1);
    assert.equal(suggestedDays()[0].getAttribute('aria-pressed'), 'true');
    return dateLabel;
  };
  await act(async () => transplant().querySelector('summary').click());
  const firstDate = await selectTen('2026-04-15');
  const secondDate = await selectTen('2026-04-29');
  assert.notEqual(firstDate, secondDate);
  assert.equal(transplant().closest('li').nextElementSibling.querySelector('details'), sowing());
  assert.equal(sowing().querySelectorAll('section[aria-label="Month calendar"]').length, 1);
  assert.match(sowing().querySelector('summary').textContent, /2 sowing batches/);
  await click('Save draft changes');
  await click('Back to draft');
  await click('Plan draft');
  assert.equal(cards('Seedbed sowing').length, 1);
  assert.match(sowing().querySelector('summary').textContent, /2 sowing batches/);
  await submit();
  const sowings = f().tasks.filter((task) => task.activityType === 'seedbed_sowing');
  const transplants = f().tasks.filter((task) => task.activityType === 'transplant');
  assert.deepEqual(
    sowings.map((task) => task.seedbedPlan[0].planned),
    [13, 13],
  );
  assert.notEqual(sowings[0].plannedDate, sowings[1].plannedDate);
  assert.deepEqual(
    transplants.map((task) => task.transplantBatch.sowingBatchId),
    sowings.map((task) => task.sowingBatchId),
  );

  await click('Plan draft');
  await act(async () => transplant().querySelector('summary').click());
  await choosePlanDate(transplant(), '2026-04-29');
  const selector = [...transplant().querySelectorAll('label')]
    .find((label) => label.textContent.startsWith('Use existing sowing'))
    .querySelector('select');
  await change(selector, sowings[0].sowingBatchId);
  assert.equal(
    f().tasks.find((task) => task.id === transplants[1].id).transplantBatch.sowingBatchId,
    sowings[0].sowingBatchId,
  );
  assert.match(transplant().textContent, /outside the estimated window/);
  assert.deepEqual(
    f()
      .tasks.filter((task) => task.activityType === 'seedbed_sowing')
      .map((task) => task.plannedDate),
    sowings.map((task) => task.plannedDate),
  );
  const suggested = () => transplant().querySelector('[aria-label="Seedbed sowing for this transplant"] p').textContent;
  const previous = suggested();
  const moved = {
    ...f(),
    tasks: f().tasks.map((task) => (task.id === transplants[1].id ? { ...task, plannedDate: '2026-04-16' } : task)),
  };
  await act(async () => root.unmount());
  setRoot(null);
  await open(moved);
  await editDraft();
  await click('Plan draft');
  await act(async () => transplant().querySelector('summary').click());
  await choosePlanDate(transplant(), '2026-04-16');
  assert.match(suggested(), /Suggested sowing date/);
  assert.notEqual(suggested(), previous);
  assert.deepEqual(
    f()
      .tasks.filter((task) => task.activityType === 'seedbed_sowing')
      .map((task) => task.plannedDate),
    sowings.map((task) => task.plannedDate),
  );
});

test('the draft lists each cultivar’s sowing immediately after its transplant card', async () => {
  const fixture = transplantReadinessFixture();
  const area = patternArea('alternating', { lengthCm: 100 });
  const bed = { ...fixture.bed, areaPlan: patternPlan(area) };
  fixture.garden.beds = [bed];
  fixture.drafts[0].document.beds = [bed];
  fixture.drafts[0].document.seedbed.links = area.pattern.entries.map(({ plant }) => ({
    bedId: bed.id,
    areaId: area.id,
    cropKey: plant.id,
  }));
  fixture.activityProposals[0].changes[0].after = { pattern: area.pattern };
  await open(fixture);
  await editDraft();
  await click('Plan draft');
  const cards = [...document.querySelectorAll('[data-draft-activity-group] > ul > li > details')];
  assert.deepEqual(
    cards.map((card) => card.querySelector('summary span span').textContent.split(' · ').slice(0, 2).join(' · ')),
    ['Transplant · Crop a', 'Seedbed sowing · Crop a', 'Transplant · Crop b', 'Seedbed sowing · Crop b'],
  );
  assert.ok(
    cards.every(
      (card) => card.closest('[data-draft-activity-group]') === cards[0].closest('[data-draft-activity-group]'),
    ),
  );
});

test('deselecting the last draft plant removes that date from the calendar and saved assignments', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  const fixture = transplantReadinessFixture();
  fixture.drafts[0].document.seedbed.links[0].transplantOnly = true;
  await open(fixture);
  await editDraft();
  await click('Plan draft');
  const card = () =>
    [...document.querySelectorAll('details[data-draft-activity-card]')].find((item) =>
      item.querySelector('summary').textContent.startsWith('Transplant'),
    );
  const position = () => card().querySelector('button[aria-label^="Type A, row"][aria-pressed]');
  const first = '2026-03-12',
    second = '2026-03-14';
  await act(async () => card().querySelector('summary').click());
  await choosePlanDate(card(), first);
  await act(async () => position().click());
  assert.match(planDay(card(), first).textContent, /○ 1/);
  await act(async () => position().click());
  await choosePlanDate(card(), second);
  assert.doesNotMatch(planDay(card(), first).textContent, /○ 0/);
  assert.equal(rowButton(card(), 'Schedule'), undefined);
  await act(async () => position().click());
  await click('Save draft changes');
  await click('Back to draft');
  await click('Plan draft');
  await act(async () => card().querySelector('summary').click());
  assert.doesNotMatch(planDay(card(), first).textContent, /○/);
  assert.match(planDay(card(), second).textContent, /○ 1/);
  await submit();
  assert.deepEqual(
    f()
      .tasks.filter((task) => task.activityType === 'transplant')
      .map((task) => task.plannedDate),
    [second],
  );
});

test('a linked sowing can be dated manually when the crop has no seedbed growing time', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  const fixture = transplantReadinessFixture();
  fixture.references.plant_guidance = [];
  fixture.drafts[0].document.seedbed.links[0].transplantOnly = true;
  await open(fixture);
  await editDraft();
  await click('Plan draft');
  const card = (prefix) =>
    [...document.querySelectorAll('details[data-draft-activity-card]')].find((item) =>
      item.querySelector(':scope > summary').textContent.startsWith(prefix),
    );
  const transplant = card('Transplant');
  await act(async () => transplant.querySelector('summary').click());
  await choosePlanDate(transplant, '2026-04-15');
  await act(async () => rowButton(transplant, 'Select all available').click());
  const input = [...transplant.querySelectorAll('label')]
    .find((label) => label.textContent === 'Home-grown seedlings')
    .querySelector('input');
  await change(input, '3');
  assert.match(transplant.textContent, /Add a seedbed growing time/);
  await act(async () => rowButton(transplant, 'Plan sowing').click());
  const sowing = card('Seedbed sowing');
  assert.equal(rowButton(sowing, 'Use suggested date'), undefined);
  const seeds = sowing.querySelector('input[type="number"]');
  assert.equal(seeds.value, '4');
  await change(seeds, '6');
  await choosePlanDate(sowing, '2026-03-12');
  await click('Save draft changes');
  await click('Back to draft');
  await click('Plan draft');
  const restored = card('Seedbed sowing');
  await act(async () => restored.querySelector('summary').click());
  assert.equal(restored.querySelector('input[type="number"]').value, '6');
  await act(async () => rowButton(restored, 'Schedule').click());
  assert.equal(f().tasks[0].plannedDate, '2026-03-12');
  assert.equal(f().tasks[0].seedbedPlan[0].planned, 6);
  await act(async () => rowButton(card('Seedbed sowing'), 'Add sowing batch').click());
  assert.equal(card('Seedbed sowing').querySelector('input[type="number"]').value, '4');
});

test('transplants for one mixed area have independent dates, actions and seedbed controls', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  const fixture = transplantReadinessFixture();
  const area = patternArea('alternating', { lengthCm: 100 });
  const plants = area.pattern.entries.map(({ plant }) => plant);
  const bed = { ...fixture.bed, areaPlan: patternPlan(area) };
  fixture.garden.beds = [bed];
  fixture.drafts[0].document.beds = [bed];
  fixture.activityProposals[0].changes[0].after = { pattern: area.pattern };
  fixture.drafts[0].document.seedbed.links = plants.map((plant) => ({
    bedId: bed.id,
    areaId: area.id,
    cropKey: plant.id,
    transplantOnly: true,
  }));
  await open(fixture);
  await editDraft();
  await click('Plan draft');
  const cropA = () => planCards('Transplant · Crop a')[0];
  const cropB = () => planCards('Transplant · Crop b')[0];
  const homeGrown = (card) =>
    [...card.querySelectorAll('label')]
      .find((label) => label.textContent === 'Home-grown seedlings')
      .querySelector('input');
  assert.ok(cropA() && cropB());
  await assignTransplant(cropA(), '2026-05-04');
  await assignTransplant(cropB(), '2026-05-08');
  await change(homeGrown(cropA()), '1');
  assert.equal(rowButton(cropB(), 'Plan sowing'), undefined);
  await act(async () => rowButton(cropA(), 'Plan sowing').click());
  assert.ok(activityRow('Seedbed sowing · Crop a'));
  assert.equal(activityRow('Seedbed sowing · Crop b'), undefined);
  await click('Save draft changes');
  await act(async () => rowButton(cropA(), 'Schedule').click());
  assert.deepEqual(
    f().tasks.map((task) => [task.transplantCropKey, task.plannedDate]),
    [[plants[0].id, '2026-05-04']],
  );
  assert.equal(planDay(cropB(), '2026-05-08').getAttribute('aria-pressed'), 'true');
  assert.match(planDay(cropB(), '2026-05-08').textContent, /○/);
  await act(async () => rowButton(cropB(), 'Schedule').click());
  assert.deepEqual(
    f().tasks.map((task) => [task.transplantCropKey, task.plannedDate]),
    [
      [plants[0].id, '2026-05-04'],
      [plants[1].id, '2026-05-08'],
    ],
  );
  await act(async () => rowButton(cropA(), 'Unplan').click());
  assert.match(planDay(cropA(), '2026-05-04').textContent, /○/);
  assert.match(planDay(cropB(), '2026-05-08').textContent, /●/);
  assert.deepEqual(
    f().tasks.map((task) => task.transplantCropKey),
    [plants[1].id],
  );
});

test('manually adding a transplant for a mixed area requires choosing one crop', async () => {
  const fixture = transplantReadinessFixture();
  const area = patternArea('alternating', { lengthCm: 100 });
  const bed = { ...fixture.bed, areaPlan: patternPlan(area) };
  fixture.garden.beds = [bed];
  fixture.drafts[0].document.beds = [bed];
  fixture.drafts[0].document.seedbed.links = [];
  fixture.activityProposals[0].changes[0].after = { pattern: area.pattern };
  await open(fixture);
  await editDraft();
  await click('Plan draft');
  await click('Add activity');
  const manual = () => planRows().find((row) => row.querySelector('label').textContent.startsWith('Activity'));
  await change(manual().querySelector('select'), 'transplant');
  await change(manual().querySelectorAll('select')[1], bed.id);
  const picker = [...manual().querySelectorAll('select')].find((select) =>
    select.parentElement.textContent.startsWith('Transplant crop'),
  );
  assert.equal(picker.value, '');
  assert.equal(planCards('Transplant · Crop').length, 0);
  await change(picker, [...picker.options].find((option) => option.textContent.startsWith('Crop b')).value);
  assert.equal(manual(), undefined);
  assert.equal(planCards('Transplant · Crop b').length, 1);
  await click('Save draft changes');
  assert.deepEqual(
    f().drafts[0].document.seedbed.links.map((link) => [link.cropKey, link.transplantOnly]),
    [['crop-b', true]],
  );
  assert.deepEqual(
    planCards('').map((card) => card.querySelector(':scope > summary > span > span').textContent),
    ['Transplant · Crop b · Area 1'],
  );
});

test('unplanning an older grouped transplant restores one card per crop with the saved date and notes', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  const fixture = transplantReadinessFixture();
  const area = patternArea('alternating', { lengthCm: 100 });
  const bed = { ...fixture.bed, areaPlan: patternPlan(area) };
  const plants = area.pattern.entries.map(({ plant }) => plant);
  fixture.garden.beds = [bed];
  fixture.drafts[0].document.beds = [bed];
  fixture.drafts[0].document.seedbed.links = plants.map((plant) => ({
    bedId: bed.id,
    areaId: area.id,
    cropKey: plant.id,
    transplantOnly: true,
  }));
  fixture.activityProposals = [];
  await open({
    ...fixture,
    tasks: [
      {
        id: 'legacy-transplant',
        gardenId: garden.id,
        sourceDraftId: 'draft-a',
        bedId: bed.id,
        areaId: area.id,
        title: 'Grouped transplant',
        notes: 'Water after planting',
        workItems: [],
        version: 1,
        order: 1,
        status: 'planned',
        activityType: 'transplant',
        plannedDate: '2026-05-04',
        seedbedPlan: plants.map((plant) => ({
          plant,
          planned: 3,
          buffer: 0,
          sources: [{ bedId: bed.id, areaId: area.id, count: 3, bedName: bed.name, areaNumber: 1 }],
        })),
      },
    ],
  });
  await editDraft();
  await click('Plan draft');
  await click('Unplan · Grouped transplant');
  assert.equal(planCards('Transplant').length, 2);
  for (const name of ['Crop a', 'Crop b']) {
    const [card] = planCards(`Transplant · ${name}`);
    assert.match(planDay(card, '2026-05-04').textContent, /○/);
    assert.equal(planDay(card, '2026-05-04').getAttribute('aria-pressed'), 'true');
    assert.equal(card.querySelector('textarea[aria-label="Notes"]').value, 'Water after planting');
  }
});

test('a focused transplant offers the sowing batches of its crop and links the chosen one', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  const fixture = transplantReadinessFixture();
  const { plant, bed, area } = fixture;
  const task = (id, plannedDate, crop = plant, destination = area.id) => ({
    id,
    gardenId: garden.id,
    sourceDraftId: 'draft-a',
    bedId: '',
    activityType: 'seedbed_sowing',
    status: 'planned',
    title: id,
    notes: '',
    version: 1,
    order: 1,
    plannedDate,
    seedbedPlan: [
      {
        plant: crop,
        planned: 5,
        buffer: 0,
        sources: [{ bedId: bed.id, bedName: bed.name, areaId: destination, areaNumber: 1, count: 5 }],
      },
    ],
  });
  await open({
    ...fixture,
    tasks: [
      task('First sowing', '2026-03-10'),
      task('Second sowing', '2026-03-20'),
      task('Different cultivar', '2026-03-10', { ...plant, cultivarId: 'other' }),
      task('Different area', '2026-03-10', plant, 'area-other'),
    ],
  });
  await editDraft();
  await click('Advice');
  const card = visible('#garden-advice article').find((item) =>
    item.querySelector('h3')?.textContent.startsWith('Transplanting'),
  );
  await act(async () => card.querySelector('button').click());
  const [transplant] = planCards('Transplant');
  assert.ok(transplant.open);
  assert.equal(document.activeElement, transplant.querySelector(':scope > summary'));
  await assignTransplant(transplant, '2026-05-05');
  const batch = [...transplant.querySelectorAll('label')]
    .find((label) => label.textContent.startsWith('Use existing sowing'))
    .querySelector('select');
  const offered = [...batch.options].map((option) => option.value);
  assert.equal(batch.value, '');
  assert.ok(['First sowing', 'Second sowing'].every((id) => offered.includes(id)));
  assert.ok(!offered.includes('Different cultivar'));
  await change(batch, 'Second sowing');
  assert.match(transplant.textContent, /Open sowing · Mar 20, 2026/);
  assert.match(transplant.textContent, /outside the estimated window/);
  await submit();
  assert.equal(
    f().tasks.find((task) => task.activityType === 'transplant').transplantBatch.sowingBatchId,
    'Second sowing',
  );
  assert.equal(f().tasks.filter((task) => task.activityType === 'seedbed_sowing').length, 4);
});

test(
  'a scheduled transplant whose area the draft can no longer lay out asks to fix the area',
  { todo: 'red: the card says nothing of the area (Stage 3)' },
  async (t) => {
    t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
    const fixture = transplantReadinessFixture();
    const { bed, plant } = fixture;
    fixture.activityProposals = [];
    const destination = { bedId: bed.id, areaId: 'removed', count: 1, bedName: bed.name, areaNumber: 2 };
    await open({
      ...fixture,
      tasks: [
        {
          id: 'scheduled-transplant',
          gardenId: garden.id,
          sourceDraftId: 'draft-a',
          bedId: bed.id,
          areaId: 'removed',
          title: 'Transplant into a removed area',
          notes: '',
          workItems: [],
          version: 1,
          order: 1,
          status: 'planned',
          activityType: 'transplant',
          plannedDate: '2026-05-04',
          transplantBatch: { cropKey: plant.id, source: 'external', positions: ['0:0:0'], seedbedCount: 0 },
          seedbedPlan: [{ plant, planned: 1, buffer: 0, sources: [destination] }],
        },
      ],
    });
    await editDraft();
    await click('Plan draft');
    const [card] = planCards('Transplant into a removed area');
    assert.match(card.textContent, /The rows of this area cannot be laid out\. Fix the area with Edit bed/);
    assert.ok(rowButton(card, 'Unplan'));
  },
);

test('in a plan opened for one transplant, clearing a saved transplant day takes it off the card', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  await open(transplantReadinessFixture());
  await editDraft();
  await click('Plan draft');
  const card = () => planCards('Transplant')[0];
  const positions = () => [...card().querySelectorAll('button[aria-label^="Type A, row"][aria-pressed]')];
  const marked = (date) => {
    const day = [...card().querySelectorAll('section[aria-label="Month calendar"] button')].find(
      (button) => !button.disabled && button.textContent.startsWith(String(Number(date.slice(8)))),
    );
    return /○/.test(day.textContent);
  };
  await act(async () => card().querySelector(':scope > summary').click());
  await choosePlanDate(card(), '2026-05-05');
  await act(async () => positions()[0].click());
  await choosePlanDate(card(), '2026-05-12');
  await act(async () => positions()[1].click());
  await click('Save draft changes');
  await click('Back to draft');
  await click('Advice');
  const advice = visible('#garden-advice article').find((item) =>
    item.querySelector('h3')?.textContent.startsWith('Transplanting'),
  );
  await act(async () => advice.querySelector('button').click());
  assert.ok(marked('2026-05-12'), 'the saved day shows on the focused card');
  await choosePlanDate(card(), '2026-05-12');
  await click('Clear assignments');
  assert.equal(marked('2026-05-12'), false, 'the cleared day leaves the card');
  assert.ok(marked('2026-05-05'), 'the other day stays');
});
