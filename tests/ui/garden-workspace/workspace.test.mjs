import assert from 'node:assert/strict';
import { test } from 'node:test';

import { patternArea, patternPlan } from '../../support/fixtures/patterns.mjs';
import { cropOptions } from '../../support/ui/dom.mjs';
import {
  AppShell,
  I18nProvider,
  act,
  adviceCatalogue,
  adviceReferences,
  announced,
  button,
  calendar,
  calendarDate,
  cameraMoves,
  canvasProps,
  change,
  chooser,
  click,
  clickBack,
  closeCalendar,
  closeDialog,
  createRoot,
  currentForm,
  day,
  dayInMonth,
  draft,
  draftAction,
  editDraft,
  emulatePhone,
  f,
  field,
  garden,
  h,
  latestRecorded,
  move,
  open,
  openDialogs,
  openPageAlone,
  planDay,
  planRows,
  pickedPlants,
  plantSelectionPanel,
  record,
  root,
  selectedGardenView,
  selectedPage,
  setRoot,
  addDays,
  stateSelector,
  submit,
  switchPage,
  switchView,
  viewSelector,
  visible,
} from '../../support/ui/workspace.mjs';

test('garden view controls sit beside the garden selector and draft state controls sit after the draft title', async () => {
  const first = draft();
  const second = draft('draft-b', 'Summer');
  await open({ drafts: [first, second] });
  assert.equal(selectedGardenView(), 'Garden');
  const header = stateSelector().closest('header');
  assert.equal(viewSelector().closest('header'), header);
  assert.equal(viewSelector().parentElement.parentElement, header);
  assert.equal(header.firstElementChild.querySelector('h1'), header.querySelector('h1'));
  assert.equal(header.querySelector('h1').nextElementSibling, viewSelector());
  assert.equal(viewSelector().parentElement.nextElementSibling, stateSelector().parentElement.parentElement);
  assert.deepEqual(
    [...stateSelector().options].map((option) => option.textContent),
    ['Actual state', 'Drafts'],
  );
  await switchView('seedbed');
  await calendar();
  await change(calendarDate(), '2026-01-02');
  await switchPage('drafts');
  assert.equal(viewSelector(), undefined);
  await editDraft(second.id);
  assert.equal(visible('[data-page-header] h1')[0].nextElementSibling, stateSelector().parentElement);
  assert.equal(visible('section[aria-label="Seedbed"]').length, 0);
  await switchPage('actualState');
  assert.equal(selectedGardenView(), 'Seedbed');
  assert.equal(visible('section[aria-label="Recorded seedbed"]').length, 1);
  assert.equal(calendarDate().value, '2026-01-02');

  await editDraft(first.id);
  assert.equal(visible('section[aria-label="Seedbed"]').length, 0);
  assert.ok(!canvasProps('garden').mode.readOnly);
  await switchPage('actualState');
  await switchView('layout');
  assert.equal(selectedGardenView(), 'Garden');
  assert.equal(canvasProps('garden').mode.readOnly, true);
});

test('the app menu of a draft holds the choice of theme, not Undo', async () => {
  await open();
  await editDraft();
  await move(75);
  await click('Menu');
  const menu = document.querySelector('dialog[open]');
  assert.deepEqual(
    [...menu.querySelectorAll('[role="group"][aria-label="Theme"] button')].map((item) => item.textContent),
    ['Light', 'Dark', 'Same as device'],
  );
  assert.equal(button('Undo'), undefined, 'not in the menu');
});

test('Undo and Redo of a draft stay in the header', async () => {
  await open();
  await editDraft();
  await move(75);
  assert.ok(button('Undo').closest('header'));
  await click('Undo');
  assert.equal(canvasProps('garden').beds[0].xCm, 0);
  await click('Redo');
  assert.equal(canvasProps('garden').beds[0].xCm, 75);
});

test('Garden opens Today as read-only recorded state with no draft selector or editing controls', async () => {
  await open();
  assert.equal(selectedPage(), 'actualState');
  assert.equal(stateSelector().selectedOptions[0].textContent, 'Actual state');
  assert.ok(announced(/^Current state · /));
  assert.equal(canvasProps('garden').mode.readOnly, true);
  assert.equal(visible('#garden-draft-choice').length, 0);
  assert.equal(button('Undo'), undefined);
  assert.equal(button('Add bed'), undefined);
  assert.equal(canvasProps('garden').handlers.onMoveBed, undefined);
  assert.equal(f().draftWrites, undefined);
  assert.equal(f().records[0].scene.beds[0].xCm, 0);
  assert.equal(calendarDate(), undefined);
  assert.equal(visible('[data-page-header]').length, 1);
  await calendar();
  assert.equal(calendarDate().value, day());
  assert.doesNotMatch(document.body.textContent, /Loading history|Saving…|All changes saved/);
});

test('reload restores Seedbed, the Drafts chooser, and the latest saved version of an open draft', async () => {
  const second = draft('draft-b', 'Summer');
  await open({ drafts: [draft(), second] });
  await switchView('seedbed');
  await act(async () => root.unmount());
  await open({ drafts: [draft(), second] });
  assert.equal(selectedGardenView(), 'Seedbed');
  await switchPage('drafts');
  await act(async () => root.unmount());
  await open({ drafts: [draft(), second] });
  assert.equal(selectedPage(), 'drafts');
  assert.ok(visible('#garden-draft-choice')[0]);
  await editDraft(second.id);
  await act(async () => root.unmount());
  const latest = { ...second, version: 2, document: { ...second.document, beds: [{ ...garden.beds[0], xCm: 150 }] } };
  await open({ drafts: [draft(), latest] });
  assert.equal(selectedPage(), 'drafts');
  assert.ok(!canvasProps('garden').mode.readOnly);
  assert.equal(canvasProps('garden').beds[0].xCm, 150);
  assert.equal(visible('#garden-draft-choice').length, 0);

  await act(async () => root.unmount());
  await open({ drafts: [draft(), { ...latest, closedAt: day() }] });
  assert.equal(selectedPage(), 'drafts');
  assert.ok(visible('#garden-draft-choice')[0]);
  assert.equal(canvasProps('garden'), undefined);
  await editDraft();
  await act(async () => root.unmount());
  await open({ drafts: [] });
  assert.equal(selectedPage(), 'drafts');
  assert.ok(button('New draft'));
  assert.equal(canvasProps('garden'), undefined);
});

