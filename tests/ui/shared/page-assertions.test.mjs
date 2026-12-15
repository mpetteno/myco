import assert from 'node:assert/strict';
import { test } from 'node:test';

import { dom } from '../../support/ui/dom.mjs';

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
