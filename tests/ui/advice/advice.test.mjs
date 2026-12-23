import assert from 'node:assert/strict';
import { test } from 'node:test';

import { patternArea, patternPlan } from '../../support/fixtures/patterns.mjs';
import {
  canvasProps,
  act,
  disclosureNote,
  adviceCatalogue,
  adviceReferences,
  button,
  change,
  click,
  currentForm,
  draft,
  editDraft,
  f,
  garden,
  move,
  open,
  planRows,
  submit,
  visible,
} from '../../support/ui/workspace.mjs';

test('Garden Advice opens a single reviewed activity and schedules a chosen day from the lunar calendar', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-06-17T10:00:00Z') });
  const area = patternArea('single', { lengthCm: 100 });
  const doc = {
    ...garden,
    location: { countryCode: 'IT', regionCode: 'IT-25', displayName: 'Lombardia' },
    beds: [{ ...garden.beds[0], areaPlan: patternPlan(area) }],
  };
  const proposal = {
    type: 'planting',
    bedId: doc.beds[0].id,
    areaId: area.id,
    changes: [{ facet: 'crop', bed: doc.beds[0].id, area: area.id, before: null, after: { pattern: area.pattern } }],
  };
  await open({
    garden: doc,
    drafts: [draft('draft-a', 'Spring', doc)],
    references: adviceReferences(),
    catalogue: adviceCatalogue(),
    activityProposals: [
      proposal,
      {
        type: 'layout',
        bedId: doc.beds[0].id,
        changes: [{ facet: 'bed', bed: doc.beds[0].id, area: null, before: null, after: doc.beds[0] }],
      },
    ],
  });
  await editDraft();
  await click('Advice');
  const panel = () => visible('#garden-advice')[0];
  assert.match(panel().textContent, /Direct planting · Type A/);
  assert.match(panel().textContent, /Regional window/);
  assert.match(panel().textContent, /planned layout work/);

  await click('Plan activity');
  assert.equal(planRows().length, 1, 'opening from Advice scopes Plan to this item');
  assert.equal(planRows()[0].closest('[data-draft-activity-group]').open, true);
  assert.equal(currentForm().querySelector('input[type=date]'), null);
  const monthCalendar = currentForm().querySelector('details[open] > section[aria-label="Month calendar"]');
  assert.ok(monthCalendar, 'the calendar opens immediately');
  assert.equal(monthCalendar.querySelector('[aria-pressed="true"]'), null, 'the recommendation waits for a choice');
  await submit();
  assert.match(currentForm().textContent, /Choose a date on the calendar/);
  const selectedPhase = () => currentForm().querySelector('p[aria-live="polite"]').textContent;
  assert.equal(selectedPhase(), '');
  const regional = currentForm().querySelector('button[aria-label*="Regional window"][aria-label*="Full moon"]');
  assert.ok(regional, 'the Rome full moon date is visible within the regional window');
  await act(async () => {
    regional.focus();
    regional.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
  });
  assert.match(document.activeElement.getAttribute('aria-label'), /Jun 29.*Possible days/);
  await act(async () => document.activeElement.click());
  assert.equal(selectedPhase(), 'Moon phase · Waxing gibbous');
  const recommended = [...currentForm().querySelectorAll('button')].find(
    (item) => item.textContent === 'Use suggested date · Jun 21, 2026',
  );
  assert.equal(recommended?.disabled, false);
  await act(async () => recommended.click());
  assert.equal(recommended.disabled, true);
  assert.match(currentForm().textContent, /Selected date · Jun 21, 2026/);
  assert.equal(selectedPhase(), 'Moon phase · First quarter');
  await act(async () => regional.click());
  assert.equal(recommended.disabled, false);
  assert.equal(
    regional.getAttribute('aria-pressed'),
    'true',
    'calendar days outside the preferred phase remain selectable',
  );
  assert.equal(selectedPhase(), 'Moon phase · Full moon');
  await submit();
  assert.equal(f().planWrites[0].details.plannedDate, '2026-06-30');
  assert.equal(f().planWrites[0].details.areaId, area.id);
  assert.match(panel().textContent, /No unscheduled planting/);
});

