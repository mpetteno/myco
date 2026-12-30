import assert from 'node:assert/strict';
import { test } from 'node:test';

import { patternArea, patternPlan } from '../../support/fixtures/patterns.mjs';
import { shownAsPage } from '../../support/ui/dom.mjs';
import {
  act,
  plannedIdeas,
  adviceCatalogue,
  adviceReferences,
  button,
  change,
  click,
  currentForm,
  draft,
  editDraft,
  emulatePhone,
  f,
  garden,
  move,
  open,
  planCalendar,
  planRows,
  submit,
  visible,
} from '../../support/ui/workspace.mjs';

// A draft of a garden in Lombardia with one planting to plan, open on Plan draft on 17 June 2026:
// the regional window for the crop is June, and the crop prefers a waxing moon.
async function planOnePlanting() {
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
    activityProposals: [proposal],
  });
  await editDraft();
  await click('Plan draft');
  const [row] = planRows();
  return {
    area,
    row,
    selectedPhase: () => row.querySelector('p[aria-live="polite"]').textContent,
    // The day of the full moon, inside the regional window.
    regional: row.querySelector('button[aria-label*="Regional window"][aria-label*="Full moon"]'),
    recommended: [...row.querySelectorAll('button')].find(
      (item) => item.textContent === 'Use suggested date · Jun 21, 2026',
    ),
  };
}

const june17 = { apis: ['Date'], now: new Date('2026-06-17T10:00:00Z') };

test('a plan’s month calendar waits for a choice, and scheduling without one asks for a date', async (t) => {
  t.mock.timers.enable(june17);
  const { row, selectedPhase } = await planOnePlanting();
  const monthCalendar = planCalendar(row);
  assert.ok(monthCalendar, 'the planting has its month calendar');
  assert.equal(monthCalendar.querySelector('[aria-pressed="true"]'), null, 'the recommendation waits for a choice');
  await submit();
  assert.match(currentForm().textContent, /Choose a date on the calendar/);
  assert.equal(selectedPhase(), '');
});

test('a day of a plan’s month calendar chosen from the keyboard says its moon phase', async (t) => {
  t.mock.timers.enable(june17);
  const { regional, selectedPhase } = await planOnePlanting();
  assert.ok(regional, 'the Rome full moon date is visible within the regional window');
  await act(async () => {
    regional.focus();
    regional.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
  });
  assert.match(document.activeElement.getAttribute('aria-label'), /Jun 29.*Possible days/);
  await act(async () => document.activeElement.click());
  assert.equal(selectedPhase(), 'Moon phase · Waxing gibbous');
});

test('the suggested date of a planting is taken by its button, which is off while that date is the chosen one', async (t) => {
  t.mock.timers.enable(june17);
  const { regional, recommended, selectedPhase } = await planOnePlanting();
  assert.equal(recommended?.disabled, false);
  await act(async () => recommended.click());
  assert.equal(recommended.disabled, true);
  assert.match(currentForm().textContent, /Selected date · Jun 21, 2026/);
  assert.equal(selectedPhase(), 'Moon phase · First quarter');
  await act(async () => regional.click());
  assert.equal(recommended.disabled, false);
});

test('a day outside the moon phase the crop prefers can be chosen, and the planting is scheduled on it', async (t) => {
  t.mock.timers.enable(june17);
  const { area, regional, selectedPhase } = await planOnePlanting();
  await act(async () => regional.click());
  assert.equal(
    regional.getAttribute('aria-pressed'),
    'true',
    'calendar days outside the preferred phase remain selectable',
  );
  assert.equal(selectedPhase(), 'Moon phase · Full moon');
  await submit();
  assert.equal(f().planWrites[0].details.plannedDate, '2026-06-30');
  assert.equal(f().planWrites[0].details.areaId, area.id);
});

// A draft whose bed has two areas, Type A and Type B, with the bed's Advice open on no area.
async function openBedAdvice() {
  const first = patternArea('single', { id: 'first', lengthCm: 100 });
  const second = patternArea('single', { id: 'second', yCm: 100, lengthCm: 100 });
  second.pattern.crop = { ...second.pattern.crop, id: 'type-b', name: 'Type B' };
  const bed = { ...garden.beds[0], lengthCm: 200, areaPlan: patternPlan(first, second) };
  const doc = { ...garden, beds: [bed] };
  const family = { id: 'family-a', name: 'Family A', notes: '', version: 1, plantSpacingCm: 30, rowSpacingCm: 40 };
  const offered = (id, name) => ({ ...family, id, name, familyId: family.id, borderDistanceCm: 15 });
  const catalogue = {
    families: [family],
    crops: [offered('type-a', 'Type A'), offered('type-b', 'Type B')],
    rules: [],
  };
  catalogue.cultivars = [];
  await open({
    drafts: [draft('draft-a', 'Spring', doc)],
    references: adviceReferences(),
    catalogue,
  });
  await editDraft();
  await click('Select fixture bed');
  await click('Edit bed');
  await click('Advice');
  const ideas = () => visible('#bed-inspector section[aria-label="Suggestions"]')[0];
  return {
    first,
    second,
    planted: () => plannedIdeas(ideas()),
    // Without an area chosen each one is listed, closed, under its number and what stands in it.
    areas: () =>
      [...ideas().querySelectorAll('details > summary')]
        .map((item) => /Area \d · Type [AB]/.exec(item.textContent)?.[0])
        .filter(Boolean),
  };
}

