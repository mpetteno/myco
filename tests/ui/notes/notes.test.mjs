import assert from 'node:assert/strict';
import { test } from 'node:test';

import { patternArea, patternPlan } from '../../support/fixtures/patterns.mjs';
import {
  act,
  button,
  calendar,
  canvasProps,
  change,
  click,
  closeCalendar,
  currentForm,
  day,
  editDraft,
  emulatePhone,
  f,
  field,
  garden,
  open,
  record,
  submit,
  switchView,
  visible,
  settled,
  travel,
} from '../../support/ui/workspace.mjs';

test('garden Notes uses one form for garden, bed, area and compost-bin entries', async () => {
  const area = patternArea('single');
  const bed = { ...garden.beds[0], lengthCm: 200, areaPlan: patternPlan(area) };
  const composter = { id: crypto.randomUUID(), name: 'Rear composter', shape: 'cube', sideCm: 60, xCm: 100, yCm: 0 };
  await open({ records: [record('with-targets', day(), { ...garden, beds: [bed], composters: [composter] })] });
  const targets = [
    { label: 'Garden observation', kind: 'garden' },
    { label: 'Bed observation', kind: 'bed' },
    { label: 'Area observation', kind: 'area' },
    { label: 'Compost observation', kind: 'composter' },
  ];

  async function add(entry) {
    await click('Add note');
    assert.equal(field('Observation date').value, day());
    await change(field('Observation date'), '2020-06-05');
    await change(field('Category'), 'observation');
    await change(currentForm().querySelector('textarea'), entry.label);
    await submit();
    assert.match(document.querySelector('section[aria-label="Notes"]').textContent, new RegExp(entry.label));
    assert.deepEqual(f().noteWrites.at(-1).note.target.kind, entry.kind);
    await click('Back to garden');
  }

  await click('Notes');
  await add(targets[0]);
  await act(async () => canvasProps('garden').handlers.onEditBed(bed.id));
  await click('Notes');
  await add(targets[1]);
  await act(async () => canvasProps().selection.onSelect(area.id));
  const openNotesIn = async (panel) => {
    const trigger = [...panel.querySelectorAll('button')].find((item) => item.textContent.trim() === 'Notes');
    assert.ok(trigger);
    await act(async () => trigger.click());
  };
  await openNotesIn(visible('aside').find((item) => item.textContent.includes('Area details')));
  await add(targets[2]);
  assert.equal(f().noteWrites.at(-1).note.target.bedId, bed.id);
  await click('Back to garden');
  await act(async () => canvasProps('garden').selection.onSelect(composter.id, { openDetails: true }));
  await openNotesIn(visible('aside[aria-label="Rear composter"]')[0]);
  await add(targets[3]);

  await click('Notes');
  const dialog = document.querySelector('section[aria-label="Notes"]');
  assert.equal(dialog.querySelectorAll('article').length, 4);
  await change(dialog.querySelector('#notes-target-filter'), 'area');
  assert.equal(dialog.querySelectorAll('article').length, 1);
  assert.match(dialog.textContent, /Area observation/);
  await change(dialog.querySelector('#notes-category-filter'), 'uncategorized');
  assert.equal(dialog.querySelectorAll('article').length, 0);
  await change(dialog.querySelector('#notes-category-filter'), 'observation');
  await click('Edit note');
  await change(currentForm().querySelector('textarea'), 'Updated area observation');
  await submit();
  assert.equal(f().noteWrites.at(-1).expectedVersion, 1);
  assert.match(dialog.textContent, /Updated area observation/);
  await click('Delete note');
  await click('Delete note');
  assert.equal(dialog.querySelectorAll('article').length, 0);
});

