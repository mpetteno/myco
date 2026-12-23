/*
 * A value of the bed's plan that cannot be saved: the field says why once it is left, the question
 * before going back names it, and Keep editing takes to it. Only a problem of no field stays in the
 * notice over the drawing, or inside the panel that covers it on a phone.
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { areaPlan, broadcast, rows } from '../../support/fixtures/areas.mjs';
import { patternArea, patternPlan } from '../../support/fixtures/patterns.mjs';
import { bed } from '../../support/fixtures/planting.mjs';
import {
  button,
  canvasProps,
  choose,
  click,
  currentArea,
  emulatePhone,
  fieldNotes,
  latestPlan,
  leaveField,
  markedWrong,
  mixedOptions,
  openBed,
  selectArea,
  type,
  typeIn,
} from '../../support/ui/layout-editor.mjs';

const distanceNeeded = 'Enter a distance above 0 cm.';

const leaveQuestion = () => document.querySelector('section[aria-label="Unapplied area changes"]').textContent;

// The notice over the drawing, which is there also with nothing to say.
const notice = () => document.querySelector('[data-testid="bed-notice"]');

const openRows = (options) => openBed({ ...bed, areaPlan: areaPlan(rows()) }, options);

test(
  'a distance says what is wrong once the field is left, not while it is typed',
  { todo: 'red: no field is marked' },
  async () => {
    await openRows();
    await typeIn('planting-plant-spacing', '');
    assert.equal(markedWrong('planting-plant-spacing'), false);
    assert.deepEqual(fieldNotes('planting-plant-spacing'), []);
    await leaveField();
    assert.equal(markedWrong('planting-plant-spacing'), true);
    assert.deepEqual(fieldNotes('planting-plant-spacing'), [distanceNeeded]);
    assert.equal(notice().textContent, '', 'the field says it, so the notice over the drawing does not');
    // Correcting it takes the mark away at once, and an area chosen again still shows what is wrong.
    await typeIn('planting-plant-spacing', '30');
    assert.equal(markedWrong('planting-plant-spacing'), false);
    await typeIn('planting-plant-spacing', '');
    await selectArea(null);
    await selectArea('area-a');
    assert.equal(markedWrong('planting-plant-spacing'), true);
  },
);

test('the density of a broadcast area says what is wrong', { todo: 'red: no field is marked' }, async () => {
  await openBed({ ...bed, areaPlan: areaPlan(broadcast()) });
  await typeIn('broadcast-density', '0');
  await leaveField();
  assert.deepEqual(fieldNotes('broadcast-density'), ['Enter a density above 0 g/m².']);
  await typeIn('broadcast-density', '2000000');
  await leaveField();
  assert.deepEqual(fieldNotes('broadcast-density'), ['Enter a sowing density above 0 and at most 1,000,000 per m².']);
});

test(
  'the number of rows, the row distance and a border say what is wrong',
  { todo: 'red: no field is marked' },
  async () => {
    await openRows();
    await typeIn('planting-row-count', '0');
    await leaveField();
    assert.deepEqual(fieldNotes('planting-row-count'), ['Enter a whole number from 1 to 20,000, or choose Automatic.']);
    await type('planting-row-count', '');
    await typeIn('planting-row-spacing', '');
    await leaveField();
    assert.deepEqual(fieldNotes('planting-row-spacing'), [distanceNeeded]);
    await type('planting-row-spacing', '40');
    await typeIn('plant-clearance-left', '7');
    await leaveField();
    assert.match(fieldNotes('plant-clearance-left').join(' '), /at least the saved crop minimum \(15 cm\)/);
    assert.equal(document.getElementById('plant-clearance-left').closest('details').open, true);
  },
);

test(
  'the question before going back names the area and the field, and Keep editing goes to it',
  { todo: 'red: the question names no field' },
  async () => {
    await openRows();
    await typeIn('planting-plant-spacing', '');
    await leaveField();
    await click('Summary');
    await click('Back to garden');
    assert.match(
      leaveQuestion(),
      /Area 1 has a value that cannot be saved: Between plants in a row\. Fix it, or discard the changes to this bed\. Your last valid plan is saved\./,
    );
    await click('Keep editing');
    assert.equal(document.activeElement, document.getElementById('planting-plant-spacing'));
    assert.equal(document.querySelector('section[aria-label="Unapplied area changes"]'), null);
  },
);

test('Keep editing opens the closed part a field is in', { todo: 'red: the question names no field' }, async () => {
  await openRows();
  await typeIn('plant-clearance-top', '');
  await leaveField();
  document.getElementById('plant-clearance-top').closest('details').open = false;
  await click('Back to garden');
  assert.match(leaveQuestion(), /cannot be saved: Plant clearances, Top\./);
  await click('Keep editing');
  assert.equal(document.getElementById('plant-clearance-top').closest('details').open, true);
  assert.equal(document.activeElement, document.getElementById('plant-clearance-top'));
});

test('in Italian the question names the field too', { todo: 'red: the question names no field' }, async () => {
  await openRows({ locale: 'it-IT' });
  await typeIn('planting-plant-spacing', '');
  await leaveField();
  assert.deepEqual(fieldNotes('planting-plant-spacing'), ['Inserisci una distanza maggiore di 0 cm.']);
  await click('Torna all’orto');
  assert.match(
    document.querySelector('section[aria-label="Modifiche alle aree non salvate"]').textContent,
    /L’area 1 ha un valore che non si può salvare: Distanza tra le piante sulla fila\. Correggilo, oppure scarta le modifiche a questa proda\. L’ultimo piano valido è salvato\./,
  );
});

test(
  'the crops of a mixture have letters in their fields, their buttons and the question',
  { todo: 'red: they are numbered' },
  async () => {
    await openBed({ ...bed, areaPlan: patternPlan(patternArea('in-row')) }, mixedOptions());
    const [, second] = currentArea().pattern.components;
    assert.match(document.body.textContent, /Crop A · \d+ plants/);
    assert.ok(button('Move crop A later'));
    assert.ok(button('Remove crop B'));
    await typeIn(`pattern-spacing-${second.id}`, '');
    await leaveField();
    assert.deepEqual(fieldNotes(`pattern-spacing-${second.id}`), [distanceNeeded]);
    await click('Back to garden');
    assert.match(leaveQuestion(), /Area 1 has a value that cannot be saved: Crop B, Between plants in a row\./);
  },
);

test(
  'a crop still to choose in a mixture is asked for under its field',
  { todo: 'red: no field is marked' },
  async () => {
    await openRows(mixedOptions());
    await choose('row-pattern', 'alternating');
    const [, second] = currentArea().pattern.components;
    assert.deepEqual(fieldNotes(`pattern-${second.id}-crop`), ['Choose a crop.']);
  },
);

test('rows that do not fit are told by the notice, politely', { todo: 'red: the notice interrupts' }, async () => {
  await openRows();
  await typeIn('planting-row-count', '60');
  await leaveField();
  assert.equal(markedWrong('planting-row-count'), false);
  assert.match(notice().textContent, /does not fit/);
  assert.equal(notice().getAttribute('role'), 'status');
  await click('Back to garden');
  assert.match(leaveQuestion(), /cannot be saved\. .*does not fit.* Fix it, or discard the changes to this bed\./);
});

test(
  'on a phone the panel over the drawing says why the rows do not fit',
  { todo: 'red: the reason is behind the panel' },
  async (t) => {
    t.after(emulatePhone());
    await openRows({ selectArea: false });
    await selectArea('area-a');
    await click('Edit selected area');
    await typeIn('planting-row-count', '60');
    const panel = document.querySelector('dialog[open]');
    assert.match(
      [...panel.querySelectorAll('[role="status"]')].map((item) => item.textContent).join(' '),
      /does not fit/,
    );
  },
);

test(
  'Automatic is a button, pressed while the rows are automatic',
  { todo: 'red: Reset goes back to 2 rows' },
  async () => {
    await openRows();
    assert.equal(button('Automatic').getAttribute('aria-pressed'), 'false');
    assert.equal(button('Reset number of rows'), undefined);
    await click('Automatic');
    assert.equal(button('Automatic').getAttribute('aria-pressed'), 'true');
    assert.equal(latestPlan().areas[0].rowCount, null);
    assert.equal(document.getElementById('planting-row-count').value, '');
    // Pressed again, the rows that fit now become a number to change.
    await click('Automatic');
    assert.equal(button('Automatic').getAttribute('aria-pressed'), 'false');
    assert.equal(latestPlan().areas[0].rowCount, 2);
  },
);

test('the summary names the value that hides its quantities', { todo: 'red: it says highlighted fields' }, async () => {
  await openRows();
  await typeIn('planting-plant-spacing', '');
  await leaveField();
  await click('Summary');
  assert.match(
    document.body.textContent,
    /Area quantities are unavailable until a value of area 1 is fixed: Between plants in a row\./,
  );
  assert.doesNotMatch(document.body.textContent, /highlighted/);
});

test(
  'the bed settings mark only the field that is wrong, and say what they rounded',
  { todo: 'red: one message for all' },
  async () => {
    await openBed();
    await click('Settings');
    await type('bed-name', ' ');
    await type('bed-length', '3');
    await click('Save bed');
    assert.deepEqual(['bed-name', 'bed-width', 'bed-length'].map(markedWrong), [true, false, true]);
    assert.equal(document.activeElement, document.getElementById('bed-name'));
    assert.match(fieldNotes('bed-length').join(' '), /Enter at least 5 cm\./);
    await type('bed-name', 'Herbs');
    await type('bed-length', '183');
    await click('Save bed');
    assert.equal(document.getElementById('bed-length').value, '185');
    assert.match(document.body.textContent, /Saved\. Length rounded to 185 cm\./);
    assert.equal(canvasProps().bed.lengthCm, 185);
  },
);
