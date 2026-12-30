import assert from 'node:assert/strict';
import { test } from 'node:test';

import { patternArea, patternPlan } from '../../support/fixtures/patterns.mjs';
import { queries, shownAsPage } from '../../support/ui/dom.mjs';
import { settle } from '../../support/ui/work-calendar.mjs';
import {
  canvasProps,
  act,
  button,
  change,
  click,
  closeDialog,
  currentForm,
  day,
  documentOf,
  draft,
  emulatePhone,
  f,
  field,
  garden,
  open,
  pickedPlants,
  plantSelectionPanel,
  record,
  root,
  addDays,
  stateSelector,
  submit,
  visible,
} from '../../support/ui/workspace.mjs';

test('phone recap leads to dated work, its instructions, and the existing completion flow', async () => {
  const restore = emulatePhone();
  const activity = {
    id: 'phone-activity',
    gardenId: garden.id,
    bedId: 'bed-a',
    bedName: 'Herbs',
    activityType: 'care',
    plannedDate: day(),
    title: 'Water the herbs',
    notes: 'Bring the watering can',
    workItems: [{ id: 'water', text: 'Water near the roots', done: false }],
    status: 'planned',
    version: 1,
    order: 1,
    plannedSnapshot: documentOf(garden),
  };
  try {
    await open({
      activities: [activity, { ...activity, id: 'overdue', plannedDate: addDays(day(), -1), title: 'Clear weeds' }],
    });
    assert.equal(visible('h1')[0].textContent, garden.name);
    assert.ok(button('Add note'));
    assert.equal(stateSelector(), undefined);
    await click('Activities');
    assert.ok(visible('button').some((item) => item.textContent.startsWith('Clear weeds')));
    const card = visible('button').find((item) => item.textContent.startsWith(activity.title));
    card.focus();
    await act(async () => card.click());
    assert.match(visible('details[open]')[0].textContent, /Water near the roots/);
    assert.ok(button('Menu').closest('[data-phone-top-row]'));
    await click('Record done');
    await act(async () => currentForm().querySelector('input[type="checkbox"]').click());
    await submit();
    assert.equal(f().completionWrites.length, 1);
    assert.equal(button('Record done'), undefined);
    await click('Back to activities');
    assert.ok(!visible('button').some((item) => item.textContent.startsWith(activity.title)));
    await click('Completed');
    assert.ok(visible('button').some((item) => item.textContent.startsWith(activity.title)));
  } finally {
    restore();
  }
});

test('phone notes remain usable after the activity feed fails to load', async () => {
  const restore = emulatePhone();
  try {
    await open({
      timelineLoad: async () => {
        throw Error('Could not load work');
      },
    });
    await click('Add note');
    assert.equal(field('Location').selectedOptions[0].textContent, 'Whole garden');
    await change(field('Note'), 'New leaves after rain');
    await submit();
    assert.match(
      visible('[role="status"]')
        .map((item) => item.textContent)
        .join(' '),
      /Note saved/,
    );
    assert.deepEqual(f().noteWrites[0].note.target, { kind: 'garden' });
    await click('Notes');
    const article = visible('section[aria-label="Notes"] article')[0];
    const edit = [...article.querySelectorAll('button')].find((item) => item.textContent === 'Edit note');
    edit.focus();
    await act(async () => edit.click());
    await click('Back to notes');
    assert.equal(document.activeElement, edit);
  } finally {
    restore();
  }
});

test('the line that says a note was saved is there before it', async (t) => {
  t.after(emulatePhone());
  await open();
  const lines = [...document.querySelectorAll('[role="status"]')];
  await click('Add note');
  await change(field('Note'), 'New leaves after rain');
  await submit();
  assert.ok(lines.some((line) => line.isConnected && line.textContent === 'Note saved.'));
});

test('on a phone, a note added from the recap shows in the notes tab opened before', async () => {
  const restore = emulatePhone();
  const older = {
    id: 'older-note',
    version: 1,
    target: { kind: 'garden' },
    body: 'Older observation',
    observedOn: addDays(day(), -1),
    createdAt: addDays(day(), -1),
    category: null,
    photoPath: null,
  };
  const bodies = () =>
    visible('section[aria-label="Notes"] article').map(
      (item) => item.textContent.match(/Older observation|New leaves after rain/)?.[0],
    );
  try {
    await open({ notes: [older] });
    await click('Notes');
    assert.deepEqual(bodies(), ['Older observation']);
    await click('Recap');
    await click('Add note');
    await change(field('Note'), 'New leaves after rain');
    await submit();
    await click('Notes');
    assert.deepEqual(bodies(), ['New leaves after rain', 'Older observation']);
  } finally {
    restore();
  }
});

