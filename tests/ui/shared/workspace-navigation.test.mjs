/*
 * The workspace navigation every screen reads: a screen mounted with no provider above fails at
 * once, in place of quietly running with no leave prompt.
 */

import assert from 'node:assert/strict';
import { after, afterEach, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';
import { createElement as h, render } from '../../support/ui/dom.mjs';

const m = await loadModule('src/shared/navigation/workspaceNavigationContext.ts', 'workspace-navigation', {
  external: ['react', 'react-dom', 'react/jsx-runtime'],
});

after(cleanupModules);

afterEach(() => render(null));

const noProvider = { todo: 'red: a screen with no navigation above fails at once (Stage 6zl)' };

test('a screen mounted with no workspace navigation above fails at once, naming the provider', noProvider, async () => {
  let thrown = null;
  function Screen() {
    try {
      m.useWorkspaceNavigation();
    } catch (error) {
      thrown = error;
    }
    return null;
  }
  await render(h(Screen));
  assert.match(thrown?.message ?? 'nothing thrown', /WorkspaceNavigation/);
});