test('bed Advice updates Upcoming work and Crop ideas when the area changes', async () => {
  const first = patternArea('single', { id: 'first', lengthCm: 100 });
  const second = patternArea('single', { id: 'second', yCm: 100, lengthCm: 100 });
  second.pattern.crop = { ...second.pattern.crop, id: 'type-b', name: 'Type B' };
  const bed = { ...garden.beds[0], lengthCm: 200, areaPlan: patternPlan(first, second) };
  const doc = { ...garden, beds: [bed] };
  await open({
    drafts: [draft('draft-a', 'Spring', doc)],
    references: adviceReferences(),
    activityProposals: [first, second].map((area) => ({
      type: 'planting',
      bedId: bed.id,
      areaId: area.id,
      changes: [{ facet: 'crop', bed: bed.id, area: area.id, before: null, after: { pattern: area.pattern } }],
    })),
  });
  await editDraft();
  await click('Select fixture bed');
  await click('Edit bed');
  await click('Advice');
  const panel = () => visible('#bed-inspector')[0];
  const cards = () => [...panel().querySelectorAll('article h3')].map((heading) => heading.textContent);
  assert.deepEqual(cards(), ['Direct planting · Type A', 'Direct planting · Type B']);
  await act(async () => canvasProps().selection.onSelect(second.id));
  assert.deepEqual(cards(), ['Direct planting · Type B']);
  await click('Crop ideas');
  assert.equal(
    disclosureNote('Crop in this draft', panel().querySelector('section[aria-label="Suggestions"]')),
    'Type B',
  );
  await change(document.getElementById('bed-advice-area'), first.id);
  assert.equal(
    disclosureNote('Crop in this draft', panel().querySelector('section[aria-label="Suggestions"]')),
    'Type A',
  );
  await change(document.getElementById('bed-advice-area'), '');
  await click('Upcoming work');
  assert.equal(cards().length, 2);
});

test('garden crop ideas carry the chosen area and date into Bed Advice', async () => {
  const area = patternArea('single', { lengthCm: 100 });
  const doc = {
    ...garden,
    location: { countryCode: 'IT', regionCode: 'IT-25', displayName: 'Lombardia' },
    beds: [{ ...garden.beds[0], areaPlan: patternPlan(area) }],
  };
  const family = { id: 'family-a', name: 'Family A', notes: '', version: 1, plantSpacingCm: 30, rowSpacingCm: 40 };
  const crop = { ...family, id: 'type-a', name: 'Type A', familyId: family.id, borderDistanceCm: 15 };
  await open({
    garden: doc,
    drafts: [draft('draft-a', 'Spring', doc)],
    references: adviceReferences(),
    catalogue: { families: [family], crops: [crop], cultivars: [], rules: [] },
  });
  await editDraft();
  await click('Advice');
  await click('Crop ideas');
  await change(visible('#garden-advice input[type=date]')[0], '2027-06-17');
  await change(document.getElementById('advice-bed'), doc.beds[0].id);
  await change(document.getElementById('advice-area'), area.id);
  assert.ok(visible('#garden-advice article[aria-label="Type A"]').length);
  assert.equal(button('Use this crop'), undefined);
  await click('Open bed Advice');
  const bedAdvice = visible('section[aria-label="Suggestions"]')[0];
  assert.equal(bedAdvice.querySelector('input[type=date]').value, '2027-06-17');
  assert.ok(bedAdvice.querySelector('article[aria-label="Type A"]'));
  await click('Back to garden');
  assert.equal(visible('#garden-advice input[type=date]')[0].value, '2027-06-17');
  assert.equal(document.getElementById('advice-area').value, area.id);
  assert.equal(f().draftWrites, undefined);
});

