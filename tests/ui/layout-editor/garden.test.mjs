import assert from 'node:assert/strict';
import { test } from 'node:test';

import { areaPlan, rows } from '../../support/fixtures/areas.mjs';
import { straw } from '../../support/fixtures/mulch.mjs';
import { bed } from '../../support/fixtures/planting.mjs';
import {
  canvasProps,
  GardenPage,
  WorkspaceNavigation,
  act,
  button,
  click,
  createElement,
  createRoot,
  openBed,
  root,
  setRoot,
  type,
  useWorkspaceNavigation,
  deselectBed,
  openGardenSettings,
} from '../../support/ui/layout-editor.mjs';

test('Edit garden groups sharing, rename and size while More no longer contains those actions or the duplicate bed editor', async () => {
  await openBed();
  await click('Back to garden');
  await click('More bed actions');
  const more = document.querySelector('dialog');
  assert.ok(more);
  assert.ok(!more.textContent.includes('Edit and plan selected bed'));
  for (const label of ['Share garden', 'Rename garden', 'Garden size'])
    assert.ok(![...more.querySelectorAll('button')].some((item) => item.textContent === label));
  assert.ok(!more.textContent.includes('Plant catalogue'));
  assert.ok(!more.textContent.includes('Mulch catalogue'));
  assert.ok(!more.textContent.includes('Your gardens'));
  assert.ok(more.textContent.includes('Copy bed'));
  assert.ok(!more.textContent.includes('Help'));
  assert.ok(!more.textContent.includes('Account'));
  await click('Close');
  await deselectBed();
  await openGardenSettings();
  const edit = document.querySelector('dialog');
  for (const label of ['Share garden', 'Rename garden', 'Garden size'])
    assert.ok([...edit.querySelectorAll('button')].some((item) => item.textContent === label));
  await click('Rename garden');
  await type('garden-name', 'Woodland garden');
  await click('Save name');
  assert.equal(globalThis.__fixture.saves.at(-1).name, 'Woodland garden');
  await openGardenSettings();
  await click('Garden size');
  await type('garden-width', '600');
  await click('Update garden');
  assert.equal(globalThis.__fixture.saves.at(-1).dimensions.widthCm, 600);
});

test('garden deletion undo preserves a complete bed and queues restoration behind a pending delete save', async () => {
  await openBed({ ...bed, areaPlan: areaPlan(rows({ mulch: [{ id: 'layer-a', material: straw }] })) });
  await click('Back to garden');
  const original = structuredClone(canvasProps('garden').beds[0]);
  let release;
  globalThis.__fixture.save = () =>
    new Promise((resolve) => {
      release = resolve;
    });
  await act(async () =>
    window.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Delete', bubbles: true, cancelable: true })),
  );
  assert.equal(canvasProps('garden').beds.length, 0);
  await click('Undo');
  assert.deepEqual(canvasProps('garden').beds[0], original);
  globalThis.__fixture.save = async () => {};
  await act(async () => release());
  assert.deepEqual(globalThis.__fixture.saves.at(-1).beds[0], original);
  assert.equal(button('Undo').disabled, true, 'undo stays in the header without changing layout when exhausted');
});

