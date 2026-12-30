import assert from 'node:assert/strict';
import { test } from 'node:test';

import { patternArea, patternPlan } from '../../support/fixtures/patterns.mjs';
import { labelled } from '../../support/ui/dom.mjs';
import {
  act,
  activityGroups,
  activityList,
  activityRow,
  adviceReferences,
  agenda,
  assignTransplant,
  button,
  calendar,
  canvasProps,
  change,
  choosePlanDate,
  click,
  currentForm,
  day,
  draft,
  draftAction,
  draftCalendar,
  editDraft,
  emulatePhone,
  f,
  field,
  fieldProblem,
  garden,
  manualPlan,
  move,
  open,
  plan,
  planCalendar,
  planCard,
  planCards,
  planDay,
  planRows,
  planTransplantSowing,
  record,
  root,
  rowButton,
  selectedPage,
  submit,
  switchPage,
  transplantReadinessFixture,
  withManualSowing,
  visible,
} from '../../support/ui/workspace.mjs';

test('failed planning keeps reviewed fields and blocks duplicate submissions while a retry is pending', async () => {
  await open();
  await editDraft();
  await manualPlan();
  await choosePlanDate(planRows()[0], day());
  await change(field('Title'), 'Reviewed plan');
  f().failing('savePlan', Error('Planning unavailable'));
  await submit();
  assert.match(currentForm().textContent, /Check your connection/);
  assert.equal(field('Title').value, 'Reviewed plan');
  let release;
  f().planSave = () =>
    new Promise((resolve) => {
      release = resolve;
    });
  await act(async () => {
    // Both presses land before the screen draws the button disabled.
    button('Schedule activities').click();
    button('Schedule activities').click();
  });
  assert.equal(button('Schedule activities').disabled, true);
  await act(async () => release());
  assert.equal(f().activities.length, 1);
  assert.equal(f().activities[0].title, 'Reviewed plan');
  assert.equal(selectedPage(), 'drafts');
});

test('identical reviewed activities receive separate IDs', async () => {
  await open();
  await editDraft();
  await plan();
  await plan();
  assert.equal(f().activities.length, 2);
  assert.notEqual(f().activities[0].id, f().activities[1].id);
});

test('draft review schedules area planting and mulch on independently chosen dates', async () => {
  const crop = patternArea('single');
  const bed = { ...garden.beds[0], lengthCm: 200, areaPlan: patternPlan(crop) };
  await open({
    drafts: [draft('draft-a', 'Spring', { ...garden, beds: [bed] })],
    activityProposals: ['planting', 'mulch'].map((type) => ({
      type,
      bedId: bed.id,
      areaId: crop.id,
      changes: [{ facet: type === 'planting' ? 'crop' : 'mulch', bed: bed.id, area: crop.id, after: {} }],
    })),
  });
  await editDraft();
  await click('Plan draft');
  const [planting, mulch] = planRows();
  assert.ok(planting.querySelector('details[open] section[aria-label="Month calendar"]'));
  assert.equal(planting.querySelector('input[type=date]'), null);
  assert.ok(planCalendar(mulch));
  assert.equal(planCalendar(mulch).querySelector('[aria-pressed="true"]'), null);
  const removeButtons = [...currentForm().querySelectorAll('fieldset button')].filter(
    (button) => button.textContent === 'Remove from draft',
  );
  assert.equal(removeButtons.length, 2);
  assert.equal(planting.querySelector('legend').textContent, 'Direct sowing · Type A · Area 1');
  assert.equal(mulch.querySelector('legend').textContent, 'Mulch · Type A · Area 1');
  await choosePlanDate(planting, '2027-04-03');
  await choosePlanDate(mulch, '2027-04-04');
  const inMonth = (date) =>
    [...draftCalendar().querySelectorAll('[data-month-day]')].find((day) =>
      day.getAttribute('aria-label').startsWith(date),
    ).textContent;
  assert.match(inMonth('Apr 3, 2027'), /Type A$/);
  assert.doesNotMatch(inMonth('Apr 3, 2027'), /Direct sowing/);
  assert.match(inMonth('Apr 4, 2027'), /Mulch · Type A$/);
  await submit();
  assert.deepEqual(
    f().activities.map((activity) => [activity.activityType, activity.areaId, activity.plannedDate]),
    [
      ['planting', crop.id, '2027-04-03'],
      ['mulch', crop.id, '2027-04-04'],
    ],
  );
  // Saved, a title holds the mark of the number, and the work keeps the number.
  assert.deepEqual(
    f().activities.map((activity) => [activity.title, activity.areaNumbers]),
    [
      ['Direct sowing · Type A · Area {#}', '1'],
      ['Mulch · Type A · Area {#}', '1'],
    ],
  );
  await switchPage('actualState');
  await calendar();
  await change(visible('aside input[type=date]')[0], '2027-04-03');
  assert.match(agenda()[0].textContent, /Herbs · Area 1/);
  await change(visible('aside input[type=date]')[0], '2027-04-04');
  assert.match(agenda()[0].textContent, /Mulch/);
});

test('Plan shows saved titles as written and the place of a scheduled activity separately', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  const area = patternArea('single', { lengthCm: 100 });
  const bed = { ...garden.beds[0], areaPlan: patternPlan(area) };
  const scoped = { bedId: bed.id, areaId: area.id, notes: '', plannedDate: '2026-03-15' };
  const rows = [
    {
      ...scoped,
      id: 'saved-draft',
      activityType: 'planting',
      activityKey: JSON.stringify(['planting', bed.id, area.id, [], []]),
      title: 'Planting · Area 1',
    },
    {
      ...scoped,
      id: 'custom-draft',
      activityType: 'other',
      title: 'Water gently · Herbs · Area 1',
    },
  ];
  await open({
    drafts: [draft('draft-a', 'Spring', { ...garden, beds: [bed] })],
    draftActivities: { 'draft-a': { version: 1, rows } },
    activityProposals: [
      { type: 'planting', bedId: bed.id, areaId: area.id },
      { type: 'layout', bedId: bed.id, areaId: area.id },
    ],
    activities: [
      {
        ...scoped,
        id: 'scheduled-activity',
        gardenId: garden.id,
        sourceDraftId: 'draft-a',
        activityType: 'mulch',
        status: 'planned',
        title: 'Mulch · Area 1',
        version: 1,
        order: 1,
      },
      {
        ...scoped,
        id: 'scheduled-preparation',
        gardenId: garden.id,
        sourceDraftId: 'draft-a',
        activityType: 'care',
        status: 'planned',
        title: 'Loosen soil',
        version: 1,
        order: 2,
      },
    ],
  });
  await editDraft();
  await click('Plan draft');
  assert.equal(document.querySelector('#saved-draft legend').textContent, 'Planting · Area 1');
  assert.equal(document.querySelector('#custom-draft legend').textContent, 'Water gently · Herbs · Area 1');
  assert.equal(activityRow('Layout work').querySelector('legend').textContent, 'Layout work');
  assert.equal(document.querySelector('#scheduled-preparation h3').textContent, 'Loosen soil');
  const preparationEntry = rowButton(draftCalendar(), 'Loosen soil');
  assert.equal(preparationEntry.textContent, 'Loosen soil');
  assert.equal(
    document.getElementById(preparationEntry.getAttribute('aria-describedby')).textContent,
    'Herbs · Area 1',
  );
  assert.equal(document.querySelector('#scheduled-activity h3').textContent, 'Mulch · Area 1');
});

