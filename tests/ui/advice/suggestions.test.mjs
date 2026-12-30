import assert from 'node:assert/strict';
import { test } from 'node:test';

import { assertNoHistoryWrite, historySnapshot } from '../../support/editor.mjs';
import { areaPlan, broadcast, mixture, rows, unplanted } from '../../support/fixtures/areas.mjs';
import { straw } from '../../support/fixtures/mulch.mjs';
import { component, patternArea, patternPlan } from '../../support/fixtures/patterns.mjs';
import { bed, snapshot } from '../../support/fixtures/planting.mjs';
import { queries, pickCrop } from '../../support/ui/dom.mjs';
import {
  canvasProps,
  act,
  plannedIdeas,
  button,
  choose,
  click,
  openBed,
  readCatalogueAgain,
  selectArea,
  suggestionsPanel,
  type,
} from '../../support/ui/layout-editor.mjs';

const MINUTE_MS = 60_000;
const aged = new WeakSet();

// Moves the clock past the minute the garden's history is trusted for, so the next window focus
// reads it again (tests/ui/advice/history-reads.test.mjs).
function ageHistory(t) {
  const later = Date.now() + MINUTE_MS + 1;
  if (aged.has(t)) t.mock.timers.setTime(later);
  else t.mock.timers.enable({ apis: ['Date'], now: later });
  aged.add(t);
}

const f = () => globalThis.__fixture;

const focusWindow = () => act(async () => window.dispatchEvent(new window.Event('focus')));

function suggestionOptions() {
  const crop = (id, name) => ({
    id,
    name,
    familyId: 'family-a',
    notes: '',
    version: 1,
    plantSpacingCm: 30,
    rowSpacingCm: 40,
    borderDistanceCm: 15,
  });
  return {
    location: { countryCode: 'IT', regionCode: 'IT-25', displayName: 'Lombardia' },
    catalogue: {
      families: [{ id: 'family-a', name: 'Family A', notes: '', version: 1, plantSpacingCm: 30, rowSpacingCm: 40 }],
      crops: [crop('type-a', 'Type A'), crop('type-b', 'Type B')],
      rules: [],
    },
    references: {
      plant_guidance: [],
      plant_depths: [],
      rotation_rules: [],
      care_rules: [],
      mulch_categories: [],
      calendar_profiles: [{ id: 'profile', name: 'Regional', code: 'regional', version: 1 }],
      calendar_coverage: [{ id: 'coverage', country_code: 'IT', region_code: 'IT-25', calendar_profile_id: 'profile' }],
      plant_calendar_entries: ['type-a', 'type-b'].map((id) => ({
        id,
        crop_id: id,
        cultivar_id: null,
        calendar_profile_id: 'profile',
        activity: 'direct_sowing',
        planting_method: 'seed',
        notes: '',
      })),
      calendar_windows: ['type-a', 'type-b'].map((id) => ({
        id,
        calendar_entry_id: id,
        start_month: 10,
        end_month: 2,
      })),
    },
  };
}

async function useSuggested(label) {
  const card = suggestionsPanel().querySelector(`article[aria-label="${label}"]`);
  assert.ok(card, `Missing suggestion ${label}`);
  await act(async () => card.querySelector('button').click());
}

test('automatic suggestions are read-only until chosen and apply atomically with geometry and mulch preserved', async () => {
  const original = rows({ mulch: [{ id: 'layer', material: straw }] });
  await openBed({ ...bed, areaPlan: areaPlan(original) }, suggestionOptions());
  const history = historySnapshot();
  await click('Advice');
  assert.ok(suggestionsPanel());
  assert.match(suggestionsPanel().textContent, /Lombardia/);
  assert.equal(globalThis.__fixture.saves.length, 0);
  const reads = globalThis.__fixture.suggestionReads;
  await useSuggested('Type B');
  const saved = globalThis.__fixture.saves.at(-1).beds[0].areaPlan.areas[0];
  assert.equal(saved.pattern.crop.id, 'type-b');
  assert.equal(saved.id, original.id);
  for (const key of ['xCm', 'yCm', 'widthCm', 'lengthCm']) assert.equal(saved[key], original[key]);
  assert.deepEqual(saved.mulch, original.mulch);
  assert.equal(globalThis.__fixture.saves.length, 1);
  assert.equal(globalThis.__fixture.suggestionReads, reads, 'plan edits recompute locally');
  assertNoHistoryWrite(history);
  await click('Focus area');
  assert.ok(suggestionsPanel());
  assert.deepEqual(plannedIdeas(suggestionsPanel()), ['Type B']);
});

