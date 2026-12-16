/*
 * The kit's fields: what they pass to the browser's control, and the hint and the error each
 * draws under itself and is described by.
 */

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { JSDOM } from 'jsdom';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

import { cleanupModules, loadModule } from '../../support/loader.mjs';

const fields = await loadModule('tests/ui/shared/fields-modules.ts', 'fields', {
  external: ['react', 'react/jsx-runtime'],
});

const { TextField } = fields;

const renderField = (props) => renderToStaticMarkup(createElement(TextField, props));

// The field of `kind` drawn with `props`, as a document to look into.
function drawn(kind, props) {
  const markup = renderToStaticMarkup(createElement(fields[kind], { id: 'field', label: 'Name', ...props }));
  return new JSDOM(markup).window.document;
}

// The texts the control of `page` is described by, in the order it names them.
const descriptions = (page) =>
  (page.getElementById('field').getAttribute('aria-describedby') ?? '')
    .split(' ')
    .filter(Boolean)
    .map((id) => page.getElementById(id)?.textContent);

const kinds = ['TextField', 'NumberField', 'SelectField', 'TextAreaField'];

after(cleanupModules);

test('shared fields preserve password/email types and password-manager attributes', () => {
  const password = renderField({
    id: 'password',
    label: 'Password',
    type: 'password',
    autoComplete: 'current-password',
  });
  assert.match(password, /type="password"/);
  assert.match(password, /autoComplete="current-password"/);
  assert.match(renderField({ id: 'email', label: 'Email', type: 'email' }), /type="email"/);
  assert.match(renderField({ id: 'name', label: 'Name' }), /type="text"/);
});

test('a field given an error is aria-invalid and described by the error text', () => {
  for (const kind of kinds) {
    const page = drawn(kind, { error: 'Too short' });
    assert.equal(page.getElementById('field').getAttribute('aria-invalid'), 'true', kind);
    assert.deepEqual(descriptions(page), ['Too short'], kind);
  }
});

test('a field given a hint is described by it, and by its error after it', () => {
  for (const kind of kinds) {
    assert.deepEqual(descriptions(drawn(kind, { hint: 'As on the gate' })), ['As on the gate'], kind);
    const both = drawn(kind, { hint: 'As on the gate', error: 'Too short' });
    assert.deepEqual(descriptions(both), ['As on the gate', 'Too short'], kind);
  }
});

test('a field without a hint or an error names no description and is not marked invalid', () => {
  for (const kind of kinds) {
    const control = drawn(kind, {}).getElementById('field');
    assert.equal(control.hasAttribute('aria-describedby'), false, kind);
    assert.equal(control.hasAttribute('aria-invalid'), false, kind);
  }
});

test('a field keeps the description and the invalid mark its caller gives', () => {
  for (const kind of kinds) {
    const page = drawn(kind, { 'aria-describedby': 'help', 'aria-invalid': true, hint: 'As on the gate' });
    const control = page.getElementById('field');
    assert.equal(control.getAttribute('aria-describedby'), 'help field-hint', kind);
    assert.equal(control.getAttribute('aria-invalid'), 'true', kind);
  }
});

test('the hint and the error of a field are not part of its label', () => {
  for (const kind of kinds) {
    const page = drawn(kind, { hint: 'As on the gate', error: 'Too short', unit: '' });
    assert.equal(page.querySelector('label').textContent.trim(), 'Name', kind);
    assert.equal(page.querySelector('label').control, page.getElementById('field'), kind);
  }
});

test(
  "a control written without a field component has a field's box: 16 px text and the focus ring",
  { todo: 'red: the plain input class has 14 px text and no focus ring (Stage 5)' },
  async () => {
    const { plainInput } = await loadModule('src/shared/ui/classNames.ts', 'class-names');
    const classes = plainInput.split(' ');
    assert.ok(!classes.includes('text-sm') && classes.includes('text-base'), 'smaller text makes an iPhone zoom in');
    assert.ok(classes.includes('focus-visible:ring-2'));
  },
);