test('selecting a garden bed swaps the sidebar tools and keeps inspection in the footer', async () => {
  await openBed();
  await click('Back to garden');
  await deselectBed();
  const footer = document.querySelector('footer');
  const canvasButton = button('Select fixture bed');
  const rail = button('Add bed').parentElement.parentElement;
  assert.deepEqual(
    [...rail.querySelectorAll('button')].map((item) => item.getAttribute('aria-label')),
    ['Add bed', 'Paste bed'],
  );
  assert.deepEqual(
    [...footer.querySelectorAll('button')].map((item) => item.textContent),
    ['Summary', 'More'],
  );
  const row = footer.firstElementChild;
  assert.equal(button('Resize bed'), undefined);
  await click('Select fixture bed');
  assert.equal(document.querySelector('footer'), footer);
  assert.equal(footer.firstElementChild, row);
  assert.equal(row.children.length, 1);
  assert.equal(document.querySelector('dialog'), null);
  assert.equal(button('Resize bed').disabled, false);
  assert.deepEqual(
    [...rail.querySelectorAll('button')].map((item) => item.getAttribute('aria-label')),
    ['Edit bed', 'Resize bed', 'More bed actions'],
  );
  assert.deepEqual(
    [...footer.querySelectorAll('button')].map((item) => item.textContent),
    ['Bed summary'],
  );
  assert.equal(button('Select fixture bed'), canvasButton);
  assert.equal(document.querySelector('[data-testid="bed-canvas"]'), null);
  await deselectBed();
  assert.equal(footer.firstElementChild, row);
  assert.ok(button('Summary'));
});

test('bed selection needs explicit Resize and a newly created bed starts resizing', async () => {
  await openBed();
  await click('Back to garden');
  assert.equal(canvasProps('garden').mode.resizing, false);
  await click('Resize bed');
  assert.equal(canvasProps('garden').mode.resizing, true);
  await click('Done resizing');
  assert.equal(canvasProps('garden').mode.resizing, false);
  await deselectBed();
  await click('Add bed');
  await type('bed-name', 'New bed');
  await type('bed-width', '50');
  await type('bed-length', '50');
  const submit = document.querySelector('#garden-add-bed button[type="submit"]');
  assert.ok(submit);
  assert.ok(submit.closest('aside'));
  assert.equal(document.querySelector('dialog'), null);
  await act(async () => submit.click());
  assert.equal(canvasProps('garden').mode.resizing, true);
  assert.equal(
    canvasProps('garden').beds.find((item) => item.id === canvasProps('garden').selection.selectedId).name,
    'New bed',
  );
  await click('Undo');
  assert.equal(canvasProps('garden').mode.resizing, false);
  assert.equal(canvasProps('garden').beds.length, 1);
  await click('Redo');
  assert.equal(canvasProps('garden').mode.resizing, false);
  assert.equal(canvasProps('garden').beds.length, 2);
});

test('garden saves stay quiet and errors clear after a successful retry', async () => {
  await openBed();
  await click('Back to garden');
  const selector = document.querySelector('button[title="Choose garden"]');
  const status = () => [...document.querySelectorAll('[role="status"]')].find((item) => item.textContent === 'Saving…');
  assert.equal(status(), undefined);
  assert.ok(!document.body.textContent.includes('Saved'));
  let finish;
  globalThis.__fixture.save = () =>
    new Promise((resolve) => {
      finish = resolve;
    });
  await act(async () => canvasProps('garden').handlers.onMoveBed(bed.id, { xCm: 50, yCm: 0 }));
  assert.equal(status(), undefined);
  assert.ok(!selector.textContent.includes('Saving'));
  assert.equal(document.querySelector('button[title="Choose garden"]'), selector);
  await act(async () => finish());
  assert.equal(status(), undefined);
  assert.ok(!document.body.textContent.includes('Saved'));
  globalThis.__fixture.failing('saveGarden', Error('Offline fixture'));
  await act(async () => canvasProps('garden').handlers.onMoveBed(bed.id, { xCm: 75, yCm: 0 }));
  const error = document.querySelector('[role="alert"]');
  assert.match(error.textContent, /current changes are not saved/);
  assert.equal(error.closest('header'), null);
  assert.ok(!selector.textContent.includes('not saved'));
  assert.equal(status(), undefined);
  globalThis.__fixture.save = async () => {};
  await click('Retry save');
  assert.equal(document.querySelector('[role="alert"]'), null);
  assert.equal(status(), undefined);
  assert.ok(!document.body.textContent.includes('Saved'));
  assert.equal(globalThis.__fixture.saves.at(-1).beds[0].xCm, 75);
});