test('both calendars show scheduled titles as saved and the location separately', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  const fixture = transplantReadinessFixture();
  const titles = ['Harvest herbs', 'Layout work', 'Transplant · Type A · Area 1', 'Water gently · Herbs · Area 1'];
  const types = ['harvest', 'layout', 'transplant', 'care'];
  await open({
    ...fixture,
    gardens: [fixture.garden],
    activities: titles.map((title, index) => ({
      id: `scheduled-${index}`,
      title,
      gardenId: garden.id,
      sourceDraftId: 'draft-a',
      bedId: fixture.bed.id,
      bedName: fixture.bed.name,
      areaId: fixture.area.id,
      areaNumber: 1,
      activityType: types[index],
      plannedDate: day(),
      notes: '',
      status: 'planned',
      version: 1,
      order: index + 1,
      ...(index === 2 ? { seedbedLines: [{ crop: fixture.crop, planned: 1, buffer: 0, sources: [] }] } : {}),
    })),
  });
  await calendar();
  assert.deepEqual(
    agenda().map((item) => item.querySelector('strong').textContent),
    titles,
  );
  await click('Open full calendar');
  const articles = visible('section[aria-label="Activities agenda"] li > h3');
  assert.deepEqual(
    articles.map((node) => node.textContent),
    [...titles, 'Record existing'],
    visible('section[aria-label="Activities agenda"]')[0]?.textContent,
  );
  assert.match(articles[0].closest('li').textContent, /Garden · Herbs · Area 1/);
});

test('Plan groups work by bed, puts transplants first and shows remaining and total activities', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  const fixture = withManualSowing(transplantReadinessFixture());
  const { bed, area, crop } = fixture;
  const secondArea = patternArea('single', { id: 'second-area', lengthCm: 100 });
  const secondBed = { ...bed, id: 'bed-b', name: 'Greens', xCm: 150, areaPlan: patternPlan(secondArea) };
  fixture.garden.beds.push(secondBed);
  fixture.drafts[0].document.beds.push(secondBed);
  fixture.drafts[0].document.seedbed.links.push({
    bedId: secondBed.id,
    areaId: secondArea.id,
    cropKey: crop.id,
    transplantOnly: true,
  });
  fixture.activityProposals.unshift(
    {
      type: 'planting',
      bedId: secondBed.id,
      areaId: secondArea.id,
      changes: [
        { facet: 'crop', bed: secondBed.id, area: secondArea.id, before: null, after: { pattern: secondArea.pattern } },
      ],
    },
    { type: 'mulch', bedId: bed.id, areaId: area.id },
  );
  fixture.activityProposals.push({ type: 'layout', bedId: secondBed.id }, { type: 'layout', bedId: bed.id });
  await open({
    ...fixture,
    activities: [
      {
        id: 'scheduled-care',
        gardenId: garden.id,
        sourceDraftId: 'draft-a',
        bedId: bed.id,
        activityType: 'care',
        status: 'planned',
        title: 'Water the herbs',
        notes: '',
        version: 1,
        order: 1,
        plannedDate: '2026-03-12',
      },
    ],
  });
  await editDraft();
  await click('Plan draft');
  const groups = activityGroups;
  const groupName = (group) => document.getElementById(group.getAttribute('aria-labelledby')).textContent;
  const toggleGroup = (group) => act(async () => group.querySelector('summary').click());
  const [herbs, greens] = groups();
  assert.deepEqual(groups().map(groupName), ['Herbs', 'Greens']);
  assert.ok(groups().every((group) => !group.open));
  const titles = (group) =>
    [...group.querySelectorAll('details[data-draft-activity-card] > summary > span > span:first-child')].map(
      (item) => item.textContent,
    );
  assert.deepEqual(titles(herbs), [
    'Transplant · Type A · Area 1',
    'Seedbed sowing · Type A',
    'Layout work',
    'Dressing',
    'Mulch · Type A · Area 1',
    'Water the herbs',
  ]);
  assert.deepEqual(titles(greens), ['Transplant · Type A · Area 1', 'Layout work', 'Dressing']);
  assert.match(herbs.textContent, /Water the herbs.*Scheduled/s);
  assert.ok(planRows().every((row) => planCalendar(row)));

  const preparation = [...greens.querySelectorAll('fieldset[id]')].find((row) =>
    row.querySelector('legend').textContent.startsWith('Layout work'),
  );
  await toggleGroup(greens);
  assert.equal(greens.open, true);
  assert.equal(herbs.open, false);
  await choosePlanDate(preparation, '2026-03-12');
  assert.equal(greens.open, true);
  assert.equal(planCalendar(herbs).querySelector('[aria-pressed="true"]'), null);
  await toggleGroup(greens);
  assert.equal(greens.open, false);
  assert.match(greens.querySelector('summary').textContent, /2 of 2 to plan/);
  assert.match(herbs.querySelector('summary').textContent, /4 of 5 to plan/);
  await submit();
  assert.equal(herbs.open, true);
  assert.equal(greens.open, false);
  assert.equal(document.activeElement, planCards('Seedbed sowing')[0].querySelector(':scope > summary'));
  assert.match(herbs.textContent, /Choose a date on the calendar/);
  assert.equal(planDay(preparation, '2026-03-12').getAttribute('aria-pressed'), 'true');
  await act(async () => rowButton(preparation, 'Clear date').click());
  assert.equal(planCalendar(preparation).querySelector('[aria-pressed="true"]'), null);
  await toggleGroup(herbs);

  await click('Add activity');
  assert.equal(groupName(groups()[0]), 'Whole garden');
  assert.equal(greens.open, false);
  const manual = groups()[0].querySelector('fieldset');
  await choosePlanDate(manual, '2026-03-20');
  await change(field('Scope'), secondBed.id);
  assert.deepEqual(groups().map(groupName), ['Herbs', 'Greens']);
  assert.equal(greens.open, true);
  const moved = greens.querySelector(`fieldset[id="${manual.id}"]`);
  assert.equal(document.activeElement, moved);
  assert.equal(planDay(moved, '2026-03-20').getAttribute('aria-pressed'), 'true');
});