test('Retry in garden crop ideas reads the history again after it failed', async () => {
  const area = patternArea('single', { lengthCm: 100 });
  const doc = { ...garden, beds: [{ ...garden.beds[0], areaPlan: patternPlan(area) }] };
  await open({
    garden: doc,
    drafts: [draft('draft-a', 'Spring', doc)],
    references: adviceReferences(),
    suggestionHistoryLoad: async () => {
      throw Error('History offline');
    },
  });
  await editDraft();
  await click('Advice');
  await click('Crop ideas');
  await change(document.getElementById('advice-bed'), doc.beds[0].id);
  await change(document.getElementById('advice-area'), area.id);
  const ideas = () => visible('#garden-advice')[0].textContent;
  assert.match(ideas(), /Rotation advice is unavailable/);
  delete f().suggestionHistoryLoad;
  await click('Retry suggestions');
  assert.doesNotMatch(ideas(), /Rotation advice is unavailable/, 'the history is read again');
});

test("a failed read of the garden's crop ideas is said as an alert", async () => {
  const area = patternArea('single', { lengthCm: 100 });
  const doc = { ...garden, beds: [{ ...garden.beds[0], areaPlan: patternPlan(area) }] };
  await open({
    garden: doc,
    drafts: [draft('draft-a', 'Spring', doc)],
    references: adviceReferences(),
    suggestionHistoryLoad: async () => {
      throw Error('History offline');
    },
  });
  await editDraft();
  await click('Advice');
  await click('Crop ideas');
  await change(document.getElementById('advice-bed'), doc.beds[0].id);
  await change(document.getElementById('advice-area'), area.id);
  const alerts = [...visible('#garden-advice [role="alert"]')].map((item) => item.textContent).join(' | ');
  assert.match(alerts, /Rotation advice is unavailable/);
});

// A draft whose bed holds one mixed row area, with the garden's crop ideas open on it.
async function openMixedIdeas(values = {}) {
  const mixed = patternArea('alternating', { id: 'mixed', lengthCm: 100 });
  const bed = { ...garden.beds[0], areaPlan: patternPlan(mixed) };
  const doc = { ...garden, beds: [bed] };
  await open({ garden: doc, drafts: [draft('draft-a', 'Spring', doc)], references: adviceReferences(), ...values });
  await editDraft();
  await click('Advice');
  await click('Crop ideas');
  await change(document.getElementById('advice-bed'), bed.id);
  await change(document.getElementById('advice-area'), mixed.id);
  return mixed;
}

test("the garden's crop ideas keep the component chosen while the date changes", async () => {
  const mixed = await openMixedIdeas();
  const picker = () => document.getElementById('advice-component');
  await change(picker(), mixed.pattern.components[1].id);
  assert.equal(picker().value, mixed.pattern.components[1].id);
  await change(document.getElementById('advice-date'), '2027-03-01');
  assert.equal(picker().value, mixed.pattern.components[1].id);
});

test("Retry in the garden's crop ideas reads the seed mixtures again after they failed", async () => {
  await openMixedIdeas({ mixtureLoadError: true });
  const alerts = () => [...visible('#garden-advice [role="alert"]')].map((item) => item.textContent).join(' | ');
  assert.match(alerts(), /Could not connect/);
  f().mixtureLoadError = false;
  await click('Retry suggestions');
  assert.doesNotMatch(alerts(), /Could not connect/);
});

test('a stale activity from Garden Advice cannot be scheduled', async () => {
  const area = patternArea('single', { lengthCm: 100 });
  const doc = { ...garden, beds: [{ ...garden.beds[0], areaPlan: patternPlan(area) }] };
  await open({
    drafts: [draft('draft-a', 'Spring', doc)],
    activityProposals: [
      {
        type: 'planting',
        bedId: doc.beds[0].id,
        areaId: area.id,
        changes: [
          { facet: 'crop', bed: doc.beds[0].id, area: area.id, before: null, after: { pattern: area.pattern } },
        ],
      },
    ],
  });
  await editDraft();
  await click('Advice');
  f().activityProposals = [];
  await click('Plan activity');
  assert.match(currentForm().textContent, /activity has changed or is already scheduled/);
  assert.equal(button('Schedule activities').disabled, true);
  assert.equal(f().planWrites, undefined);
});