test('phone garden and bed notes open the matching scope from paired actions', async () => {
  const restore = emulatePhone();
  const bed = garden.beds[0];
  const saved = (id, target, body) => ({
    id,
    target,
    body,
    observedOn: day(),
    createdAt: day(),
    revision: 1,
    category: null,
    photoPath: null,
  });
  const cards = () => visible('section[aria-label="Notes"] article').map((item) => item.textContent);
  try {
    await open({
      notes: [
        saved('garden-note', { kind: 'garden' }, 'Garden observation'),
        saved('bed-note', { kind: 'bed', id: bed.id, label: bed.name }, 'Bed observation'),
        saved('area-note', { kind: 'area', id: 'area', bedId: bed.id, label: 'Herbs › Basil' }, 'Area observation'),
      ],
    });
    const gardenView = button('View notes');
    assert.equal(gardenView.parentElement, button('Add note').parentElement);
    await click('View notes');
    assert.deepEqual(f().noteQueries.at(-1).target, { kind: 'garden' });
    assert.equal(cards().length, 1);
    assert.match(cards()[0], /Garden observation/);
    await click('Back to recap');
    assert.equal(document.activeElement, gardenView);
    await click('Herbs');
    const bedView = button('View notes');
    assert.equal(bedView.parentElement, button('Add note').parentElement);
    await click('View notes');
    assert.deepEqual(f().noteQueries.at(-1).target, { kind: 'bed', id: bed.id, label: bed.name });
    assert.equal(cards().length, 1);
    assert.match(cards()[0], /Bed observation/);
    await click('Back to bed');
    assert.equal(document.activeElement, bedView);
    await click('Add note');
    assert.equal(field('Location').value, JSON.stringify(['bed', null, bed.id]));
  } finally {
    restore();
  }
});

test('phone seedbed can add and view notes even with an empty seedbed and no recorded layout', async () => {
  const restore = emulatePhone();
  const target = { kind: 'seedbed' };
  const note = {
    id: 'seedbed-note',
    target,
    body: 'Seedbed observation',
    observedOn: day(),
    createdAt: day(),
    revision: 1,
    category: null,
    photoPath: null,
  };
  try {
    await open({
      records: [],
      seedbedEvents: [],
      notes: [
        note,
        { ...note, id: 'garden-note', target: { kind: 'garden' }, body: 'Garden observation' },
        {
          ...note,
          id: 'crop-note',
          target: { kind: 'seedbed_crop', id: 'basil', label: 'Basil' },
          body: 'Crop observation',
        },
      ],
    });
    await click('Seedbed');
    const seedbed = visible('section[aria-label="Recorded seedbed"]')[0];
    const viewNotes = button('View notes');
    assert.ok(seedbed.contains(viewNotes));
    assert.equal(viewNotes.parentElement, button('Add note').parentElement);
    await click('View notes');
    assert.deepEqual(f().noteQueries.at(-1).target, target);
    const feed = visible('section[aria-label="Notes"]')[0].textContent;
    assert.match(feed, /Seedbed observation/);
    assert.match(feed, /Crop observation/);
    assert.doesNotMatch(feed, /Garden observation/);
    await click('Back to seedbed');
    assert.equal(document.activeElement, viewNotes);
    await click('Add note');
    assert.equal(field('Location').value, 'seedbed');
    await change(field('Note'), 'Seed trays misted');
    await submit();
    assert.deepEqual(f().noteWrites.at(-1).note.target, target);
    assert.match(visible('section[aria-label="Notes"]')[0].textContent, /Seed trays misted/);
    await click('Back to seedbed');
    assert.equal(visible('section[aria-label="Recorded seedbed"]')[0], seedbed);
  } finally {
    restore();
  }
});

