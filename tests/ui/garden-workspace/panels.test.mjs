import assert from 'node:assert/strict';
import { test } from 'node:test';

import { patternArea, patternPlan } from '../../support/fixtures/patterns.mjs';
import { emulateTablet } from '../../support/ui/dom.mjs';
import {
  act,
  button,
  calendar,
  calendarDate,
  canvasProps,
  change,
  click,
  closeDialog,
  coverPlan,
  day,
  draft,
  editDraft,
  f,
  garden,
  inspectAction,
  move,
  open,
  record,
  switchPage,
  visible,
} from '../../support/ui/workspace.mjs';

test('preserved draft and correction panels have distinct IDs, help references and focus targets', async () => {
  await open();
  await editDraft();
  await click('Select fixture bed');
  await click('Edit bed');
  await click('Settings');
  await click('Back to garden');
  await switchPage('actualState');
  await inspectAction('Correct record');
  await click('Select fixture bed');
  await click('Edit bed');
  await click('Settings');
  const ids = [...document.querySelectorAll('[id]')].map((element) => element.id);
  assert.equal(new Set(ids).size, ids.length, 'hidden editors must not duplicate control IDs');
  const active = visible('section[aria-label="Drafts"]')[0];
  const panel = active.querySelector('#bed-inspector');
  assert.ok(panel);
  assert.equal(document.getElementById(button('Settings').getAttribute('aria-controls')), panel);
  for (const field of panel.querySelectorAll('[aria-describedby]'))
    for (const id of field.getAttribute('aria-describedby').split(' '))
      assert.ok(panel.contains(document.getElementById(id)), `Missing local help ${id}`);
});

test('Garden settings changes draft size with existing validation and Undo', async () => {
  await open();
  await click('Garden settings');
  assert.equal(button('Garden size'), undefined);
  await click('Close');
  await editDraft();
  await move(150);
  assert.equal(button('More garden actions'), undefined);
  await click('Select fixture bed');
  assert.ok(button('Garden settings').closest('footer'));
  await click('Garden settings');
  assert.ok(button('Rename garden'));
  await click('Garden size');
  const width = document.getElementById('garden-width');
  assert.equal(width.value, '500');
  assert.equal(document.getElementById('garden-unit').value, 'cm', 'a garden under 10 m');
  await change(width, '200');
  await click('Update garden');
  assert.ok(document.querySelector('#garden-settings-panel [role="alert"]').textContent);
  assert.equal(canvasProps('garden').dimensions.widthCm, 500);
  await change(width, '620');
  await click('Update garden');
  assert.equal(document.querySelector('dialog'), null);
  assert.equal(canvasProps('garden').dimensions.widthCm, 620);
  assert.equal(f().drafts[0].document.dimensions.widthCm, 620);
  assert.equal(f().records[0].scene.dimensions.widthCm, 500);
  await click('Undo');
  assert.equal(canvasProps('garden').dimensions.widthCm, 500);
});

test('garden size: a rounded size stays open and says so, and Undo with the form open shows the restored size', async () => {
  await open();
  await editDraft();
  await click('Select fixture bed');
  await click('Garden settings');
  await click('Garden size');
  const width = document.getElementById('garden-width');
  await change(width, '623');
  await click('Update garden');
  assert.equal(canvasProps('garden').dimensions.widthCm, 625);
  const panel = document.getElementById('garden-settings-panel');
  assert.ok(panel, 'the size form stays open after rounding');
  assert.match(panel.querySelector('[role="status"]').textContent, /Saved\. Width rounded to 625 cm\./);
  assert.equal(document.getElementById('garden-width').value, '625');
  await click('Undo');
  assert.equal(canvasProps('garden').dimensions.widthCm, 500);
  assert.equal(document.getElementById('garden-width').value, '500');
});

