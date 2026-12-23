import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  act,
  agenda,
  button,
  calendar,
  canvasProps,
  change,
  click,
  day,
  draft,
  editDraft,
  emulatePhone,
  f,
  field,
  garden,
  AppShell,
  h,
  I18nProvider,
  inspectAction,
  open,
  record,
  root,
  submit,
  switchPage,
  visible,
} from '../../support/ui/workspace.mjs';

test('composter geometry and fill are saved in Actual State without changing the draft', async () => {
  await open();
  await editDraft();
  assert.equal(button('Add composter'), undefined);
  assert.equal(canvasProps('garden').handlers.onMoveComposter, undefined);
  await switchPage('actualState');
  await click('Add composter');
  const composterForm = () => visible('aside form').find((form) => form.querySelector('#composter-name'));
  assert.doesNotMatch(composterForm().textContent, /steps/);
  await change(document.getElementById('composter-side'), '101');
  await act(async () => composterForm().requestSubmit());
  assert.match(document.getElementById('composter-side-error').textContent, /5 cm steps/);
  assert.equal(f().records.length, 1);
  await change(document.getElementById('composter-side'), '105');
  assert.match(composterForm().querySelector('output').textContent, /^1,158\s*L \(154\s*kg\)$/);
  await change(document.getElementById('composter-side'), '100');
  assert.match(composterForm().querySelector('output').textContent, /1,000/);
  await act(async () => composterForm().requestSubmit());
  const actual = () => f().records.at(-1).scene;
  const composter = actual().composters[0];
  assert.deepEqual([composter.xCm, composter.yCm, composter.shape, composter.sideCm], [100, 0, 'cube', 100]);
  assert.deepEqual(actual().beds, garden.beds);
  assert.equal(f().drafts[0].document.composters, undefined);
  await act(async () => canvasProps('garden').selection.onSelect(composter.id, { openDetails: true }));
  await click('Edit composter');
  assert.equal(button('Save composter').disabled, true, 'the newly saved form starts clean');
  assert.equal(visible('button[aria-label="Edit bed"]').length, 0);
  assert.equal(visible('button[aria-label="Resize bed"]').length, 0);
  await change(document.getElementById('composter-shape'), 'cylinder');
  await change(document.getElementById('composter-radius'), '25');
  await change(document.getElementById('composter-height'), '80');
  assert.match(composterForm().querySelector('output').textContent, /^157\s*L \(21\s*kg\)$/);
  await change(document.getElementById('composter-layer-depth'), '12.564');
  const entry = visible('section[aria-labelledby="composter-coverage"] li')[0];
  assert.equal(entry.querySelector('span').textContent, 'Herbs');
  assert.match(entry.textContent, /126\s*L \(17\s*kg\) needed/);
  assert.match(entry.textContent, /100% covered/);
  assert.match(entry.closest('section').textContent, /Remaining compost0\s*L \(0\s*kg\)/);
  await click('Save composter');
  assert.match(f().records.at(-1).notes, /Shape · Cube → Cylinder/);
  assert.match(f().records.at(-1).notes, /Dimensions · Side length 100 cm → Radius 25 cm, Height 80 cm/);
  await act(async () => canvasProps('garden').selection.onSelect(composter.id, { openDetails: true }));
  await click('Edit composter');
  assert.equal(button('Save composter').disabled, true);
  await change(document.getElementById('composter-height'), '90');
  assert.equal(button('Save composter').disabled, false);
  await change(document.getElementById('composter-height'), '80');
  assert.equal(button('Save composter').disabled, true);
  await click('Close');
  await act(async () => canvasProps('garden').handlers.onMoveComposter(composter.id, { xCm: 17, yCm: 0 }));
  assert.equal(actual().composters[0].xCm, 100, 'an occupied drop is rejected');
  await act(async () => canvasProps('garden').handlers.onMoveComposter(composter.id, { xCm: 172, yCm: 0 }));
  assert.equal(actual().composters[0].xCm, 170);
  assert.equal(f().fillWrites, undefined);
  const geometryWrites = f().records.length;
  await act(async () => canvasProps('garden').selection.onSelect(composter.id, { openDetails: true }));
  const level = document.getElementById('composter-fill-level');
  const coverageBeforeFill = document.getElementById('composter-coverage').parentElement.textContent;
  assert.deepEqual(
    Array.from(level.options, (option) => option.value),
    ['', '0', '20', '40', '60', '80', '100'],
  );
  await change(level, '60');
  await click('Save fill level');
  assert.equal(f().fillWrites[0].percent, 60);
  assert.equal(document.getElementById('composter-coverage').parentElement.textContent, coverageBeforeFill);
  assert.equal(f().records.length, geometryWrites);
  assert.match(
    visible('aside').find((sidebar) => sidebar.getAttribute('aria-label') === composter.name).textContent,
    /Fill history.*60%/s,
  );
  await click('Edit composter');
  await click('Remove composter');
  const question = document.querySelector('dialog[open]');
  await act(async () =>
    [...question.querySelectorAll('button')].find((item) => item.textContent === 'Remove composter').click(),
  );
  assert.deepEqual(actual().composters, []);
  assert.equal(f().records.at(-1).title, 'Composter removed · Composter');
  assert.equal(f().draftWrites, undefined);
  await calendar();
  assert.deepEqual(
    agenda().map((item) => item.querySelector('strong').textContent),
    ['Composter added · Composter', 'Composter edited · Composter', 'Composter removed · Composter'],
  );
  await click('Previous record');
  assert.match(visible('section[aria-label="Selected version"]')[0].textContent, /Composter edited/);
  assert.equal(canvasProps('garden').composters[0].xCm, 100);
  await click('Next record');
  assert.match(visible('section[aria-label="Selected version"]')[0].textContent, /Composter removed/);
});