test('the draft calendar keeps readable activity labels, compact counts and full agenda titles', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  await open(withManualSowing(transplantReadinessFixture()));
  await editDraft();
  await click('Plan draft');
  const sowing = activityRow('Seedbed sowing');
  await assignTransplant(planCards('Transplant')[0], '2026-03-20');
  await choosePlanDate(sowing, '2026-03-20');
  const calendar = draftCalendar();
  const cell = [...calendar.querySelectorAll('[data-month-day]')].find((button) =>
    button.getAttribute('aria-label').startsWith('Mar 20, 2026, 2 activities'),
  );
  assert.ok(cell);
  assert.equal(cell.querySelector('abbr'), null);
  assert.match(cell.textContent, /2.*Type A.*Type A/s);
  assert.match(cell.getAttribute('aria-label'), /Seedbed sowing · Type A.*Transplant · Type A · Area 1 · Herbs/s);
  await act(async () => cell.click());
  const agenda = calendar.querySelector('[aria-label="Activities"]');
  assert.equal(rowButton(agenda, 'Transplant').textContent, 'Transplant · Type A · Area 1');
  assert.match(agenda.textContent, /Herbs · Area 1/);
  await act(async () => rowButton(agenda, 'Seedbed sowing · Type A').click());
  assert.equal(document.activeElement, planCard(sowing).querySelector(':scope > summary'));
});

test('the phone planner lists activities above bed groups and schedules one with other rows undated', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  const restore = emulatePhone();
  try {
    const fixture = withManualSowing(transplantReadinessFixture());
    fixture.activityProposals.push({
      type: 'layout',
      bedId: fixture.bed.id,
      areaId: fixture.area.id,
      changes: [{ facet: 'area', bed: fixture.bed.id, area: fixture.area.id, before: null, after: fixture.area }],
    });
    await open(fixture);
    await click('Drafts');
    await click('Go to draft');
    await click('Plan draft');
    const calendar = draftCalendar();
    const list = activityList();
    assert.equal(calendar.nextElementSibling, list);
    const transplant = () => planCards('Transplant')[0];
    const sowing = activityRow('Seedbed sowing');
    const preparation = activityRow('Layout work');
    assert.doesNotMatch(preparation.textContent, /Preparation window/);
    assert.equal(rowButton(preparation, 'Use suggested date'), undefined);
    await choosePlanDate(preparation, '2026-04-19');
    await assignTransplant(transplant(), '2026-05-05');
    assert.match(preparation.textContent, /Preparation window · Apr 20.*25/);
    assert.match(preparation.textContent, /The selected date falls outside the current recommendation/);
    assert.equal(planDay(preparation, '2026-04-19').getAttribute('aria-pressed'), 'true');
    await change(sowing.querySelector('textarea'), 'Keep the tray indoors.');
    await act(async () => rowButton(transplant(), 'Schedule').click());
    assert.deepEqual(
      f().activities.map((activity) => [activity.activityType, activity.plannedDate]),
      [['transplant', '2026-05-05']],
    );
    assert.equal(sowing.querySelector('textarea').value, 'Keep the tray indoors.');
    assert.equal(planCalendar(sowing).querySelector('[aria-pressed="true"]'), null);
    assert.match(list.querySelector('summary').textContent, /2 of 3 to plan/);
    assert.match(transplant().querySelector(':scope > summary').textContent, /May 5, 2026 · Scheduled$/);
    assert.match(planDay(transplant(), '2026-05-05').textContent, /◷ 6/);
    assert.ok(button('Schedule activities'));
    assert.equal(f().activities.length, 1);
  } finally {
    restore();
  }
});

test('Record done confirms seedbed quantities and keeps the planner open through a failed write and retry', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  await open(withManualSowing(transplantReadinessFixture()));
  await editDraft();
  await click('Plan draft');
  const sowing = activityRow('Seedbed sowing');
  const transplantNotes = () => labelled('Notes', planCards('Transplant')[0]);
  await assignTransplant(planCards('Transplant')[0], '2026-05-05');
  await change(transplantNotes(), 'Keep these transplant notes.');
  await act(async () => rowButton(sowing, 'Record done').click());
  assert.ok(document.querySelector('dialog[open]'));
  assert.equal(field('Date').value, day());
  await change(field('Notes'), 'Sowed the nursery tray.');
  await act(async () => document.querySelector('dialog[open] input[type="checkbox"]').click());
  f().failing('recordCompletion', Error('Recording unavailable'));
  await click('Record done');
  assert.match(currentForm().textContent, /Check your connection/);
  assert.equal(f().activities.length, 0);
  assert.equal(field('Notes').value, 'Sowed the nursery tray.');
  delete f().completionSave;
  await click('Record done');
  assert.equal(document.querySelector('dialog[open]'), null);
  assert.deepEqual(
    f().activities.map((activity) => [activity.activityType, activity.status, activity.completedDate]),
    [['seedbed_sowing', 'completed', day()]],
  );
  assert.equal(f().seedbedEvents[0].changes[0].sown, 8);
  assert.equal(transplantNotes().value, 'Keep these transplant notes.');
  assert.match(planDay(planCards('Transplant')[0], '2026-05-05').textContent, /◐ 6/);
  assert.match(activityGroups()[0].querySelector('summary').textContent, /1 of 2 to plan/);
  assert.match(draftCalendar().textContent, /Seedbed sowing · Type ACompleted/);
});

test('the draft calendar opens the outdoor activity without setting its date', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  const fixture = withManualSowing(transplantReadinessFixture());
  await open(fixture);
  await editDraft();
  await click('Plan draft');
  const sowing = activityRow('Seedbed sowing');
  await choosePlanDate(sowing, '2026-03-20');
  await change(sowing.querySelector('textarea'), 'Cover the tray after sowing.');
  const calendar = draftCalendar();
  assert.match(calendar.textContent, /Seedbed sowing/);
  // Its suggested day shows it, though it has no date.
  await choosePlanDate(calendar, '2026-05-02');
  await act(async () => rowButton(draftCalendar(), 'Transplant · Type A · Area 1').click());
  const [transplant] = planCards('Transplant');
  assert.equal(document.activeElement, transplant.querySelector(':scope > summary'));
  assert.equal(planCalendar(transplant).querySelector('[aria-pressed="true"]'), null);
  assert.match(transplant.querySelector(':scope > summary').textContent, /Undated$/);
  assert.equal(activityRow('Seedbed sowing').querySelector('textarea').value, 'Cover the tray after sowing.');
  assert.equal(planDay(activityRow('Seedbed sowing'), '2026-03-20').getAttribute('aria-pressed'), 'true');
  assert.equal(f().planWrites, undefined);
});