test('bed Advice with no area chosen lists the areas of the bed, before one is chosen and after', async () => {
  const { first, areas } = await openBedAdvice();
  assert.deepEqual(areas(), ['Area 1 · Type A', 'Area 2 · Type B']);
  await change(document.getElementById('bed-advice-area'), first.id);
  await change(document.getElementById('bed-advice-area'), '');
  assert.equal(areas().length, 2);
});

test('bed Advice follows the area chosen', async () => {
  const { first, second, planted } = await openBedAdvice();
  await change(document.getElementById('bed-advice-area'), second.id);
  assert.deepEqual(planted(), ['Type B']);
  await change(document.getElementById('bed-advice-area'), first.id);
  assert.deepEqual(planted(), ['Type A']);
});

test('garden crop ideas carry the chosen area and season into Bed Advice', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-11-18T12:00:00') });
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
  await change(document.getElementById('advice-period'), 'autumn:2027');
  await change(document.getElementById('advice-bed'), doc.beds[0].id);
  await change(document.getElementById('advice-area'), area.id);
  assert.ok(visible('#garden-advice article[aria-label="Type A"]').length);
  assert.equal(button('Use this crop'), undefined);
  await click('Open bed Advice');
  const bedAdvice = visible('section[aria-label="Suggestions"]')[0];
  assert.equal(bedAdvice.querySelector('#bed-advice-period').value, 'autumn:2027');
  assert.ok(bedAdvice.querySelector('article[aria-label="Type A"]'));
  await click('Back to garden');
  assert.equal(document.getElementById('advice-period').value, 'autumn:2027');
  assert.equal(document.getElementById('advice-area').value, area.id);
  assert.equal(f().draftWrites, undefined);
});

test('on a phone Advice fills the screen, and the season and the area asked about follow into the bed’s', async (t) => {
  t.after(emulatePhone());
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-11-18T12:00:00') });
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
  await click('Drafts');
  await click('Go to draft');
  await click('Advice');
  const sheet = () => document.querySelector('dialog[open]');
  assert.ok(shownAsPage(sheet()), 'the garden’s advice is a page of its own');
  await change(document.getElementById('advice-period'), 'autumn:2027');
  await change(document.getElementById('advice-bed'), doc.beds[0].id);
  await change(document.getElementById('advice-area'), area.id);
  assert.match(sheet().querySelector('article[aria-label="Type A"]').textContent, /Already in the draft/);
  await click('Open bed Advice');
  assert.ok(shownAsPage(sheet()), 'and so is the bed’s');
  assert.match(sheet().textContent, /^AdviceHerbs/);
  assert.equal(sheet().querySelector('#bed-advice-period').value, 'autumn:2027');
  assert.match(sheet().textContent, /What was here.*What to plant.*Type A/s);
  assert.equal(f().draftWrites, undefined, 'asking saves nothing');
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
  await change(document.getElementById('advice-bed'), bed.id);
  await change(document.getElementById('advice-area'), mixed.id);
  return mixed;
}

test("the garden's crop ideas keep the component chosen while the season changes", async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-11-18T12:00:00') });
  const mixed = await openMixedIdeas();
  const picker = () => document.getElementById('advice-component');
  await change(picker(), mixed.pattern.components[1].id);
  assert.equal(picker().value, mixed.pattern.components[1].id);
  await change(document.getElementById('advice-period'), 'autumn:2027');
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

test('after a save conflict, the banner offers the reload and the advice still opens', async () => {
  await open();
  await editDraft();
  // The draft changed in another session.
  f().failing('saveDraft', { code: '40001' });
  await move(75);
  assert.ok(button('Reload the saved garden'), 'the banner offers the reload');
  assert.match(document.body.textContent, /If you reload it, your unsaved changes will be lost\./);
  assert.equal(button('Retry save'), undefined);
  await click('Advice');
  assert.ok(document.getElementById('advice-period'), 'the crop ideas show');
});

test('garden crop ideas show the region note, a mixed area’s pattern note and the ground with no recorded crop', async () => {
  const mixed = patternArea('alternating', { id: 'mixed', lengthCm: 100 });
  mixed.pattern.components[1].plantSpacingCm = 0;
  const single = patternArea('single', { id: 'single', yCm: 100, lengthCm: 100 });
  const bed = { ...garden.beds[0], lengthCm: 200, areaPlan: patternPlan(mixed, single) };
  const doc = { ...garden, beds: [bed] };
  await open({ garden: doc, drafts: [draft('draft-a', 'Spring', doc)], references: adviceReferences() });
  await editDraft();
  await click('Advice');
  await change(document.getElementById('advice-bed'), bed.id);
  const ideas = () => visible('#garden-advice')[0].textContent;
  await change(document.getElementById('advice-area'), mixed.id);
  assert.match(ideas(), /Set the garden region in Garden settings/);
  assert.match(ideas(), /Complete the pattern settings before applying a replacement/);
  await change(document.getElementById('advice-area'), single.id);
  assert.match(ideas(), /Set the garden region in Garden settings/);
  assert.match(ideas(), /Nothing recorded from before on this ground/);
});