test('composter coverage uses actual bed sizes and the layout being viewed', async () => {
  const composter = { id: crypto.randomUUID(), name: 'Full bin', shape: 'cube', sideCm: 50, xCm: 450, yCm: 450 };
  const otherBin = { ...composter, id: crypto.randomUUID(), name: 'Second bin', xCm: 400 };
  const large = { ...garden.beds[0], id: 'large', name: 'Tomatoes', widthCm: 250, lengthCm: 200 };
  const small = { ...garden.beds[0], name: 'Herbs', xCm: 250 };
  const medium = { ...garden.beds[0], id: 'medium', name: 'Beans', yCm: 200, lengthCm: 200 };
  const draftLayout = { ...garden, beds: [large, small, medium], composters: [composter, otherBin] };
  const previous = record('smaller-beds', '2026-01-03', {
    ...garden,
    beds: [{ ...small, name: 'Old bed', widthCm: 125, lengthCm: 125 }],
    composters: [{ ...composter, sideCm: 35 }],
  });
  const empty = record('before-beds', '2026-01-02', { ...garden, beds: [], composters: [composter] });
  await open({ records: [previous, empty, { ...record('current-bins', day(), draftLayout), order: 3 }] });
  await act(async () => canvasProps('garden').selection.onSelect(composter.id, { openDetails: true }));
  await click('Edit composter');

  const coverage = () => document.getElementById('composter-coverage').parentElement;
  const depth = () => document.getElementById('composter-layer-depth');
  const layerUnit = () => document.getElementById('composter-layer-unit');
  const rows = () => [...coverage().querySelectorAll('li')];
  const names = () => rows().map((item) => item.querySelector('span').textContent);
  const litres = () =>
    rows().map((item) => parseFloat(item.querySelector(':scope > div > span:first-child').textContent));
  const percentages = () => rows().map((item) => item.querySelector(':scope > div > span:last-child').textContent);
  const remaining = () => coverage().textContent.match(/Remaining compost([\d.]+)\s*L/)?.[1];
  const total = () => coverage().textContent.match(/Compost needed for all beds([\d,.]+)\s*L/)?.[1];
  assert.equal(depth().value, '3');
  assert.equal(total(), '240');
  assert.match(coverage().textContent, /Compost needed for all beds240\s*L \(32\s*kg\)/);
  assert.deepEqual(litres(), [30, 60, 150]);
  assert.match(rows()[0].textContent, /30\s*L \(4\s*kg\) needed/);
  assert.deepEqual(percentages(), ['100% covered', '100% covered', 'Can cover up to 6% of this bed (optional)']);
  assert.equal(remaining(), '10');
  assert.match(coverage().textContent, /80% of maximum capacity/);
  for (const label of ['Save composter', 'Remove composter']) {
    assert.ok(coverage().compareDocumentPosition(button(label)) & window.Node.DOCUMENT_POSITION_FOLLOWING);
  }
  assert.equal(depth().form, null);
  assert.equal(layerUnit().form, null);
  assert.equal(button('Save composter').form.id, 'composter-dimensions');
  assert.equal(layerUnit().value, 'cm');
  await change(layerUnit(), 'kg_m2');
  assert.equal(depth().value, '4');
  assert.match(depth().labels[0].textContent, /kg\/m²/);
  assert.equal(total(), '240', '4 kg/m² gives the same estimate as 3 cm');
  await change(depth(), '2');
  assert.equal(total(), '120');
  assert.match(coverage().textContent, /Compost needed for all beds120\s*L \(16\s*kg\)/);
  await change(depth(), '32');
  assert.deepEqual(percentages(), ['Can cover up to 41% of this bed (optional)']);
  await click('Try a 13.33 kg/m² layer');
  assert.equal(layerUnit().value, 'kg_m2');
  assert.equal(depth().value, '13.33');
  assert.equal(document.activeElement, depth());
  assert.deepEqual(percentages(), ['100% covered', 'Can cover less than 1% of this bed (optional)']);
  await change(depth(), '0');
  assert.match(coverage().textContent, /Enter an amount greater than 0 kg\/m²/);
  assert.equal(total(), undefined);
  await change(layerUnit(), 'cm');
  assert.equal(depth().value, '3');
  await change(layerUnit(), 'kg_m2');
  assert.equal(depth().value, '4');
  await change(layerUnit(), 'cm');
  await change(depth(), '2');
  assert.equal(coverage().querySelector('#composter-coverage-list').textContent, 'You can cover these beds');
  assert.deepEqual(names(), ['Herbs', 'Beans', 'Tomatoes']);
  assert.deepEqual(litres(), [20, 40, 100]);
  assert.deepEqual(percentages(), ['100% covered', '100% covered', 'Can cover up to 40% of this bed (optional)']);
  assert.equal(total(), '160');
  assert.equal(remaining(), '40');
  await change(depth(), '1.5');
  assert.deepEqual(names(), ['Herbs', 'Beans', 'Tomatoes']);
  assert.deepEqual(litres(), [15, 30, 75]);
  assert.deepEqual(percentages(), ['100% covered', '100% covered', 'Can cover up to 73% of this bed (optional)']);
  assert.equal(remaining(), '55');
  await change(depth(), '4');
  assert.deepEqual(names(), ['Herbs', 'Beans']);
  assert.deepEqual(litres(), [40, 80]);
  assert.deepEqual(percentages(), ['100% covered', 'Can cover up to 75% of this bed (optional)']);
  assert.equal(remaining(), '60', 'the partial bed has not used any of the remaining compost');
  await change(depth(), '10');
  assert.deepEqual(names(), ['Herbs']);
  assert.deepEqual(percentages(), ['100% covered']);
  assert.equal(remaining(), '0');
  await change(depth(), '20');
  assert.deepEqual(names(), ['Herbs']);
  assert.deepEqual(litres(), [200]);
  assert.deepEqual(percentages(), ['Can cover up to 50% of this bed (optional)']);
  assert.equal(remaining(), '100');
  assert.equal(total(), '1,600');
  assert.match(coverage().textContent, /enough compost for part of Herbs/);
  assert.match(coverage().textContent, /Add 100\s*L \(13\s*kg\) to cover all of Herbs at this depth/);
  await click('Try a 10 cm layer');
  assert.equal(depth().value, '10');
  assert.equal(document.activeElement, depth());
  assert.deepEqual(percentages(), ['100% covered']);
  assert.equal(remaining(), '0');
  await change(depth(), '2000');
  assert.deepEqual(percentages(), ['Can cover less than 1% of this bed (optional)']);
  assert.equal(remaining(), '100');
  await change(depth(), '0');
  assert.equal(depth().getAttribute('aria-invalid'), 'true');
  assert.deepEqual(names(), []);
  assert.equal(remaining(), undefined);
  assert.equal(total(), undefined);
  assert.equal(button('Save composter').disabled, true);
  assert.equal(f().draftWrites, undefined);
  await act(async () => canvasProps('garden').selection.onSelect(otherBin.id, { openDetails: true }));
  await click('Edit composter');
  assert.equal(depth().value, '3');

  await switchPage('actualState');
  await calendar();
  await change(visible('aside[aria-label="Calendar"] input[type="date"]')[0], previous.date);
  await act(async () => canvasProps('garden').selection.onSelect(composter.id, { openDetails: true }));
  assert.equal(depth().value, '3');
  assert.equal(total(), '47');
  await change(layerUnit(), 'kg_m2');
  assert.equal(depth().value, '4');
  assert.equal(total(), '47');
  await change(layerUnit(), 'cm');
  await change(depth(), '2');
  assert.deepEqual(names(), ['Old bed']);
  assert.deepEqual(litres(), [31]);
  assert.equal(remaining(), '3');
  await change(depth(), '2.1952');
  assert.deepEqual(names(), ['Old bed'], 'an exact decimal fit covers the whole bed');
  assert.equal(remaining(), '0');
  await change(depth(), '3');
  await click('Try a 2.19 cm layer');
  assert.equal(depth().value, '2.19');
  assert.deepEqual(percentages(), ['100% covered']);
  await calendar();
  await change(visible('aside[aria-label="Calendar"] input[type="date"]')[0], empty.date);
  await act(async () => canvasProps('garden').selection.onSelect(composter.id, { openDetails: true }));
  assert.match(coverage().textContent, /This layout has no beds/);
  assert.equal(depth(), null);
});

