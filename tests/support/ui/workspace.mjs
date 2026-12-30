/*
 * The harness of the garden workspace UI tests: a jsdom page, the workspace built with
 * stand-in repositories (tests/support/editor.mjs), a fixture that the stand-ins read
 * (`f()`), and the helpers the tests drive the page with. Importing this file sets all
 * of that up and registers the clean-up after each test.
 */

import assert from 'node:assert/strict';
import { after } from 'node:test';

import { cameraMoves, canvasProps, loadEditor, cleanupEditor } from '../editor.mjs';
import { crop } from '../fixtures/advice.mjs';
import { patternArea, patternPlan } from '../fixtures/patterns.mjs';
import { account, signedIn } from '../session.mjs';
import { shellRoot } from '../shell.mjs';
import { workspaceFixture } from '../stand-ins/fixtureBuilders.ts';
import {
  act,
  announced,
  createElement as h,
  createRoot as createReactRoot,
  freshRoot,
  disclosureNote,
  plannedIdeas,
  emulatePhone,
  root,
  setRoot,
  settled,
  travel,
} from './dom.mjs';

export {
  act,
  announced,
  cameraMoves,
  canvasProps,
  disclosureNote,
  plannedIdeas,
  emulatePhone,
  h,
  root,
  setRoot,
  settled,
  travel,
  workspaceFixture,
};

export const {
  GardenWorkspacePage,
  AppShell,
  I18nProvider,
  WorkspaceNavigationProvider,
  dayInMonth,
  addDays,
  latestRecorded,
  AppProviders,
  AuthServiceProvider,
  supabaseAuth,
  SessionProvider,
} = await loadEditor();

/** Every test of the workspace is signed in as owner-a. */
export const createRoot = shellRoot({
  createRoot: createReactRoot,
  createElement: h,
  AppProviders,
  AuthServiceProvider,
  supabaseAuth,
  SessionProvider,
  session: signedIn(account('owner-a')),
});

after(cleanupEditor);

export const day = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export const garden = {
  id: 'garden-a',
  ownerId: 'owner-a',
  name: 'Garden',
  dimensions: { widthCm: 500, lengthCm: 500 },
  beds: [{ id: 'bed-a', name: 'Herbs', xCm: 0, yCm: 0, widthCm: 100, lengthCm: 100 }],
  version: 1,
  updatedAt: '2026-11-24',
};

export const coverPlan = (mulch) => ({
  version: 6,
  respectAreaSpacing: false,
  areas: [
    {
      id: 'cover',
      name: 'Cover',
      kind: 'unplanted',
      purpose: 'crop',
      prepared: true,
      xCm: 0,
      yCm: 0,
      widthCm: 100,
      lengthCm: 100,
      mulch,
    },
  ],
});

export const documentOf = ({ name, dimensions, beds, composters }) =>
  structuredClone({ name, dimensions, beds, ...(composters ? { composters } : {}) });

export const draft = (id = 'draft-a', title = 'Spring', doc = garden) => ({
  id,
  title,
  gardenId: garden.id,
  createdBy: 'owner-a',
  version: 1,
  createdAt: '2026-11-10T12:00:00Z',
  updatedAt: '2026-11-24',
  document: documentOf(doc),
});

export const record = (id, date, doc = garden) => ({
  id,
  gardenId: garden.id,
  date,
  title: `Record ${id}`,
  notes: '',
  order: 1,
  kind: 'layout',
  version: 1,
  sourceVersion: 1,
  recordedAt: date,
  scene: documentOf(doc),
});

export const f = () => globalThis.__fixture;

export const visible = (selector) =>
  [...document.querySelectorAll(selector)].filter((item) => !item.closest('[hidden]'));

export const button = (label) => {
  const dialog = document.querySelector('dialog[open]');
  return visible(dialog ? 'dialog[open] button' : 'button').find(
    (item) => item.textContent.trim() === label || item.getAttribute('aria-label') === label,
  );
};

export async function click(label) {
  const target = button(label);
  assert.ok(target, 'Missing ' + label);
  assert.equal(target.disabled, false, label + ' disabled');
  await act(async () => target.click());
}

