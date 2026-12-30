import assert from 'node:assert/strict';
import { test } from 'node:test';

import { act, createElement, dom, drawnMarks, render } from '../../support/ui/dom.mjs';

const button = (label) => {
  const element = dom.window.document.createElement('button');
  element.textContent = label;
  return element;
};

test('a failed comparison of a page element names the element instead of diffing the page', () => {
  assert.throws(() => assert.equal(button('Plan sowing'), undefined), {
    message: 'equal: <button "Plan sowing">, expected undefined',
  });
});

test('a failed comparison of a list of page elements names each element', () => {
  assert.throws(() => assert.deepEqual([button('Save'), button('Undo')], []), {
    message: 'deepEqual: [<button "Save">, <button "Undo">], expected []',
  });
});

test('comparisons of page elements still pass and fail as before', () => {
  const save = button('Save');
  assert.equal(save, save);
  assert.notEqual(save, button('Save'));
  assert.deepEqual([save], [save]);
  assert.throws(() => assert.notEqual(save, save), {
    message: 'notEqual: <button "Save">, expected not <button "Save">',
  });
});

test('the page is watched for the mark of the area numbers: in its words, in what is read out and in a field', async () => {
  const mark = '{#}';
  await render(
    createElement(
      'form',
      null,
      createElement('p', null, `Mulch · Areas ${mark}`),
      createElement('button', { type: 'button', 'aria-label': `Undo Mulch · Area ${mark}` }, 'Undo'),
      createElement('input', { 'aria-label': 'Title', defaultValue: 'Mulch · Area 2' }),
    ),
  );
  assert.deepEqual(drawnMarks(), [`text: Mulch · Areas ${mark}`, `button aria-label: Undo Mulch · Area ${mark}`]);
  assert.deepEqual(drawnMarks(), [], 'asking empties the list');

  const field = dom.window.document.querySelector('input');
  await act(async () => {
    field.value = `Mulch · Area ${mark}`;
  });
  assert.deepEqual(drawnMarks(), [`input value: Mulch · Area ${mark}`]);

  await render(createElement('p', null, 'Mulch · Areas 2–4'));
  assert.deepEqual(drawnMarks(), [], 'a text with its numbers is not a mark');
});