test('phone recap opens alphabetized composters directly and keeps notes scoped to the selected bin', async () => {
  const restore = emulatePhone();
  const composter = { id: 'orchard-bin', name: 'Orchard bin', shape: 'cube', sideCm: 60, xCm: 120, yCm: 0 };
  const other = { ...composter, id: 'other-bin', name: 'Other bin', xCm: 240 };
  const target = { kind: 'composter', id: composter.id, label: composter.name };
  const saved = {
    id: 'bin-note',
    target,
    body: 'Added dry leaves',
    observedOn: day(),
    createdAt: day(),
    revision: 1,
    category: null,
    photoPath: null,
  };
  const details = () => document.querySelector('dialog[open] #garden-composter-shown');
  try {
    await open({
      records: [record('with-bins', day(), { ...garden, composters: [other, composter] })],
      notes: [
        saved,
        {
          ...saved,
          id: 'other-note',
          target: { kind: 'composter', id: other.id, label: other.name },
          body: 'Other bin only',
        },
      ],
    });
    assert.deepEqual(
      visible('section[aria-label="Composters"] button').map((item) => item.textContent),
      [composter.name, other.name],
    );
    const recapButton = button(composter.name);
    await click(composter.name);
    assert.equal(details().closest('dialog').querySelector('h2').textContent, composter.name);
    assert.equal(button('Add note').parentElement, button('View notes').parentElement);
    await click('View notes');
    assert.equal(document.querySelector('dialog[open]'), null);
    assert.deepEqual(f().noteQueries.at(-1).target, target);
    const articles = visible('[data-notes-page] article');
    assert.equal(articles.length, 1);
    assert.match(articles[0].textContent, /Added dry leaves/);
    await click('Back to composter');
    assert.equal(details().closest('dialog').querySelector('h2').textContent, composter.name);
    await click('Add note');
    assert.equal(field('Location').value, JSON.stringify(['composter', null, composter.id]));
    await change(field('Note'), 'Turned the pile');
    await submit();
    assert.deepEqual(f().noteWrites.at(-1).note.target, target);
    assert.ok(visible('[data-notes-page] article').some((item) => item.textContent.includes('Turned the pile')));
    await click('Back to composter');
    assert.equal(details().closest('dialog').querySelector('h2').textContent, composter.name);
    await click('Back to recap');
    assert.equal(document.activeElement, recapButton);
    await click('View garden map');
    await act(async () => canvasProps('garden').selection.onSelect(composter.id, { openDetails: true }));
    assert.equal(details().closest('dialog').querySelector('h2').textContent, composter.name);
  } finally {
    restore();
  }
});