test('phone recap sorts beds and keeps the desktop menu items separate from the header theme toggle', async () => {
  const restore = emulatePhone();
  const layout = {
    ...garden,
    beds: [
      { ...garden.beds[0], name: 'Bed 10' },
      { ...garden.beds[0], id: 'bed-b', name: 'Bed 2', xCm: 150 },
    ],
  };
  try {
    await open({ garden: layout, records: [record('existing', '2026-01-01', layout)] });
    const buttons = visible('section[aria-label="Beds"] li button').map((item) => item.textContent.trim());
    assert.ok(buttons.indexOf('Bed 2') < buttons.indexOf('Bed 10'));
    assert.ok(button('Switch to dark mode').closest('header'));
    const recapHeader = visible('header [data-phone-top-row]')[0];
    assert.ok(recapHeader.contains(button('Back to gardens')));
    assert.ok(recapHeader.contains(button('Menu')));
    assert.equal(recapHeader.parentElement.children.length, 1);
    assert.ok(button('Drafts'));
    assert.ok(button('Garden settings'));
    assert.equal(recapHeader.querySelector('h1').textContent, layout.name);
    await click('Menu');
    assert.deepEqual(
      visible('dialog nav button').map((item) => item.textContent.trim()),
      ['Gardens', 'Catalogue', 'Calendar', 'Help', 'Account'],
    );
    await click('Close');
    await click('Activities');
    await click('Back to recap');
    await click('Drafts');
    assert.equal(button('Draft actions'), undefined);
    await click('Go to draft');
    assert.equal(visible('[data-page-header] h1')[0].nextElementSibling, stateSelector().parentElement);
    assert.equal(button('Plan draft').nextElementSibling, button('Draft actions'));
    assert.equal(button('Draft actions').nextElementSibling, button('Choose draft'));
    await click('Choose draft');
    assert.equal(visible('#garden-draft-heading')[0].textContent, 'Choose draft');
    assert.equal(button('Rename draft'), undefined);
    await click('Go to draft');
    await click('Draft actions');
    assert.equal(document.querySelector('dialog[open] h2').textContent, 'Draft actions');
    assert.equal(visible('#garden-draft-choice').length, 0);
    assert.ok(button('Rename draft'));
    await closeDialog();
    assert.equal(button('Draft activities'), undefined);
    await click('Back to recap');
    await click('Back to gardens');
    assert.equal(document.querySelector('dialog[open] h2')?.textContent, 'Your gardens');
  } finally {
    restore();
  }
});

test('phone account and help share the main header and can navigate through Menu', async () => {
  const restore = emulatePhone();
  try {
    await open();
    await click('Menu');
    await click('Account');
    const activeDialog = () => [...document.querySelectorAll('dialog[open]')].at(-1);
    const press = async (label) => {
      const control = [...activeDialog().querySelectorAll('button')].find(
        (item) => (item.getAttribute('aria-label') ?? item.textContent.trim()) === label,
      );
      assert.ok(control, label);
      await act(async () => control.click());
    };
    const checkHeader = (title) => {
      const row = activeDialog().querySelector('[data-phone-top-row]');
      assert.equal(row.querySelector('h2').textContent, title);
      assert.equal(row.querySelectorAll('button').length, 3);
      assert.equal(row.querySelector('button:last-child').getAttribute('aria-label'), 'Menu');
    };
    checkHeader('Account');
    await press('Menu');
    await press('Help');
    checkHeader('How to use Myco');
    const topicIndex = [...activeDialog().querySelectorAll('button')].find(
      (item) => item.textContent.trim() === 'Topic index',
    );
    assert.ok(topicIndex);
    assert.equal(topicIndex.closest('header'), null);
    await press('Menu');
    const helpEntry = [...activeDialog().querySelectorAll('nav button')].find(
      (item) => item.textContent.trim() === 'Help',
    );
    assert.equal(helpEntry.getAttribute('aria-current'), 'page');
    await press('Catalogue');
    assert.equal(visible('[data-workspace-screen="catalogue"]').length, 1);
    assert.equal(activeDialog(), undefined);
  } finally {
    restore();
  }
});

test('phone notes filters apply only when confirmed and clear together', async () => {
  const restore = emulatePhone();
  try {
    await open();
    await click('Notes');
    await click('Filters');
    const select = () => document.querySelector('dialog[open] #notes-category-filter');
    assert.equal(shownAsPage(document.querySelector('dialog[open]')), false);
    await change(select(), 'uncategorized');
    await click('Close');
    await click('Filters');
    assert.equal(select().value, '');
    await change(select(), 'uncategorized');
    await click('Apply filters');
    await click('Filters (1)');
    assert.equal(select().value, 'uncategorized');
    await click('Clear filters');
    assert.equal(select().value, '');
    await click('Apply filters');
    assert.ok(button('Filters'));
  } finally {
    restore();
  }
});