test('Italian page labels, named drafts and date arithmetic preserve canonical saved contents', async () => {
  await open({ locale: 'it' });
  assert.deepEqual(
    [...stateSelector().options].map((option) => option.textContent),
    ['Stato attuale', 'Bozze'],
  );
  assert.equal(stateSelector().selectedOptions[0].textContent, 'Stato attuale');
  await switchPage('drafts');
  assert.equal(document.getElementById('garden-draft-choice').value, 'draft-a');
  await editDraft('draft-a', 'Vai alla bozza');
  assert.equal(f().draftWrites, undefined);
  assert.equal(dayInMonth('2026-01-31', '2026-02'), '2026-02-28');
  assert.equal(dayInMonth('2028-01-31', '2028-02'), '2028-02-29');
  assert.equal(addDays('0001-01-01', -1), null);
  assert.equal(addDays('9999-12-31', 1), null);
  assert.equal(latestRecorded([record('past', '2026-01-01'), record('future', '2099-01-01')], '2026-11-24').id, 'past');
});

test('garden identity settings preserve draft layout, title and Undo, and the garden as it is ignores drafts', async () => {
  await openPageAlone();
  await editDraft();
  await move(75);
  await click('Garden settings');
  await click('Rename garden');
  await change(document.getElementById('garden-identity-name'), 'Renamed garden');
  await submit();
  assert.equal(f().metadata.name, 'Renamed garden');
  assert.equal(f().drafts[0].title, 'Spring');
  assert.equal(canvasProps('garden').beds[0].xCm, 75);
  await click('Undo');
  assert.equal(canvasProps('garden').beds[0].xCm, 0);
  await move(75);
  await switchPage('actualState');
  assert.match(visible('[data-page-header] h1')[0].textContent, /Renamed garden/);
  assert.equal(canvasProps('garden').beds[0].xCm, 0);
});

test('canvas-first chrome uses one header and opens Calendar and draft management only on demand', async () => {
  await open();
  assert.equal(visible('[data-page-header]').length, 1);
  assert.equal(document.querySelector('dialog'), null);
  assert.equal(visible('aside[aria-label="Calendar"]').length, 0);
  assert.equal(button('Plan draft'), undefined);
  const before = structuredClone(f().records);
  await calendar();
  assert.equal(visible('aside[aria-label="Calendar"]').length, 1);
  await closeCalendar();
  assert.deepEqual(f().records, before);
  await switchPage('drafts');
  assert.equal(visible('[data-page-header]').length, 1);
  assert.equal(visible('#garden-draft-choice')[0].value, 'draft-a');
  assert.equal(button('Plan draft').disabled, true);
  assert.equal(canvasProps('garden'), undefined);
  assert.equal(document.querySelector('dialog'), null);
  await editDraft();
  assert.equal(document.getElementById('garden-draft-choice'), null);
  assert.ok(button('Plan draft').closest('[data-page-header]'));
  await click('Plan draft');
  const planner = visible('[data-workspace-screen="draft-plan"]')[0];
  assert.ok(planner.contains(currentForm()));
  assert.equal(document.querySelector('dialog'), null);
  assert.equal(visible('[data-page-header]').length, 1);
  assert.equal(document.activeElement, planner.querySelector('h1'));
  assert.equal(planner.querySelector('h1').textContent, 'Plan draft');
  assert.equal(visible('aside[aria-label="Calendar"]').length, 0);
  const header = planner.querySelector('header');
  assert.ok(header.contains(button('Menu')));
  const theme = button('Switch to dark mode') ? 'Switch to dark mode' : 'Switch to light mode';
  assert.ok(header.contains(button(theme)));
  await click(theme);
  await click(theme === 'Switch to dark mode' ? 'Switch to light mode' : 'Switch to dark mode');
  await click('Menu');
  assert.ok(visible('dialog[open] [aria-label="App navigation"]')[0]);
  await click('Close');
  await click('Back to draft');
  assert.equal(visible('[data-workspace-screen="draft-plan"]').length, 0);
  assert.ok(button('Plan draft').closest('[data-page-header]'));
  assert.equal(button('Calendar'), undefined);
  await chooser();
  assert.ok(document.getElementById('garden-draft-choice'));
  await click('Go to draft');
  assert.equal(document.getElementById('garden-draft-choice'), null);
  assert.equal(f().draftWrites, undefined);
});

test('bed tools start with a desktop sidebar, which its tool hides with its fields kept and Close asks about', async () => {
  await open();
  await editDraft();
  await click('Select fixture bed');
  await click('Edit bed');
  assert.equal(visible('[data-page-header]').length, 1);
  assert.equal(visible('#bed-inspector').length, 1);
  await click('Settings');
  assert.equal(visible('#bed-inspector').length, 1);
  await change(document.getElementById('bed-name'), 'Pending bed name');
  await click('Settings');
  assert.equal(visible('#bed-inspector').length, 0);
  await click('Settings');
  assert.equal(document.getElementById('bed-name').value, 'Pending bed name');
  await click('Close Bed settings');
  await click('Discard and leave');
  assert.equal(visible('#bed-inspector').length, 0);
  assert.equal(document.activeElement, button('Settings'));
  await click('Settings');
  assert.equal(document.getElementById('bed-name').value, 'Herbs');
  assert.equal(f().draftWrites, undefined);
});

