import assert from 'node:assert/strict';
import { test } from 'node:test';

import { assertNoHistoryWrite, historySnapshot } from '../../support/editor.mjs';
import { areaPlan, rows } from '../../support/fixtures/areas.mjs';
import { straw } from '../../support/fixtures/mulch.mjs';
import { patternArea, patternPlan } from '../../support/fixtures/patterns.mjs';
import { bed, snapshot } from '../../support/fixtures/planting.mjs';
import { queries } from '../../support/ui/dom.mjs';
import {
  canvasProps,
  act,
  disclosureNote,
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
  const card = [...suggestionsPanel().querySelectorAll('article')].find(
    (a) => a.querySelector('h5').textContent === label,
  );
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
  assert.equal(disclosureNote('Crop in this draft', suggestionsPanel()), 'Type B');
});

test('whole-bed crop actions update the target draft area while advice keeps its recorded crop evidence', async () => {
  const first = rows({ id: 'target' });
  const neighbor = rows({ id: 'neighbor', xCm: 100 });
  const currentBed = { ...bed, widthCm: 200, areaPlan: areaPlan(first, neighbor) };
  const options = suggestionOptions();
  options.catalogue.rules = [
    {
      id: 'recorded-neighbor',
      first: { kind: 'crop', id: 'type-b' },
      second: { kind: 'crop', id: 'recorded-neighbor' },
      relationship: 'caution',
      notes: 'Recorded companion caution',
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
        status: 'completed',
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
  assert.match(card().textContent, /Recorded lettuce/);
  assert.match(card().textContent, /Recorded fennel/);
  const recommendation = card().textContent;
  assert.equal(card().querySelector('button').textContent, 'Use this crop');
  await act(async () => card().querySelector('button').click());
  const fixture = globalThis.__fixture;
  assert.equal(fixture.saves.at(-1).beds[0].areaPlan.areas[0].pattern.crop.id, 'type-b');
  assert.equal(fixture.saves.at(-1).beds[0].areaPlan.areas[1].pattern.crop.id, neighbor.pattern.crop.id);
  assert.equal(card().textContent, recommendation);
  assert.match(preview.textContent, /Last recorded crops · Recorded lettuce/);
  assertNoHistoryWrite(history);

  await selectArea(neighbor.id);
  await click('Edit area');
  await choose('planting-crop', 'type-b');
  await click('Advice');
  await choose('bed-advice-area', '');
  const reopened = [...suggestionsPanel().querySelectorAll('details')].find((item) =>
    item.querySelector('summary').textContent.startsWith('Area 1'),
  );
  await act(async () => {
    reopened.querySelector('summary').click();
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  assert.equal(reopened.querySelector('article[aria-label="Type B"]').textContent, recommendation);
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

test('Italian care guidance groups advice for all crops in a mixed area before the crop suggestions', async () => {
  const options = suggestionOptions();
  const area = patternArea('alternating', { lengthCm: 100, rowCount: 2 });
  area.pattern.components[0].crop = { ...snapshot, id: 'type-a', name: 'Type A' };
  area.pattern.components[1].crop = { ...snapshot, id: 'type-b', name: 'Type B' };
  options.references.plant_guidance = [
    {
      id: 'care-a',
      crop_id: 'type-a',
      sun_requirement: 'full_sun',
      monthly_feed: false,
      watering_notes: 'Annaffiare al mattino.\nControllare il terreno.',
      seedbed_transplant_min_days: 20,
      seedbed_transplant_max_days: 35,
    },
    { id: 'care-b', crop_id: 'type-b', organic_feed_level: 'medium' },
  ];
  await openBed({ ...bed, areaPlan: patternPlan(area) }, { ...options, locale: 'it' });
  await click('Consigli');
  const panel = document.querySelector('#bed-inspector');
  const disclosure = (label) =>
    [...panel.querySelectorAll('details')].find((item) => item.querySelector('summary').textContent.startsWith(label));
  const care = disclosure('Indicazioni per la cura');
  const ground = disclosure('Terreno e cronologia delle rotazioni');
  assert.match(care.querySelector('summary').textContent, /2 colture/);
  assert.equal(ground.nextElementSibling, care);
  assert.ok(care.compareDocumentPosition(panel.querySelector('article')) & window.Node.DOCUMENT_POSITION_FOLLOWING);
  const crops = [...care.querySelectorAll('details')];
  assert.deepEqual(
    crops.map((item) => item.querySelector('summary').textContent),
    ['Type A', 'Type B'],
  );
  assert.match(crops[0].textContent, /Irrigazione.*Annaffiare al mattino.*Controllare il terreno/s);
  assert.match(crops[0].textContent, /Dalla semina al trapianto20–35 giorni/);
  assert.match(crops[0].textContent, /Concimazione.*Concimazione mensileNo/s);
  assert.doesNotMatch(crops[1].textContent, /Irrigazione/);
  await choose('bed-advice-area', '');
  const bedGround = disclosure('Terreno e cronologia delle rotazioni');
  assert.equal(bedGround.nextElementSibling, disclosure('Indicazioni per la cura'));
});

test('advice date changes update seasonal results without saving or fetching and Today restores the local date', async (t) => {
  await openBed({ ...bed, areaPlan: areaPlan(rows()) }, suggestionOptions());
  await click('Advice');
  const reads = globalThis.__fixture.suggestionReads;
  const dateId = suggestionsPanel().querySelector('input[type="date"]').id;
  await type(dateId, '2027-07-01');
  assert.match(suggestionsPanel().textContent, /Outside the recorded sowing/);
  await type(dateId, '2027-11-01');
  assert.match(suggestionsPanel().textContent, /In the regional calendar window/);
  assert.equal(globalThis.__fixture.suggestionReads, reads);
  assert.equal(globalThis.__fixture.saves.length, 0);
  ageHistory(t);
  await focusWindow();
  assert.equal(suggestionsPanel().querySelector('input').value, '2027-11-01', 'focus preserves explicit date');
  assert.equal(globalThis.__fixture.suggestionReads, reads + 1);
  await click('Today');
  const today = new Date();
  assert.equal(
    suggestionsPanel().querySelector('input').value,
    `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`,
  );
  assert.equal(globalThis.__fixture.saves.length, 0);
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
  await click('Edit area');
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
  assert.ok(!suggestionsPanel().textContent.includes('Some of this ground has no recorded'));
  await click('Edit area');
  await type('planting-row-count', '3');
  await click('Advice');
  assert.equal(globalThis.__fixture.saves.length, 1);
  delete globalThis.__fixture.referenceLoad;
  delete globalThis.__fixture.suggestionHistoryLoad;
  await click('Retry suggestions');
  assert.ok(!suggestionsPanel().textContent.includes('could not be loaded'));
  assert.match(suggestionsPanel().textContent, /Some of this ground has no recorded/);
  assert.equal(globalThis.__fixture.saves.length, 1);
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
      status: 'completed',
      kind: 'layout',
      scene: {
        name: 'Garden',
        dimensions: { widthCm: 500, lengthCm: 500 },
        beds: [{ ...bed, areaPlan: areaPlan(rows({ crop: { ...snapshot, name: 'Old crop' } })) }],
      },
    },
  ];
  ageHistory(t);
  await focusWindow();
  assert.match(suggestionsPanel().textContent, /Old cropRecorded Jan 1, 2020.*100% of the ground/s);
  fixture.records[0].scene.beds[0].areaPlan.areas[0].pattern.crop.name = 'Corrected crop';
  ageHistory(t);
  await focusWindow();
  assert.match(suggestionsPanel().textContent, /Corrected cropRecorded/);
  fixture.records = [];
  ageHistory(t);
  await focusWindow();
  assert.ok(!suggestionsPanel().textContent.includes('Corrected cropRecorded'));
  assert.equal(fixture.saves.length, 0);
});

test('window focus keeps the advice on screen and reads only the history again, once it is out of date', async (t) => {
  const options = suggestionOptions();
  options.references.plant_guidance = [{ id: 'care-a', crop_id: 'type-a', watering_notes: 'Water early.' }];
  let referenceReads = 0;
  options.referenceLoad = async () => {
    referenceReads += 1;
    return structuredClone(options.references);
  };
  await openBed({ ...bed, areaPlan: areaPlan(rows()) }, options);
  await click('Advice');
  const care = () =>
    [...document.querySelectorAll('#bed-inspector details')].find((item) =>
      item.querySelector('summary').textContent.startsWith('Care guidance'),
    );
  await act(async () => care().querySelector('summary').click());
  assert.equal(care().open, true);
  const references = referenceReads,
    history = globalThis.__fixture.suggestionReads;
  ageHistory(t);
  await focusWindow();
  assert.equal(care()?.open, true, 'Care guidance stays open');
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
  await click('Back to garden');
  await act(async () => finish([]));
  assert.equal(suggestionsPanel(), null);
  assert.equal(globalThis.__fixture.saves.length, 0);
});

test('automatic advice date advances at midnight while an explicit planning date stays fixed', async () => {
  const NativeDate = globalThis.Date,
    nativeTimeout = globalThis.setTimeout;
  let now = new NativeDate(2026, 10, 18, 23, 59, 59).getTime();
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
    assert.equal(suggestionsPanel().querySelector('input').value, '2026-11-18');
    const midnight = midnightTimer();
    now = new NativeDate(2026, 10, 19, 0, 0, 0).getTime();
    clearTimeout(midnight.timer);
    await act(async () => midnight.callback());
    assert.equal(suggestionsPanel().querySelector('input').value, '2026-11-19');
    await type(suggestionsPanel().querySelector('input').id, '2027-04-01');
    const nextMidnight = midnightTimer();
    now = new NativeDate(2026, 10, 20, 0, 0, 0).getTime();
    clearTimeout(nextMidnight.timer);
    await act(async () => nextMidnight.callback());
    assert.equal(suggestionsPanel().querySelector('input').value, '2027-04-01');
    assert.equal(globalThis.__fixture.saves.length, 0);
  } finally {
    globalThis.Date = NativeDate;
    globalThis.setTimeout = nativeTimeout;
    for (const { timer } of scheduled) clearTimeout(timer);
  }
});

test('advice is separate from editable settings and retains the planning date across panels and selections', async () => {
  const first = rows({ id: 'first', widthCm: 50 }),
    second = rows({ id: 'second', xCm: 50, widthCm: 50 });
  await openBed({ ...bed, areaPlan: areaPlan(first, second) }, suggestionOptions());
  await selectArea();
  assert.ok(document.getElementById('planting-crop'));
  assert.equal(suggestionsPanel(), null);
  const canvas = document.querySelector('[data-testid="bed-canvas"]'),
    resize = button('Resize area'),
    focus = button('Focus area');
  await click('Advice');
  assert.ok(suggestionsPanel());
  assert.equal(document.getElementById('planting-crop'), null);
  await type(suggestionsPanel().querySelector('input[type="date"]').id, '2027-04-01');
  await selectArea(second.id);
  assert.ok(button('Edit area'));
  assert.equal(suggestionsPanel().querySelector('input').value, '2027-04-01');
  assert.equal(document.getElementById('bed-advice-area').value, second.id);
  assert.equal(document.getElementById('planting-crop'), null);
  await act(async () => canvasProps().selection.onSelect(null));
  assert.equal(document.getElementById('bed-advice-area').value, '');
  assert.equal(suggestionsPanel().querySelector('input').value, '2027-04-01');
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
  assert.equal(button('Resize area'), resize);
  assert.equal(resize.disabled, true);
  assert.equal(button('Focus area'), focus);
  assert.equal(focus.disabled, true);
  await act(async () => canvasProps().selection.onSelect(first.id));
  assert.equal(resize.disabled, false);
  assert.equal(focus.disabled, false);
  await click('Summary');
  assert.equal(suggestionsPanel(), null);
  await click('Settings');
  assert.equal(suggestionsPanel(), null);
  await click('Advice');
  assert.equal(suggestionsPanel().querySelector('input').value, '2027-04-01');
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
      status: 'completed',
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
  const card = () =>
    [...suggestionsPanel().querySelectorAll('article')].find(
      (article) => article.querySelector('h5').textContent === 'Type A',
    );
  assert.match(card().textContent, /Automatic rotation caution after Previous crop: same family \(Family A\)/);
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
  assert.match(card().textContent, /Favourable rotation after Previous crop: Explicit exception/);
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
  const disabled = () => [...suggestionsPanel().querySelectorAll('article button')].map((item) => item.disabled);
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
  const ideas = () => [...suggestionsPanel().querySelectorAll('article')];
  const before = ideas().length;
  await click('Show more');
  assert.ok(ideas().length > before);
  assert.equal(document.activeElement, ideas()[before]);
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
      status: 'completed',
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
    reasons.some((line) => line.endsWith('Favourable rotation after Previous crop')),
    reasons.join('\n'),
  );
});

test(
  'with its panel closed, advice reads nothing and is worked out for nobody',
  { todo: 'red: the advice is read and worked out with its panel closed (Stage 9)' },
  async () => {
    await openBed({ ...bed, areaPlan: areaPlan(rows()) }, suggestionOptions());
    const read = () => ({
      history: f().suggestionReads ?? 0,
      references: (f().reads ?? []).filter((name) => name === 'reference').length,
    });
    assert.deepEqual(read(), { history: 0, references: 0 });
    await click('Advice');
    assert.ok(suggestionsPanel().querySelector('article'));
    assert.deepEqual(read(), { history: 1, references: 1 });
    // Closed and opened again, it shows what it read.
    await click('Summary');
    await click('Advice');
    assert.ok(suggestionsPanel().querySelector('article'));
    assert.deepEqual(read(), { history: 1, references: 1 });
  },
);