test('garden resizing updates all areas atomically, preserves minimum rows and restores complete snapshots with Undo/Redo', async () => {
  const original = {
    ...bed,
    areaPlan: areaPlan(
      rows({ widthCm: 50, mulch: [{ id: 'layer', material: straw }] }),
      rows({ id: 'second', xCm: 50, widthCm: 50 }),
    ),
  };
  await openBed(original);
  await click('Back to garden');
  await act(async () => canvasProps('garden').handlers.onResizeBed(bed.id, { ...bed, widthCm: 80, lengthCm: 100 }));
  const resized = structuredClone(globalThis.__fixture.saves.at(-1).beds[0]);
  assert.equal(globalThis.__fixture.saves.length, 1);
  assert.deepEqual(
    resized.areaPlan.areas.map((a) => [a.xCm, a.widthCm, a.lengthCm, a.rowCount]),
    [
      [0, 40, 100, 2],
      [40, 40, 100, 2],
    ],
  );
  assert.deepEqual(resized.areaPlan.areas[0].mulch, original.areaPlan.areas[0].mulch);
  await click('Undo');
  assert.deepEqual(canvasProps('garden').beds[0], original);
  await click('Redo');
  assert.deepEqual(canvasProps('garden').beds[0], resized);
  const writes = globalThis.__fixture.saves.length;
  await act(async () => canvasProps('garden').handlers.onResizeBed(bed.id, { ...bed, widthCm: 60, lengthCm: 100 }));
  assert.equal(globalThis.__fixture.saves.length, writes);
  assert.deepEqual(canvasProps('garden').beds[0], resized);
  assert.equal(globalThis.__fixture.historyEvents?.length ?? 0, 0);
});

test('garden and bed actions stay separate and general Help/Account live in the top-right Menu', async () => {
  await openBed();
  await click('Back to garden');
  await deselectBed();
  const toolbar = () => [...document.querySelectorAll('footer button')].map((b) => b.textContent);
  assert.deepEqual(toolbar(), ['Summary', 'More']);
  await click('More');
  let dialog = document.querySelector('dialog');
  assert.ok(button('Garden settings'));
  assert.ok(button('Paste bed'));
  assert.equal(dialog.contains(button('Paste bed')), false);
  assert.equal(button('Copy bed'), undefined);
  assert.ok(!dialog.textContent.includes('Help'));
  assert.ok(!dialog.textContent.includes('Account'));
  await click('Close');
  await click('Select fixture bed');
  assert.deepEqual(toolbar(), ['Bed summary']);
  await click('More bed actions');
  dialog = document.querySelector('dialog');
  assert.ok(button('Copy bed'));
  assert.ok(button('Delete bed'));
  assert.equal(button('Garden settings'), undefined);
  assert.equal(button('Paste bed'), undefined);
  await click('Close');
  await click('App menu');
  assert.ok(button('Help'));
  assert.ok(button('Account'));
  assert.equal(button('Copy bed'), undefined);
  assert.equal(document.querySelectorAll('dialog button[aria-label^="Switch to"]').length, 0);
  assert.ok(document.querySelector('header[data-page-header] button[aria-label^="Switch to"]'));
  const menu = button('App menu');
  await click('Help');
  assert.equal(document.querySelector('dialog'), null);
  assert.equal(document.activeElement, document.querySelector('[data-workspace-screen="help"] h1'));
  assert.equal(document.activeElement.textContent, 'How to use Myco');
  assert.ok(menu.closest('[inert]'));
  await act(async () =>
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', bubbles: true, cancelable: true })),
  );
  assert.equal(canvasProps('garden').beds.length, 1);
  await click('Back to previous screen');
  assert.equal(document.activeElement, menu);
  assert.equal(menu.closest('[inert]'), null);
  await click('More bed actions');
  await click('Copy bed');
  await deselectBed();
  await click('Paste bed');
  assert.equal(canvasProps('garden').beds.length, 2);
  assert.match(document.querySelector('[role="status"]').textContent, /Added/);
});