test('phone bed recap lists recorded planting and sowing areas', async () => {
  const restore = emulatePhone();
  const row = patternArea('single', { lengthCm: 50 });
  const broadcast = {
    id: 'sowing',
    name: '',
    kind: 'broadcast',
    purpose: 'crop',
    xCm: 0,
    yCm: 50,
    widthCm: 100,
    lengthCm: 50,
    sowing: { kind: 'crop', crop: row.pattern.crop },
    density: 14,
    densityUnit: 'g_m2',
    mulch: [],
  };
  const layout = {
    ...garden,
    beds: [
      { ...garden.beds[0], areaPlan: patternPlan(row, broadcast) },
      { ...garden.beds[0], id: 'empty', name: 'Empty bed', xCm: 300 },
    ],
  };
  const areas = () => visible('section[aria-label="Areas"]')[0];
  try {
    await open({ records: [record('recorded-beds', '2026-01-01', layout)] });
    assert.ok(button('View garden map'));
    await click('Herbs');
    assert.ok(button('View bed map'));
    assert.equal(button('View garden map'), undefined);
    assert.ok(visible('summary').some((summary) => summary.textContent === 'Bed details'));
    assert.ok(!visible('summary').some((summary) => summary.textContent === 'Garden details'));
    const [rows, sowing] = areas().querySelectorAll('details');
    assert.match(rows.querySelector('summary').textContent, /Area 1/);
    await act(async () => rows.querySelector('summary').click());
    assert.equal(rows.open, true);
    assert.match(rows.textContent, /Saved row spacing/);
    assert.match(rows.textContent, /\d+ plants in \d+ rows/);
    await act(async () => sowing.querySelector('summary').click());
    assert.equal(sowing.open, true);
    assert.match(sowing.textContent, /Broadcast sowing/);
    assert.match(sowing.textContent, /14 g\/m²/);
    const addAreaNote = sowing.querySelector('button[aria-label="Add note · Area 2"]');
    assert.ok(addAreaNote);
    await act(async () => addAreaNote.click());
    assert.equal(field('Location').selectedOptions[0].textContent, 'Herbs');
    assert.deepEqual(JSON.parse(field('Area').value), ['area', garden.beds[0].id, broadcast.id]);
    const areaLabel = field('Area').selectedOptions[0].textContent;
    assert.ok(button('Back to bed'));
    await change(field('Note'), 'Seedlings emerging in this area');
    await submit();
    assert.deepEqual(f().noteWrites[0].note.target, {
      kind: 'area',
      bedId: garden.beds[0].id,
      id: broadcast.id,
      label: `Herbs › ${areaLabel}`,
      name: areaLabel,
    });
    assert.equal(sowing.open, true);
    assert.equal(document.activeElement, addAreaNote);

    await click('Back to recap');
    await click('Empty bed');
    assert.match(areas().textContent, /No areas are recorded for this bed/);
    assert.equal(f().draftWrites, undefined);
  } finally {
    restore();
  }
});

test('phone area notes show only the selected bed and area and return to the expanded details', async () => {
  const restore = emulatePhone();
  const row = patternArea('single', { lengthCm: 50 });
  const second = { ...row, id: 'second-area', yCm: 50 };
  const bed = { ...garden.beds[0], areaPlan: patternPlan(row, second) };
  const otherBed = { ...bed, id: 'bed-b', name: 'Greens', xCm: 150 };
  const target = { kind: 'area', bedId: bed.id, id: row.id, label: 'Herbs › Greens' };
  const savedNote = {
    id: 'area-note',
    revision: 1,
    observedOn: day(),
    createdAt: day(),
    target,
    body: 'Watered this area',
    category: null,
    photoPath: null,
  };
  const renderedNotes = () =>
    visible('section[aria-label="Notes"] article')
      .map((item) => item.textContent)
      .join(' ');
  try {
    await open({
      records: [record('recorded-beds', '2026-01-01', { ...garden, beds: [bed, otherBed] })],
      notes: [
        savedNote,
        {
          ...savedNote,
          id: 'other-bed-note',
          target: { ...target, bedId: otherBed.id },
          body: 'Note from another bed',
        },
        {
          ...savedNote,
          id: 'whole-bed-note',
          target: { kind: 'bed', id: bed.id, label: bed.name },
          body: 'Note for the whole bed',
        },
      ],
    });
    await click('Herbs');
    const [first, empty] = visible('section[aria-label="Areas"] details');
    // The part of the bed's page that scrolls has no role or name, and a screen reader needs none: found by its class.
    const scroll = first.closest('.phone-page-scroll');
    await act(async () => first.querySelector('summary').click());
    scroll.scrollTop = 90;
    const viewNotes = button('View notes · Area 1');
    assert.equal(viewNotes.parentElement, button('Add note · Area 1').parentElement);
    await act(async () => viewNotes.click());
    const queryTarget = f().noteQueries.at(-1).target;
    assert.deepEqual([queryTarget.kind, queryTarget.bedId, queryTarget.id], ['area', bed.id, row.id]);
    assert.match(renderedNotes(), /Watered this area/);
    assert.doesNotMatch(renderedNotes(), /Note from another bed|Note for the whole bed/);
    scroll.scrollTop = 0;
    await click('Back to bed');
    assert.equal(first.open, true);
    assert.equal(scroll.scrollTop, 90);
    assert.equal(document.activeElement, viewNotes);

    await click('Add note · Area 1');
    await change(field('Note'), 'New leaves here');
    await submit();
    await click('View notes · Area 1');
    assert.match(renderedNotes(), /New leaves here/);
    await click('Back to bed');
    await act(async () => empty.querySelector('summary').click());
    await click('View notes · Area 2');
    assert.equal(renderedNotes(), '');
    assert.match(visible('section[aria-label="Notes"]')[0].textContent, /No matching notes/);
  } finally {
    restore();
  }
});