for (const recorded of [false, true]) {
  test(`Plan shows Italian activity labels and colors by bed in the ${recorded ? 'recorded' : 'editable'} draft`, async (t) => {
    t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
    const [herbs] = garden.beds;
    const greens = { ...herbs, id: 'bed-b', name: 'Greens', xCm: 150 };
    const saved = { ...garden, beds: [herbs, greens] };
    const spring = draft('draft-a', 'Spring', saved);
    const activity = {
      gardenId: saved.id,
      sourceDraftId: spring.id,
      plannedSourceVersion: spring.version,
      activityType: 'care',
      notes: '',
      version: 1,
      plannedDate: '2026-03-10',
    };
    const history = record('existing', '2026-03-10', saved);
    await open({
      locale: 'it',
      garden: saved,
      drafts: [spring],
      activityProposals: [],
      records: [recorded ? { ...history, sourceDraftId: spring.id, sourceDraftVersion: spring.version } : history],
      activities: [
        {
          ...activity,
          id: 'water-herbs',
          bedId: herbs.id,
          order: 1,
          title: 'Water herbs',
          status: 'completed',
          completedDate: activity.plannedDate,
        },
        { ...activity, id: 'weed-herbs', bedId: herbs.id, order: 2, title: 'Weed herbs', status: 'cancelled' },
        {
          ...activity,
          id: 'water-greens',
          bedId: greens.id,
          order: 3,
          title: 'Water greens',
          status: 'completed',
          completedDate: activity.plannedDate,
        },
        { ...activity, id: 'weed-greens', bedId: greens.id, order: 4, title: 'Weed greens', status: 'planned' },
      ],
    });
    await editDraft('draft-a', 'Vai alla bozza');
    await click('Pianifica bozza');
    assert.equal(Boolean(currentForm()), !recorded);
    const groups = [...document.querySelectorAll('[data-draft-activity-group]')];
    assert.equal(groups.length, 2);
    assert.match(groups[0].querySelector('summary').textContent, /Tutto eseguito/);
    assert.match(groups[1].querySelector('summary').textContent, /Tutto in calendario/);
  });
}

// The plan opened again with a seedbed sowing, on 20 March with a note, and the transplant it feeds both on the
// calendar. Returns the draft as it was before, and the two activities as they were scheduled.
async function openScheduledPair(t) {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  const fixture = withManualSowing(transplantReadinessFixture());
  const before = structuredClone(fixture.drafts[0]);
  await open(fixture);
  await editDraft();
  await click('Plan draft');
  const sowing = activityRow('Seedbed sowing');
  await choosePlanDate(sowing, '2026-03-20');
  await assignTransplant(planCards('Transplant')[0], '2026-04-25');
  await change(sowing.querySelector('textarea'), 'Keep the tray indoors.');
  await submit();
  const original = structuredClone(f().activities.find((activity) => activity.activityType === 'seedbed_sowing'));
  const partner = structuredClone(f().activities.find((activity) => activity.activityType === 'transplant'));
  await click('Plan draft');
  return { before, original, partner };
}

const moveSowingBack = () => click('Move back to draft · Seedbed sowing · Type A');

test('Move back to draft takes one activity off the calendar and leaves the matching transplant scheduled', async (t) => {
  const { partner } = await openScheduledPair(t);
  assert.equal(f().activities.length, 2);
  const group = currentForm().querySelector('[data-draft-activity-group]');
  assert.match(group.querySelector('summary').textContent, /All planned/);
  await moveSowingBack();
  assert.match(group.querySelector('summary').textContent, /1 of 2 to plan/);
  assert.deepEqual(f().activities, [partner]);
});

test('an activity moved back to the draft is a row to edit again, with the day and the notes it had', async (t) => {
  await openScheduledPair(t);
  await moveSowingBack();
  assert.equal(planRows().length, 1);
  assert.equal(planDay(planRows()[0], '2026-03-20').getAttribute('aria-pressed'), 'true');
  assert.equal(planRows()[0].querySelector('textarea').value, 'Keep the tray indoors.');
  assert.match(currentForm().textContent, /back in the draft and ready to edit/);
});

test('Move back to draft leaves the draft as it was saved', async (t) => {
  const { before } = await openScheduledPair(t);
  await moveSowingBack();
  assert.deepEqual(f().drafts[0], before);
  assert.equal(f().draftWrites, undefined);
});

test('the plan is left without a question after Move back to draft', async (t) => {
  await openScheduledPair(t);
  await moveSowingBack();
  await click('Back to draft');
  assert.equal(document.querySelector('dialog[open]'), null);
});

test('an activity moved back to the draft is a row of the plan, on its day, when the app opens again', async (t) => {
  await openScheduledPair(t);
  await moveSowingBack();
  await click('Back to draft');
  const updatedFixture = f();
  await act(async () => root.unmount());
  await open(updatedFixture);
  await editDraft();
  await click('Plan draft');
  assert.equal(planRows().length, 1);
  assert.equal(planDay(planRows()[0], '2026-03-20').getAttribute('aria-pressed'), 'true');
});

test('a row moved back to the draft, changed and saved on leaving, is scheduled as new work beside the transplant', async (t) => {
  const { original, partner } = await openScheduledPair(t);
  await moveSowingBack();
  await choosePlanDate(planRows()[0], '2026-03-25');
  await change(planRows()[0].querySelector('input[maxlength="120"]'), 'Seedbed first batch');
  await click('Back to draft');
  await click('Save and leave');
  assert.deepEqual(f().activities, [partner]);
  assert.equal(f().planWrites.length, 2);
  await click('Plan draft');
  assert.equal(planRows().length, 1);
  await submit();
  assert.equal(f().planWrites.length, 3);
  const replacement = f().activities.find((activity) => activity.id !== partner.id);
  assert.notEqual(replacement.id, original.id);
  assert.deepEqual(
    [replacement.plannedDate, replacement.title, replacement.notes],
    ['2026-03-25', 'Seedbed first batch', 'Keep the tray indoors.'],
  );
  assert.deepEqual(replacement.seedbedLines, original.seedbedLines);
  assert.deepEqual(f().activities[0], partner);
});

test('a sowing scheduled again after Move back to draft keeps its saved seed plan', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  await open(withManualSowing(transplantReadinessFixture()));
  await editDraft();
  await click('Plan draft');
  await choosePlanDate(activityRow('Seedbed sowing'), '2026-03-20');
  await assignTransplant(planCards('Transplant')[0], '2026-04-25');
  await submit();
  const original = structuredClone(f().activities.find((activity) => activity.activityType === 'seedbed_sowing'));
  await click('Plan draft');
  await click('Move back to draft · Seedbed sowing · Type A');
  await submit();
  const replacement = f().activities.find((activity) => activity.activityType === 'seedbed_sowing');
  assert.notEqual(replacement.id, original.id);
  assert.deepEqual(replacement.seedbedLines, original.seedbedLines);
});

test('a sowing returned by Move back to draft keeps its saved seed plan after another activity is recorded', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  const fixture = withManualSowing(transplantReadinessFixture());
  const { bed, area } = fixture;
  fixture.activityProposals = [
    ...fixture.activityProposals,
    {
      type: 'layout',
      bedId: bed.id,
      areaId: area.id,
      changes: [{ facet: 'area', bed: bed.id, area: area.id, before: null, after: area }],
    },
  ];
  await open(fixture);
  await editDraft();
  await click('Plan draft');
  await choosePlanDate(activityRow('Seedbed sowing'), '2026-03-20');
  await assignTransplant(planCards('Transplant')[0], '2026-04-25');
  await act(async () => rowButton(activityRow('Seedbed sowing'), 'Schedule').click());
  await act(async () => rowButton(planCards('Transplant')[0], 'Schedule').click());
  const original = structuredClone(f().activities.find((activity) => activity.activityType === 'seedbed_sowing'));
  assert.ok(original, 'the sowing is scheduled');
  await click('Move back to draft · Seedbed sowing · Type A');
  await act(async () => rowButton(activityRow('Layout work'), 'Record done').click());
  await act(async () => field('I confirm').click());
  await submit();
  assert.equal(f().activities.find((activity) => activity.activityType === 'layout')?.status, 'completed');
  await act(async () => rowButton(activityRow('Seedbed sowing'), 'Schedule').click());
  const replacement = f().activities.find(
    (activity) => activity.activityType === 'seedbed_sowing' && activity.id !== original.id,
  );
  assert.ok(replacement, 'the sowing is scheduled again');
  assert.deepEqual(replacement.seedbedLines, original.seedbedLines);
});