test('bed headers retain measurements and focus, and the editor keeps what was changed', async () => {
  await open();
  await editDraft();
  await move(50);
  await click('Select fixture bed');
  await click('Edit bed');
  const header = visible('[data-page-header]')[0];
  assert.match(header.textContent, /100 × 100 cm/);
  assert.match(header.textContent, /0 plants/);
  assert.equal(document.activeElement, header.querySelector('h1'));
  assert.equal(visible('[data-page-header] h1')[0].nextElementSibling, stateSelector().parentElement);
  assert.equal(button('Garden settings'), undefined);
  assert.equal(selectedPage(), 'drafts');
  assert.ok(button('Back to garden'));
  await click('Back to garden');
  assert.equal(canvasProps('garden').beds[0].xCm, 50);
  await click('Undo');
  assert.equal(canvasProps('garden').beds[0].xCm, 0);
  await switchPage('actualState');
  assert.equal(document.querySelector('dialog'), null, 'nothing is left to ask about');
});

test('switching garden state in a bed keeps the bed open and preserves draft fields', async () => {
  const updatedBed = { ...garden.beds[0], name: 'Draft herbs' };
  await open({ drafts: [draft('draft-a', 'Spring', { ...garden, beds: [updatedBed] })] });
  await editDraft();
  await click('Select fixture bed');
  await click('Edit bed');
  await click('Settings');
  const header = () => visible('[data-page-header] h1')[0].textContent;
  assert.equal(header(), 'Draft herbs');
  await change(document.getElementById('bed-name'), 'Unapplied name');
  await switchPage('actualState');
  assert.equal(selectedPage(), 'actualState');
  assert.equal(header(), 'Herbs');
  assert.equal(visible('aside[aria-label="Bed summary"]').length, 1);
  assert.equal(button('Add area'), undefined);
  await switchPage('drafts');
  assert.equal(selectedPage(), 'drafts');
  assert.equal(header(), 'Draft herbs');
  assert.equal(document.getElementById('bed-name').value, 'Unapplied name');
  assert.equal(visible('#garden-draft-choice').length, 0);
});

test('a bed without a recorded counterpart stays in context and can return directly to its draft', async () => {
  const newBed = { ...garden.beds[0], id: 'draft-only', name: 'New bed' };
  await open({ drafts: [draft('draft-a', 'Spring', { ...garden, beds: [newBed] })] });
  await editDraft();
  await click('Select fixture bed');
  await click('Edit bed');
  await switchPage('actualState');
  assert.equal(visible('[data-page-header] h1')[0].textContent, 'New bed');
  assert.match(visible('section[aria-label="Actual state"]')[0].textContent, /not present in this recorded layout/);
  await switchPage('drafts');
  assert.equal(visible('[data-page-header] h1')[0].textContent, 'New bed');
  assert.ok(button('Plan draft'));
});

test('choosing a draft from a recorded bed opens that bed in the selected draft', async () => {
  await open();
  await click('Select fixture bed');
  await click('Inspect bed');
  await switchPage('drafts');
  assert.ok(visible('#garden-draft-choice')[0]);
  await click('Go to draft');
  assert.equal(visible('[data-page-header] h1')[0].textContent, 'Herbs');
  assert.ok(button('Add area'));
  assert.equal(visible('[data-page-header] h1')[0].nextElementSibling, stateSelector().parentElement);
});

test('opening a different draft bed from Actual state protects unapplied edits in the previous bed', async () => {
  const other = { ...garden.beds[0], id: 'bed-b', name: 'Flowers', xCm: 150 };
  const documentWithBeds = { ...garden, beds: [...garden.beds, other] };
  await open({
    drafts: [draft('draft-a', 'Spring', documentWithBeds)],
    records: [record('existing', '2026-01-01', documentWithBeds)],
  });
  await editDraft();
  await click('Select fixture bed');
  await click('Edit bed');
  await click('Settings');
  await change(document.getElementById('bed-name'), 'New herb bed');
  await switchPage('actualState');
  await click('Back to garden');
  await act(async () => canvasProps('garden').selection.onSelect(other.id, { openDetails: false }));
  await click('Inspect bed');
  await switchPage('drafts');
  assert.equal(selectedPage(), 'actualState');
  await click('Save and leave');
  assert.equal(visible('[data-page-header] h1')[0].textContent, other.name);
  assert.equal(f().drafts[0].document.beds[0].name, 'New herb bed');
});

test('switching the day shown ends garden resize mode without changing the saved layout', async () => {
  await open();
  await editDraft();
  await click('Select fixture bed');
  await click('Resize bed');
  assert.equal(canvasProps('garden').mode.resizing, true);
  await switchPage('actualState');
  await editDraft();
  assert.equal(canvasProps('garden').mode.resizing, false);
  assert.equal(f().draftWrites, undefined);
});

test('reload restores Calendar and Back returns to the named draft underneath it', async () => {
  await open();
  f().gardens = [garden];
  f().currentGarden = garden;
  const mountWorkspace = async () => {
    await act(async () => root.unmount());
    setRoot(createRoot(document.getElementById('root')));
    await act(async () => root.render(h(I18nProvider, { locale: 'en' }, h(AppShell))));
  };
  await mountWorkspace();
  await editDraft();
  await click('Menu');
  await click('Calendar');
  await mountWorkspace();
  assert.equal(visible('[data-workspace-screen="calendar"]').length, 1);
  await clickBack('Back to garden');
  assert.equal(selectedPage(), 'drafts');
  assert.ok(!canvasProps('garden').mode.readOnly);
  await click('Menu');
  await click('Calendar');
  f().gardens = [];
  await mountWorkspace();
  assert.equal(visible('[data-workspace-screen="calendar"]').length, 0);
  assert.ok(button('Create a garden'));
});

