/*
 * The mark a saved text holds for the numbers of its work's areas: how a text is shown with the
 * numbers in its place, and what is saved of a text a person was shown and may have changed.
 */

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';

const { withAreaNumbers, shownTexts, typedTexts } = await loadModule('src/domain/activities/areaMark.ts', 'area-mark');
after(cleanupModules);

const line = (id, text) => ({ id, text, done: false });

const saved = {
  title: 'Mulch · Tomato · Area {#}',
  workRecap: '',
  workItems: [
    line('auto:mulch', 'Lay 5 cm of straw on Bed 1 · Area {#}.'),
    line('edited:water', 'Water Area 3 well first.'),
    line('own', 'Ask for the straw.'),
  ],
};

test('a saved text is shown with the numbers of its areas wherever it holds their mark', () => {
  assert.equal(withAreaNumbers('Mulch · Tomato · Area {#}', '3'), 'Mulch · Tomato · Area 3');
  assert.equal(withAreaNumbers('Mulch · Areas {#} · Layer 1', '2–4, 6'), 'Mulch · Areas 2–4, 6 · Layer 1');
  assert.equal(withAreaNumbers('Area {#}, then Area {#} again', '1'), 'Area 1, then Area 1 again');
  assert.equal(withAreaNumbers('Weeding', '3'), 'Weeding', 'a text without a mark is shown as it is');
});

test('a mark never shows: work that names no area shows nothing in its place', () => {
  assert.equal(withAreaNumbers('A title a person typed: {#}', undefined), 'A title a person typed: ');
  assert.equal(withAreaNumbers('{#}', undefined), '');
});

test('the texts of a work are shown together, each with the numbers, and nothing else of it changes', () => {
  const shown = shownTexts({ ...saved, notes: 'Keep {#} as typed', plannedDate: '2026-05-01' }, '3');

  assert.equal(shown.title, 'Mulch · Tomato · Area 3');
  assert.deepEqual(
    shown.workItems.map(({ text }) => text),
    ['Lay 5 cm of straw on Bed 1 · Area 3.', 'Water Area 3 well first.', 'Ask for the straw.'],
  );
  assert.equal(shown.workRecap, '');
  assert.equal(shown.notes, 'Keep {#} as typed', "notes are a person's own words");
  assert.equal(shown.plannedDate, '2026-05-01');
  assert.deepEqual(
    shownTexts({ notes: 'No texts' }, '3'),
    { notes: 'No texts' },
    'a text it does not have is not made up',
  );
});

test('a text a person left as it was shown is saved as it was written, with its mark', () => {
  const typed = typedTexts(shownTexts(saved, '3'), '3', [saved]);

  assert.deepEqual(typed, saved);
});

test('a text a person changed is saved as they typed it, and the others keep their mark', () => {
  const shown = shownTexts(saved, '3');
  const changed = {
    ...shown,
    title: 'Mulch the tomatoes of Area 3',
    workItems: [line('auto:mulch', 'Lay 8 cm of straw on Bed 1 · Area 3.'), ...shown.workItems.slice(1)],
  };

  const typed = typedTexts(changed, '3', [saved]);

  assert.equal(typed.title, 'Mulch the tomatoes of Area 3');
  assert.deepEqual(
    typed.workItems.map(({ text }) => text),
    ['Lay 8 cm of straw on Bed 1 · Area 3.', 'Water Area 3 well first.', 'Ask for the straw.'],
  );
});

test('a text typed back to what the plan writes now takes its mark again', () => {
  const plain = { title: 'Mulch · Tomato · Area 3', workItems: [line('auto:mulch', 'Lay straw on Area 3.')] };
  const planned = { title: 'Mulch · Tomato · Area {#}', workItems: [line('auto:mulch', 'Lay straw on Area {#}.')] };

  const typed = typedTexts({ title: ' Mulch · Tomato · Area 3 ', workItems: plain.workItems }, '3', [plain, planned]);

  assert.equal(typed.title, 'Mulch · Tomato · Area {#}', 'though the saved text reads the same without it');
  assert.deepEqual(typed.workItems, planned.workItems);
  assert.deepEqual(typedTexts({ title: 'Mulch · Tomato · Area 3' }, '3', [{ title: 'Other' }, planned]), {
    title: 'Mulch · Tomato · Area {#}',
  });
  assert.deepEqual(
    typedTexts({ workItems: [line('auto:mulch', 'Lay straw on Area 3.')] }, '3', [{}, planned]).workItems,
    planned.workItems,
  );
  assert.deepEqual(
    typedTexts({ workItems: [line('own', 'Lay straw on Area 3.')] }, '3', [planned]).workItems,
    [line('own', 'Lay straw on Area 3.')],
    "a line is known by its id: another one that reads the same is a person's own",
  );
});

test('a mark a person types is saved as typed, and is shown with the numbers like any other', () => {
  const typed = typedTexts({ title: 'Mulch {#} today' }, '3', [saved]);

  assert.equal(typed.title, 'Mulch {#} today');
  assert.equal(withAreaNumbers(typed.title, '3'), 'Mulch 3 today');
});