test('phone Activities describe composter changes and skip position-only saves', async () => {
  const small = { ...garden, dimensions: { widthCm: 100, lengthCm: 100 } };
  const restore = emulatePhone();
  try {
    await open({ garden: small, currentGarden: small, records: [] });
    await click('View garden map');
    await click('Add composter');
    await change(document.getElementById('composter-name'), 'Orchard bin');
    await change(document.getElementById('composter-side'), '150');
    await click('Add composter');
    const composter = f().records[0].scene.composters[0];
    assert.deepEqual([composter.xCm, composter.yCm], [100, 0]);
    await act(async () => canvasProps('garden').handlers.onMoveComposter(composter.id, { xCm: -153, yCm: -17 }));
    assert.deepEqual(f().records.at(-1).scene.composters[0], { ...composter, xCm: -155, yCm: -15 });
    assert.deepEqual(f().records.at(-1).scene.dimensions, small.dimensions);
    assert.deepEqual(f().records.at(-1).scene.beds, []);

    await act(async () => canvasProps('garden').selection.onSelect(composter.id, { openDetails: true }));
    await click('Edit composter');
    await change(document.getElementById('composter-name'), 'Garden bin');
    await change(document.getElementById('composter-side'), '155');
    await click('Save composter');
    await click('Back to recap');
    await click('Activities');
    await click('Completed');
    assert.deepEqual(
      visible('button strong').map((title) => title.textContent),
      ['Composter edited · Garden bin', 'Composter added · Orchard bin'],
    );
    await act(async () => visible('button strong')[0].closest('button').click());
    const notes = 'Name · Orchard bin → Garden bin\nSide length · 150 cm → 155 cm';
    assert.ok(visible('p').some((paragraph) => paragraph.textContent === notes));
  } finally {
    restore();
  }
});