test('the signed-in workspace opens recorded Garden and lets the user choose a named draft', async () => {
  await open();
  await act(async () => root.unmount());
  f().gardens = [garden];
  f().currentGarden = garden;
  setRoot(createRoot(document.getElementById('root')));
  await act(async () => root.render(h(I18nProvider, { locale: 'en' }, h(AppShell))));
  assert.equal(selectedPage(), 'actualState');
  assert.equal(canvasProps('garden').mode.readOnly, true);
  await switchPage('drafts');
  assert.equal(visible('#garden-draft-choice')[0].value, 'draft-a');
  await editDraft();
  assert.ok(!canvasProps('garden').mode.readOnly);
  await click('Summary');
  const summaryPanel = () => visible('aside[aria-label="Garden summary"]')[0];
  const draftSummary = summaryPanel();
  await click('Menu');
  await click('Help');
  await click('Back to draft');
  assert.equal(summaryPanel(), draftSummary);
  await click('Menu');
  await click('Calendar');
  assert.equal(visible('[data-workspace-screen="calendar"]').length, 1);
  await click('Seasonal guidance');
  const calendarScreen = visible('[data-workspace-screen="calendar"]')[0];
  await click('Menu');
  await click('Help');
  await click('Back to calendar');
  assert.equal(visible('[data-workspace-screen="calendar"]')[0], calendarScreen);
  assert.equal(button('Seasonal guidance').getAttribute('aria-pressed'), 'true');
  await click('Activities');
  await click('Plan activity');
  assert.ok(visible('[data-workspace-screen="draft-plan"]')[0].contains(currentForm()));
  assert.equal(planRows()[0].closest('[data-draft-activity-group]').open, true);
  assert.equal(planDay(planRows()[0], day()).getAttribute('aria-pressed'), 'true');
  await click('Back to activities calendar');
  await clickBack('Back to garden');
  assert.equal(selectedPage(), 'drafts');
  assert.ok(summaryPanel());
  await click('Summary');
  await click('Select fixture bed');
  await click('Edit bed');
  await click('Menu');
  await click('Calendar');
  assert.equal(visible('[data-workspace-screen="calendar"]').length, 1);
  await clickBack('Back to bed');
  assert.equal(visible('[data-page-header] h1')[0].textContent, 'Herbs');
  assert.equal(f().draftWrites, undefined);
});

test('the Italian guide finds translated details and keywords without accents', async () => {
  await open({ locale: 'it' });
  await click('Menu');
  await click('Guida');
  const guide = document.querySelector('[data-workspace-screen="help"]');
  assert.equal(document.activeElement.textContent, 'Come usare Myco');
  assert.match(guide.querySelector('section').textContent, /diario dei lavori/);
  await change(document.getElementById('guide-search'), 'PROFONDITA botanica');
  assert.equal(guide.querySelector('[role="status"]').textContent, '1 argomento trovato');
  assert.equal(guide.querySelector('nav button').textContent, 'Consultare e gestire il catalogo');
  await click('Torna all’orto');
  assert.equal(document.activeElement.getAttribute('aria-label'), 'Menu');
});

test('Help opens at the topic of the planner, the calendar and the catalogue, and at the top from the garden', async () => {
  const helpFocus = async () => {
    await click('Menu');
    await click('Help');
    await act(() => new Promise((resolve) => setTimeout(resolve, 20)));
    const focused = document.activeElement.id || document.activeElement.textContent;
    await act(async () => document.querySelector('[data-workspace-screen="help"] [aria-label^="Back to"]').click());
    return focused;
  };
  await open();
  assert.equal(await helpFocus(), 'How to use Myco');
  await editDraft();
  await click('Plan draft');
  assert.equal(await helpFocus(), 'guide-topic-activities');
  await click('Back to draft');
  await click('Menu');
  await click('Calendar');
  assert.equal(await helpFocus(), 'guide-topic-calendar');
  await click('Menu');
  await click('Catalogue');
  assert.equal(await helpFocus(), 'guide-topic-catalogue');
});

test('on a phone, Help opened from the planner opens at its topic, and closes back to the menu button', async (t) => {
  t.after(emulatePhone());
  await open();
  await click('Drafts');
  await click('Go to draft');
  await click('Plan draft');
  await click('Menu');
  await click('Help');
  await act(() => new Promise((resolve) => setTimeout(resolve, 20)));
  assert.equal(document.activeElement.id, 'guide-topic-activities');
  await click('Back to plan');
  assert.equal(document.activeElement.getAttribute('aria-label'), 'Menu');
});

test('on a phone, typing in the Help search scrolls the sheet body back to the top', async (t) => {
  t.after(emulatePhone());
  await open();
  await click('Menu');
  await click('Help');
  const search = document.getElementById('guide-search');
  const body = search.closest('dialog [data-page-scroll]');
  const pane = document.querySelector('dialog [data-page-scroll] [data-page-scroll]');
  assert.ok(body && pane && body !== pane);
  body.scrollTop = 200;
  await change(search, 'catalogue');
  assert.equal(body.scrollTop, 0);
});

test('garden and bed bottom toolbars keep the button to look into a bed and garden settings in order', async () => {
  await open();
  await editDraft();
  const labels = (name) =>
    visible(`nav[aria-label="${name}"] button`).map(
      (control) => control.getAttribute('aria-label') ?? control.textContent.trim(),
    );
  assert.deepEqual(labels('Garden tools'), ['Summary', 'Advice', 'Garden settings']);
  await click('Select fixture bed');
  await click('Edit bed');
  assert.deepEqual(labels('Bed tools'), ['Summary', 'Advice']);
});

