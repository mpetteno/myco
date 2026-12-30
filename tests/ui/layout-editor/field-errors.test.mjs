/*
 * A value of the bed's plan that cannot be saved: the field says why once it is left, the question
 * before going back names it, and Keep editing takes to it. Only a problem of no field stays in the
 * notice over the drawing, or inside the panel that covers it on a phone.
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { areaPlan, broadcast, rows } from '../../support/fixtures/areas.mjs';
import { straw } from '../../support/fixtures/mulch.mjs';
import { patternArea, patternPlan } from '../../support/fixtures/patterns.mjs';
import { bed } from '../../support/fixtures/planting.mjs';
import {
  act,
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

test('a distance says what is wrong once the field is left, not while it is typed', async () => {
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
  await act(async () => canvasProps().selection.onSelect(null));
  await selectArea('area-a');
  assert.equal(markedWrong('planting-plant-spacing'), true);
});

test('the density of a broadcast area says what is wrong', async () => {
  await openBed({ ...bed, areaPlan: areaPlan(broadcast()) });
  await typeIn('broadcast-density', '0');
  await leaveField();
  assert.deepEqual(fieldNotes('broadcast-density'), ['Enter a density above 0 g/m².']);
  await typeIn('broadcast-density', '2000000');
  await leaveField();
  assert.deepEqual(fieldNotes('broadcast-density'), ['Enter a sowing density above 0 and at most 1,000,000 per m².']);
});

test('the number of rows, the row distance and a border say what is wrong', async () => {
  await openRows();
  await typeIn('planting-row-count', '0');
  await leaveField();
  assert.deepEqual(fieldNotes('planting-row-count'), [
    'Enter a whole number from 1 to 1,000,000, or choose Automatic.',
  ]);
  await type('planting-row-count', '');
  await typeIn('planting-row-spacing', '');
  await leaveField();
  assert.deepEqual(fieldNotes('planting-row-spacing'), [distanceNeeded]);
  await type('planting-row-spacing', '40');
  await typeIn('plant-clearance-left', '7');
  await leaveField();
  assert.match(fieldNotes('plant-clearance-left').join(' '), /Clearances must be multiples of 5 cm, from 0 up/);
  assert.equal(document.getElementById('plant-clearance-left').closest('details').open, true);
});

test('the maximum number of plants is typed, checked and taken away', async () => {
  await openRows();
  assert.equal(currentArea().maxPlants, undefined);
  await typeIn('planting-max-plants', '3');
  await leaveField();
  assert.equal(currentArea().maxPlants, 3);
  await typeIn('planting-max-plants', '0');
  await leaveField();
  assert.deepEqual(fieldNotes('planting-max-plants'), [
    'Enter a whole number from 1 to 1,000,000, or leave the field empty.',
  ]);
  await type('planting-max-plants', '');
  assert.equal(currentArea().maxPlants, undefined);
  assert.equal(markedWrong('planting-max-plants'), false);
});

const toggleTurns = () => act(async () => document.getElementById('planting-in-turns').click());

test('an area ticked as planted in turns starts with three and says which plants go at each, and unticked it is planted at once', async () => {
  await openRows();
  await toggleTurns();
  assert.deepEqual(currentArea().succession, { turns: 3 });
  assert.match(document.body.textContent, /12 plants in 3 turns: 4, 4, 4/);
  await toggleTurns();
  assert.equal(currentArea().succession, undefined);
});

test('a single turn is refused: the number of turns is from 2 to 52', async () => {
  await openRows();
  await toggleTurns();
  await typeIn('planting-turns', '1');
  await leaveField();
  assert.deepEqual(fieldNotes('planting-turns'), ['Enter a whole number from 2 to 52.']);
});

test('the plants of an area are shared among as many turns as are typed', async () => {
  await openRows();
  await toggleTurns();
  await type('planting-turns', '5');
  assert.match(document.body.textContent, /12 plants in 5 turns: 3, 3, 2, 2, 2/);
});

test('the days between turns are refused when too many, saved when typed and taken off when the field is emptied', async () => {
  await openRows();
  await toggleTurns();
  await type('planting-turns', '5');
  await typeIn('planting-turn-days', '121');
  await leaveField();
  assert.equal(markedWrong('planting-turn-days'), true);
  await type('planting-turn-days', '10');
  assert.deepEqual(currentArea().succession, { turns: 5, intervalDays: 10 });
  await type('planting-turn-days', '');
  assert.deepEqual(currentArea().succession, { turns: 5 });
});

// An area of rows whose crop the catalogue plants in four turns, 14 days apart, ticked as planted in turns.
async function turnsOfTheCatalogue() {
  await openRows({
    prepare: (fixture) => {
      const { id } = rows().pattern.crop;
      fixture.references = {
        ...fixture.references,
        plant_guidance: [{ id, crop_id: id, cultivar_id: null, succession_turns: 4, succession_days: 14 }],
      };
    },
  });
  await toggleTurns();
}

test('turns start with the number the catalogue has for the crop', async () => {
  await turnsOfTheCatalogue();
  assert.deepEqual(currentArea().succession, { turns: 4 });
  assert.equal(document.getElementById('planting-turns').placeholder, '4');
});

test('turns are laid the other way and back, through what is typed in between', async () => {
  await turnsOfTheCatalogue();
  await click('Lay the turns the other way');
  assert.deepEqual(currentArea().succession, { turns: 4, turned: true });
  await type('planting-turns', '3');
  await type('planting-turn-days', '10');
  assert.deepEqual(currentArea().succession, { turns: 3, intervalDays: 10, turned: true });
  await click('Lay the turns the other way');
  assert.deepEqual(currentArea().succession, { turns: 3, intervalDays: 10 });
});

test('the question before going back names the area and the field, and Keep editing goes to it', async () => {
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
});

test('Keep editing opens the closed part a field is in', async () => {
  await openRows();
  await typeIn('plant-clearance-top', '7');
  await leaveField();
  document.getElementById('plant-clearance-top').closest('details').open = false;
  await click('Back to garden');
  assert.match(leaveQuestion(), /cannot be saved: Plant clearances, Top\./);
  await click('Keep editing');
  assert.equal(document.getElementById('plant-clearance-top').closest('details').open, true);
  assert.equal(document.activeElement, document.getElementById('plant-clearance-top'));
});

test('in Italian the question names the field too', async () => {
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

test('the crops of a mixture have letters in their fields, their buttons and the question', async () => {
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
});

test('a crop still to choose in a mixture is asked for under its field', async () => {
  await openRows(mixedOptions());
  await choose('row-pattern', 'alternating');
  const [, second] = currentArea().pattern.components;
  assert.deepEqual(fieldNotes(`pattern-${second.id}-crop`), ['Choose a crop.']);
});

test('rows that do not fit are told by the notice, politely', async () => {
  await openRows();
  await typeIn('planting-row-count', '60');
  await leaveField();
  assert.equal(markedWrong('planting-row-count'), false);
  assert.match(notice().textContent, /does not fit/);
  assert.equal(notice().getAttribute('role'), 'status');
  await click('Back to garden');
  assert.match(leaveQuestion(), /cannot be saved\. .*does not fit.* Fix it, or discard the changes to this bed\./);
});

test('on a phone the panel over the drawing says why the rows do not fit', async (t) => {
  t.after(emulatePhone());
  await openRows({ selectArea: false });
  await selectArea('area-a');
  await click('Edit area');
  await typeIn('planting-row-count', '60');
  const panel = document.querySelector('dialog[open]');
  assert.match(
    [...panel.querySelectorAll('[role="status"]')].map((item) => item.textContent).join(' '),
    /does not fit/,
  );
});

test('Automatic is a button, pressed while the rows are automatic', async () => {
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
});

test('the summary names the value that hides its quantities', async () => {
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

test('the bed settings mark only the fields that are wrong, with the focus on the first and the reason under each', async () => {
  await openBed();
  await click('Settings');
  await type('bed-name', ' ');
  await type('bed-length', '3');
  await click('Save bed');
  assert.deepEqual(['bed-name', 'bed-width', 'bed-length'].map(markedWrong), [true, false, true]);
  assert.equal(document.activeElement, document.getElementById('bed-name'));
  assert.match(fieldNotes('bed-length').join(' '), /Enter at least 5 cm\./);
});

test('a bed length off the grid is saved rounded, with a line that says to what', async () => {
  await openBed();
  await click('Settings');
  await type('bed-length', '183');
  await click('Save bed');
  assert.equal(document.getElementById('bed-length').value, '185');
  assert.match(document.body.textContent, /Saved\. Length rounded to 185 cm\./);
  assert.equal(canvasProps().bed.lengthCm, 185);
});

const twoAreas = () => areaPlan(rows({ widthCm: 50, rowCount: 1 }), broadcast({ id: 'area-b', xCm: 50, widthCm: 50 }));

const panelNotes = () =>
  [...document.querySelectorAll('dialog[open] [role="status"]')].map((item) => item.textContent).join(' ');

test('a value to correct in an area that is not open is named by the notice', async () => {
  await openBed({ ...bed, areaPlan: twoAreas() });
  await selectArea('area-b');
  await typeIn('broadcast-density', '0');
  await leaveField();
  assert.equal(notice().textContent, '');
  await selectArea('area-a');
  assert.equal(notice().textContent, 'Area 2 has a value that cannot be saved: Sowing density.');
  await click('Summary');
  assert.equal(notice().textContent, 'Area 2 has a value that cannot be saved: Sowing density.');
  await selectArea('area-b');
  assert.equal(notice().textContent, '', 'its field says it again');
});

test('on a phone the notice names the value once its fields are closed', async (t) => {
  t.after(emulatePhone());
  await openRows({ selectArea: false });
  await selectArea('area-a');
  await click('Edit area');
  await typeIn('planting-plant-spacing', '');
  await leaveField();
  assert.doesNotMatch(panelNotes(), /cannot be saved/);
  await click('Back to bed');
  assert.equal(notice().textContent, 'Area 1 has a value that cannot be saved: Between plants in a row.');
});

test('back to one crop from a new mixture can be saved', async () => {
  await openRows(mixedOptions());
  await choose('row-pattern', 'alternating');
  await choose('row-pattern', 'single');
  await click('Use selected crop');
  assert.ok(currentArea().rowSpacingCm > 0);
  assert.equal(notice().textContent, '');
  await type('planting-plant-spacing', '25');
  assert.equal(latestPlan().areas[0].pattern.plantSpacingCm, 25);
});

test('a mulch layer to correct opens the part it is in', async () => {
  const layer = { id: 'layer-1', material: { ...straw, estimateMode: 'bulk' }, depthCm: 5 };
  await openBed({ ...bed, areaPlan: areaPlan(rows({ mulch: [layer] })) });
  const part = () => document.getElementById('mulch-depth-layer-1').closest('details');
  assert.equal(part().open, false);
  part().open = true;
  await typeIn('mulch-depth-layer-1', '0');
  await leaveField();
  await act(async () => canvasProps().selection.onSelect(null));
  await selectArea('area-a');
  assert.equal(part().open, true);
  assert.equal(markedWrong('mulch-depth-layer-1'), true);
});

test('Keep editing asks before it drops what the bed settings hold', async () => {
  await openRows();
  await typeIn('planting-plant-spacing', '');
  await leaveField();
  await click('Settings');
  await type('bed-name', 'Kitchen herbs');
  await click('Back to garden');
  await click('Keep editing');
  assert.equal(document.getElementById('bed-name').value, 'Kitchen herbs');
  await click('Stay');
  assert.equal(document.getElementById('bed-name').value, 'Kitchen herbs');
});

test('on a phone what a copy said can be dismissed in the panel', async (t) => {
  t.after(emulatePhone());
  await openRows({ selectArea: false });
  await selectArea('area-a');
  await click('Edit area');
  await click('Copy area');
  assert.match(panelNotes(), /Copied/);
  const dismiss = [...document.querySelectorAll('dialog[open] button')].find((item) => item.textContent === 'Dismiss');
  assert.ok(dismiss, 'the panel offers Dismiss');
  await act(async () => dismiss.click());
  assert.doesNotMatch(panelNotes(), /Copied/);
});

test('the question before going back closes once the value is corrected', async () => {
  await openRows();
  await typeIn('planting-plant-spacing', '');
  await leaveField();
  await click('Back to garden');
  await typeIn('planting-plant-spacing', '30');
  const asking = () => document.querySelector('section[aria-label="Unapplied area changes"]');
  assert.equal(asking(), null);
  // Another wrong value asks again only when the person goes back.
  await typeIn('planting-plant-spacing', '');
  assert.equal(asking(), null);
});

test('a distance below 0 stays as typed', async () => {
  await openRows();
  await typeIn('planting-plant-spacing', '-5');
  assert.equal(document.getElementById('planting-plant-spacing').value, '-5');
  await leaveField();
  assert.deepEqual(fieldNotes('planting-plant-spacing'), [distanceNeeded]);
});

test('what the bed settings rounded is no longer said once a new size is typed', async () => {
  await openBed();
  await click('Settings');
  await type('bed-length', '183');
  await click('Save bed');
  await type('bed-length', '18');
  assert.doesNotMatch(document.body.textContent, /rounded to/);
});