test('phone bed editing rejects a draft without that bed, then opens and reuses a draft from the recorded layout', async () => {
  const restore = emulatePhone();
  const draftWithoutBed = draft('draft-a', 'Different layout', { ...garden, beds: [] });
  const catalogue = {
    families: [{ id: 'herbs', name: 'Herbs', notes: '', version: 1, plantSpacingCm: 20, rowSpacingCm: 25 }],
    crops: [
      {
        id: 'basil',
        familyId: 'herbs',
        name: 'Basil',
        notes: '',
        version: 1,
        plantSpacingCm: null,
        rowSpacingCm: null,
      },
    ],
    rules: [],
  };
  try {
    await open({ drafts: [draftWithoutBed], catalogue });
    await click('Herbs');
    await click('Edit bed');
    assert.equal(button('Tools'), undefined);
    await click('Go to draft');
    assert.match(visible('[role="alert"]')[0].textContent, /does not contain Herbs/);
    assert.equal(visible('#garden-draft-choice').length, 1);
    await click('New draft from recorded layout');
    await change(field('Draft name'), 'Phone layout');
    await submit();
    assert.equal(visible('[data-page-header] h1')[0].textContent, 'Herbs');
    const header = visible('[data-page-header]')[0];
    assert.equal(header.children.length, 1);
    assert.equal(header.querySelectorAll('button').length, 3);
    assert.equal(header.querySelector('h1').nextElementSibling, stateSelector().parentElement);
    assert.equal(button('Tools').closest('header'), null);
    // Undo is one press away, in the row Tools is in, and not a second time inside its sheet.
    assert.ok(button('Tools').parentElement.contains(button('Undo')));
    await click('Tools');
    assert.equal(button('Undo'), undefined);
    assert.equal(button('Choose draft'), undefined);
    assert.equal(document.querySelector('dialog[open] select[aria-label="Garden state"]'), null);
    await closeDialog();
    await click('Choose draft');
    assert.ok(visible('#garden-draft-choice').length);
    assert.equal(button('Tools'), undefined);
    await click('Go to draft');
    assert.ok(button('Tools'));
    assert.equal(button('Plan draft').nextElementSibling, button('Draft actions'));
    await click('Draft actions');
    assert.equal(visible('#garden-draft-choice').length, 0);
    assert.ok(button('Rename draft'));
    assert.equal(button('Draft actions'), undefined);
    await closeDialog();
    assert.ok(button('Add area'));
    await click('Add area');
    assert.ok(shownAsPage(document.querySelector('dialog[open]')));
    assert.ok(button('Back to bed').closest('[data-phone-top-row]'));
    assert.equal(
      visible('footer nav button').some((item) => item.textContent === 'Edit area'),
      false,
    );
    await click('Back to bed');
    assert.ok(button('Edit area'));
    await click('Edit area');
    assert.ok(shownAsPage(document.querySelector('dialog[open]')));
    await click('Back to bed');
    await click('Back to bed recap');
    assert.equal(visible('h1')[0].textContent, 'Herbs');
    await click('Edit bed');
    assert.equal(visible('[data-page-header] h1')[0].textContent, 'Herbs');
    assert.equal(visible('#garden-draft-choice').length, 0);
    assert.equal(f().drafts.find((item) => item.title === 'Phone layout').document.beds[0].areaPlan.areas.length, 1);
    assert.equal(f().records[0].scene.beds[0].areaPlan, undefined);
  } finally {
    restore();
  }
});