test('garden and bed headers have separate controls for choosing and managing drafts', async () => {
  await open({ drafts: [draft(), draft('draft-b', 'Summer')] });
  assert.equal(button('Draft actions'), undefined);
  await editDraft();
  const plan = () => button('Plan draft');
  const group = () => [...plan().parentElement.querySelectorAll('button')];
  assert.equal(group()[0], plan());
  assert.equal(group()[1], button('Draft actions'));
  assert.equal(group()[2], button('Choose draft'));
  assert.equal(button('Draft activities'), undefined);
  assert.ok(group().includes(button('Menu')));
  const draftActionsButton = button('Draft actions');
  draftActionsButton.focus();
  await click('Draft actions');
  assert.equal(visible('#garden-draft-choice').length, 0);
  assert.ok(canvasProps('garden'));
  assert.ok(button('Rename draft'));
  await closeDialog();
  assert.equal(document.activeElement, draftActionsButton);
  await click('Select fixture bed');
  await click('More bed actions');
  assert.ok(button('Copy bed'));
  assert.ok(button('Delete bed'));
  assert.equal(button('Draft actions'), undefined);
  await closeDialog();
  await click('Edit bed');
  assert.equal(group()[0], plan());
  assert.equal(group()[1], button('Draft actions'));
  assert.equal(group()[2], button('Choose draft'));
  assert.equal(button('Draft activities'), undefined);
  assert.ok(group().includes(button('Menu')));
  await click('Draft actions');
  assert.equal(visible('#garden-draft-choice').length, 0);
  assert.ok(button('Rename draft'));
  await closeDialog();
  assert.equal(visible('[data-page-header] h1')[0].textContent, 'Herbs');
  await click('Choose draft');
  assert.equal(visible('#garden-draft-heading')[0].textContent, 'Choose draft');
  assert.equal(button('Rename draft'), undefined);
  await change(visible('#garden-draft-choice')[0], 'draft-b');
  await click('Go to draft');
  assert.equal(visible('[data-page-header] h1')[0].textContent, 'Herbs');
  await draftAction('Rename draft');
  assert.equal(field('Draft name').value, 'Summer');
});

test('Garden More leaves recorded-date copy in the calendar and keeps record actions', async () => {
  await open();
  await click('More');
  const menu = document.querySelector('dialog[open]');
  assert.doesNotMatch(menu.textContent, /Recorded on/);
  assert.ok(button('Correct record'));
  await closeDialog();
  await calendar();
  const panel = visible('aside[aria-label="Calendar"]')[0];
  assert.match(panel.textContent, /Recorded on Jan 1, 2026/);
  assert.doesNotMatch(panel.textContent, /More|Close calendar/);
});

test('garden and bed camera toolbars use the same visible controls and route to the selected canvas', async () => {
  await open();
  await editDraft();
  await click('Select fixture bed');
  const controls = (name) =>
    visible(`nav[aria-label="${name}"] button`).map((control) => {
      assert.ok(control.querySelector('svg[aria-hidden="true"]'));
      assert.equal(control.textContent, '');
      assert.equal(control.nextElementSibling.textContent.trim(), control.getAttribute('aria-label'));
      return control.getAttribute('aria-label');
    });
  assert.deepEqual(controls('Garden view'), ['Zoom in', 'Zoom out', 'Fit garden', 'Focus bed', 'Pan view']);
  await click('Fit garden');
  assert.deepEqual(cameraMoves('garden'), [{ action: 'fit' }]);
  await click('Edit bed');
  assert.deepEqual(controls('Bed view'), ['Zoom in', 'Zoom out', 'Fit bed', 'Focus area', 'Pan view']);
  await click('Zoom in');
  await click('Fit bed');
  assert.deepEqual(cameraMoves(), [{ action: 'zoom-in' }, { action: 'fit' }], 'each toolbar moves its own canvas');
});

test("a move that reaches a hidden garden drawing is not listed as the shown one's", async () => {
  await open();
  await editDraft();
  const hidden = [...document.querySelectorAll('[hidden] button[aria-label="Fit garden"]')];
  assert.equal(hidden.length, 1, "Actual state's Fit garden is mounted, hidden");
  await act(async () => hidden[0].click());
  assert.deepEqual(cameraMoves('garden'), []);
});

test('desktop opens the right selection panel from the left toolbar and hides the tool in historical layouts', async () => {
  const area = patternArea('single', { lengthCm: 100, occupiedPlantPositions: ['0:0:0'] });
  const otherArea = patternArea('single', {
    id: 'other-area',
    yCm: 100,
    lengthCm: 100,
    occupiedPlantPositions: ['1:0:1'],
  });
  const recorded = { ...garden, beds: [{ ...garden.beds[0], lengthCm: 200, areaPlan: patternPlan(area, otherArea) }] };
  await open({ records: [record('plants', addDays(day(), -1), recorded)] });
  await click('Select fixture bed');
  await click('Inspect bed');
  const mapTools = visible('[data-canvas-sidebar="bed"]')[0];
  const selector = button('Select plants');
  assert.ok(mapTools.contains(selector));
  assert.equal(plantSelectionPanel(), undefined);
  assert.equal(selector.getAttribute('aria-expanded'), 'false');
  await act(async () => canvasProps().selection.onSelect(area.id));
  assert.equal(button('Mark harvested'), undefined);
  await click('Select plants');
  const toolbar = plantSelectionPanel();
  assert.ok(toolbar);
  assert.equal(mapTools.parentElement.nextElementSibling, toolbar);
  assert.equal(selector.getAttribute('aria-expanded'), 'true');
  assert.equal(selector.getAttribute('aria-controls'), toolbar.id);
  for (const label of ['Zoom in', 'Zoom out', 'Fit bed', 'Focus area', 'Pan view']) {
    assert.ok(mapTools.contains(button(label)), `Expected ${label} in the left sidebar`);
  }
  assert.equal(button('Mark harvested').disabled, true);
  assert.equal(button('Select crop'), undefined);
  assert.ok(toolbar.contains(button('Mark harvested')));
  assert.equal(button('Select plants'), selector);
  await click('Select all');
  assert.deepEqual(pickedPlants(), { [area.id]: ['0:0:0'] });
  assert.equal(button('Mark harvested').disabled, false);
  const scope = () => plantSelectionPanel().querySelector('select');
  assert.equal(scope().value, area.id);
  await act(async () => canvasProps().selection.onSelect(otherArea.id));
  assert.equal(scope().value, otherArea.id);
  assert.deepEqual(pickedPlants(), { [area.id]: ['0:0:0'] }, 'the plants of the first area stay picked');
  await click('Select all');
  assert.deepEqual(pickedPlants(), { [area.id]: ['0:0:0'], [otherArea.id]: ['1:0:1'] });
  assert.match(toolbar.textContent, /2 selected · 2 areas/);
  await click('Clear selection');
  await change(scope(), '');
  assert.equal(button('Select by row'), undefined, 'rows are of one area');
  await click('Select all');
  assert.deepEqual(pickedPlants(), { [area.id]: ['0:0:0'], [otherArea.id]: ['1:0:1'] }, 'the whole bed at once');
  await click('Select plants');
  assert.equal(plantSelectionPanel(), undefined);
  assert.equal(selector.getAttribute('aria-expanded'), 'false');
  await calendar();
  await change(calendarDate(), addDays(day(), -1));
  await closeCalendar();
  await act(async () => canvasProps().selection.onSelect(area.id));
  assert.equal(button('Select plants'), undefined);
});