test('a returned manual activity keeps its editable type and checklist after a lost response and reload', async () => {
  const fixture = transplantReadinessFixture();
  fixture.activityProposals = [];
  fixture.activities = [
    {
      id: 'existing',
      gardenId: garden.id,
      sourceDraftId: 'draft-a',
      bedId: '',
      activityType: 'care',
      status: 'planned',
      title: 'Water seedlings',
      notes: 'Water in the morning',
      version: 1,
      order: 1,
      plannedDate: '2026-03-21',
      workRecap: 'Check the greenhouse',
      workItems: [
        { id: 'water', text: 'Fill the watering can', done: true },
        { id: 'look', text: 'Look at the seedlings', done: false },
      ],
    },
  ];
  await open(fixture);
  await editDraft();
  await click('Plan draft');
  f().failing('unplan', Error('Unplan failed'));
  await click('Move back to draft · Water seedlings');
  assert.equal(f().activities.length, 1);
  assert.equal(planRows().length, 0);
  await click('Back to draft');
  await click('Plan draft');
  assert.equal(planRows().length, 0);
  delete f().unplanSave;
  f().unplanResponse = () => {
    throw Error('Response lost');
  };
  await click('Move back to draft · Water seedlings');
  assert.equal(f().activities.length, 0);
  assert.equal(planRows().length, 0);
  const updatedFixture = f();
  await act(async () => root.unmount());
  await open(updatedFixture);
  await editDraft();
  await click('Plan draft');
  const [returned] = planRows();
  assert.equal(returned.querySelector('select').value, 'care');
  assert.equal(planDay(returned, '2026-03-21').getAttribute('aria-pressed'), 'true');
  assert.match(returned.textContent, /Fill the watering can/);
  assert.equal(returned.querySelector('input[type=checkbox]').checked, true);
  assert.equal(returned.querySelector('textarea').value, 'Water in the morning');
  assert.equal(f().planWrites, undefined);
});

// A draft with one manual activity already scheduled, and nothing else to plan.
function scheduledCareFixture() {
  const fixture = transplantReadinessFixture();
  fixture.activityProposals = [];
  fixture.activities = [
    {
      id: 'existing',
      gardenId: garden.id,
      sourceDraftId: 'draft-a',
      bedId: '',
      activityType: 'care',
      status: 'planned',
      title: 'Water seedlings',
      notes: '',
      version: 1,
      order: 1,
      plannedDate: '2026-03-21',
    },
  ];
  return fixture;
}

test('Move back to draft of an activity that is no longer pending says so and changes nothing', async () => {
  await open(scheduledCareFixture());
  await editDraft();
  await click('Plan draft');
  f().activities[0].status = 'completed';
  let requested = false;
  f().unplanSave = () => {
    requested = true;
  };
  await click('Move back to draft · Water seedlings');
  assert.match(currentForm().textContent, /This activity is no longer pending/);
  assert.equal(requested, false);
  assert.equal(f().activities.length, 1);
  assert.equal(planRows().length, 0);
});

test("Move back to draft when the plan's rows cannot be saved says so and sends no request", async () => {
  await open(scheduledCareFixture());
  await editDraft();
  await click('Plan draft');
  f().failing('savePlanRows');
  let requested = false;
  f().unplanSave = () => {
    requested = true;
  };
  await click('Move back to draft · Water seedlings');
  assert.match(currentForm().textContent, /Check your connection/);
  assert.equal(requested, false);
  assert.equal(f().activities.length, 1);
});

test('after Move back to draft the draft no longer reads as saved', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  const fixture = transplantReadinessFixture();
  fixture.drafts[0].document.seedbed.manual.push({ crop: fixture.crop, seeds: 3 });
  fixture.activities = scheduledCareFixture().activities;
  await open(fixture);
  await editDraft();
  await click('Plan draft');
  await act(async () => rowButton(activityRow('Seedbed sowing'), 'Remove from draft').click());
  await click('Save draft changes');
  assert.match(currentForm().textContent, /Draft changes saved/);
  await click('Move back to draft · Water seedlings');
  assert.doesNotMatch(currentForm().textContent, /Draft changes saved/);
});

test('after Move back to draft of a transplant its positions can be planned again', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  await open(withManualSowing(transplantReadinessFixture()));
  await editDraft();
  await click('Plan draft');
  await choosePlanDate(activityRow('Seedbed sowing'), '2026-03-20');
  await assignTransplant(planCards('Transplant')[0], '2026-04-25');
  await submit();
  const scheduled = structuredClone(f().activities.find((activity) => activity.activityType === 'transplant'));
  await click('Plan draft');
  const card = () => planCards('Transplant')[0];
  if (!card().open) await act(async () => card().querySelector('summary').click());
  await act(async () => rowButton(card(), 'Move back to draft').click());
  assert.equal(
    f().activities.some((activity) => activity.id === scheduled.id),
    false,
  );
  await assignTransplant(card(), '2026-04-26');
  await submit();
  const again = f().activities.find((activity) => activity.activityType === 'transplant');
  assert.deepEqual(again.transplantBatch.positions, scheduled.transplantBatch.positions);
});

test('a scheduled transplant edit that fails to save says why and stays open', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  await open(withManualSowing(transplantReadinessFixture()));
  await editDraft();
  await click('Plan draft');
  await choosePlanDate(activityRow('Seedbed sowing'), '2026-03-20');
  await assignTransplant(planCards('Transplant')[0], '2026-04-25');
  await submit();
  const scheduled = structuredClone(f().activities.find((activity) => activity.activityType === 'transplant'));
  await click('Plan draft');
  const card = () => planCards('Transplant')[0];
  if (!card().open) await act(async () => card().querySelector('summary').click());
  await act(async () => rowButton(card(), 'Edit scheduled batch').click());
  const chosen = card().querySelector('button[aria-label^="Type A, row"][aria-pressed="true"]');
  await act(async () => chosen.click());
  f().failing('reviseTransplant');
  await act(async () => rowButton(card(), 'Save scheduled batch').click());
  assert.match(document.body.textContent, /Could not connect\. Check your connection and try again\./);
  assert.ok(rowButton(card(), 'Save scheduled batch'));
  assert.equal(chosen.getAttribute('aria-pressed'), 'false');
  assert.deepEqual(
    f().activities.find((activity) => activity.id === scheduled.id).transplantBatch,
    scheduled.transplantBatch,
  );
});