test('a past layout displays only the fill readings through the viewed day', async () => {
  const composter = { id: crypto.randomUUID(), name: 'Rear composter', shape: 'cube', sideCm: 60, xCm: 100, yCm: 0 };
  const past = record('past-bin', '2026-01-03', { ...garden, composters: [composter] });
  await open({
    records: [past],
    fillReadings: [
      {
        id: 'later',
        gardenId: garden.id,
        composterId: composter.id,
        order: 2,
        percent: 80,
        recordedAt: '2026-01-04T12:00:00Z',
      },
      {
        id: 'first',
        gardenId: garden.id,
        composterId: composter.id,
        order: 1,
        percent: 20,
        recordedAt: '2026-01-03T12:00:00Z',
      },
    ],
  });
  await calendar();
  await change(visible('aside[aria-label="Calendar"] input[type="date"]')[0], past.date);
  assert.equal(button('Add composter'), undefined);
  await act(async () => canvasProps('garden').selection.onSelect(composter.id, { openDetails: true }));
  const sidebar = visible('aside').find((item) => item.getAttribute('aria-label') === composter.name);
  assert.match(sidebar.textContent, /Fill level · 20%/);
  assert.deepEqual(
    Array.from(sidebar.querySelectorAll('time'), (item) => item.parentElement.querySelector('span').textContent),
    ['20%'],
  );
  assert.equal(document.getElementById('composter-fill-level'), null);
  assert.equal(button('Edit composter'), undefined);
});

test('on a phone, a composter read in a draft stays a panel beside the map', async () => {
  const composter = { id: 'bin', name: 'Bin', shape: 'cube', sideCm: 50, xCm: 300, yCm: 0 };
  const restore = emulatePhone();
  try {
    await open({ drafts: [draft('draft-a', 'Spring', { ...garden, composters: [composter] })] });
    await click('Drafts');
    await click('Go to draft');
    await act(async () => canvasProps('garden').selection.onSelect(composter.id, { openDetails: true }));
    const panel = visible('aside').find((item) => item.getAttribute('aria-label') === composter.name);
    assert.equal(panel.closest('dialog'), null);
  } finally {
    restore();
  }
});

test('dragging a composter while a bed summary is open keeps Undo working', async () => {
  const composter = { id: 'bin', name: 'Bin', shape: 'cube', sideCm: 50, xCm: 300, yCm: 0 };
  await open({ records: [record('current', day(), { ...garden, composters: [composter] })] });
  await inspectAction('Correct record');
  await click('Select fixture bed');
  await click('Bed summary');
  await act(async () => canvasProps('garden').selection.onSelect(composter.id, { openDetails: false }));
  await act(async () => canvasProps('garden').handlers.onMoveComposter(composter.id, { xCm: 350, yCm: 0 }));
  assert.equal(canvasProps('garden').composters[0].xCm, 350);
  const undo = new window.KeyboardEvent('keydown', { key: 'z', ctrlKey: true, bubbles: true, cancelable: true });
  await act(async () => window.dispatchEvent(undo));
  assert.equal(canvasProps('garden').composters[0].xCm, 300);
});