test('garden Notes retains the draft and retries the same image after an upload error', async () => {
  const uploads = [];
  await open({
    photoUpload: async (file) => {
      uploads.push(file);
      if (uploads.length === 1) throw Error('Upload failed');
    },
  });
  await click('Notes');
  await click('Add note');
  await change(currentForm().querySelector('textarea'), 'First tomato');
  const input = currentForm().querySelector('input[type="file"]:not([capture])');
  const selectFile = (file) =>
    act(async () => {
      Object.defineProperty(input, 'files', { configurable: true, value: [file] });
      input.dispatchEvent(new Event('change', { bubbles: true }));
    });
  await selectFile(new File(['unsupported'], 'notes.txt', { type: 'text/plain' }));
  assert.equal(button('Save note').disabled, true);
  await selectFile(new File(['photo'], 'tomato.png', { type: 'image/png' }));
  assert.ok(currentForm().querySelector('img'));
  await submit();
  assert.match(currentForm().textContent, /Could not upload the photo\. Try again\./);
  assert.equal(currentForm().querySelector('textarea').value, 'First tomato');
  assert.equal(f().noteWrites, undefined);
  await submit();
  assert.equal(uploads.length, 2);
  assert.equal(uploads[0].type, 'image/webp');
  assert.equal(uploads[0], uploads[1]);
  assert.match(f().noteWrites[0].note.photoPath, /^garden-a\//);
  assert.match(document.querySelector('section[aria-label="Notes"]').textContent, /First tomato/);
});

test('a large phone photo or a HEIC photo can be chosen, as it is checked once shrunk; a huge file cannot', async () => {
  await open();
  await click('Notes');
  await click('Add note');
  await change(currentForm().querySelector('textarea'), 'Seedlings');
  const input = currentForm().querySelector('input[type="file"]:not([capture])');
  const selectFile = (file) =>
    act(async () => {
      Object.defineProperty(input, 'files', { configurable: true, value: [file] });
      input.dispatchEvent(new Event('change', { bubbles: true }));
    });
  const sized = (type, bytes) => {
    const file = new File(['photo'], 'photo', { type });
    Object.defineProperty(file, 'size', { value: bytes });
    return file;
  };
  await selectFile(sized('image/jpeg', 12 * 1024 * 1024));
  assert.equal(button('Save note').disabled, false, 'a 12 MiB phone photo');
  await selectFile(sized('image/heic', 3 * 1024 * 1024));
  assert.equal(button('Save note').disabled, false, 'a HEIC photo');
  await selectFile(sized('image/jpeg', 200 * 1024 * 1024));
  assert.equal(button('Save note').disabled, true, 'a 200 MiB file');
});

test('garden Notes stays in the top bar when reviewing the calendar or working in a draft', async () => {
  await open();
  const topBarNotes = () =>
    visible('header[data-page-header] button').find((item) => item.textContent.trim() === 'Notes');
  assert.ok(topBarNotes());
  await calendar();
  await change(visible('aside[aria-label="Calendar"] input[type="date"]')[0], '2026-01-01');
  assert.ok(topBarNotes());
  await click('Notes');
  assert.equal(f().noteQueries.at(-1).target, undefined);
  await click('Back to garden');
  await closeCalendar();
  await editDraft();
  assert.ok(topBarNotes());
  await click('Notes');
  assert.equal(f().noteQueries.at(-1).target, undefined);
});

test('the notes closed give the focus back to the button that opened them', async () => {
  await open();
  const topBarNotes = () =>
    visible('header[data-page-header] button').find((item) => item.textContent.trim() === 'Notes');
  topBarNotes().focus();
  await click('Notes');
  assert.notEqual(document.activeElement, topBarNotes(), 'the notes took the focus');
  await click('Back to garden');
  assert.equal(document.activeElement, topBarNotes());
});

test('Notes preselects the map selection and the selected recorded seedbed crop', async () => {
  const area = patternArea('single');
  const crop = area.pattern.crop;
  const bed = { ...garden.beds[0], lengthCm: 200, areaPlan: patternPlan(area) };
  const composter = { id: crypto.randomUUID(), name: 'Rear composter', shape: 'cube', sideCm: 60, xCm: 100, yCm: 0 };
  await open({
    records: [record('with-targets', day(), { ...garden, beds: [bed], composters: [composter] })],
    seedbedEvents: [
      {
        id: 'sowing',
        activityId: 'activity',
        observedOn: day(),
        order: 1,
        kind: 'seedbed_sowing',
        changes: [{ crop, sown: 12, transplanted: 0, lost: 0, discarded: 0 }],
      },
    ],
  });
  const openNotes = async () => {
    const trigger = visible('header[data-page-header] button').find((item) => item.textContent.trim() === 'Notes');
    assert.ok(trigger);
    await act(async () => trigger.click());
    await click('Add note');
  };
  const verify = async (value, label, save = false) => {
    await openNotes();
    assert.equal(currentForm().querySelector('#note-target-within')?.value ?? field('Location').value, value);
    if (save) {
      await change(currentForm().querySelector('textarea'), label);
      await submit();
    } else await click('Cancel');
    await click('Back to garden');
  };
  await click('Select fixture bed');
  await verify(JSON.stringify(['bed', null, bed.id]));
  await act(async () => canvasProps('garden').selection.onSelect(composter.id, { openDetails: true }));
  await verify(JSON.stringify(['composter', null, composter.id]));
  await act(async () => canvasProps('garden').handlers.onEditBed(bed.id));
  await act(async () => canvasProps().selection.onSelect(area.id, { openDetails: false }));
  await verify(JSON.stringify(['area', bed.id, area.id]));
  await click('Back to garden');
  await switchView('seedbed');
  await verify('seedbed', 'General seedbed note', true);
  await click(crop.name);
  await verify(JSON.stringify(['seedbed_crop', null, crop.id]), 'Crop observation', true);
  await click(crop.name);
  await click('Notes');
  assert.match(document.querySelector('section[aria-label="Notes"]').textContent, /General seedbed note/);
  assert.match(document.querySelector('section[aria-label="Notes"]').textContent, /Crop observation/);
});

test('the Notes page keeps the garden selection and offers only areas belonging to the chosen bed', async () => {
  const firstArea = patternArea('single', { id: 'first-area' });
  const secondArea = patternArea('single', { id: 'second-area' });
  const firstBed = { ...garden.beds[0], lengthCm: 200, areaPlan: patternPlan(firstArea) };
  const secondBed = { ...firstBed, id: 'second-bed', name: 'South bed', xCm: 150, areaPlan: patternPlan(secondArea) };
  await open({ records: [record('with-two-beds', day(), { ...garden, beds: [firstBed, secondBed] })] });
  await click('Select fixture bed');
  await click('Notes');
  assert.equal(visible('section[aria-label="Notes"]').length, 1);
  assert.equal(visible('section[aria-label="Actual state"]').length, 0);
  assert.equal(document.querySelector('dialog[open]'), null);
  await click('Add note');
  const location = field('Location');
  await change(location, JSON.stringify(['bed', null, secondBed.id]));
  const areas = field('Area');
  assert.deepEqual(
    [...areas.options].map((option) => option.value),
    [JSON.stringify(['bed', null, secondBed.id]), JSON.stringify(['area', secondBed.id, secondArea.id])],
  );
  await change(areas, JSON.stringify(['area', secondBed.id, secondArea.id]));
  await change(currentForm().querySelector('textarea'), 'The area is ready');
  await submit();
  assert.equal(f().noteWrites.at(-1).note.target.id, secondArea.id);
  const camera = await (async () => {
    await click('Add note');
    return currentForm().querySelector('input[capture]');
  })();
  assert.equal(camera.getAttribute('capture'), 'environment');
  let launched = false;
  camera.addEventListener('click', () => {
    launched = true;
  });
  await click('Take photo');
  assert.equal(launched, true);
  await click('Cancel');
  await click('Back to garden');
  assert.equal(canvasProps('garden').selection.selectedId, firstBed.id);
});

test('the left sidebar opens Add note immediately for the selected item', async () => {
  const area = patternArea('single');
  const crop = area.pattern.crop;
  const bed = { ...garden.beds[0], lengthCm: 200, areaPlan: patternPlan(area) };
  const composter = { id: crypto.randomUUID(), name: 'Rear composter', shape: 'cube', sideCm: 60, xCm: 100, yCm: 0 };
  await open({
    records: [record('with-targets', day(), { ...garden, beds: [bed], composters: [composter] })],
    seedbedEvents: [
      {
        id: 'sowing',
        activityId: 'activity',
        observedOn: day(),
        order: 1,
        kind: 'seedbed_sowing',
        changes: [{ crop, sown: 12, transplanted: 0, lost: 0, discarded: 0 }],
      },
    ],
  });
  const openItemForm = async (scope, location) => {
    const trigger = visible(`[data-canvas-sidebar="${scope}"] button[aria-label="Add note"]`)[0];
    assert.ok(trigger, 'Missing the sidebar Add note button');
    assert.equal(trigger.disabled, false);
    await act(async () => {
      trigger.focus();
      trigger.click();
    });
    assert.equal(document.querySelector('section[aria-label="Notes"] h1').textContent, 'Add note');
    assert.ok(currentForm());
    assert.equal(f().noteQueries, undefined, 'Opening the form should bypass the note list');
    assert.equal(
      currentForm().querySelector('#note-target-within')?.value ?? field('Location').value,
      typeof location === 'string' ? location : JSON.stringify(location),
    );
  };
  await openItemForm('garden', 'garden');
  await click('Cancel');
  await click('Select fixture bed');
  assert.equal(
    [...visible('footer button')].some((item) => item.textContent.trim() === 'Add note'),
    false,
  );
  await openItemForm('garden', ['bed', null, bed.id]);
  await click('Cancel');
  assert.equal(canvasProps('garden').selection.selectedId, bed.id);
  assert.equal(document.activeElement.getAttribute('aria-label'), 'Add note');

  await act(async () => canvasProps('garden').handlers.onEditBed(bed.id));
  await act(async () => canvasProps().selection.onSelect(area.id));
  await openItemForm('bed', ['area', bed.id, area.id]);
  await click('Cancel');
  assert.equal(canvasProps().selection.selectedId, area.id);

  await click('Back to garden');
  await act(async () => canvasProps('garden').selection.onSelect(composter.id, { openDetails: true }));
  await openItemForm('garden', ['composter', null, composter.id]);
  await click('Cancel');
  assert.equal(canvasProps('garden').selection.selectedId, composter.id);

  await switchView('seedbed');
  await openItemForm('seedbed', 'seedbed');
  await click('Cancel');
  await click(crop.name);
  await openItemForm('seedbed', ['seedbed_crop', null, crop.id]);
  await change(currentForm().querySelector('textarea'), 'Seedlings look healthy');
  await submit();
  assert.equal(f().noteWrites.at(-1).note.target.id, crop.id);
  assert.match(document.querySelector('section[aria-label="Notes"]').textContent, /Seedlings look healthy/);
});

test('a garden without a recorded layout can start a Whole garden note from the sidebar', async () => {
  await open({ records: [] });
  const control = visible('[data-canvas-sidebar="garden"] button[aria-label="Add note"]')[0];
  assert.ok(control);
  assert.equal(control.disabled, false);
  await act(async () => control.click());
  assert.equal(document.querySelector('section[aria-label="Notes"] h1').textContent, 'Add note');
  assert.equal(field('Location').value, 'garden');
});

test('on a computer, the browser warns before closing the page while a note is half written', async () => {
  await open();
  await click('Notes');
  await click('Add note');
  await change(currentForm().querySelector('textarea'), 'Aphids on the beans');
  const warning = new window.Event('beforeunload', { cancelable: true });
  window.dispatchEvent(warning);
  assert.equal(warning.defaultPrevented, true);
});

test('a note left half written through midnight can be about the new day', async (t) => {
  const evening = new Date(2026, 2, 10, 23, 30);
  t.mock.timers.enable({ apis: ['Date'], now: evening });
  await open();
  await click('Notes');
  await click('Add note');
  await change(currentForm().querySelector('textarea'), 'Frost on the beans');
  assert.equal(field('Observation date').max, '2026-03-10');

  t.mock.timers.setTime(evening.getTime() + 60 * 60 * 1000);
  await act(async () => window.dispatchEvent(new window.Event('focus')));
  assert.equal(field('Observation date').max, '2026-03-11');
  assert.equal(currentForm().querySelector('textarea').value, 'Frost on the beans');
  await change(field('Observation date'), '2026-03-11');
  await submit();
  assert.deepEqual(
    f().noteWrites.map((write) => write.note.observedOn),
    ['2026-03-11'],
  );
});

test('Back to notes from a half-written note asks with the leave prompt, and Stay keeps the text', async () => {
  await open();
  await click('Notes');
  await click('Add note');
  await change(currentForm().querySelector('textarea'), 'Aphids on the beans');
  await click('Back to notes');
  for (const label of ['Save and leave', 'Discard and leave', 'Stay']) assert.ok(button(label), label);
  await click('Stay');
  assert.equal(currentForm().querySelector('textarea').value, 'Aphids on the beans');
  await click('Back to notes');
  await click('Discard and leave');
  assert.equal(button('Discard and leave'), undefined);
  assert.ok(button('Add note'));
  assert.equal(f().noteWrites?.length ?? 0, 0);
});

test("on a phone, the browser's Back from a half-written note asks first, and Stay keeps the note", async (t) => {
  t.after(emulatePhone());
  await open();
  await click('Add note');
  await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
  await change(currentForm().querySelector('textarea'), 'Aphids on the beans');
  const address = window.location.pathname;
  await settled();
  await travel(() => window.history.back());
  await settled();
  assert.ok(button('Discard and leave'), 'the leave prompt shows');
  await click('Stay');
  assert.equal(currentForm().querySelector('textarea').value, 'Aphids on the beans');
  assert.equal(window.location.pathname, address);
});

test('on a phone, a note history entry left over from before a reload does not keep a new note open', async (t) => {
  t.after(emulatePhone());
  // What a reload with a phone note open leaves: the note's entry, with no note open on it.
  window.history.pushState({ mycoIndex: 1 }, '');
  await open();
  await click('Add note');
  await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
  const noteShown = () =>
    [...document.querySelectorAll('h1, h2')].some((heading) => heading.textContent === 'Add note');
  assert.ok(noteShown());
  await act(async () => window.history.back());
  await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
  assert.ok(!noteShown(), 'one Back closes the note');
});

test('Edit and Delete of a note say which note', async () => {
  await open();
  await click('Notes');
  await click('Add note');
  await change(currentForm().querySelector('textarea'), 'First tomato');
  await submit();
  const names = [...document.querySelectorAll('section[aria-label="Notes"] article button')].map((item) =>
    item.getAttribute('aria-label'),
  );
  const when = new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(day()));
  assert.deepEqual(names, [`Edit note, Whole garden, ${when}`, `Delete note, Whole garden, ${when}`]);
});