// Opens the form that records the whole draft, with one activity already scheduled.
async function openRecordWholeDraft(t) {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  const fixture = withManualSowing(transplantReadinessFixture());
  fixture.activities = [
    {
      id: 'existing',
      gardenId: garden.id,
      sourceDraftId: 'draft-a',
      bedId: '',
      activityType: 'care',
      status: 'planned',
      title: 'Water seedlings',
      notes: '',
      version: 1,
      order: 1,
      plannedDate: '2026-03-21',
    },
  ];
  await open(fixture);
  await editDraft();
  await click('Plan draft');
  await choosePlanDate(planRows()[0], '2026-03-20');
  await click('Back to draft');
  await click('Save and leave');
  await draftAction('Record this draft without scheduling');
  await act(async () => field('I confirm').click());
}

test('a future date on the whole-draft record shows the app message', async (t) => {
  await openRecordWholeDraft(t);
  await change(field('Date'), '2026-03-20');
  await submit();
  const date = field('Date');
  assert.match(fieldProblem(date), /Choose today or an earlier date to record this draft/);
  assert.equal(document.activeElement, date, 'the date takes the focus');
});

test('recording the whole draft makes that Plan version read-only without scheduling draft edits', async (t) => {
  await openRecordWholeDraft(t);
  const date = field('Date');
  const before = f().records.length;
  assert.equal(date.max, day());
  await change(date, '2026-03-20');
  assert.equal(date.validity.rangeOverflow, true);
  await submit();
  assert.equal(f().records.length, before);
  await change(date, day());
  await submit();
  assert.equal(f().records.length, before + 1);
  assert.equal(f().planWrites, undefined);
  assert.equal(f().activities.length, 1);
  await editDraft();
  await click('Plan draft');
  const plan = visible('[data-workspace-screen="draft-plan"]')[0];
  assert.match(plan.textContent, /This draft version has been recorded/);
  assert.match(plan.textContent, /Water seedlings/);
  assert.equal(button('Move back to draft · Water seedlings'), undefined);
  assert.equal(button('Schedule activities'), undefined);
  assert.equal(currentForm(), undefined);
  await click('Back to draft');
  await move(75);
  await click('Plan draft');
  assert.ok(button('Move back to draft · Water seedlings'));
});

test('green manure profiles suggest seasonal cutting checks and keep chosen dates when scheduling the linked work', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  const firstCrop = patternArea('single').pattern.crop;
  const secondCrop = { ...firstCrop, id: 'cover-crop-b', name: 'Cover crop B' };
  const area = {
    id: 'green-area',
    xCm: 0,
    yCm: 0,
    widthCm: 100,
    lengthCm: 100,
    name: '',
    kind: 'broadcast',
    purpose: 'green_manure',
    density: 12,
    densityUnit: 'g_m2',
    mulch: [],
    sowing: {
      kind: 'mixture',
      mixture: {
        id: 'mix',
        name: 'Garden cover',
        notes: '',
        version: 1,
        components: [
          { crop: firstCrop, percentage: 75 },
          { crop: secondCrop, percentage: 25 },
        ],
      },
    },
  };
  const bed = { ...garden.beds[0], areaPlan: patternPlan(area) };
  const doc = {
    ...garden,
    beds: [bed],
    location: { countryCode: 'IT', regionCode: 'IT-25', displayName: 'Lombardia' },
  };
  const after = {
    kind: area.kind,
    purpose: area.purpose,
    density: area.density,
    densityUnit: area.densityUnit,
    sowing: area.sowing,
  };
  const proposal = {
    type: 'planting',
    bedId: bed.id,
    areaId: area.id,
    changes: [{ facet: 'crop', bed: bed.id, area: area.id, before: null, after }],
  };
  const references = adviceReferences();
  references.calendar_windows[0].start_month = 4;
  references.calendar_windows[0].end_month = 10;
  references.plant_calendar_entries.push({
    ...references.plant_calendar_entries[0],
    id: 'cover-b',
    crop_id: secondCrop.id,
  });
  references.calendar_windows.push({
    id: 'cover-b-window',
    calendar_entry_id: 'cover-b',
    start_month: 4,
    end_month: 5,
  });
  await open({ garden: doc, drafts: [draft('draft-a', 'Cover', doc)], references, activityProposals: [proposal] });
  await editDraft();
  await click('Plan draft');
  const row = planRows()[0];
  assert.match(row.textContent, /Garden cover · 12 g total.*Type A · 9 g.*Cover crop B · 3 g/s);
  // Under its title the row names the crops it sows, as a list.
  assert.equal(row.querySelector(':scope > p').textContent, 'Type A and Cover crop B');
  await choosePlanDate(row, '2026-10-01');
  await change(field('Green manure profile'), 'autumn');
  assert.match(activityRow('Cut green manure').textContent, /Apr 1.*May 31, 2027/);
  assert.match(row.textContent, /choose a date on the calendar/);
  await change(field('Green manure profile'), '');
  await choosePlanDate(row, '2026-04-01');
  await change(field('Green manure profile'), 'spring');
  assert.match(activityRow('Cut green manure').textContent, /May 13.*Jun 3, 2026/);
  assert.match(row.textContent, /Apr 1.*May 31, 2026/);
  const cutCalendar = () => activityRow('Cut green manure');
  await act(async () => planCalendar(cutCalendar()).querySelector('[aria-label="Previous work month"]').click());
  assert.equal(planDay(cutCalendar(), '2026-03-31').disabled, true);
  // Today comes before the sowing, so the cut's calendar cannot offer it; the sowing's can.
  assert.equal(rowButton(planCalendar(cutCalendar()), 'Today'), undefined);
  assert.ok(rowButton(planCalendar(activityRow('Sow green manure')), 'Today'));
  await choosePlanDate(cutCalendar(), '2026-05-17');
  await change(field('Next crop date'), '2026-05-16');
  assert.match(cutCalendar().textContent, /The next crop is planned before the green manure cut/);
  await click('Save draft changes');
  await click('Back to draft');
  await click('Plan draft');
  assert.equal(field('Green manure profile').value, 'spring');
  assert.equal(planDay(cutCalendar(), '2026-05-17').getAttribute('aria-pressed'), 'true');
  assert.equal(rowButton(cutCalendar(), 'Schedule').disabled, true);
  await act(async () => rowButton(activityRow('Sow green manure'), 'Schedule').click());
  assert.equal(f().activities.length, 1);
  assert.equal(planDay(cutCalendar(), '2026-05-17').getAttribute('aria-pressed'), 'true');
  assert.equal(rowButton(cutCalendar(), 'Schedule').disabled, false);
  await act(async () => rowButton(cutCalendar(), 'Schedule').click());
  assert.equal(f().activities.length, 2);
  await click('Back to draft');
  const [sowing, cut] = f().activities;
  assert.equal(sowing.activityType, 'planting');
  assert.equal(sowing.plannedDate, '2026-04-01');
  assert.equal(cut.activityType, 'mulch');
  assert.equal(cut.plannedDate, '2026-05-17');
  assert.deepEqual(cut.greenManureCut, { profile: 'spring', sowingId: sowing.id, nextCropDate: '2026-05-16' });

  sowing.status = 'completed';
  sowing.completedDate = '2026-04-15';
  f().activityProposals = [];
  await editDraft();
  await click('Plan draft');
  assert.match(currentForm().textContent, /May 17, 2026.*May 27.*Jun 17, 2026/s);
  assert.equal(planRows().length, 0);
  await click('Back to draft');
  cut.status = 'completed';
  cut.completedDate = '2026-06-01';
  f().activityProposals = [proposal];
  await click('Plan draft');
  assert.match(currentForm().textContent, /Completed.*Apr 15, 2026.*Completed.*Jun 1, 2026/s);
  assert.equal(planRows().length, 0);
});