test('a failing composter save shows its error once, under the form', async () => {
  await open({ composterSave: () => Promise.reject(new Error('Failed to fetch')) });
  await switchPage('actualState');
  await click('Add composter');
  const composterForm = () => visible('aside form').find((form) => form.querySelector('#composter-name'));
  await change(document.getElementById('composter-side'), '100');
  await act(async () => composterForm().requestSubmit());
  const alerts = visible('[role="alert"]').filter((item) => item.textContent.trim());
  assert.equal(alerts.length, 1, alerts.map((item) => item.textContent).join(' | '));
  assert.ok(composterForm().closest('aside').contains(alerts[0]));
});

test('a composter save that starts while another save runs asks to try again, not to reload', async () => {
  await open();
  await click('Add composter');
  const composterForm = () => visible('aside form').find((form) => form.querySelector('#composter-name'));
  await change(document.getElementById('composter-side'), '100');
  await act(async () => composterForm().requestSubmit());
  const composter = f().records.at(-1).scene.composters[0];
  const move = canvasProps('garden').handlers.onMoveComposter;
  await click('Add composter');
  await change(document.getElementById('composter-side'), '100');
  let release;
  f().composterSave = () => new Promise((resolve) => (release = resolve));
  // The drag's save starts, and the form is sent before the busy state is drawn.
  await act(async () => {
    move(composter.id, { xCm: 300, yCm: 300 });
    composterForm().requestSubmit();
  });
  const alert = visible('[role="alert"]')
    .map((item) => item.textContent)
    .join(' ');
  assert.doesNotMatch(alert, /another session/);
  assert.match(alert, /still being saved/);
  await act(async () => release());
});

test('a composter with no reading yet offers an empty choice, and its first reading can be 0%', async () => {
  const composter = { id: 'bin', name: 'Bin', shape: 'cube', sideCm: 50, xCm: 300, yCm: 0 };
  await open({ records: [record('current', day(), { ...garden, composters: [composter] })] });
  await switchPage('actualState');
  await act(async () => canvasProps('garden').selection.onSelect(composter.id, { openDetails: true }));
  const level = document.getElementById('composter-fill-level');
  assert.deepEqual(
    Array.from(level.options, (option) => option.value),
    ['', '0', '20', '40', '60', '80', '100'],
  );
  assert.equal(level.value, '');
  assert.equal(level.options[0].textContent, 'No reading yet');
  assert.equal(button('Save fill level').disabled, true);
  await change(level, '0');
  assert.equal(button('Save fill level').disabled, false);
  await click('Save fill level');
  assert.equal(f().fillWrites[0].percent, 0);
  await change(document.getElementById('composter-fill-level'), '0');
  assert.equal(button('Save fill level').disabled, true, 'the level saved is the one shown');
});

test("a language switch does not read a composter's fill readings again", async () => {
  const composter = { id: 'bin', name: 'Bin', shape: 'cube', sideCm: 50, xCm: 300, yCm: 0 };
  await open({ records: [record('current', day(), { ...garden, composters: [composter] })] });
  await switchPage('actualState');
  await act(async () => canvasProps('garden').selection.onSelect(composter.id, { openDetails: true }));
  const reads = f().fillReads;
  assert.ok(reads > 0, 'the readings were read once');
  await act(async () => root.render(h(I18nProvider, { locale: 'it' }, h(AppShell))));
  assert.equal(f().fillReads, reads);
});

test("a composter's fill readings behind the catalogue are not read on a focus", async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date() });
  const composter = { id: 'bin', name: 'Bin', shape: 'cube', sideCm: 50, xCm: 300, yCm: 0 };
  await open({ records: [record('current', day(), { ...garden, composters: [composter] })] });
  await switchPage('actualState');
  await act(async () => canvasProps('garden').selection.onSelect(composter.id, { openDetails: true }));
  const reads = f().fillReads;
  await click('Menu');
  await act(async () =>
    [...document.querySelectorAll('dialog[open] button')]
      .find((item) => item.textContent.trim() === 'Catalogue')
      .click(),
  );
  t.mock.timers.setTime(Date.now() + 61_000);
  await act(async () => window.dispatchEvent(new window.Event('focus')));
  assert.equal(f().fillReads, reads);
});

const typedForm = { id: 'bin', name: 'Bin', shape: 'cube', sideCm: 50, xCm: 300, yCm: 0 };
const leaveAsked = () => visible('dialog[open]').some((dialog) => dialog.textContent.startsWith('Unsaved changes'));