test('after the draft failed to save, Upcoming work asks to save it first instead of saying it could not load', async () => {
  await open();
  await editDraft();
  f().failing('saveDraft');
  await move(75);
  await click('Advice');
  const panel = document.getElementById('garden-advice').textContent;
  assert.doesNotMatch(panel, /could not be loaded/);
  assert.match(panel, /Save the draft to see upcoming work/);
});

test(
  'after a save conflict, Upcoming work points to the reload the banner offers',
  { todo: 'red: agreed for 8e' },
  async () => {
    await open();
    await editDraft();
    // The draft changed in another session.
    f().failing('saveDraft', { code: '40001' });
    await move(75);
    assert.ok(button('Reload the saved garden'), 'the banner offers the reload');
    assert.match(document.body.textContent, /If you reload it, your unsaved changes will be lost\./);
    assert.equal(button('Retry save'), undefined);
    await click('Advice');
    const panel = document.getElementById('garden-advice').textContent;
    assert.doesNotMatch(panel, /Retry save/);
    assert.match(panel, /Reload the saved garden/);
  },
);

test('garden crop ideas show the region note, a mixed area’s pattern note and the ground with no recorded crop', async () => {
  const mixed = patternArea('alternating', { id: 'mixed', lengthCm: 100 });
  mixed.pattern.components[1].plantSpacingCm = 0;
  const single = patternArea('single', { id: 'single', yCm: 100, lengthCm: 100 });
  const bed = { ...garden.beds[0], lengthCm: 200, areaPlan: patternPlan(mixed, single) };
  const doc = { ...garden, beds: [bed] };
  await open({ garden: doc, drafts: [draft('draft-a', 'Spring', doc)], references: adviceReferences() });
  await editDraft();
  await click('Advice');
  await click('Crop ideas');
  await change(document.getElementById('advice-bed'), bed.id);
  const ideas = () => visible('#garden-advice')[0].textContent;
  await change(document.getElementById('advice-area'), mixed.id);
  assert.match(ideas(), /Set the garden region in Garden settings/);
  assert.match(ideas(), /Complete the pattern settings before applying a replacement/);
  await change(document.getElementById('advice-area'), single.id);
  assert.match(ideas(), /Set the garden region in Garden settings/);
  assert.match(ideas(), /Some of this ground has no recorded/);
});

const focusWindow = () => act(async () => window.dispatchEvent(new window.Event('focus')));

// A draft with one planting the review proposes, and Advice open on its upcoming work.
async function openUpcomingWork() {
  const area = patternArea('single', { lengthCm: 100 });
  const doc = { ...garden, beds: [{ ...garden.beds[0], areaPlan: patternPlan(area) }] };
  await open({
    garden: doc,
    drafts: [draft('draft-a', 'Spring', doc)],
    references: adviceReferences(),
    activityProposals: [
      {
        type: 'planting',
        bedId: doc.beds[0].id,
        areaId: area.id,
        changes: [
          { facet: 'crop', bed: doc.beds[0].id, area: area.id, before: null, after: { pattern: area.pattern } },
        ],
      },
    ],
  });
  await editDraft();
  await click('Advice');
}

const panel = () => visible('#garden-advice')[0].textContent;

test('a read of the review the store makes after a quiet failure keeps the upcoming work on screen', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-06-17T10:00:00Z') });
  await openUpcomingWork();
  assert.match(panel(), /Direct planting · Type A/);
  t.mock.timers.setTime(Date.now() + 61_000);
  f().reviewRead = () => {
    throw Object.assign(new Error('Offline'), { status: 0 });
  };
  await focusWindow();
  assert.match(panel(), /Direct planting · Type A/);
  let release;
  f().reviewRead = () => new Promise((resolve) => (release = resolve));
  t.mock.timers.setTime(Date.now() + 61_000);
  await focusWindow();
  assert.match(panel(), /Direct planting · Type A/);
  assert.doesNotMatch(panel(), /Loading garden arrangement/);
  await act(async () => release());
});