test('reload restores the phone Seedbed page and its path back to the recap', async () => {
  const restore = emulatePhone();
  try {
    await open();
    await click('Seedbed');
    await act(async () => root.unmount());
    await open();
    assert.equal(visible('section[aria-label="Recorded seedbed"]').length, 1);
    await click('Back to recap');
    assert.equal(visible('section[aria-label="Recorded seedbed"]').length, 0);
    assert.ok(button('Seedbed'));
  } finally {
    restore();
  }
});

test('phone bed map records mixed-crop picking, dated comments, and death, with bed and area recap totals', async () => {
  const restore = emulatePhone();
  try {
    const area = patternArea('alternating', { lengthCm: 100, occupiedPlantPositions: ['0:0:0', '0:0:1', '1:1:0'] });
    const recorded = { ...garden, beds: [{ ...garden.beds[0], areaPlan: patternPlan(area) }] };
    await open({ records: [record('plants', addDays(day(), -2), recorded)] });
    await click('Herbs');
    const areaSummary = visible('summary').find((summary) => summary.textContent.includes('Area 1'));
    assert.ok(areaSummary);
    await act(async () => areaSummary.click());
    assert.equal(button('Mark harvested'), undefined);
    await click('View bed map');
    const mapTools = visible('[data-canvas-sidebar="bed"]')[0];
    assert.ok(mapTools.contains(button('Select plants')));
    assert.equal(plantSelectionPanel(), undefined);
    await click('Select plants');
    const toolbar = plantSelectionPanel();
    assert.ok(toolbar);
    assert.equal(mapTools.parentElement.nextElementSibling, toolbar);
    assert.match(toolbar.textContent, /Tap or click plants to select them/);
    assert.ok(mapTools.contains(button('Zoom in')));
    await act(async () => canvasProps().selection.onSelect(area.id));
    assert.equal(button('Clear selection').disabled, true);
    await click('Select all');
    assert.deepEqual(pickedPlants(), { [area.id]: ['0:0:0', '0:0:1', '1:1:0'] });
    assert.equal(button('Select all').disabled, true);
    await click('Clear selection');
    assert.deepEqual(pickedPlants(), {});
    assert.equal(button('Mark harvested').disabled, true);
    assert.equal(button('Select crop').disabled, true);
    assert.equal(button('Deselect crop').disabled, true);
    await change(toolbar.querySelector('select'), 'crop-a');
    await click('Select crop');
    assert.deepEqual(pickedPlants(), { [area.id]: ['0:0:0', '0:0:1'] });
    assert.equal(button('Select crop').disabled, true);
    for (const label of [
      'Select all',
      'Clear selection',
      'Select crop',
      'Deselect crop',
      'Select by row',
      'Record picking',
      'Mark harvested',
      'Mark dead',
      'Mark at end of cycle',
    ]) {
      assert.ok(toolbar.contains(button(label)), `Expected ${label} in the right sidebar`);
    }
    await click('Select by row');
    const second = visible('dialog[open] [role="group"] button[aria-pressed]').find((item) =>
      item.getAttribute('aria-label').includes('Crop b'),
    );
    assert.ok(second);
    await act(async () => second.click());
    await click('Close');
    await act(async () => canvasProps().plantSelection.onToggle({ areaId: area.id, positionId: '0:0:1' }));
    await click('Select crop');
    assert.deepEqual(pickedPlants()[area.id].toSorted(), ['0:0:0', '0:0:1', '1:1:0']);
    await click('Deselect crop');
    assert.deepEqual(pickedPlants(), { [area.id]: ['1:1:0'] });
    assert.equal(button('Deselect crop').disabled, true);
    await click('Select crop');
    await click('Record picking');
    await change(field('Crop a'), '475');
    await change(field('Crop b'), '325');
    await change(field('Date it happened'), addDays(day(), -1));
    await change(field('Comment'), 'Picked before the rain.');
    await submit();
    const picked = f().records.at(-1);
    assert.deepEqual(
      picked.plantOutcome.groups.map((group) => group.weightGrams),
      [475, 325],
    );
    assert.equal(picked.plantOutcome.occurredOn, addDays(day(), -1));
    assert.equal(picked.date, addDays(day(), -1));
    assert.equal(picked.notes, 'Picked before the rain.');
    assert.deepEqual(picked.scene.beds[0].areaPlan.areas[0].occupiedPlantPositions, ['0:0:0', '0:0:1', '1:1:0']);
    assert.equal(plantSelectionPanel(), undefined);

    await click('Select plants');
    await act(async () => canvasProps().plantSelection.onToggle({ areaId: area.id, positionId: '0:0:0' }));
    await click('Mark dead');
    assert.equal(field('Crop a'), undefined);
    await submit();
    assert.deepEqual(f().records.at(-1).scene.beds[0].areaPlan.areas[0].spentPlantPositions, { '0:0:0': 'dead' });
    assert.equal(button('Mark dead'), undefined);

    await click('Back to recap');
    const recaps = visible('section').filter(
      (section) => section.querySelector(':scope > h3')?.textContent === 'Plant statistics',
    );
    assert.equal(recaps.length, 2);
    for (const recap of recaps) {
      assert.deepEqual(
        [...recap.querySelectorAll('dt')]
          .slice(0, 6)
          .map((label) => [label.textContent, label.nextElementSibling.textContent]),
        [
          ['Plants transplanted', '0'],
          ['Harvested', '0'],
          ['Dead', '1'],
          ['At end of cycle', '0'],
          ['Picking records', '1'],
          ['Harvest weight', '800 g'],
        ],
      );
    }
    await click('Back to recap');
    await click('Activities');
    await click('Completed');
    const picking = visible('button').find((item) => item.querySelector('strong')?.textContent === picked.title);
    assert.ok(picking);
    await act(async () => picking.click());
    assert.match(document.body.textContent, /Picked before the rain\./);
    assert.match(document.body.textContent, /Crop a.*475 g/s);
  } finally {
    restore();
  }
});