test('Actual state shows work recorded from the planner without a reload', async () => {
  await open({ records: [] });
  await editDraft();
  await click('Plan draft');
  const row = activityRow('Layout work');
  await choosePlanDate(row, day());
  await act(async () => rowButton(row, 'Record done').click());
  await act(async () => document.querySelector('dialog[open] input[type="checkbox"]').click());
  await click('Record done');
  await click('Back to draft');
  await switchPage('actualState');
  assert.doesNotMatch(document.body.textContent, /No completed garden state/);
  assert.ok(button('Select fixture bed'));
});

test('Actual state shows work recorded from the planner on a day already recorded', async () => {
  // The garden was recorded this morning with no bed; the draft's layout work records its bed.
  await open({ records: [record('morning', day(), { ...garden, beds: [] })] });
  await switchPage('actualState');
  assert.equal(canvasProps('garden').beds.length, 0, 'this morning, no bed');
  await switchPage('drafts');
  await editDraft();
  await click('Plan draft');
  const row = activityRow('Layout work');
  await choosePlanDate(row, day());
  await act(async () => rowButton(row, 'Record done').click());
  await act(async () => document.querySelector('dialog[open] input[type="checkbox"]').click());
  await click('Record done');
  await click('Back to draft');
  await switchPage('actualState');
  assert.equal(canvasProps('garden').beds.length, 1, 'the day shows its newer record');
});

test('Enter in a plan field schedules nothing and keeps the plan open', async () => {
  await open({ records: [] });
  await editDraft();
  await click('Plan draft');
  await choosePlanDate(activityRow('Layout work'), day());
  // A submit of the whole form, as Enter in one of its fields sends it.
  await act(async () => currentForm().requestSubmit());
  assert.equal((f().activities ?? []).length, 0);
  assert.ok(activityRow('Layout work'));
});

test('a schedule retried after another request keeps its request id', async () => {
  await open();
  await editDraft();
  await manualPlan();
  await click('Add activity');
  const [first, second] = planRows();
  await choosePlanDate(first, day());
  await choosePlanDate(second, day());
  f().failing('savePlan', Error('Answer lost'));
  await act(async () => rowButton(first, 'Schedule').click());
  assert.match(currentForm().textContent, /Check your connection/);
  f().planSave = undefined;
  await act(async () => rowButton(second, 'Record done').click());
  await act(async () => field('I confirm').click());
  await submit();
  await act(async () => rowButton(planRows()[0], 'Schedule').click());
  const requests = f().scheduleRequests;
  assert.equal(requests.length, 3);
  assert.notEqual(requests[1], requests[0], 'the recording has its own id');
  assert.equal(requests[2], requests[0], 'the retry sends the first id again');
});

test('after recording from the plan, a new proposal for the same place gets its row', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  const fixture = transplantReadinessFixture();
  const { bed, area } = fixture;
  // The review keeps proposing this layout work, as it would a second change of the same place.
  fixture.activityProposals = [
    {
      type: 'layout',
      bedId: bed.id,
      areaId: area.id,
      changes: [{ facet: 'area', bed: bed.id, area: area.id, before: null, after: area }],
    },
  ];
  await open(fixture);
  await editDraft();
  await click('Plan draft');
  await act(async () => rowButton(activityRow('Layout work'), 'Record done').click());
  await act(async () => field('I confirm').click());
  await submit();
  assert.equal(f().activities[0].status, 'completed');
  assert.ok(activityRow('Layout work'), 'the new proposal has its row');
});

test("after Record done the bed groups follow the plan's new review, as they do when the plan opens again", async () => {
  const [herbs] = garden.beds;
  const old = { id: 'bed-old', name: 'Old bed', xCm: 200, yCm: 200, widthCm: 100, lengthCm: 100 };
  // The record has the herbs elsewhere and a bed the draft takes away; work in that bed was done.
  await open({
    records: [record('old', '2026-01-01', { ...garden, beds: [{ ...herbs, xCm: 50 }, old] })],
    activities: [
      {
        id: 'water-old',
        gardenId: garden.id,
        sourceDraftId: 'draft-a',
        plannedSourceVersion: 1,
        activityType: 'care',
        bedId: old.id,
        order: 1,
        title: 'Water old bed',
        notes: '',
        version: 1,
        status: 'completed',
        plannedDate: '2026-01-02',
        completedDate: '2026-01-02',
      },
    ],
  });
  const groups = () => activityGroups().map((group) => group.querySelector('summary').textContent);
  await editDraft();
  await click('Plan draft');
  const row = activityRow('Layout work');
  await choosePlanDate(row, day());
  await act(async () => rowButton(row, 'Record done').click());
  await act(async () => field('I confirm').click());
  await click('Record done');
  const recorded = groups();
  await click('Back to draft');
  await click('Plan draft');
  assert.deepEqual(recorded, groups());
});

test('a failed planting-method save leaves no focus behind for the next save', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  await open(withManualSowing(transplantReadinessFixture()));
  await editDraft();
  await click('Plan draft');
  const transplant = planCards('Transplant')[0];
  await act(async () => transplant.querySelector('summary').click());
  f().failing('saveDraft', Error('Save refused'));
  await act(async () => rowButton(transplant, 'Direct sowing').click());
  assert.match(currentForm().textContent, /Check your connection/);
  f().draftSave = undefined;
  const sowing = planCards('Seedbed sowing')[0];
  if (!sowing.open) await act(async () => sowing.querySelector('summary').click());
  await act(async () => rowButton(sowing, 'Remove from draft').click());
  button('Save draft changes').focus();
  await click('Save draft changes');
  assert.equal(f().draftWrites.length, 1, 'the second save went through');
  assert.ok(!planRows().includes(document.activeElement), 'focus does not jump to a plan row');
});

test('Move back to draft follows one rule on a transplant card and on any other card', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  const fixture = transplantReadinessFixture();
  const { bed, area } = fixture;
  fixture.activityProposals.push({
    type: 'layout',
    bedId: bed.id,
    areaId: area.id,
    changes: [{ facet: 'area', bed: bed.id, area: area.id, before: null, after: area }],
  });
  await open(fixture);
  await editDraft();
  await click('Plan draft');
  const transplant = () => planCards('Transplant')[0];
  await planTransplantSowing(transplant(), '2026-05-05', 6);
  await act(async () => rowButton(transplant(), 'Schedule').click());
  const layout = activityRow('Layout work');
  await choosePlanDate(layout, '2026-04-19');
  await act(async () => rowButton(layout, 'Schedule').click());
  const unplans = () =>
    [rowButton(transplant(), 'Move back to draft'), button('Move back to draft · Layout work')].map(
      (item) => item.disabled,
    );
  assert.deepEqual(unplans(), [false, false]);
  const sowing = planCards('Seedbed sowing')[0];
  if (!sowing.open) await act(async () => sowing.querySelector('summary').click());
  await change(field('Seeds for Herbs · Area 1'), '12');
  assert.ok(button('Save draft changes'), 'a seedbed change waits to be saved');
  assert.deepEqual(unplans(), [false, false], 'seedbed changes leave both to unplan');
  await act(async () => rowButton(sowing, 'Remove from draft').click());
  assert.deepEqual(unplans(), [true, true], 'a staged removal holds both');
});