/** Clicks a Back that returns through the browser's history, and waits until it has arrived. */
export async function clickBack(label) {
  const target = button(label);
  assert.ok(target, 'Missing ' + label);
  await travel(() => target.click());
}

export const stateSelector = () =>
  visible('header select[aria-label="Garden state"],header select[aria-label="Stato dell’orto"]')[0];

export const viewSelector = () =>
  visible('header [aria-label="Garden or seedbed"],header [aria-label="Orto o semenzaio"]')[0];

export const selectedGardenView = () => viewSelector()?.querySelector('button[aria-pressed="true"]')?.textContent;

export async function switchPage(value) {
  const control = stateSelector();
  assert.ok(control, 'The garden state selector must be available');
  assert.equal(control.disabled, false);
  await change(control, value);
}

export async function switchView(value) {
  const control = viewSelector()?.querySelectorAll('button')[value === 'layout' ? 0 : 1];
  assert.ok(control, 'The garden view selector must be available');
  assert.equal(control.disabled, false);
  await act(async () => control.click());
}

/**
 * Opens draft `id` for editing: switches to Drafts if needed, then picks it unless it is already
 * open. `goTo` is the label of the draft list's button in the page's language.
 */
export async function editDraft(id = 'draft-a', goTo = 'Go to draft') {
  if (selectedPage() !== 'drafts') await switchPage('drafts');
  const choice = visible('#garden-draft-choice')[0];
  if (choice) {
    await change(choice, id);
    await click(goTo);
  }
}

export async function calendar() {
  if (!visible('aside[aria-label="Calendar"]').length) await click('Calendar');
}

/** The day the calendar panel shows, found by its label as a person finds it. Nothing while the panel is closed. */
export const calendarDate = () =>
  visible('aside[aria-label="Calendar"] label').find((label) => label.textContent.trim() === 'Date')?.control;

/** Shows the list of drafts unless it is already showing. */
export async function chooser() {
  if (!document.getElementById('garden-draft-choice')) await click('Choose draft');
}

export async function closeCalendar() {
  if (visible('aside[aria-label="Calendar"]').length) await click('Calendar');
}

/** Closes the open dialog, if there is one. */
export async function closeDialog() {
  if (document.querySelector('dialog')) await click('Close');
}

/** The titles of the open dialogs, the one opened last at the end. */
export const openDialogs = () =>
  [...document.querySelectorAll('dialog[open]')].map((dialog) => dialog.querySelector('h2')?.textContent);

/** Presses Escape in the dialog opened last, as the browser reports it: a `cancel` the dialog may refuse. */
export async function escape() {
  const dialog = [...document.querySelectorAll('dialog[open]')].at(-1);
  assert.ok(dialog, 'No open dialog');
  await act(async () => dialog.dispatchEvent(new window.Event('cancel', { cancelable: true })));
}

/** Presses and releases on the backdrop of the dialog opened last: a press outside its panel. */
export async function pressOutside() {
  const backdrop = [...document.querySelectorAll('dialog[open]')].at(-1)?.firstElementChild;
  assert.ok(backdrop, 'No open dialog');
  await act(async () => {
    backdrop.dispatchEvent(new window.PointerEvent('pointerdown', { bubbles: true }));
    backdrop.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
  });
}

export async function inspectAction(label) {
  await closeDialog();
  await click('More');
  await click(label);
}

export async function draftAction(label) {
  await closeDialog();
  await click('Draft actions');
  await click(label);
}

export async function change(element, value) {
  assert.ok(element);
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      element.tagName === 'SELECT'
        ? window.HTMLSelectElement.prototype
        : element.tagName === 'TEXTAREA'
          ? window.HTMLTextAreaElement.prototype
          : window.HTMLInputElement.prototype,
      'value',
    ).set.call(element, value);
    element.dispatchEvent(new Event(element.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
  });
}

export const currentForm = () =>
  document.querySelector('dialog[open] form, section[aria-label="Notes"] form') ??
  visible('form[data-timeline-form], #garden-settings-panel form')[0];