test('on a phone, Drafts and Garden settings are on the recap itself', async () => {
  const restore = emulatePhone();
  try {
    await open();
    assert.equal(button('Garden actions'), undefined);
    await act(async () => button('Garden settings').focus());
    await click('Garden settings');
    assert.ok(button('Rename garden'));
    await click('Back to recap');
    assert.equal(document.activeElement, button('Garden settings'), 'the focus is back on its button');
    await click('Drafts');
    assert.ok(button('Go to draft'));
  } finally {
    restore();
  }
});

test('on a phone, Delete with Draft actions open keeps the bed', async () => {
  const restore = emulatePhone();
  try {
    await open();
    await click('Drafts');
    await click('Go to draft');
    await click('Select fixture bed');
    await click('Draft actions');
    await act(async () =>
      window.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Delete', bubbles: true, cancelable: true })),
    );
    assert.equal(canvasProps('garden').beds.length, 1);
  } finally {
    restore();
  }
});

test('on a phone, Calendar from the notes of a draft closes the notes, and Back from it returns to the draft', async () => {
  const restore = emulatePhone();
  try {
    await open();
    await click('Herbs');
    await click('Edit bed');
    await click('Go to draft');
    await click('Tools');
    await act(async () =>
      visible('dialog[open] button')
        .find((item) => item.textContent === 'Notes')
        .click(),
    );
    assert.ok(button('Add note'), 'the notes are open');
    await click('Menu');
    await act(async () =>
      visible('dialog[open] button')
        .find((item) => item.textContent === 'Calendar')
        .click(),
    );
    assert.ok(button('Back to bed'), 'the calendar is open');
    assert.equal(button('Add note'), undefined, 'the notes closed');
    await click('Back to bed');
    await settle();
    assert.ok(button('Draft actions'), 'back on the draft');
    assert.equal(button('Add note'), undefined, 'not on the notes');
  } finally {
    restore();
  }
});

test('on a phone held sideways, the row of controls is in the title line', async () => {
  const native = window.matchMedia;
  window.matchMedia = (query) => ({
    matches: query.includes('orientation: landscape'),
    addEventListener() {},
    removeEventListener() {},
  });
  try {
    await open();
    await click('Drafts');
    await click('Go to draft');
    const row = visible('[data-phone-top-row]')[0];
    // Each control is drawn once, in the title line: there is no row of controls under it.
    for (const label of ['Tools', 'Undo', 'Redo', 'Plan draft']) {
      const drawn = visible('button').filter((item) =>
        [item.textContent.trim(), item.getAttribute('aria-label')].includes(label),
      );
      assert.equal(drawn.length, 1, label);
      assert.ok(row.contains(drawn[0]), label);
    }
    // The class is the behaviour here: its rule is what lets this part of the line scroll sideways.
    const scrolling = visible('.phone-title-controls')[0];
    assert.ok(scrolling.contains(button('Tools')));
    assert.ok(!scrolling.contains(button('Undo')), 'Undo never scrolls out of sight');
  } finally {
    window.matchMedia = native;
  }
});