test('garden size: a garden of 10 m or more is measured in metres', async () => {
  const large = { ...garden, dimensions: { widthCm: 850, lengthCm: 1200 } };
  await open({ gardens: [large], records: [record('first', day(), large)], drafts: [draft('large', 'Large', large)] });
  await editDraft();
  await click('Garden settings');
  await click('Garden size');
  assert.equal(document.getElementById('garden-unit').value, 'm');
  assert.equal(document.getElementById('garden-width').value, '8.5');
  assert.equal(document.getElementById('garden-length').value, '12');
  await change(document.getElementById('garden-width'), '9.02');
  await click('Update garden');
  assert.equal(canvasProps('garden').dimensions.widthCm, 900);
  assert.equal(document.getElementById('garden-width').value, '9');
  assert.match(
    document.getElementById('garden-settings-panel').querySelector('[role="status"]').textContent,
    /Saved\. Width rounded to 9 m\./,
  );
});

// Which of the width and the length of the garden is marked wrong.
const sizeMarked = () =>
  ['garden-width', 'garden-length'].map((id) => document.getElementById(id).getAttribute('aria-invalid') === 'true');

// The size of the garden of a draft, open with `length` typed and Update garden pressed.
async function updateLength(length) {
  await open();
  await editDraft();
  await click('Select fixture bed');
  await click('Garden settings');
  await click('Garden size');
  await change(document.getElementById('garden-length'), length);
  await click('Update garden');
}

test('garden size: only the field that is wrong is marked', async () => {
  await updateLength('2');
  assert.deepEqual(sizeMarked(), [false, true]);
  assert.equal(document.activeElement, document.getElementById('garden-length'));
});

test('garden size: a field that was rounded is named, not marked', async () => {
  await updateLength('623');
  assert.deepEqual(sizeMarked(), [false, false]);
  assert.equal(
    document.getElementById('garden-settings-panel').querySelector('[role="status"]').textContent,
    'Saved. Length rounded to 625 cm.',
  );
});

test('garden size: Undo with the form open clears the rounding message', async () => {
  await open();
  await editDraft();
  await click('Select fixture bed');
  await click('Garden settings');
  await click('Garden size');
  await change(document.getElementById('garden-width'), '623');
  await click('Update garden');
  const status = () => document.getElementById('garden-settings-panel').querySelector('[role="status"]').textContent;
  assert.match(status(), /Saved\. Width rounded to 625 cm\./);
  await click('Undo');
  assert.equal(document.getElementById('garden-width').value, '500');
  assert.equal(status(), '');
});

test('garden toolbar panels replace each other and return focus the same way in both states', async () => {
  await open();
  for (const activityTool of ['Calendar', 'Advice']) {
    if (activityTool === 'Advice') await editDraft();
    await click(activityTool);
    const activityButton = button(activityTool);
    const activityPanel = document.getElementById(activityButton.getAttribute('aria-controls'));
    assert.equal(activityPanel.getAttribute('aria-label'), activityTool);
    assert.equal(document.querySelector('dialog'), null);
    await click('Close');
    assert.equal(document.activeElement, activityButton);
    assert.equal(activityButton.getAttribute('aria-expanded'), 'false');
    await click(activityTool);
    await click('Garden settings');
    const settingsButton = button('Garden settings');
    const settingsPanel = document.getElementById(settingsButton.getAttribute('aria-controls'));
    assert.equal(settingsPanel.getAttribute('aria-label'), 'Garden settings');
    assert.equal(visible(`aside[aria-label="${activityTool}"]`).length, 0);
    assert.equal(document.querySelector('dialog'), null);
    assert.ok(canvasProps('garden'));
    await click('Rename garden');
    assert.ok(settingsPanel.querySelector('#garden-identity-name'));
    await click('Back to garden settings');
    await click('Garden settings');
    assert.equal(visible('#garden-settings-panel').length, 0);
    await click('Garden settings');
    await click('Close');
    assert.equal(document.activeElement, settingsButton);
    await click('Garden settings');
    await click('Summary');
    assert.equal(visible('#garden-settings-panel').length, 0);
    if (activityTool === 'Advice') await click('Select fixture bed');
    await click(activityTool === 'Advice' ? 'More bed actions' : 'More');
    assert.ok(document.querySelector('dialog[open]'));
    assert.equal(visible('aside[aria-label="Garden summary"]').length, 0);
    await closeDialog();
    if (activityTool === 'Advice')
      await act(async () => canvasProps('garden').selection.onSelect(null, { openDetails: false }));
  }
  await click('Add bed');
  assert.equal(document.querySelector('dialog'), null);
  assert.ok(visible('#garden-add-bed form')[0]);
  await click('Close');
  assert.equal(document.activeElement, button('Add bed'));
  assert.equal(f().draftWrites, undefined);
});