export const field = (label) =>
  [...(currentForm()?.querySelectorAll('label') ?? [])]
    .find((item) => item.textContent.startsWith(label))
    ?.querySelector('input,textarea,select');

/** The tick box shown whose label starts with `label`: of a row of the plan, of a step, of a confirmation. */
export const tickBox = (label) =>
  visible('input[type="checkbox"]').find((input) => input.closest('label')?.textContent.startsWith(label));

/** Presses that tick box. */
export const tick = (label) => act(async () => tickBox(label).click());

/**
 * What a field says is wrong with it: the lines it is described by while it is marked invalid, as
 * a screen reader says them when the field takes the focus. Empty when the field is not marked.
 */
export const fieldProblem = (control) =>
  control.getAttribute('aria-invalid') === 'true'
    ? (control.getAttribute('aria-describedby') ?? '')
        .split(' ')
        .map((id) => document.getElementById(id)?.textContent ?? '')
        .join(' ')
    : '';

export const activityList = () => currentForm().querySelector('section[aria-label="Draft activities"]');

/** The draft's activity groups, one per bed and one for the seedbed. */
export const activityGroups = () => [...activityList().querySelectorAll('details[data-draft-activity-group]')];

const isDressing = (title) => title.textContent === 'Dressing';

const everyRow = () => activityGroups().flatMap((group) => [...group.querySelectorAll('li fieldset[id]')]);

/** The dressing proposed for each bed used again is left out here and in planCards, as most tests are about other work. */
export const planRows = () => everyRow().filter((row) => !isDressing(row.querySelector('legend')));

export const dressingRow = () => everyRow().find((row) => isDressing(row.querySelector('legend')));

export const activityRow = (prefix) =>
  planRows().find((row) => row.querySelector('legend').textContent.startsWith(prefix));

export const draftCalendar = () => currentForm().querySelector('section[aria-label="Draft calendar"]');
export const planCard = (row) => row.closest('details[data-draft-activity-card]');

export const planCards = (prefix) =>
  [...activityList().querySelectorAll('details[data-draft-activity-card]')].filter(
    (card) =>
      card.querySelector(':scope > summary').textContent.startsWith(prefix) &&
      !isDressing(card.querySelector(':scope > summary > span > span')),
  );

export const planCalendar = (row) =>
  row.querySelector('section[aria-label="Month calendar"]') ??
  planCard(row)?.querySelector('section[aria-label="Month calendar"]');

export const planDay = (row, date) => {
  const label = new Intl.DateTimeFormat('en', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(date));
  return [...planCalendar(row).querySelectorAll('button[data-month-day]')].find((item) =>
    item.getAttribute('aria-label').startsWith(label),
  );
};

export const rowButton = (row, label) =>
  [...row.querySelectorAll('button')].find((item) => item.textContent.startsWith(label));

export async function choosePlanDate(row, date) {
  const calendar = planCalendar(row);
  assert.ok(calendar, 'Missing activity calendar');
  const shown = new Date(`1 ${calendar.querySelector('h2, h3').textContent}`);
  const [year, month] = date.split('-').map(Number);
  const months = (year - shown.getFullYear()) * 12 + month - 1 - shown.getMonth();
  const step = calendar.querySelector(`[aria-label="${months < 0 ? 'Previous' : 'Next'} work month"]`);
  for (let index = 0; index < Math.abs(months); index++) await act(async () => step.click());
  const target = planDay(row, date);
  assert.ok(target, `Missing calendar date ${date}`);
  await act(async () => target.click());
}

export async function assignTransplant(card, date) {
  if (!card.open) await act(async () => card.querySelector(':scope > summary').click());
  await choosePlanDate(card, date);
  await act(async () => rowButton(card, 'Select all available').click());
}

/** Assigns every free position on `date`, grows `homeGrown` of them in the seedbed and plans their sowing. */
export async function planTransplantSowing(card, date, homeGrown) {
  await assignTransplant(card, date);
  const input = [...card.querySelectorAll('label')]
    .find((label) => label.textContent === 'Home-grown seedlings')
    .querySelector('input');
  await change(input, String(homeGrown));
  await act(async () => rowButton(card, 'Plan sowing').click());
}