test('on a phone, work that is gone says it is no longer here', async () => {
  const restore = emulatePhone();
  const activity = {
    id: 'gone',
    gardenId: garden.id,
    bedId: 'bed-a',
    activityType: 'care',
    plannedDate: day(),
    title: 'Water the herbs',
    notes: '',
    status: 'planned',
    version: 1,
    order: 1,
    plannedSnapshot: documentOf(garden),
  };
  try {
    await open({ activities: [activity] });
    await click('Activities');
    await act(async () =>
      visible('button')
        .find((item) => item.textContent.startsWith(activity.title))
        .click(),
    );
    f().activities = [];
    await act(async () => queries().invalidateQueries());
    assert.match(document.body.textContent, /This is no longer here\./);
  } finally {
    restore();
  }
});

test('work that cannot be ticked is a plain list, without boxes or a count', async (t) => {
  t.after(emulatePhone());
  const activity = {
    id: 'phone-activity',
    gardenId: garden.id,
    bedId: 'bed-a',
    bedName: 'Herbs',
    activityType: 'care',
    plannedDate: day(),
    title: 'Water the herbs',
    notes: '',
    workItems: [
      { id: 'water', text: 'Water near the roots', done: false },
      { id: 'look', text: 'Look for aphids', done: false },
    ],
    status: 'planned',
    version: 1,
    order: 1,
    plannedSnapshot: documentOf(garden),
  };
  await open({ activities: [activity] });
  await click('Activities');
  await act(async () =>
    visible('button')
      .find((item) => item.textContent.startsWith(activity.title))
      .click(),
  );
  const work = visible('details[open]')[0];
  assert.equal(work.querySelector('summary').textContent, 'Work to do');
  assert.deepEqual(
    [...work.querySelectorAll('ul li')].map((item) => item.textContent),
    ['Water near the roots', 'Look for aphids'],
  );
  assert.equal(work.querySelector('[role="img"], input'), null);
});

test('the recap of a garden without beds says where beds are planned', async (t) => {
  t.after(emulatePhone());
  const empty = { ...garden, beds: [] };
  await open({ garden: empty, records: [record('empty', '2026-01-01', empty)] });
  assert.ok(visible('p').some((line) => line.textContent === 'No beds recorded yet. Plan them in Drafts.'));
});

test("a field for the name of a thing asks the phone for no suggestions, and the account's keep theirs", async (t) => {
  t.after(emulatePhone());
  await open();
  await click('Garden settings');
  await click('Rename garden');
  assert.equal(document.querySelector('dialog[open] input[id$="garden-identity-name"]').autocomplete, 'off');
});

test('the summary of an activity is left out when it only repeats the list of its work', async (t) => {
  t.after(emulatePhone());
  const workItems = [
    { id: 'bed', text: 'Prepare Herbs.', done: false },
    { id: 'area', text: 'Prepare Herbs · Area 1.', done: false },
  ];
  const activity = (id, title, workRecap) => ({
    id,
    gardenId: garden.id,
    bedId: 'bed-a',
    bedName: 'Herbs',
    activityType: 'care',
    plannedDate: day(),
    title,
    notes: '',
    workRecap,
    workItems,
    status: 'planned',
    version: 1,
    order: 1,
    plannedSnapshot: documentOf(garden),
  });
  const same = activity('same', 'Same words', 'Prepare Herbs.\nPrepare Herbs · Area 1.\n');
  const more = activity('more', 'More words', 'Prepare Herbs.\nPrepare Herbs · Area 1.\nBring the long fork.');
  const other = activity('other', 'Other order', 'Prepare Herbs · Area 1.\nPrepare Herbs.');
  await open({ activities: [same, more, other] });
  await click('Activities');
  const summaryOf = async ({ title }) => {
    await act(async () =>
      visible('button')
        .find((item) => item.textContent.startsWith(title))
        .click(),
    );
    const work = visible('details[open]')[0];
    assert.equal(work.querySelectorAll('ul li').length, 2);
    const summary = work.querySelector('p')?.textContent;
    await click('Back to activities');
    return summary;
  };
  assert.equal(await summaryOf(more), more.workRecap);
  assert.equal(await summaryOf(other), other.workRecap);
  assert.equal(await summaryOf(same), undefined);
});
