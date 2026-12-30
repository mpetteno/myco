/*
 * The column of tools beside the bed's drawing on a screen too low for all of them, as a phone's:
 * an arrow at an end of the column says that it goes on that way.
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { bed } from '../../support/fixtures/planting.mjs';
import { act, button, emulatePhone, openBed } from '../../support/ui/layout-editor.mjs';

const column = () => document.querySelector('[data-canvas-sidebar="bed"]');

// The arrows at the top and at the bottom of the column: decoration a screen reader does not hear.
const arrows = () => {
  const [above, below] = [...column().children].filter((part) => part.getAttribute('aria-hidden') === 'true');
  return { above: !above.hidden, below: !below.hidden };
};

// The bed editor on a phone whose column of tools has a place of 418 px. jsdom lays nothing out, so
// `then` gives the column's height (`laidOut`) and how far it is scrolled (`scrolledTo`), and the
// page is told of each as a browser tells it.
async function onPhone(t, then) {
  const observers = [];
  const ResizeObserver = globalThis.ResizeObserver;
  globalThis.ResizeObserver = class {
    constructor(changed) {
      observers.push(changed);
    }
    observe() {}
    disconnect() {}
  };
  const restore = emulatePhone();
  t.after(() => {
    restore();
    globalThis.ResizeObserver = ResizeObserver;
  });
  await openBed(bed);
  const laidOut = async (heightPx) => {
    Object.defineProperties(column(), {
      clientHeight: { configurable: true, value: 418 },
      scrollHeight: { configurable: true, value: heightPx },
    });
    await act(async () => observers.forEach((changed) => changed([])));
  };
  const scrolledTo = async (scrolledPx) => {
    column().scrollTop = scrolledPx;
    await act(async () => column().dispatchEvent(new window.Event('scroll')));
  };
  await then({ laidOut, scrolledTo });
}

test('on a phone, a column of tools too tall for its place shows an arrow at its bottom', async (t) => {
  await onPhone(t, async ({ laidOut }) => {
    assert.deepEqual(arrows(), { above: false, below: false }, 'none before the column is measured');
    await laidOut(597);
    assert.deepEqual(arrows(), { above: false, below: true });
    assert.ok(button('Settings'), 'the last tool is still in the column');
  });
});

test('scrolled, the column shows an arrow at each end that has more, and none at the end it reached', async (t) => {
  await onPhone(t, async ({ laidOut, scrolledTo }) => {
    await laidOut(597);
    await scrolledTo(60);
    assert.deepEqual(arrows(), { above: true, below: true });
    await scrolledTo(179);
    assert.deepEqual(arrows(), { above: true, below: false });
    await scrolledTo(0);
    assert.deepEqual(arrows(), { above: false, below: true });
  });
});

test('a column that fits its place shows no arrow', async (t) => {
  await onPhone(t, async ({ laidOut }) => {
    await laidOut(418);
    assert.deepEqual(arrows(), { above: false, below: false });
  });
});

test('the arrows are decoration: no name, no role, and no press of their own', async (t) => {
  await onPhone(t, async ({ laidOut }) => {
    await laidOut(597);
    const signs = [...column().children].filter((part) => part.getAttribute('aria-hidden') === 'true');
    assert.equal(signs.length, 2);
    for (const sign of signs) {
      assert.equal(sign.querySelector('button, a, [role], [aria-label], [tabindex]'), null);
      assert.equal(sign.textContent, '');
    }
  });
});