// The composter's form open in a correction, with a new name typed.
async function correctComposterName() {
  await open({ records: [record('current', day(), { ...garden, composters: [typedForm] })] });
  await inspectAction('Correct record');
  await act(async () => canvasProps('garden').handlers.onMoveComposter('bin', { xCm: 350, yCm: 0 }));
  await act(async () => canvasProps('garden').selection.onSelect('bin', { openDetails: true }));
  await change(visible('#composter-name')[0], 'Big bin');
}

test('in a correction, removing a composter asks nothing about what was typed in it', async () => {
  await correctComposterName();
  await click('Remove composter');
  assert.equal(canvasProps('garden').composters.length, 0);
  assert.equal(leaveAsked(), false);
});

test('in a correction, a name saved from the question of Undo is not taken back by it', async () => {
  await correctComposterName();
  await click('Undo');
  assert.ok(leaveAsked());
  await click('Save and leave');
  const [composter] = canvasProps('garden').composters;
  assert.deepEqual([composter.name, composter.xCm], ['Big bin', 350]);
});

test('in Actual state, whatever takes the place of a changed panel asks about it first', async () => {
  await open();
  for (const label of ['Summary', 'Garden settings', 'Calendar']) {
    await click('Add composter');
    await change(visible('#composter-name')[0], 'Big bin');
    await click(label);
    assert.ok(leaveAsked(), label);
    await click('Stay');
    assert.equal(visible('#composter-name')[0].value, 'Big bin', label);
    await click(label);
    await click('Discard and leave');
    assert.equal(visible('#composter-name').length, 0, label);
    await click(label);
  }
});

test('in Actual state, the button of the settings leaves them closed once their form is saved', async () => {
  await open();
  await click('Garden settings');
  await click('Rename garden');
  await change(visible('#garden-identity-name')[0], 'Orchard');
  await click('Garden settings');
  assert.ok(leaveAsked());
  await click('Save and leave');
  assert.equal(visible('aside').length, 0);
});

// The line that says the coverage, wherever it is on the page.
const said = () =>
  [...document.querySelectorAll('[aria-live]')]
    .map((line) => line.textContent.replaceAll('\u00a0', ' '))
    .filter((text) => text.startsWith('Compost needed for all beds'));

test('the coverage of a composter is said once the typing stops, in one line', async (t) => {
  await open({ records: [record('current', day(), { ...garden, composters: [{ ...typedForm, sideCm: 50 }] })] });
  await act(async () => canvasProps('garden').selection.onSelect('bin', { openDetails: true }));
  assert.deepEqual(said(), [], 'nothing is said on opening');
  t.mock.timers.enable({ apis: ['setTimeout'] });
  await change(document.getElementById('composter-layer-depth'), '2');
  assert.deepEqual(said(), []);
  await act(async () => t.mock.timers.tick(1500));
  t.mock.timers.reset();
  assert.deepEqual(said(), ['Compost needed for all beds: 20 L (2.7 kg). Remaining compost: 80 L (11 kg).']);
});

test('the coverage is said when the size is typed too, through sizes that are not valid yet', async (t) => {
  await open({ records: [record('current', day(), { ...garden, composters: [{ ...typedForm, sideCm: 50 }] })] });
  await act(async () => canvasProps('garden').selection.onSelect('bin', { openDetails: true }));
  await click('Edit composter');
  t.mock.timers.enable({ apis: ['setTimeout'] });
  for (const typed of ['', '1', '100']) await change(document.getElementById('composter-side'), typed);
  await act(async () => t.mock.timers.tick(1500));
  t.mock.timers.reset();
  assert.match(said().join(), /^Compost needed for all beds: .+ Remaining compost: 770 L/);
});

test(
  'the form of a composter says how to move it, once it is there to move',
  { todo: 'red: nothing says how' },
  async () => {
    const composter = { id: 'orchard-bin', name: 'Orchard bin', shape: 'cube', sideCm: 60, xCm: 120, yCm: 0 };
    const line = () => visible('p').some((item) => item.textContent === 'To move it, drag it on the garden map.');
    await open({ records: [record('bins', day(), { ...garden, composters: [composter] })] });
    await act(async () => canvasProps('garden').selection.onSelect(composter.id, { openDetails: true }));
    await click('Edit composter');
    assert.ok(line());
    await click('Close Edit composter');
    await click('Add composter');
    assert.ok(visible('form')[0]);
    assert.ok(!line());
  },
);