test("the summary of the recorded garden says the garden's name of today, whatever it was called when recorded", async (t) => {
  t.after(emulateTablet());
  await open({ records: [record('latest', '2026-12-05', { ...garden, name: 'Old name' })] });
  await click('Summary');
  const summary = visible('aside[aria-label="Garden summary"]')[0];
  assert.match(summary.textContent, /^Garden summaryCloseGarden · 500 × 500 cm/);
  assert.doesNotMatch(summary.textContent, /Old name/);
});

test("the summary of a draft says the garden's name of today, whatever it was called when the draft was made", async (t) => {
  t.after(emulateTablet());
  await open({ drafts: [draft('draft-a', 'Spring', { ...garden, name: 'Old name' })] });
  await editDraft();
  await click('Summary');
  const summary = visible('aside[aria-label="Garden summary"]')[0];
  assert.match(summary.textContent, /^Garden summaryCloseGarden · 500 × 500 cm/);
});

test('Garden and bed summaries open beside their drawings', async (t) => {
  t.after(emulateTablet());
  const material = { id: 'straw', name: 'Straw', notes: '', version: 1, estimateMode: 'bulk', defaultDepthCm: 5 };
  const mulched = patternArea('single', { lengthCm: 100, mulch: [{ id: 'layer', material }] });
  const planned = { ...garden, beds: [{ ...garden.beds[0], areaPlan: patternPlan(mulched) }] };
  // The catalogue gives the material the look its starter weight is of.
  await open({
    drafts: [draft('draft-a', 'Spring', planned)],
    mulchCatalogue: { types: [{ ...material, look: 'straw' }] },
  });
  await editDraft();
  await click('Summary');
  const summary = button('Summary');
  const gardenTotals = document.getElementById(summary.getAttribute('aria-controls'));
  assert.equal(gardenTotals.getAttribute('aria-label'), 'Garden summary');
  assert.match(gardenTotals.querySelector('section[aria-label="Mulch"]').textContent, /Straw50 L · 2 kgHerbs/);
  assert.equal(summary.getAttribute('aria-expanded'), 'true');
  assert.equal(document.querySelector('dialog'), null);
  assert.ok(canvasProps('garden'));
  await click('Summary');
  assert.equal(document.getElementById(gardenTotals.id), null);
  await click('Summary');
  await click('Select fixture bed');
  assert.equal(document.getElementById(gardenTotals.id), null);
  await click('Bed summary');
  let toggle = button('Bed summary');
  let panel = document.getElementById(toggle.getAttribute('aria-controls'));
  assert.equal(panel.tagName, 'ASIDE');
  assert.match(panel.querySelector('section[aria-label="Mulch estimates"]').textContent, /Straw50 L · 2 kg/);
  assert.match(panel.querySelector('section[aria-label="Mulch"]').textContent, /The whole bed is mulched with straw/);
  assert.equal(toggle.getAttribute('aria-expanded'), 'true');
  assert.equal(document.querySelector('dialog'), null);
  assert.ok(canvasProps('garden'));
  await click('Bed summary');
  assert.equal(document.getElementById(panel.id), null);
  await click('Edit bed');
  await click('Summary');
  toggle = button('Summary');
  panel = document.getElementById(toggle.getAttribute('aria-controls'));
  assert.equal(panel.tagName, 'ASIDE');
  assert.equal(toggle.getAttribute('aria-expanded'), 'true');
  assert.equal(document.querySelector('dialog'), null);
  assert.ok(visible('[data-testid="bed-canvas"]')[0]);
  assert.equal(f().draftWrites, undefined);
});