test('plants of several areas are harvested as one record, with one weight for each crop', async () => {
  const near = patternArea('alternating', { lengthCm: 100, occupiedPlantPositions: ['0:0:0', '0:0:1', '1:1:0'] });
  const [{ crop }] = near.pattern.components;
  const far = patternArea('single', {
    id: 'far',
    yCm: 100,
    lengthCm: 100,
    pattern: { kind: 'single', crop, plantSpacingCm: 30 },
    occupiedPlantPositions: ['0:0:0', '0:0:1'],
  });
  const recorded = { ...garden, beds: [{ ...garden.beds[0], lengthCm: 200, areaPlan: patternPlan(near, far) }] };
  await open({ records: [record('plants', addDays(day(), -1), recorded)] });
  await click('Select fixture bed');
  await click('Inspect bed');
  await click('Select plants');
  const scope = () => plantSelectionPanel().querySelector('select');
  assert.equal(scope().value, '', 'the whole bed, with no area selected');
  const tap = (areaId, positionId) => act(async () => canvasProps().plantSelection.onToggle({ areaId, positionId }));
  await tap(near.id, '0:0:0');
  await tap('far', '0:0:0');
  assert.equal(scope().value, 'far', 'the shortcuts follow the plant');
  await tap('far', '0:0:1');
  await tap(near.id, '1:1:0');
  await click('Mark harvested');
  assert.match(currentForm().textContent, /Crop a · 3 plants\s*Area 1: 1 · Area 2: 2/);
  assert.match(currentForm().textContent, /Crop b · 1 plant\s*Area 1: 1/);
  await change(field('Crop a'), '900');
  await submit();
  assert.equal(f().records.length, 2, 'one record for the two areas');
  const { scene, plantOutcome } = f().records[1];
  assert.deepEqual(
    scene.beds[0].areaPlan.areas.map((area) => area.occupiedPlantPositions),
    [['0:0:1'], []],
  );
  assert.deepEqual(
    plantOutcome.groups.map(({ count, weightGrams, areas }) => [count, weightGrams, areas]),
    [
      [
        3,
        900,
        [
          { areaId: near.id, count: 1 },
          { areaId: 'far', count: 2 },
        ],
      ],
      [1, null, [{ areaId: near.id, count: 1 }]],
    ],
  );
  await act(async () => canvasProps().selection.onSelect(near.id));
  assert.match(document.body.textContent, /Weight together with other areas\s*900 g/);
});

for (const [locale, inspect, words] of [
  ['en', 'Inspect bed', /3 empty places/],
  ['it', 'Esamina proda', /3 posti vuoti/],
])
  test(`a recorded area with some plants says how many of its places are empty, in ${locale}`, async () => {
    const area = patternArea('single', { lengthCm: 100, occupiedPlantPositions: ['0:0:0', '0:0:1', '0:0:2'] });
    const recorded = { ...garden, beds: [{ ...garden.beds[0], areaPlan: patternPlan(area) }] };
    await open({ locale, records: [record('plants', addDays(day(), -1), recorded)] });
    await click('Select fixture bed');
    await click(inspect);
    await act(async () => canvasProps().selection.onSelect(area.id));
    assert.match(document.body.textContent, words);
  });

test('the harvest form with a comment asks before the page is left and before its sheet closes', async () => {
  const area = patternArea('single', { lengthCm: 100, occupiedPlantPositions: ['0:0:0'] });
  const recorded = { ...garden, beds: [{ ...garden.beds[0], areaPlan: patternPlan(area) }] };
  await open({ records: [record('plants', addDays(day(), -1), recorded)] });
  await click('Select fixture bed');
  await click('Inspect bed');
  await act(async () => canvasProps().selection.onSelect(area.id));
  await click('Select plants');
  await click('Select all');
  await click('Mark harvested');
  const comment = () => currentForm().querySelector('textarea');
  await change(comment(), 'Picked early');
  const leaving = new window.Event('beforeunload', { cancelable: true });
  window.dispatchEvent(leaving);
  assert.equal(leaving.defaultPrevented, true, 'leaving asks first');
  // The fields outlive the sheet, so its X asks too: closing it would only hide them.
  await click('Close');
  assert.equal(openDialogs().at(-1), 'Unsaved changes');
  await click('Stay');
  assert.equal(comment().value, 'Picked early');
});

test('after a save refused for good, discarding changes says the garden is gone and offers those still available', async () => {
  const other = { ...garden, id: 'garden-b', name: 'Orchard' };
  await open({ gardens: [garden, other] });
  await editDraft();
  f().failing('saveDraft', { code: '42501' });
  await move(75);
  assert.ok(visible('[role="alert"]').some((item) => item.textContent.includes('not saved')));
  f().gardens = [other];
  f().drafts = [];
  f().deniedGardenId = garden.id;
  await click('Discard changes and reload gardens');
  for (let turn = 0; turn < 5; turn++) await act(async () => {});
  // The address still names the garden that was lost: no other opens in its place.
  assert.deepEqual(
    visible('[role="alert"]').map((item) => item.textContent),
    ['This garden is no longer available, or your access was removed.'],
  );
  await click('Choose a garden');
  for (let turn = 0; turn < 5; turn++) await act(async () => {});
  const row = visible('dialog[open] button').find((item) => item.textContent.startsWith('Orchard'));
  assert.ok(row, 'Choose a garden must open the list');
  await act(async () => row.click());
  for (
    let turn = 0;
    turn < 10 && !document.querySelector('section:is([aria-label="Actual state"], [aria-label="Drafts"])');
    turn++
  )
    await act(async () => {});
  assert.equal(visible('[role="alert"]').length, 0);
  assert.ok(button('Choose garden. Current garden: Orchard.'));
});

