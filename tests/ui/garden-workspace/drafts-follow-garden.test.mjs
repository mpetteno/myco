/*
 * The open draft follows the garden: a harvest recorded in Actual state frees the same places in
 * the draft that is open, which is read again at its new version, so its editor shows them empty
 * and its next save goes through. What was recorded in the garden and found no room in the draft
 * is named in one quiet line.
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { patternArea, patternPlan } from '../../support/fixtures/patterns.mjs';
import {
  act,
  addDays,
  button,
  canvasProps,
  click,
  day,
  draft,
  editDraft,
  f,
  garden,
  move,
  open,
  record,
  submit,
  switchPage,
  visible,
} from '../../support/ui/workspace.mjs';

// One row of three plants.
const area = patternArea('single', { id: 'a', widthCm: 50, lengthCm: 100, rowCount: 1 });
const [first, second, third] = ['0:0:0', '0:0:1', '0:0:2'];
const planted = { ...garden, beds: [{ ...garden.beds[0], areaPlan: patternPlan(area) }] };
const stored = () => f().drafts[0];
const storedArea = () => stored().document.beds[0].areaPlan.areas[0];

async function harvest(position) {
  await switchPage('actualState');
  await click('Select fixture bed');
  await click('Inspect bed');
  await act(async () => canvasProps().selection.onSelect(area.id));
  await click('Select plants');
  await act(async () => canvasProps().plantSelection.onToggle({ areaId: area.id, positionId: position }));
  await click('Mark harvested');
  await submit();
}

test('a harvest frees its place in the open draft, which opens again at its new version and saves', async () => {
  await open({
    garden: planted,
    drafts: [draft('draft-a', 'Autumn', planted)],
    records: [record('current', addDays(day(), -1), planted)],
  });
  await editDraft();
  const { version } = stored();
  await harvest(second);
  assert.deepEqual(storedArea().occupiedPlantPositions, [first, third], 'the database changed the draft');
  assert.equal(stored().version, version + 1);
  await editDraft();
  if (button('Back to garden')) await click('Back to garden');
  const [shown] = canvasProps('garden').beds[0].areaPlan.areas;
  assert.deepEqual(shown.occupiedPlantPositions, [first, third], 'the editor shows the place empty');
  await move(50);
  assert.equal(f().draftWrites.at(-1).version, version + 1, 'the save starts from the version that followed');
  assert.equal(stored().version, version + 2);
  assert.deepEqual(storedArea().occupiedPlantPositions, [first, third]);
  assert.doesNotMatch(document.body.textContent, /Someone changed this/);
});

test('a draft names in one line what was recorded in the garden and has no room in it', async () => {
  const [other] = planted.beds[0].areaPlan.areas;
  const missedAreas = [
    { recorded: true, kind: 'area', bedId: 'bed-a', area: other },
    { recorded: true, kind: 'bed', name: 'North bed' },
    { recorded: true, kind: 'composter', name: 'Big bin' },
    { recorded: true, kind: 'garden' },
  ];
  await open({ drafts: [{ ...draft('draft-a', 'Autumn'), missedAreas }] });
  await editDraft();
  const line = () => visible('p').find((item) => item.textContent.startsWith('Recorded in the garden'));
  assert.match(
    line().textContent,
    /no room for it here: .*Type A.*, North bed, composter Big bin, and the size of the garden\./,
  );
  await move(50);
  assert.equal(line(), undefined, 'gone once the draft is saved');
});

test('in Italian, the line of what has no room in the draft ends its list as Italian does', async () => {
  const [other] = planted.beds[0].areaPlan.areas;
  const missedAreas = [
    { recorded: true, kind: 'area', bedId: 'bed-a', area: other },
    { recorded: true, kind: 'bed', name: 'North bed' },
    { recorded: true, kind: 'composter', name: 'Big bin' },
    { recorded: true, kind: 'garden' },
  ];
  await open({ drafts: [{ ...draft('draft-a', 'Autumn'), missedAreas }], locale: 'it' });
  await editDraft('draft-a', 'Vai alla bozza');
  const line = visible('p').find((item) => item.textContent.startsWith("Registrato nell'orto"));
  assert.match(
    line.textContent,
    /ma qui non ha posto: .*Type A.*, North bed, compostiera Big bin e le misure dell'orto\./,
  );
});