test('global Account checks protect an invalid bed draft and wait for the garden save queue', async () => {
  await openBed();
  await act(async () => root.unmount());
  function Probe() {
    globalThis.__signOutCheck = useWorkspaceNavigation().beforeSignOut;
    return null;
  }
  setRoot(createRoot(document.getElementById('root')));
  const garden = {
    id: 'garden-a',
    ownerId: 'owner-a',
    name: 'Garden',
    dimensions: { widthCm: 500, lengthCm: 500 },
    beds: [bed],
    version: 1,
    updatedAt: '2026-01-01',
  };
  await act(async () =>
    root.render(
      createElement(
        WorkspaceNavigation,
        { destination: 'gardens', user: { id: 'owner-a' }, onNavigate() {} },
        createElement(Probe),
        createElement(GardenPage, {
          user: { id: 'owner-a' },
          garden,
          pickerOpen: false,
          actions: {
            onSaved() {},
            onChooseGardens() {},
            onReload: async () => {},
            onDiscardChanges() {},
          },
        }),
      ),
    ),
  );
  await click('Select fixture bed');
  await click('Edit bed');
  await click('Add area');
  await type('planting-plant-spacing', '');
  assert.match(await globalThis.__signOutCheck(), /Complete or discard/);
  await type('planting-plant-spacing', '30');
  await click('Back to garden');
  let finish;
  globalThis.__fixture.save = () =>
    new Promise((resolve) => {
      finish = resolve;
    });
  await act(async () => canvasProps('garden').handlers.onMoveBed(bed.id, { xCm: 50, yCm: 0 }));
  let finished = false;
  const checking = globalThis.__signOutCheck().then((value) => {
    finished = true;
    return value;
  });
  await Promise.resolve();
  assert.equal(finished, false);
  await act(async () => finish());
  assert.equal(await checking, null);
});

test('garden deletion confirms the named garden, supports cancellation, blocks duplicate requests and retains failures', async () => {
  let calls = 0,
    finish;
  await openBed(bed, {
    onDeleteGarden: async (current) => {
      calls++;
      assert.equal(current.id, 'garden-a');
      await new Promise((resolve, reject) => {
        finish = { resolve, reject };
      });
    },
  });
  await click('Back to garden');
  await deselectBed();
  await click('More');
  await click('Delete garden');
  assert.equal(calls, 0);
  assert.match(document.querySelector('dialog h2').textContent, /Delete “Garden”/);
  await click('Keep garden');
  assert.equal(calls, 0);
  await click('More');
  await click('Delete garden');
  await click('Delete garden');
  assert.equal(calls, 1);
  assert.equal(button('Close').disabled, true);
  assert.equal(button('Keep garden').disabled, true);
  await act(async () => button('Deleting…').click());
  assert.equal(calls, 1);
  await act(async () => finish.reject(Error('Network failed')));
  assert.match(document.querySelector('[role="alert"]').textContent, /Check your connection/);
  assert.equal(button('Close').disabled, false);
  await click('Delete garden');
  assert.equal(calls, 2);
  await act(async () => finish.resolve());
});