test('choosing a draft after a failed work load keeps the work error and its Refresh', async () => {
  await open({
    timelineLoad: async () => {
      throw Error('Could not load work');
    },
  });
  const workError = () => visible('[role="alert"]').find((item) => /Check your connection/.test(item.textContent));
  assert.ok(workError(), 'the work error shows');
  await editDraft();
  assert.ok(workError(), 'the work error stays');
  f().timelineLoad = undefined;
  await act(async () =>
    [...workError().querySelectorAll('button')].find((item) => item.textContent === 'Reload').click(),
  );
  for (let turn = 0; turn < 5; turn++) await act(async () => {});
  assert.equal(workError(), undefined);
});

test('on a desktop, Refresh reads the recorded garden again after its first read failed', async () => {
  let reachable = false;
  await open({
    historyLoad: async (id) => {
      if (!reachable) throw Error('Could not read the recorded garden');
      return structuredClone(f().records.find((item) => item.id === id));
    },
  });
  const failure = () => visible('[role="alert"]').find((item) => /Check your connection/.test(item.textContent));
  assert.ok(failure(), 'the failed read shows');
  reachable = true;
  await act(async () =>
    [...failure().querySelectorAll('button')].find((item) => item.textContent === 'Reload').click(),
  );
  for (let turn = 0; turn < 5; turn++) await act(async () => {});
  assert.equal(failure(), undefined);
  await click('Add note');
  const locations = [...field('Location').options].map((option) => option.textContent);
  assert.ok(
    locations.some((name) => name.includes('Herbs')),
    `the beds are note targets: ${locations}`,
  );
});

// The same words as a note the person may no longer delete: tests/ui/notes/failed-delete.test.mjs.
test('a draft the person may no longer save says the access was removed, and a lost connection that the edits are kept', async () => {
  await open();
  await editDraft();
  const banner = () => visible('[role="alert"]').find((item) => /not saved/.test(item.textContent));
  f().failing('saveDraft', { code: '42501' });
  await move(75);
  assert.match(banner().textContent, /This is no longer available, or your access to the garden was removed\./);
  f().failing('saveDraft');
  await click('Retry save');
  assert.match(
    banner().textContent,
    /Could not connect\. Check your connection and try again\. Your edits are still here\./,
  );
});

test('a new save failure shows its own message, not the text of an earlier failed retry', async () => {
  await open();
  await editDraft();
  f().failing('saveDraft');
  await move(75);
  await click('Retry save');
  const banner = () => visible('[role="alert"]').find((item) => /not saved/.test(item.textContent));
  assert.ok(banner(), 'the failed retry shows');
  const retried = banner().textContent;
  f().draftSave = undefined;
  await click('Plan draft');
  await click('Back to draft');
  assert.equal(banner(), undefined);
  f().failing('saveDraft', { code: '42501' });
  await move(100);
  assert.ok(banner(), 'the refusal shows');
  assert.notEqual(banner().textContent, retried);
  assert.match(banner().textContent, /access to the garden was removed/);
});

test('Back from the calendar names Actual state after a bed was edited in a draft', async () => {
  await open();
  await editDraft();
  await click('Select fixture bed');
  await click('Edit bed');
  assert.equal(visible('[data-page-header] h1')[0].textContent, 'Herbs');
  await switchPage('actualState');
  await click('Menu');
  await click('Calendar');
  assert.equal(button('Back to bed'), undefined);
  await clickBack('Back to garden');
  assert.equal(selectedPage(), 'actualState');
  await switchPage('drafts');
  assert.equal(visible('[data-page-header] h1')[0].textContent, 'Herbs');
  await click('Menu');
  await click('Calendar');
  await clickBack('Back to bed');
  assert.equal(visible('[data-page-header] h1')[0].textContent, 'Herbs');
});

test('after deleting the open garden with another left, the empty screen offers to choose a garden', async () => {
  await open({ gardens: [garden, { ...garden, id: 'garden-b', name: 'Orchard' }] });
  await click('Garden settings');
  await click('Delete garden');
  await click('Delete garden');
  for (let turn = 0; turn < 5; turn++) await act(async () => {});
  await click('Close');
  assert.doesNotMatch(document.body.textContent, /first garden/);
  await click('Choose a garden');
  assert.ok(visible('dialog[open] button').some((item) => item.textContent.startsWith('Orchard')));
  await click('Close');
  await click('Create a garden');
  assert.equal(document.querySelector('dialog[open] h2').textContent, 'Create garden');
});

test('a seasonal Plan pressed while the work cannot load is dropped, not passed on after a later load', async () => {
  const located = { ...garden, location: { countryCode: 'IT', regionCode: 'IT-25', displayName: 'Lombardia' } };
  await open({
    garden: located,
    references: adviceReferences(),
    catalogue: adviceCatalogue(),
    timelineLoad: async () => {
      throw Error('Could not load work');
    },
  });
  await click('Menu');
  await click('Calendar');
  await click('Seasonal guidance');
  await click('Annual view');
  await click('Plan an activity');
  const screen = () => visible('[data-workspace-screen="calendar"]')[0];
  const alerts = () => [...screen().querySelectorAll('[role="alert"]')].map((item) => item.textContent).join(' ');
  assert.match(alerts(), /Check your connection/);
  f().timelineLoad = undefined;
  const refresh = [...screen().querySelectorAll('button')].find((item) => item.textContent === 'Refresh calendar');
  await act(async () => refresh.click());
  for (let turn = 0; turn < 5; turn++) await act(async () => {});
  assert.ok(screen(), 'the calendar stays open');
  assert.equal(alerts().trim(), '');
});