/** Submits the open form as a person does. The plan has no submit button: it schedules from its button. */
export async function submit() {
  const form = currentForm();
  assert.ok(form, 'Missing form');
  const schedule = form.querySelector('button[type="submit"]')
    ? undefined
    : [...form.querySelectorAll('button')].find((button) => button.textContent === 'Schedule activities');
  await act(async () => (schedule ? schedule.click() : form.requestSubmit()));
}

/** A page of a garden, by the name a screen reader hears, in English or Italian. */
export const gardenPage =
  'section:is([aria-label="Actual state"], [aria-label="Drafts"], [aria-label="Stato attuale"], [aria-label="Bozze"])';

export const selectedPage = () =>
  ['Drafts', 'Bozze'].includes(visible(gardenPage)[0].getAttribute('aria-label')) ? 'drafts' : 'actualState';

/**
 * Signs in as owner-a and opens the workspace through the app's shell, as the app does. The
 * shell opens the first of the fixture's `gardens`, by default `options.garden` (else `garden`);
 * the other options fill the fixture. Fails when the garden's page never shows.
 */
export async function open(options = {}) {
  await openShell(options);
  assert.ok(document.querySelector(gardenPage), "The garden's page did not open");
}

/**
 * As `open`, without failing when no garden opens: for an address that names a garden the
 * person cannot open, or nothing the app knows. Set the address before calling it.
 */
export async function openShell(options = {}) {
  const shown = structuredClone(options.garden ?? garden);
  globalThis.__fixture = startingFixture(shown, options);
  await freshRoot(createRoot);
  await act(async () => root.render(h(I18nProvider, { locale: options.locale ?? 'en' }, h(AppShell))));
  for (let turn = 0; turn < 10 && !document.querySelector(gardenPage); turn++) await act(async () => {});
}

/** Puts the browser at `path`, as a link or a typed address does, before the app is opened. */
export const startAt = (path) => window.history.replaceState(null, '', path);

/**
 * Opens the garden's page without the app's shell, so a test can watch what the page reports
 * to it: `f().metadata` is the last garden saved. The full calendar stays closed: a move to it,
 * as to any other place, goes nowhere.
 */
export async function openPageAlone(options = {}) {
  const shown = structuredClone(options.garden ?? garden);
  globalThis.__fixture = startingFixture(shown, options);
  await freshRoot(createRoot);
  await act(async () =>
    root.render(
      h(
        I18nProvider,
        { locale: options.locale ?? 'en' },
        h(
          WorkspaceNavigationProvider,
          { destination: 'gardens', onNavigate: () => {} },
          h(GardenWorkspacePage, {
            garden: shown,
            shell: {
              onSaved: (value) => {
                f().metadata = value;
              },
              onChooseGardens: () => {},
              onDeleteGarden: async () => {},
              onLeaveGarden: async () => {},
              onReload: async () => {},
              onDiscardChanges: () => {},
            },
            fullCalendar: { active: false, onBack: () => {}, onShowGarden: () => {}, backLabel: 'Back' },
          }),
        ),
      ),
    ),
  );
}

export async function move(x) {
  await act(async () => canvasProps('garden').handlers.onMoveBed('bed-a', { xCm: x, yCm: 0 }));
}

export async function plan() {
  await click('Plan draft');
  if (!planRows().length) await click('Add activity');
  for (const row of planRows()) await choosePlanDate(row, day());
  await submit();
}

export async function manualPlan() {
  f().activityProposals = [];
  await click('Plan draft');
  await click('Add activity');
}

/** The entries of Actual state's calendar, each the button that opens it. */
export const agenda = () => visible('aside[aria-label="Calendar"] ol > li > button');

