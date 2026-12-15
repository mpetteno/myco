/*
 * The Back registry: of the Back actions registered on a page, the one with the highest
 * priority shows, and among equal priorities the one registered first last.
 */

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';
import { act, createElement as h, render } from '../../support/ui/dom.mjs';

const { PageBackScope, usePageBackAction, usePageBackRegistry } = await loadModule(
  'tests/ui/shared/page-back-modules.ts',
  'page-back',
  { external: ['react', 'react-dom', 'react/jsx-runtime'] },
);

after(cleanupModules);

function Action({ label }) {
  usePageBackAction({ label, onClick() {} });
  return null;
}

function Host({ pageLabel, detail }) {
  const { back, register } = usePageBackRegistry();
  return h(
    PageBackScope,
    { register },
    h('output', null, back?.label ?? ''),
    h(Action, { label: pageLabel }),
    detail && h(Action, { label: 'Back to detail list' }),
  );
}

test(
  'a page whose Back label changes does not take Back from a nested detail of equal priority',
  { todo: 'red: equal priorities are ordered by their last change (Stage 2)' },
  async () => {
    const shown = () => document.querySelector('output').textContent;
    await render(h(Host, { pageLabel: 'Back to garden' }));
    assert.equal(shown(), 'Back to garden');
    await act(async () => render(h(Host, { pageLabel: 'Back to garden', detail: true })));
    assert.equal(shown(), 'Back to detail list');
    await act(async () => render(h(Host, { pageLabel: 'Back to bed', detail: true })));
    assert.equal(shown(), 'Back to detail list');
    await act(async () => render(h(Host, { pageLabel: 'Back to bed' })));
    assert.equal(shown(), 'Back to bed');
  },
);