test('garden deletion waits for saves and passes the latest revision; shared editors cannot delete', async () => {
  let finish, deleted;
  await openBed(bed, {
    onDeleteGarden: async (current) => {
      deleted = current;
    },
  });
  await click('Back to garden');
  await deselectBed();
  globalThis.__fixture.save = () =>
    new Promise((resolve) => {
      finish = resolve;
    });
  await act(async () => canvasProps('garden').handlers.onMoveBed(bed.id, { xCm: 50, yCm: 0 }));
  await click('More');
  await click('Delete garden');
  await click('Delete garden');
  assert.equal(deleted, undefined);
  await act(async () => finish());
  assert.equal(deleted.version, 2);
  assert.equal(deleted.beds[0].xCm, 50);
  await click('Close');
  await act(async () => root.unmount());
  setRoot(null);
  await openBed(bed, {
    onDeleteGarden: async () => {
      throw Error('unexpected');
    },
  });
  // The owner identity comes from the garden document; render the actual page as a shared editor.
  await act(async () => root.unmount());
  setRoot(createRoot(document.getElementById('root')));
  await act(async () =>
    root.render(
      createElement(GardenPage, {
        user: { id: 'editor' },
        garden: {
          id: 'garden-a',
          ownerId: 'owner-a',
          name: 'Shared',
          dimensions: { widthCm: 500, lengthCm: 500 },
          beds: [bed],
          version: 1,
          updatedAt: '2026-01-01',
        },
        pickerOpen: false,
        actions: {
          onSaved() {},
          onChooseGardens() {},
          onReload: async () => {},
          onDiscardChanges() {},
          onDeleteGarden: async () => {
            throw Error('unexpected');
          },
        },
      }),
    ),
  );
  await click('More');
  assert.equal(button('Delete garden'), undefined);
});

test('garden navigation controls focus the selection without writes and switch Pan and Resize modes exclusively', async () => {
  await openBed();
  await click('Back to garden');
  const writes = globalThis.__fixture.saves.length;
  await click('Focus bed');
  assert.deepEqual(canvasProps('garden').camera.command, { action: 'focus', targetId: bed.id, revision: 1 });
  await click('Zoom in');
  assert.equal(canvasProps('garden').camera.command.action, 'zoom-in');
  await click('Zoom out');
  assert.equal(canvasProps('garden').camera.command.action, 'zoom-out');
  await click('Resize bed');
  assert.equal(canvasProps('garden').mode.resizing, true);
  await click('Pan view');
  assert.equal(canvasProps('garden').camera.panning, true);
  assert.equal(canvasProps('garden').mode.resizing, false);
  await click('Resize bed');
  assert.equal(canvasProps('garden').camera.panning, false);
  assert.equal(canvasProps('garden').mode.resizing, true);
  await deselectBed();
  assert.equal(button('Focus bed').disabled, true);
  await click('Fit garden');
  assert.equal(canvasProps('garden').camera.command.action, 'fit');
  assert.equal(globalThis.__fixture.saves.length, writes);
});

test('Delete with the app menu open keeps the selected bed', async () => {
  await openBed();
  await click('Back to garden');
  await click('App menu');
  await act(async () =>
    window.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Delete', bubbles: true, cancelable: true })),
  );
  assert.equal(canvasProps('garden').beds.length, 1);
});

test('with a save conflict, the garden layout waits for Reload while beds still open and the camera moves', async () => {
  await openBed(bed, { otherBeds: [{ ...bed, id: 'bed-b', name: 'Second bed', xCm: 200 }] });
  await click('Back to garden');
  await click('Select fixture bed');
  globalThis.__fixture.gardenConflict = true;
  await act(async () =>
    window.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Delete', bubbles: true, cancelable: true })),
  );
  assert.match(document.body.textContent, /changed in another session/);
  const saved = globalThis.__fixture.saves.length;
  assert.equal(button('Undo').disabled, true, 'Undo waits for Reload');
  assert.equal(canvasProps('garden').mode.readOnly, true, 'beds cannot be moved on the drawing');
  assert.equal(canvasProps('garden').mode.allowReadOnlyOpen, true, 'beds still open');
  await click('Select fixture bed');
  assert.ok(button('Resize bed').matches(':disabled'), 'Resize bed waits for Reload');
  await act(async () =>
    window.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Delete', bubbles: true, cancelable: true })),
  );
  assert.equal(canvasProps('garden').beds.length, 1, 'Delete waits for Reload');
  await click('More bed actions');
  assert.ok(button('Delete bed').matches(':disabled'), 'the bed’s actions wait for Reload');
  assert.equal(globalThis.__fixture.saves.length, saved, 'nothing more is sent');
  assert.equal(button('Zoom in').disabled, false);
});