export function adviceReferences() {
  return {
    calendar_profiles: [{ id: 'profile' }],
    calendar_coverage: [{ country_code: 'IT', region_code: 'IT-25', calendar_profile_id: 'profile' }],
    plant_calendar_entries: [
      {
        id: 'entry',
        calendar_profile_id: 'profile',
        crop_id: 'type-a',
        activity: 'direct_sowing',
        planting_method: 'seed',
        notes: '',
      },
    ],
    calendar_windows: [{ id: 'window', calendar_entry_id: 'entry', start_month: 6, end_month: 6 }],
    plant_guidance: [],
    plant_depths: [],
    rotation_rules: [],
    care_rules: [],
    mulch_categories: [],
  };
}

/** The plant catalogue adviceReferences' calendar is for: crop Type A, sown on a waxing moon. */
export const adviceCatalogue = () => ({
  families: [],
  crops: [{ ...crop('type-a', 'family-a'), name: 'Type A', moonPreference: 'waxing' }],
  rules: [],
});

/** The fixture with seeds sown by hand for its crop: the planner proposes their sowing. */
export function withManualSowing(fixture, seeds = 8) {
  fixture.drafts[0].document.seedbed.manual.push({ crop: fixture.crop, seeds });
  return fixture;
}

export function transplantReadinessFixture() {
  const area = patternArea('single', { lengthCm: 100 });
  const crop = area.pattern.crop;
  const bed = { ...garden.beds[0], areaPlan: patternPlan(area) };
  const doc = {
    ...garden,
    beds: [bed],
    location: { countryCode: 'IT', regionCode: 'IT-25', displayName: 'Lombardia' },
  };
  const saved = draft('draft-a', 'Spring', doc);
  saved.document.seedbed = {
    links: [{ bedId: bed.id, areaId: area.id, cropKey: crop.id, transplantOnly: true }],
    manual: [],
  };
  const references = adviceReferences();
  references.plant_guidance.push({
    crop_id: crop.id,
    cultivar_id: null,
    seedbed_transplant_min_days: 30,
    seedbed_transplant_max_days: 45,
  });
  const entry = references.plant_calendar_entries[0];
  references.plant_calendar_entries.push(
    { ...entry, id: 'nursery', activity: 'seedbed_sowing' },
    { ...entry, id: 'outdoor', activity: 'transplant' },
  );
  references.calendar_windows.push(
    { calendar_entry_id: 'nursery', start_month: 3, end_month: 3 },
    { calendar_entry_id: 'outdoor', start_month: 4, end_month: 5 },
  );
  const activityProposals = [
    {
      type: 'planting',
      bedId: bed.id,
      areaId: area.id,
      changes: [{ facet: 'crop', bed: bed.id, area: area.id, before: null, after: { pattern: area.pattern } }],
    },
  ];
  // The plant, bed and area are for the test to read, not fixture keys, so spreading this into `open` leaves them out.
  return Object.defineProperties(
    { garden: doc, drafts: [saved], references, activityProposals },
    { crop: { value: crop }, bed: { value: bed }, area: { value: area } },
  );
}

export function plantingProposalsFor({ garden: { beds } }) {
  return beds.flatMap((bed) =>
    (bed.areaPlan?.areas ?? [])
      .filter((area) => area.kind === 'rows')
      .map((area) => ({
        type: 'planting',
        bedId: bed.id,
        areaId: area.id,
        changes: [{ facet: 'crop', bed: bed.id, area: area.id, before: null, after: { pattern: area.pattern } }],
      })),
  );
}

/** The plants picked on the bed's map: the positions of each area. */
export const pickedPlants = () =>
  Object.fromEntries([...canvasProps().plantSelection.picked].map(([areaId, positions]) => [areaId, [...positions]]));

export const plantSelectionPanel = () => visible('aside[aria-label="Select plants"]')[0];

// The fixture `open` starts from: one draft, one record and an empty catalogue, then the
// options that are fixture keys. `garden` and `locale` are the harness's own.
function startingFixture(shown, options) {
  const { garden: _garden, locale: _locale, ...values } = options;
  return workspaceFixture({
    drafts: [draft()],
    activities: [],
    records: [record('existing', '2026-01-01')],
    catalogue: { families: [], crops: [], rules: [] },
    productCatalogue: { products: [], categories: [], rates: [] },
    gardens: [shown],
    ...values,
  });
}