test('whole-bed crop actions update the target draft area while advice keeps its recorded crop evidence', async () => {
  const first = rows({ id: 'target' });
  // Of another family: a relative in the draft would be a caution of its own.
  const other = { ...snapshot, id: 'type-n', name: 'Type N', familyId: 'family-n', familyName: 'Family N' };
  const neighbor = rows({ id: 'neighbor', xCm: 100, crop: other });
  const currentBed = { ...bed, widthCm: 200, areaPlan: areaPlan(first, neighbor) };
  const options = suggestionOptions();
  options.catalogue.rules = [
    {
      id: 'draft-neighbor',
      first: { kind: 'crop', id: 'type-b' },
      second: { kind: 'crop', id: 'type-n' },
      relationship: 'caution',
      notes: 'Draft companion caution',
    },
  ];
  const recorded = areaPlan(
    rows({ id: 'target', crop: { ...snapshot, name: 'Recorded lettuce' } }),
    rows({ id: 'neighbor', xCm: 100, crop: { ...snapshot, id: 'recorded-neighbor', name: 'Recorded fennel' } }),
  );
  await openBed(currentBed, {
    ...options,
    selectArea: false,
    records: [
      {
        id: 'recorded',
        date: '2020-01-01',
        order: 1,
        scene: {
          name: 'Garden',
          dimensions: { widthCm: 500, lengthCm: 500 },
          beds: [{ ...currentBed, areaPlan: recorded }],
        },
      },
    ],
  });
  const history = historySnapshot();
  await click('Advice');
  const preview = [...suggestionsPanel().querySelectorAll('details')].find((item) =>
    item.querySelector('summary').textContent.startsWith('Area 1'),
  );
  await act(async () => {
    preview.querySelector('summary').click();
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  const card = () => preview.querySelector('article[aria-label="Type B"]');
  // The rotation is read from what was recorded, the companions from what the draft has beside.
  assert.match(card().textContent, /Recorded lettuce/);
  assert.match(card().textContent, /Companion caution with Type N/);
  assert.doesNotMatch(card().textContent, /Recorded fennel/);
  const recommendation = card().textContent;
  assert.equal(card().querySelector('button').textContent, 'Use this crop');
  await act(async () => card().querySelector('button').click());
  const fixture = globalThis.__fixture;
  assert.equal(fixture.saves.at(-1).beds[0].areaPlan.areas[0].pattern.crop.id, 'type-b');
  assert.equal(fixture.saves.at(-1).beds[0].areaPlan.areas[1].pattern.crop.id, neighbor.pattern.crop.id);
  // What is said of the crop stays; its line says now that the draft has it.
  assert.equal(card().textContent.replace('Already in the draft', ''), recommendation);
  assert.equal(card().querySelector('button').disabled, true);
  assert.doesNotMatch(preview.textContent, /Now:/);
  assertNoHistoryWrite(history);

  await selectArea(neighbor.id);
  await pickCrop('planting-crop', 'Type B');
  await click('Advice');
  await choose('bed-advice-area', '');
  const reopened = [...suggestionsPanel().querySelectorAll('details')].find((item) =>
    item.querySelector('summary').textContent.startsWith('Area 1'),
  );
  await act(async () => {
    reopened.querySelector('summary').click();
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  const after = reopened.querySelector('article[aria-label="Type B"]').textContent;
  assert.match(after, /Recorded lettuce/);
  assert.doesNotMatch(after, /Type N/);
});

test('Use this crop preserves a single-row pattern', async () => {
  const area = patternArea('single', { lengthCm: 100 });
  await openBed({ ...bed, areaPlan: patternPlan(area) }, suggestionOptions());
  await click('Advice');
  await useSuggested('Type B');
  const saved = globalThis.__fixture.saves.at(-1).beds[0].areaPlan;
  assert.equal(saved.version, 6);
  assert.equal(saved.areas[0].pattern.crop.id, 'type-b');
  assert.equal(saved.areas[0].rowCount, area.rowCount);
});

test('Italian advice says what planting a crop takes inside its idea, and nothing of its care', async () => {
  const options = suggestionOptions();
  const area = patternArea('alternating', { lengthCm: 100, rowCount: 2 });
  area.pattern.components[0].crop = { ...snapshot, id: 'type-a', name: 'Type A' };
  area.pattern.components[1].crop = { ...snapshot, id: 'type-b', name: 'Type B' };
  options.references.plant_guidance = [
    {
      id: 'care-a',
      crop_id: 'type-a',
      sun_requirement: 'full_sun',
      feed_in_planting_hole: false,
      watering_notes: 'Annaffiare al mattino.',
      seedbed_transplant_min_days: 20,
      seedbed_transplant_max_days: 35,
    },
  ];
  await openBed({ ...bed, areaPlan: patternPlan(area) }, { ...options, locale: 'it' });
  await click('Consigli');
  const panel = document.querySelector('#bed-inspector');
  assert.deepEqual(plannedIdeas(panel, 'Già nella bozza'), ['Type A']);
  const idea = panel.querySelector('article[aria-label="Type A"]');
  const facts = idea.querySelector('section[aria-label="Prima di piantare"]').textContent;
  assert.match(facts, /Dalla semina al trapianto20–35 giorni/);
  assert.match(facts, /Concimazione nella buca di impiantoNo/);
  assert.doesNotMatch(panel.textContent, /Annaffiare|Esposizione|Indicazioni per la cura/);
  // A line says its crop and the months it goes in.
  assert.match(idea.querySelector('summary').textContent, /^Type A(semina|trapianto) /);
});

// A bed with one area, on 18 November 2026, whose crops go in from April to May: Advice open on it.
async function openSpringAdvice() {
  const options = suggestionOptions();
  for (const window of options.references.calendar_windows) Object.assign(window, { start_month: 4, end_month: 5 });
  await openBed({ ...bed, areaPlan: areaPlan(rows()) }, options);
  await click('Advice');
}

test('the season asked about updates the ideas without saving or fetching', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-11-18T12:00:00') });
  await openSpringAdvice();
  const reads = globalThis.__fixture.suggestionReads;
  const season = () => document.getElementById('bed-advice-period').value;
  assert.equal(season(), 'spring:2027', 'in November the next spring is being planned');
  assert.match(suggestionsPanel().textContent, /In the regional calendar window/);
  await choose('bed-advice-period', 'autumn:2027');
  assert.match(suggestionsPanel().textContent, /Outside the recorded sowing/);
  assert.equal(globalThis.__fixture.suggestionReads, reads);
  assert.equal(globalThis.__fixture.saves.length, 0);
});

test('the season asked about stays through a reread of the advice', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-11-18T12:00:00') });
  await openSpringAdvice();
  const reads = globalThis.__fixture.suggestionReads;
  const season = () => document.getElementById('bed-advice-period').value;
  await choose('bed-advice-period', 'autumn:2027');
  t.mock.timers.setTime(Date.now() + MINUTE_MS + 1);
  await focusWindow();
  assert.equal(season(), 'autumn:2027', 'focus preserves the chosen season');
  assert.equal(globalThis.__fixture.suggestionReads, reads + 1);
});

test('the mixture of an area of green manure is in a group of its own, with nothing of its care', async () => {
  const sown = broadcast({ sowing: { kind: 'mixture', mixture: { ...mixture(), id: 'default-mix' } } });
  await openBed({ ...bed, areaPlan: areaPlan(sown) }, suggestionOptions());
  await click('Advice');
  const group = suggestionsPanel().querySelector('ul[aria-label="Green manure"]');
  assert.deepEqual(
    [...group.querySelectorAll('article')].map((idea) => idea.getAttribute('aria-label')),
    ['Demo mixture'],
  );
  assert.deepEqual(plannedIdeas(suggestionsPanel()), ['Demo mixture']);
  // What is there already is not put there again.
  assert.equal(group.querySelector('button').disabled, true);
  assert.doesNotMatch(suggestionsPanel().textContent, /Green manure care|Cut at flowering|Care guidance/);
});

test('green-manure suggestions require an explicit density before autosave', async () => {
  const original = rows({ mulch: [{ id: 'layer', material: straw }] });
  await openBed({ ...bed, areaPlan: areaPlan(original) }, suggestionOptions());
  await click('Advice');
  await useSuggested('Demo mixture');
  assert.equal(canvasProps().plan.areas[0].purpose, 'green_manure');
  assert.equal(canvasProps().plan.areas[0].kind, 'broadcast');
  assert.equal(globalThis.__fixture.saves.length, 0);
  assert.match(document.body.textContent, /sowing density/);
  await selectArea();
  await type('broadcast-density', '10');
  assert.equal(globalThis.__fixture.saves.length, 1);
  const saved = globalThis.__fixture.saves[0].beds[0].areaPlan.areas[0];
  assert.equal(saved.sowing.mixture.id, 'default-mix');
  assert.equal(saved.density, 10);
  assert.deepEqual(saved.mulch, original.mulch);
  assert.equal(saved.id, original.id);
});

test("the bed editor's suggestion failures are said as alerts", async () => {
  await openBed(
    { ...bed, areaPlan: areaPlan(rows()) },
    {
      ...suggestionOptions(),
      referenceLoad: async () => {
        throw Error('Reference offline');
      },
      suggestionHistoryLoad: async () => {
        throw Error('History offline');
      },
    },
  );
  await click('Advice');
  const alerts = [...suggestionsPanel().querySelectorAll('[role="alert"]')].map((item) => item.textContent).join(' | ');
  assert.match(alerts, /Reference guidance could not be loaded/);
  assert.match(alerts, /Rotation advice is unavailable/);
});

test('the bed editor says each failure of its suggestions in an alert of its own', async () => {
  await openBed(
    { ...bed, areaPlan: areaPlan(rows()) },
    {
      ...suggestionOptions(),
      referenceLoad: async () => {
        throw Error('Reference offline');
      },
      suggestionHistoryLoad: async () => {
        throw Error('History offline');
      },
    },
  );
  await click('Advice');
  const alerts = [...suggestionsPanel().querySelectorAll('[role="alert"]')].map((item) => item.textContent);
  assert.ok(alerts.includes('Reference guidance could not be loaded. Editing is still available.'), alerts.join(' | '));
  assert.ok(alerts.includes('History could not be loaded. Rotation advice is unavailable.'), alerts.join(' | '));
});

test('a bed whose plant catalogue cannot load says so once, not again among its suggestions', async () => {
  await openBed({ ...bed, areaPlan: areaPlan(rows()) }, { ...suggestionOptions(), catalogueLoadError: true });
  await click('Advice');
  const told = document.body.textContent.match(/Could not connect/g);
  assert.equal(told.length, 1);
  assert.match(document.querySelector('[data-testid="bed-notice"]').textContent, /Could not connect/);
});

test('suggestion failures retry independently without blocking editing or claiming safe rotation', async () => {
  await openBed(
    { ...bed, areaPlan: areaPlan(rows()) },
    {
      ...suggestionOptions(),
      referenceLoad: async () => {
        throw Error('Reference offline');
      },
      suggestionHistoryLoad: async () => {
        throw Error('History offline');
      },
    },
  );
  await click('Advice');
  assert.match(suggestionsPanel().textContent, /Reference guidance could not be loaded/);
  assert.match(suggestionsPanel().textContent, /Rotation advice is unavailable/);
  assert.ok(!suggestionsPanel().textContent.includes('Nothing recorded from before on this ground'));
  await selectArea();
  await type('planting-row-count', '3');
  await click('Advice');
  assert.equal(globalThis.__fixture.saves.length, 1);
  delete globalThis.__fixture.referenceLoad;
  delete globalThis.__fixture.suggestionHistoryLoad;
  await click('Retry suggestions');
  assert.ok(!suggestionsPanel().textContent.includes('could not be loaded'));
  assert.match(suggestionsPanel().textContent, /Nothing recorded from before on this ground/);
  assert.equal(globalThis.__fixture.saves.length, 1);
});

test('ground that had nothing before what stands on it says so, with the family to keep away', async () => {
  const options = suggestionOptions();
  options.records = [
    {
      id: 'now',
      gardenId: 'garden-a',
      date: '2026-01-01',
      order: 1,
      kind: 'layout',
      scene: {
        name: 'Garden',
        dimensions: { widthCm: 500, lengthCm: 500 },
        beds: [{ ...bed, areaPlan: areaPlan(rows()) }],
      },
    },
  ];
  await openBed({ ...bed, areaPlan: areaPlan(rows()) }, options);
  await click('Advice');
  const story = suggestionsPanel().querySelector('section[aria-label="What was here"]');
  assert.deepEqual(
    [...story.querySelectorAll('li')].map((line) => line.textContent),
    ['Nothing recorded from before on this ground.', 'Keep away: Family A straight after'],
  );
  // The list of the areas of the bed says the same in one line.
  await choose('bed-advice-area', '');
  assert.match(suggestionsPanel().textContent, /nothing from before · avoid Family A/);
});

test('several crops grown before and several families to keep away are said as lists', async () => {
  const options = suggestionOptions();
  const grown = (id, family) => ({
    ...snapshot,
    id: `type-${id}`,
    name: `Type ${id.toUpperCase()}`,
    familyId: `family-${family}`,
    familyName: `Family ${family.toUpperCase()}`,
  });
  const mixed = patternArea('alternating', {
    pattern: {
      kind: 'alternating',
      components: [component('a', { crop: grown('c', 'b') }), component('b', { crop: grown('d', 'c') })],
    },
  });
  const record = (id, date, plan) => ({
    id,
    gardenId: 'garden-a',
    date,
    order: 1,
    kind: 'layout',
    scene: { name: 'Garden', dimensions: { widthCm: 500, lengthCm: 500 }, beds: [{ ...bed, areaPlan: plan }] },
  });
  const now = areaPlan(rows({ widthCm: 100, lengthCm: 200 }));
  options.records = [record('then', '2025-04-01', patternPlan(mixed)), record('now', '2026-01-01', now)];
  options.references.plant_guidance = ['type-c', 'type-d'].map((id) => ({
    id,
    version: 1,
    crop_id: id,
    cultivar_id: null,
    rotation_years: 3,
  }));
  await openBed({ ...bed, areaPlan: now }, options);
  await click('Advice');
  const story = suggestionsPanel().querySelector('section[aria-label="What was here"]');
  assert.deepEqual(
    [...story.querySelectorAll('li')].map((line) => line.textContent),
    ['2025: Type C · Type D', 'Keep away: Family B until 2029, Family C until 2029, and Family A straight after'],
  );
  // The list of the areas of the bed says both lists in one line.
  await choose('bed-advice-area', '');
  assert.match(suggestionsPanel().textContent, /before Type C and Type D · avoid Family B, Family C, and Family A/);
});

test('an idea names the crops of its family that grow close by as a list', async () => {
  const options = suggestionOptions();
  const crop = options.catalogue.crops[0];
  options.catalogue.crops.push({ ...crop, id: 'type-c', name: 'Type C' });
  const beside = (id, yCm, name) =>
    rows({ id, yCm, lengthCm: 40, crop: { ...snapshot, id: `type-${name.toLowerCase()}`, name: `Type ${name}` } });
  const plan = areaPlan(
    beside('area-a', 0, 'A'),
    beside('area-b', 40, 'B'),
    unplanted({ id: 'area-c', yCm: 80, lengthCm: 40 }),
  );
  await openBed({ ...bed, areaPlan: plan }, options);
  await click('Advice');
  await choose('bed-advice-area', 'area-c');
  const idea = suggestionsPanel().querySelector('article[aria-label="Type C"]');
  assert.match(idea.textContent, /Same family \(Family A\) within 2 m: Type A and Type B\./);
});

test('window focus refreshes suggestions that are out of date, including corrected and deleted observations', async (t) => {
  await openBed({ ...bed, areaPlan: areaPlan(rows()) }, suggestionOptions());
  await click('Advice');
  const fixture = globalThis.__fixture;
  fixture.records = [
    {
      id: 'past',
      date: '2020-01-01',
      order: 1,
      title: 'Recorded crop',
      notes: '',
      kind: 'layout',
      scene: {
        name: 'Garden',
        dimensions: { widthCm: 500, lengthCm: 500 },
        beds: [{ ...bed, areaPlan: areaPlan(rows({ crop: { ...snapshot, name: 'Old crop' } })) }],
      },
    },
  ];
  // Taken out later, so that it is part of what was there.
  const [planted] = fixture.records;
  fixture.records.push({
    ...planted,
    id: 'cleared',
    date: '2020-06-01',
    order: 2,
    scene: { ...planted.scene, beds: [{ ...bed, areaPlan: areaPlan() }] },
  });
  ageHistory(t);
  await focusWindow();
  const story = () => suggestionsPanel().querySelector('section[aria-label="What was here"]').textContent;
  assert.match(story(), /2020: Old crop/);
  fixture.records[0].scene.beds[0].areaPlan.areas[0].pattern.crop.name = 'Corrected crop';
  ageHistory(t);
  await focusWindow();
  assert.match(story(), /2020: Corrected crop/);
  fixture.records = [];
  ageHistory(t);
  await focusWindow();
  assert.match(story(), /Nothing recorded from before on this ground/);
  assert.equal(fixture.saves.length, 0);
});

test('window focus keeps the advice on screen and reads only the history again, once it is out of date', async (t) => {
  const options = suggestionOptions();
  let referenceReads = 0;
  options.referenceLoad = async () => {
    referenceReads += 1;
    return structuredClone(options.references);
  };
  await openBed({ ...bed, areaPlan: areaPlan(rows()) }, options);
  await click('Advice');
  const idea = () => document.querySelector('#bed-inspector article[aria-label="Type A"] details');
  await act(async () => idea().querySelector('summary').click());
  assert.equal(idea().open, true);
  const references = referenceReads,
    history = globalThis.__fixture.suggestionReads;
  ageHistory(t);
  await focusWindow();
  assert.equal(idea()?.open, true, 'the line stays open');
  assert.equal(referenceReads, references, 'the reference catalogue is not read again');
  assert.equal(globalThis.__fixture.suggestionReads, history + 1, 'the history is');
});

test('late suggestion responses after leaving the editor cannot replace the next garden state', async () => {
  let finish;
  await openBed(
    { ...bed, areaPlan: areaPlan(rows()) },
    {
      ...suggestionOptions(),
      suggestionHistoryLoad: () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    },
  );
  await click('Advice');
  await click('Back to garden');
  await act(async () => finish([]));
  assert.equal(suggestionsPanel(), null);
  assert.equal(globalThis.__fixture.saves.length, 0);
});

test('the season offered moves on at midnight while a chosen one stays', async () => {
  const NativeDate = globalThis.Date,
    nativeTimeout = globalThis.setTimeout;
  // The last evening the spring is still the season being planned.
  let now = new NativeDate(2027, 2, 31, 23, 59, 59).getTime();
  const scheduled = [];
  globalThis.Date = class extends NativeDate {
    constructor(...args) {
      super(...(args.length ? args : [now]));
    }
    static now() {
      return now;
    }
  };
  globalThis.setTimeout = (callback, delay, ...args) => {
    const timer = nativeTimeout(callback, delay, ...args);
    if (delay >= 1000) scheduled.push({ callback, timer, delay });
    return timer;
  };
  // The timer the advice set for the next midnight. The store of loaded data sets long timers too.
  const midnightTimer = () => {
    const next = new NativeDate(now);
    next.setHours(24, 0, 0, 0);
    return scheduled.findLast((item) => item.delay === next.getTime() - now);
  };
  try {
    await openBed({ ...bed, areaPlan: areaPlan(rows()) }, suggestionOptions());
    await click('Advice');
    const season = () => document.getElementById('bed-advice-period').value;
    assert.equal(season(), 'spring:2027');
    const midnight = midnightTimer();
    now = new NativeDate(2027, 3, 1, 0, 0, 0).getTime();
    clearTimeout(midnight.timer);
    await act(async () => midnight.callback());
    assert.equal(season(), 'autumn:2027');
    await choose('bed-advice-period', 'spring:2028');
    const nextMidnight = midnightTimer();
    now = new NativeDate(2027, 3, 2, 0, 0, 0).getTime();
    clearTimeout(nextMidnight.timer);
    await act(async () => nextMidnight.callback());
    assert.equal(season(), 'spring:2028');
    assert.equal(globalThis.__fixture.saves.length, 0);
  } finally {
    globalThis.Date = NativeDate;
    globalThis.setTimeout = nativeTimeout;
    for (const { timer } of scheduled) clearTimeout(timer);
  }
});

const november18 = { apis: ['Date'], now: new Date('2026-11-18T12:00:00') };
const adviceSeason = () => document.getElementById('bed-advice-period').value;

// A bed of two areas side by side, open in the editor with the first one selected.
async function openTwoAreas() {
  const first = rows({ id: 'first', widthCm: 50 }),
    second = rows({ id: 'second', xCm: 50, widthCm: 50 });
  await openBed({ ...bed, areaPlan: areaPlan(first, second) }, suggestionOptions());
  await selectArea();
  return { first, second };
}

// The same bed with Advice open on the first area, asked about the autumn of 2027.
async function askAboutAutumn() {
  const areas = await openTwoAreas();
  await click('Advice');
  await choose('bed-advice-period', 'autumn:2027');
  return areas;
}

test('Advice takes the place of the fields of the selected area', async (t) => {
  t.mock.timers.enable(november18);
  await openTwoAreas();
  assert.ok(document.getElementById('planting-crop'));
  assert.equal(suggestionsPanel(), null);
  await click('Advice');
  assert.ok(suggestionsPanel());
  assert.equal(document.getElementById('planting-crop'), null);
});

test('a click on an area of the drawing leaves Advice for the fields of that area', async (t) => {
  t.mock.timers.enable(november18);
  const { second } = await askAboutAutumn();
  // A click on the drawing opens the area's fields, as from the summary.
  await selectArea(second.id);
  assert.ok(document.getElementById('planting-crop'));
  assert.equal(suggestionsPanel(), null);
});

test('Advice opened again after another area was selected is on that area, in the season asked, with no Edit area', async (t) => {
  t.mock.timers.enable(november18);
  const { second } = await askAboutAutumn();
  await selectArea(second.id);
  await click('Advice');
  assert.equal(button('Edit area'), undefined);
  assert.equal(adviceSeason(), 'autumn:2027');
  assert.equal(document.getElementById('bed-advice-area').value, second.id);
  assert.equal(document.getElementById('planting-crop'), null);
  assert.equal(globalThis.__fixture.saves.length, 0);
});

test('Advice with no area selected keeps its season and lists each area closed, with its ideas only once it is opened', async (t) => {
  t.mock.timers.enable(november18);
  await askAboutAutumn();
  await act(async () => canvasProps().selection.onSelect(null));
  assert.equal(document.getElementById('bed-advice-area').value, '');
  assert.equal(adviceSeason(), 'autumn:2027');
  const firstPreview = [...suggestionsPanel().querySelectorAll('details')].find((item) =>
    item.querySelector('summary').textContent.startsWith('Area 1'),
  );
  assert.equal(firstPreview.open, false);
  assert.equal(firstPreview.querySelector('article'), null);
  await act(async () => {
    firstPreview.querySelector('summary').click();
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  assert.equal(firstPreview.open, true);
  assert.ok(firstPreview.querySelector('article'));
});

test('under Advice, Resize area and Focus area are the same buttons, off while no area is selected', async (t) => {
  t.mock.timers.enable(november18);
  const { first } = await openTwoAreas();
  const resize = button('Resize area'),
    focus = button('Focus area');
  await click('Advice');
  await act(async () => canvasProps().selection.onSelect(null));
  assert.equal(button('Resize area'), resize);
  assert.equal(resize.disabled, true);
  assert.equal(button('Focus area'), focus);
  assert.equal(focus.disabled, true);
  await act(async () => canvasProps().selection.onSelect(first.id));
  assert.equal(resize.disabled, false);
  assert.equal(focus.disabled, false);
});

test('the season asked about stays through Summary and Settings, with the drawing left in place and nothing saved', async (t) => {
  t.mock.timers.enable(november18);
  await openTwoAreas();
  const canvas = document.querySelector('[data-testid="bed-canvas"]');
  await click('Advice');
  await choose('bed-advice-period', 'autumn:2027');
  await click('Summary');
  assert.equal(suggestionsPanel(), null);
  await click('Settings');
  assert.equal(suggestionsPanel(), null);
  await click('Advice');
  assert.equal(adviceSeason(), 'autumn:2027');
  assert.equal(document.querySelector('[data-testid="bed-canvas"]'), canvas);
  assert.equal(globalThis.__fixture.saves.length, 0);
});

test('Suggestions displays automatic family cautions and explicit exceptions without saving; interval warnings remain visible', async () => {
  const options = suggestionOptions();
  const previous = rows({ crop: { ...snapshot, id: 'old-crop', name: 'Previous crop' } });
  options.records = [
    {
      id: 'old-record',
      gardenId: 'garden-a',
      date: '2025-01-01',
      order: 1,
      kind: 'layout',
      scene: {
        name: 'Garden',
        dimensions: { widthCm: 500, lengthCm: 500 },
        beds: [{ ...bed, areaPlan: areaPlan(previous) }],
      },
    },
  ];
  const historical = structuredClone(options.records);
  await openBed({ ...bed, areaPlan: areaPlan(rows()) }, options);
  await click('Advice');
  const card = () => suggestionsPanel().querySelector('article[aria-label="Type A"]');
  assert.match(
    card().textContent,
    /Automatic rotation caution after Previous crop \(100% of the ground\): same family \(Family A\)/,
  );
  globalThis.__fixture.references.rotation_rules = [
    {
      id: 'exception',
      version: 1,
      current_family_id: null,
      current_crop_id: 'type-a',
      previous_family_id: null,
      previous_crop_id: 'old-crop',
      relationship: 'favourable_after',
      notes: 'Explicit exception',
    },
  ];
  globalThis.__fixture.references.plant_guidance = [
    { id: 'care', version: 1, crop_id: 'type-a', cultivar_id: null, rotation_years: 3 },
  ];
  // Window focus reads only the history again; the reference catalogue is refreshed on request.
  await readCatalogueAgain();
  await click('Advice');
  assert.match(
    card().textContent,
    /Favourable rotation after Previous crop \(100% of the ground\): Explicit exception/,
  );
  assert.match(card().textContent, /Allow 3 years between crops of this family/);
  assert.doesNotMatch(card().textContent, /Automatic rotation caution/);
  assert.deepEqual(globalThis.__fixture.records, historical);
  assert.equal(globalThis.__fixture.saves.length, 0);
});

test('the bed Suggestions show the region note by the date and a mixed area’s pattern note with the advice', async () => {
  const area = patternArea('alternating', { lengthCm: 100 });
  area.pattern.components[1].plantSpacingCm = 0;
  await openBed({ ...bed, areaPlan: patternPlan(area) }, { ...suggestionOptions(), location: undefined });
  await click('Advice');
  assert.match(suggestionsPanel().textContent, /Set the garden region in Garden settings/);
  assert.match(suggestionsPanel().textContent, /Complete the pattern settings before applying a replacement/);
});

test('the bed Suggestions offer no crop to use while the catalogue is read again', async () => {
  await openBed({ ...bed, areaPlan: areaPlan(rows()) }, suggestionOptions());
  await click('Advice');
  // The crop the draft has is not put there again, whatever is read.
  const disabled = () =>
    [...suggestionsPanel().querySelectorAll('article:not([aria-label="Type A"]) button')].map((item) => item.disabled);
  assert.ok(disabled().length);
  assert.ok(disabled().every((item) => !item));
  let release;
  globalThis.__fixture.catalogueLoadWait = () => new Promise((resolve) => (release = resolve));
  await act(async () => void queries().invalidateQueries({ queryKey: ['catalogue'] }));
  assert.ok(disabled().every(Boolean), 'nothing is applied while the catalogue is read again');
  await act(async () => release());
  assert.ok(disabled().every((item) => !item));
});

test("the bed editor's summary button has one word at every width", async () => {
  await openBed();
  assert.equal(button('Summary').textContent, 'Summary');
});

test('Show more ideas puts the focus on the first new one', async () => {
  const options = suggestionOptions();
  const [first] = options.catalogue.crops;
  const ids = ['c', 'd', 'e', 'f', 'g', 'h'];
  options.catalogue.crops.push(...ids.map((id) => ({ ...first, id: `type-${id}`, name: `Type ${id.toUpperCase()}` })));
  const [entry] = options.references.plant_calendar_entries;
  const [window] = options.references.calendar_windows;
  for (const id of ids) {
    options.references.plant_calendar_entries.push({ ...entry, id: `type-${id}`, crop_id: `type-${id}` });
    options.references.calendar_windows.push({ ...window, id: `type-${id}`, calendar_entry_id: `type-${id}` });
  }
  await openBed({ ...bed, areaPlan: areaPlan(rows()) }, options);
  await click('Advice');
  const group = button('Show more').previousElementSibling;
  const before = group.children.length;
  await click('Show more');
  assert.ok(group.children.length > before);
  assert.equal(document.activeElement, group.children[before].querySelector('summary'));
});

test('an advice with no notes ends without a colon', async () => {
  const options = suggestionOptions();
  const previous = rows({ crop: { ...snapshot, id: 'old-crop', name: 'Previous crop' } });
  options.records = [
    {
      id: 'old-record',
      gardenId: 'garden-a',
      date: '2025-01-01',
      order: 1,
      kind: 'layout',
      scene: {
        name: 'Garden',
        dimensions: { widthCm: 500, lengthCm: 500 },
        beds: [{ ...bed, areaPlan: areaPlan(previous) }],
      },
    },
  ];
  await openBed({ ...bed, areaPlan: areaPlan(rows()) }, options);
  globalThis.__fixture.references.rotation_rules = [
    {
      id: 'exception',
      version: 1,
      current_family_id: null,
      current_crop_id: 'type-a',
      previous_family_id: null,
      previous_crop_id: 'old-crop',
      relationship: 'favourable_after',
      notes: '',
    },
  ];
  await readCatalogueAgain();
  await click('Advice');
  const reasons = [...suggestionsPanel().querySelectorAll('article li, article p')].map((line) => line.textContent);
  assert.ok(
    reasons.some((line) => line.endsWith('Favourable rotation after Previous crop (100% of the ground)')),
    reasons.join('\n'),
  );
});

test('with its panel closed, advice reads no history and is worked out for nobody', async () => {
  await openBed({ ...bed, areaPlan: areaPlan(rows()) }, suggestionOptions());
  const read = () => ({
    history: f().suggestionReads ?? 0,
    references: (f().reads ?? []).filter((name) => name === 'reference').length,
  });
  // The area's own fields read the catalogue, for the turns of its crop; the advice then uses the same.
  assert.deepEqual(read(), { history: 0, references: 1 });
  await click('Advice');
  assert.ok(suggestionsPanel().querySelector('article'));
  assert.deepEqual(read(), { history: 1, references: 1 });
  // Closed and opened again, it shows what it read.
  await click('Summary');
  await click('Advice');
  assert.ok(suggestionsPanel().querySelector('article'));
  assert.deepEqual(read(), { history: 1, references: 1 });
});