test('a family renamed in the catalogue shows its new name in the open bed editor', async () => {
  const family = { id: 'family-a', name: 'Family A', notes: '', version: 1, plantSpacingCm: 30, rowSpacingCm: 40 };
  const crop = { id: 'type-a', familyId: family.id, name: 'Type A', notes: '', version: 1 };
  const planted = {
    ...garden,
    beds: [{ ...garden.beds[0], areaPlan: patternPlan(patternArea('single', { widthCm: 100, lengthCm: 100 })) }],
  };
  await open({
    garden: planted,
    drafts: [draft('draft-a', 'Spring', planted)],
    catalogueAdmin: true,
    catalogue: { families: [family], crops: [crop], rules: [] },
    writes: [],
  });
  await editDraft();
  await click('Select fixture bed');
  await click('Edit bed');
  await act(async () => canvasProps().selection.onSelect('area-a'));
  await click('Menu');
  await act(async () =>
    [...document.querySelectorAll('dialog[open] button')]
      .find((item) => item.textContent.trim() === 'Catalogue')
      .click(),
  );
  await click('Edit Family A');
  await change(document.getElementById('catalogue-entry-name'), 'Renamed family');
  await click('Save entry');
  await click('List of families');
  await clickBack('Back to bed');
  await act(async () => document.getElementById('planting-crop').click());
  assert.deepEqual(
    [...cropOptions()[0].children].map((part) => part.textContent),
    ['Type A', 'Renamed family'],
  );
});

test('an area being resized stops when another screen is shown', async () => {
  const planted = { ...garden, beds: [{ ...garden.beds[0], areaPlan: patternPlan(patternArea('single')) }] };
  await open({ drafts: [draft('draft-a', 'Spring', planted)] });
  await editDraft();
  await click('Select fixture bed');
  await click('Edit bed');
  const resizing = () => canvasProps().mode.resizing;
  await act(async () => canvasProps().selection.onSelect(canvasProps().plan.areas[0].id));
  await click('Resize area');
  assert.equal(resizing(), true);
  await click('Menu');
  await click('Catalogue');
  await clickBack('Back to bed');
  assert.equal(resizing(), false);
  await click('Resize area');
  assert.equal(resizing(), true);
  await switchPage('actualState');
  await switchPage('drafts');
  assert.equal(resizing(), false, 'Actual state hides the editor, which keeps the bed open');
});

test('a draft whose open bed has unfinished area fields keeps the Calendar from opening over it', async () => {
  const planted = { ...garden, beds: [{ ...garden.beds[0], areaPlan: patternPlan(patternArea('single')) }] };
  await open({ drafts: [draft('draft-a', 'Spring', planted)] });
  await editDraft();
  await click('Select fixture bed');
  await click('Edit bed');
  await act(async () => canvasProps().selection.onSelect(canvasProps().plan.areas[0].id));
  await change(document.getElementById('planting-plant-spacing'), '');
  await click('Menu');
  await click('Calendar');
  assert.equal(visible('[data-workspace-screen="calendar"]').length, 0);
  assert.match(document.body.textContent, /Complete or discard the area settings/);
  assert.equal(document.getElementById('planting-plant-spacing').value, '');
});

test("Help's Back names the screen it goes to", async () => {
  const back = () =>
    [...document.querySelectorAll('[data-workspace-screen="help"] button')]
      .map((item) => item.getAttribute('aria-label') ?? item.textContent)
      .find((name) => name.startsWith('Back'));
  const helpBack = async () => {
    await click('Menu');
    await click('Help');
    const name = back();
    await act(async () =>
      [...document.querySelectorAll('[data-workspace-screen="help"] button')]
        .find((item) => (item.getAttribute('aria-label') ?? item.textContent) === name)
        .click(),
    );
    return name;
  };
  await open();
  await switchPage('actualState');
  assert.equal(await helpBack(), 'Back to garden');
  await editDraft();
  assert.equal(await helpBack(), 'Back to draft');
  await click('Plan draft');
  assert.equal(await helpBack(), 'Back to plan');
  await click('Back to draft');
  await click('Select fixture bed');
  await click('Edit bed');
  assert.equal(await helpBack(), 'Back to bed');
  await click('Menu');
  await click('Calendar');
  assert.equal(await helpBack(), 'Back to calendar');
  await click('Menu');
  await click('Catalogue');
  assert.equal(await helpBack(), 'Back to catalogue');
});

test("Help's Back names the seedbed", async () => {
  await open();
  await switchPage('actualState');
  await switchView('seedbed');
  await click('Menu');
  await click('Help');
  await click('Back to seedbed');
  assert.equal(document.querySelector('[data-workspace-screen="help"]'), null);
});

test('the banner that reads the garden again says Reload', async () => {
  await open({
    historyLoad: async () => {
      throw Error('Could not read the recorded garden');
    },
  });
  const failure = visible('[role="alert"]').find((item) => /Check your connection/.test(item.textContent));
  assert.equal(failure.querySelector('button').textContent, 'Reload');
});

test('a draft opened after the seedbed was viewed is the draft: Back names its bed, and its notes are the garden’s', async () => {
  await open();
  await switchPage('actualState');
  await switchView('seedbed');
  await editDraft();
  await click('Select fixture bed');
  await click('Edit bed');
  await click('Menu');
  await click('Calendar');
  await clickBack('Back to bed');
  await click('Notes');
  await click('Add note');
  assert.equal(field('Location').value, 'garden');
});

test('a test may open the workspace twice: the first page is left, and the second garden is the one on screen', async () => {
  await open();
  await open({ garden: { ...garden, name: 'Second garden' } });
  assert.match(document.body.textContent, /Second garden/);
});