test('garden Summary estimates compost needs and the output of the composters for the displayed layout', async () => {
  const first = { ...garden.beds[0], widthCm: 200, lengthCm: 250 };
  const second = { ...first, id: 'bed-b', name: 'Beans', xCm: 200 };
  const beds = [first, second];
  const cube = { id: crypto.randomUUID(), name: 'Cube bin', shape: 'cube', sideCm: 40, xCm: -40, yCm: 0 };
  const cylinder = {
    id: crypto.randomUUID(),
    name: 'Round bin',
    shape: 'cylinder',
    radiusCm: 25,
    heightCm: 20,
    xCm: 500,
    yCm: 0,
  };
  const fullBin = { ...cube, sideCm: 50, xCm: -50 };
  const fullBins = [fullBin, ...[50, 100].map((yCm) => ({ ...fullBin, id: crypto.randomUUID(), yCm }))];
  const layouts = [
    { date: '2026-03-01', beds, composters: fullBins, values: ['300 L (40 kg)', '300 L (40 kg)', '0 L (0 kg)'] },
    {
      date: '2026-03-02',
      beds: [first],
      composters: fullBins.slice(0, 2),
      values: ['150 L (20 kg)', '200 L (27 kg)', '0 L (0 kg)'],
    },
    { date: '2026-03-03', beds, values: ['300 L (40 kg)', '0 L (0 kg)', '300 L (40 kg)'] },
    { date: '2026-03-04', beds: [], composters: [fullBin], values: ['0 L (0 kg)', '100 L (13 kg)', '0 L (0 kg)'] },
  ];
  await open({
    drafts: [draft('draft-a', 'Spring', { ...garden, beds, composters: [cube, cylinder] })],
    records: layouts.map(({ date, beds, composters }) => record(date, date, { ...garden, beds, composters })),
  });

  function expectTotals(values) {
    const section = visible('aside[aria-label="Garden summary"] section[aria-label="Compost"]')[0];
    assert.ok(section);
    assert.deepEqual(
      [...section.querySelectorAll('dt')].map((item) => item.textContent),
      ['Needed for a 3 cm layer', 'Estimated compost from composters', 'Additional compost needed'],
    );
    assert.deepEqual(
      [...section.querySelectorAll('dd')].map((item) => item.textContent),
      values,
    );
    assert.match(section.textContent, /One batch per composter at 80% of maximum capacity/);
    assert.match(section.textContent, /Weight estimate based on 4 kg\/m² for a 3 cm layer/);
  }

  await editDraft();
  await click('Summary');
  expectTotals(['300 L (40 kg)', '83 L (11 kg)', '217 L (29 kg)']);
  await click('Select fixture bed');
  await click('Bed summary');
  assert.equal(visible('aside section[aria-label="Compost"]').length, 0);

  await switchPage('actualState');
  for (const { date, values } of layouts) {
    await calendar();
    await change(calendarDate(), date);
    await click('Summary');
    expectTotals(values);
  }
  assert.equal(f().draftWrites, undefined);
});

test('Actual state uses the same summary sidebar and keeps the selected record', async () => {
  const material = { id: 'straw', name: 'Straw', notes: '', version: 1, estimateMode: 'bulk', defaultDepthCm: 5 };
  const documentaryBed = { ...garden.beds[0], areaPlan: coverPlan([{ id: 'layer', material, depthCm: 2.5 }]) };
  const past = record('past', '2026-01-01', {
    ...garden,
    beds: [documentaryBed],
    dimensions: { widthCm: 400, lengthCm: 500 },
  });
  // The catalogue gives the material the look its starter weight is of.
  await open({
    records: [past, record('later', '2026-01-02')],
    mulchCatalogue: { types: [{ ...material, look: 'straw' }] },
  });
  await calendar();
  await change(calendarDate(), past.date);
  await click('Summary');
  const summary = button('Summary');
  const panel = document.getElementById(summary.getAttribute('aria-controls'));
  assert.equal(panel.getAttribute('aria-label'), 'Garden summary');
  assert.equal(summary.getAttribute('aria-expanded'), 'true');
  assert.equal(document.querySelector('dialog'), null);
  assert.match(panel.textContent, /400 × 500 cm/);
  assert.match(panel.querySelector('section[aria-label="Mulch"]').textContent, /Straw25 L · 1 kgHerbs/);
  assert.equal(canvasProps('garden').mode.readOnly, true);
  assert.equal(canvasProps('garden').dimensions.widthCm, 400);
  assert.equal(button('Calendar').getAttribute('aria-expanded'), 'false');
  await click('Close');
  assert.equal(document.activeElement, summary);
  assert.equal(document.getElementById(panel.id), null);
  await click('Summary');
  await calendar();
  assert.equal(document.getElementById(panel.id), null);
  assert.equal(calendarDate().value, past.date);
  await click('Summary');
  await click('Select fixture bed');
  assert.equal(document.getElementById(panel.id), null);
  await click('Bed summary');
  const bedPanel = document.getElementById(button('Bed summary').getAttribute('aria-controls'));
  assert.match(bedPanel.textContent, /Herbs/);
  assert.match(bedPanel.textContent, /Bed surface/);
  assert.match(bedPanel.querySelector('section[aria-label="Mulch estimates"]').textContent, /Straw25 L · 1 kg/);
  assert.match(
    bedPanel.querySelector('section[aria-label="Mulch"]').textContent,
    /The whole bed is mulched with straw/,
  );
  assert.equal(document.querySelector('dialog'), null);
  await click('Inspect bed');
  await click('Summary');
  assert.equal(document.getElementById(button('Summary').getAttribute('aria-controls')).tagName, 'ASIDE');
  assert.equal(f().draftWrites, undefined);
});