test('a planner left open past midnight takes the new day on window focus', async (t) => {
  const evening = new Date(2026, 2, 10, 23, 30);
  t.mock.timers.enable({ apis: ['Date'], now: evening });
  await open();
  await editDraft();
  await manualPlan();
  t.mock.timers.setTime(evening.getTime() + 60 * 60 * 1000);
  await act(async () => window.dispatchEvent(new window.Event('focus')));
  await act(async () => rowButton(planRows()[0], 'Record done').click());
  assert.equal(field('Date').value, '2026-03-11');
});

test('a seed count field can be emptied while typing a new count', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  await open(transplantReadinessFixture());
  await editDraft();
  await click('Plan draft');
  await planTransplantSowing(planCards('Transplant')[0], '2026-05-05', 6);
  const sowing = planCards('Seedbed sowing')[0];
  if (!sowing.open) await act(async () => sowing.querySelector('summary').click());
  const seeds = () => field('Seeds for Herbs · Area 1');
  assert.equal(seeds().value, '8');
  await change(seeds(), '');
  assert.equal(seeds().value, '', 'the field stays empty');
  await change(seeds(), '1');
  await change(seeds(), '12');
  assert.equal(seeds().value, '12');
  assert.match(activityRow('Seedbed sowing').textContent, /12 seeds to sow/);
});

test('rows typed in the plan come back when it opens again, with nothing kept in this browser', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  await open(withManualSowing(transplantReadinessFixture()));
  await editDraft();
  await click('Plan draft');
  await choosePlanDate(activityRow('Seedbed sowing'), '2026-03-20');
  await change(activityRow('Seedbed sowing').querySelector('textarea'), 'Keep the tray indoors.');
  await click('Save draft changes');
  assert.match(currentForm().textContent, /Draft changes saved/);
  const saved = Object.values(f().draftActivities ?? {}).flatMap((list) => list.rows);
  assert.ok(saved.some((row) => row.plannedDate === '2026-03-20' && row.notes === 'Keep the tray indoors.'));
  const fixture = f();
  await act(async () => root.unmount());
  window.localStorage.clear();
  await open(fixture);
  await editDraft();
  await click('Plan draft');
  const row = activityRow('Seedbed sowing');
  assert.equal(planDay(row, '2026-03-20').getAttribute('aria-pressed'), 'true');
  assert.equal(row.querySelector('textarea').value, 'Keep the tray indoors.');
});

test('saving the rows over a list another member saved says so and reloads the plan on request', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  await open(withManualSowing(transplantReadinessFixture()));
  await editDraft();
  await click('Plan draft');
  await choosePlanDate(activityRow('Seedbed sowing'), '2026-03-20');
  // Another member saved the plan's rows since this one opened.
  f().draftActivities = { [f().drafts[0].id]: { version: 4, rows: [] } };
  await click('Save draft changes');
  assert.match(currentForm().textContent, /Someone changed this/);
  assert.doesNotMatch(currentForm().textContent, /Draft changes saved/);
  await click('Reload plan');
  assert.doesNotMatch(currentForm().textContent, /Someone changed this/);
  assert.equal(planDay(activityRow('Seedbed sowing'), '2026-03-20').getAttribute('aria-pressed'), 'true');
});

test('Reload plan shows the rows another member saved, and the plan saves over them', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  await open(withManualSowing(transplantReadinessFixture()));
  await editDraft();
  await click('Plan draft');
  await choosePlanDate(activityRow('Seedbed sowing'), '2026-03-20');
  await click('Save draft changes');
  const id = f().drafts[0].id;
  const saved = f().draftActivities[id];
  // Another member saved the plan's rows since, with a note of their own.
  const theirs = saved.rows.map((row) => ({ ...row, notes: 'Water from below.' }));
  f().draftActivities = { [id]: { version: saved.version + 3, rows: theirs } };
  await choosePlanDate(activityRow('Seedbed sowing'), '2026-03-21');
  await click('Save draft changes');
  assert.match(currentForm().textContent, /Someone changed this plan/);
  await click('Reload plan');
  assert.equal(activityRow('Seedbed sowing').querySelector('textarea').value, 'Water from below.');
  assert.equal(planDay(activityRow('Seedbed sowing'), '2026-03-21').getAttribute('aria-pressed'), 'true');
  await choosePlanDate(activityRow('Seedbed sowing'), '2026-03-22');
  await click('Save draft changes');
  assert.match(currentForm().textContent, /Draft changes saved/);
  const list = f().draftActivities[id];
  assert.equal(list.version, saved.version + 4);
  assert.ok(list.rows.some((row) => row.plannedDate === '2026-03-22' && row.notes === 'Water from below.'));
});

test('after the plan saved the draft, Reload plan reads the draft as saved and the plan saves again', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  await open(withManualSowing(transplantReadinessFixture()));
  await editDraft();
  await click('Plan draft');
  await act(async () => rowButton(activityRow('Seedbed sowing'), 'Remove from draft').click());
  // Another member saved the plan's rows since this one opened.
  f().draftActivities = { [f().drafts[0].id]: { version: 4, rows: [] } };
  await click('Save draft changes');
  assert.equal(f().drafts[0].version, 2, 'the draft was saved');
  assert.match(currentForm().textContent, /Someone changed this plan/);
  await click('Reload plan');
  await click('Add activity');
  await choosePlanDate(planRows()[0], '2026-03-20');
  await click('Save draft changes');
  assert.match(currentForm().textContent, /Draft changes saved/);
  assert.doesNotMatch(currentForm().textContent, /Someone changed this/);
  assert.equal(f().draftActivities[f().drafts[0].id].version, 5);
});

test('saving the rows of a draft another tab saved reloads the plan on request, and then saves them', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  await open(withManualSowing(transplantReadinessFixture()));
  await editDraft();
  await click('Plan draft');
  // Another tab saved the draft; the plan's rows are as they were read.
  f().drafts[0].version += 1;
  await choosePlanDate(activityRow('Seedbed sowing'), '2026-03-20');
  await click('Save draft changes');
  assert.match(currentForm().textContent, /Someone changed this plan/);
  await click('Reload plan');
  await click('Save draft changes');
  assert.match(currentForm().textContent, /Draft changes saved/);
  assert.ok(f().draftActivities[f().drafts[0].id].rows.some((row) => row.plannedDate === '2026-03-20'));
});