test('a drag that starts in a field of a sheet and ends on its backdrop keeps the sheet open', async () => {
  await open();
  await editDraft();
  await click('Draft actions');
  await click('Duplicate draft');
  const sheet = document.querySelector('dialog[open]');
  const name = sheet.querySelector('input[maxlength="120"]');
  const backdrop = sheet.firstElementChild;
  // A press in the field and a release past the panel's edge: the browser sends the click to
  // the element that holds both, the backdrop.
  await act(async () => {
    name.dispatchEvent(new window.PointerEvent('pointerdown', { bubbles: true }));
    backdrop.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
  });
  assert.equal(sheet.open, true);
  assert.ok(document.querySelector('dialog[open] input[maxlength="120"]'));
  // A press and release on the backdrop itself still closes it.
  await act(async () => {
    backdrop.dispatchEvent(new window.PointerEvent('pointerdown', { bubbles: true }));
    backdrop.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
  });
  assert.equal(document.querySelector('dialog[open] input[maxlength="120"]'), null);
});

test('a sheet that may not be dismissed is shown again when the browser closes it', async () => {
  await open();
  await editDraft();
  await click('Draft actions');
  await click('Duplicate draft');
  const tick = () => new Promise((resolve) => setTimeout(resolve, 0));
  // Closed and opened again before the close event comes, as React's development double effects
  // do: the sheet stays.
  await act(async () => {
    document.querySelector('dialog[open]').close();
    document.querySelector('dialog').showModal();
    await tick();
  });
  assert.ok(document.querySelector('dialog[open] input[maxlength="120"]'));
  let release;
  f().draftSave = () => new Promise((resolve) => (release = resolve));
  await act(async () => document.querySelector('dialog[open] form').requestSubmit());
  const sheet = document.querySelector('dialog[open]');
  // What Chromium does on a second Escape, even though the sheet cancelled the first.
  await act(async () => {
    sheet.close();
    await tick();
  });
  assert.equal(sheet.open, true);
  await act(async () => release());
});

test('garden size: Undo with the form open keeps the side that is still being typed', async () => {
  await open();
  await editDraft();
  await click('Garden settings');
  await click('Garden size');
  const size = (id) => visible(`#garden-${id}`)[0];
  const before = canvasProps('garden').dimensions;
  await change(size('width'), '603');
  await act(async () => size('width').form.requestSubmit());
  await change(size('length'), '700');
  await click('Undo');
  assert.deepEqual(canvasProps('garden').dimensions, before);
  assert.deepEqual([size('width').value, size('length').value], [String(before.widthCm), '700']);
});

test('garden size: a size too large to keep says so', async () => {
  await open();
  await editDraft();
  await click('Select fixture bed');
  await click('Garden settings');
  await click('Garden size');
  await change(document.getElementById('garden-width'), '99999999999999999999');
  await change(document.getElementById('garden-length'), '2');
  await click('Update garden');
  assert.equal(document.getElementById('garden-width-error').textContent, 'The size is too large.');
  assert.equal(document.getElementById('garden-length-error').textContent, 'Enter at least 5 cm.');
});
