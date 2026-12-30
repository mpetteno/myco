/*
 * The owner's sharing panel, with the real sharing repository behind a fake
 * Supabase client: the requests it sends and the messages its refusals give.
 */

import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { tick } from '../../support/async.mjs';
import { cleanupModules, loadModule } from '../../support/loader.mjs';
import { fakeSupabase } from '../../support/supabase-client.mjs';
import { act, createElement as h, labelled, render } from '../../support/ui/dom.mjs';
import { inWorkspace } from '../../support/ui/navigation.mjs';

const m = await loadModule('tests/ui/gardens/sharing-modules.ts', 'sharing', {
  external: ['react', 'react-dom', 'react/jsx-runtime'],
});

after(cleanupModules);

const editor = { user_id: 'editor-1', email: 'editor@example.test' };
const rpc = (request) => request.url.pathname.replace('/rest/v1/rpc/', '');

// Answers the member list with `members`, and every other call with `answer`.
const answering = (members, answer = () => ({ data: null })) =>
  fakeSupabase((request) => (rpc(request) === 'list_garden_members' ? { data: members } : answer(request)));

async function show(isOwner = true) {
  const panel = h(m.GardenSharingPanel, { gardenId: 'garden-1', isOwner });
  await render(h(m.I18nProvider, { locale: 'en' }, inWorkspace(m, panel)));
  await act(tick);
}

const text = () => document.getElementById('root').textContent;

const button = (label) =>
  [...document.querySelectorAll('button')].find(
    (item) => item.textContent.trim() === label || item.getAttribute('aria-label') === label,
  );

// Remove, in the question that asks about it.
const confirmRemoval = () =>
  act(async () =>
    [...document.querySelectorAll('dialog[open] button')].find((item) => item.textContent === 'Remove').click(),
  );

async function share(email) {
  const field = labelled('Editor’s email');
  await act(async () => {
    Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set.call(field, email);
    field.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await act(async () => field.form.requestSubmit());
  await act(tick);
}

test('the owner sees the editors of the garden', async () => {
  answering([editor]);
  await show();
  assert.match(text(), /Editors \(1\)/);
  assert.match(text(), /editor@example\.test/);
});

test('a garden shared with nobody reads as private', async () => {
  answering([]);
  await show();
  assert.match(text(), /This garden is currently private/);
});

// Shows the panel of a private garden and adds the editor; the list then holds them.
async function addEditor() {
  const members = [];
  const { requests } = answering(members, () => {
    members.push(editor);
    return { data: null };
  });
  await show();
  await share('editor@example.test');
  return requests;
}

test('adding an editor sends their email', async () => {
  const requests = await addEditor();
  assert.deepEqual(
    requests.filter((request) => rpc(request) === 'share_garden').map((request) => request.body),
    [{ p_garden_id: 'garden-1', p_email: 'editor@example.test' }],
  );
});

test('an added editor clears the field and is confirmed', async () => {
  await addEditor();
  assert.equal(labelled('Editor’s email').value, '');
  assert.match(text(), /Editor added/);
});

test('an added editor appears in the list read again', async () => {
  await addEditor();
  assert.match(text(), /Editors \(1\)/);
});

test('an email with no confirmed account is refused with that reason and stays in the field', async () => {
  answering([], () => ({ data: { code: 'P0002', message: 'Unknown account' }, status: 404 }));
  await show();
  await share('nobody@example.test');
  assert.match(text(), /No confirmed account uses this email/);
  assert.equal(labelled('Editor’s email').value, 'nobody@example.test');
});

test('removing an editor sends their id and says access was removed', async () => {
  const { requests } = answering([editor]);
  await show();
  await act(async () => button('Remove access for editor@example.test').click());
  await confirmRemoval();
  await act(tick);
  assert.deepEqual(
    requests.filter((request) => rpc(request) === 'unshare_garden').map((request) => request.body),
    [{ p_garden_id: 'garden-1', p_user_id: 'editor-1' }],
  );
  assert.match(text(), /Access removed/);
});

test('a reader sees who can share and reads no member list', async () => {
  const { requests } = answering([editor]);
  await show(false);
  assert.match(text(), /Only the owner can add or remove people/);
  assert.equal(requests.length, 0);
});

test('a member list that fails to load offers to read it again', async () => {
  let fail = true;
  fakeSupabase(() => (fail ? { data: { code: '', message: 'Offline' }, status: 503 } : { data: [editor] }));
  await show();
  assert.ok(button('Refresh access list'));
  fail = false;
  await act(async () => button('Refresh access list').click());
  await act(tick);
  assert.match(text(), /Editors \(1\)/);
});

test('a member list read for a garden left behind does not replace the list of the garden shown now', async () => {
  let release;
  const held = new Promise((resolve) => {
    release = resolve;
  });
  let firstGardenReads = 0;
  const other = { user_id: 'editor-2', email: 'other@example.test' };
  fakeSupabase((request) => {
    if (rpc(request) !== 'list_garden_members') return { data: null };
    if (request.body.p_garden_id === 'garden-2') return { data: [other] };
    firstGardenReads += 1;
    return firstGardenReads === 1 ? { data: [] } : held.then(() => ({ data: [editor] }));
  });
  let list;
  function Probe({ gardenId }) {
    list = m.useGardenSharing(gardenId, true);
    return null;
  }
  await render(h(Probe, { gardenId: 'garden-1' }));
  await act(tick);
  await act(async () => list.typeEmail('editor@example.test'));
  let reading;
  await act(async () => {
    reading = list.add();
  });
  await render(h(Probe, { gardenId: 'garden-2' }));
  await act(tick);
  assert.deepEqual(
    list.members.map((member) => member.email),
    ['other@example.test'],
  );
  await act(async () => {
    release();
    await reading;
  });
  assert.deepEqual(
    list.members.map((member) => member.email),
    ['other@example.test'],
  );
});

test('after a change of access the list stays on screen while it is read again', async () => {
  let release;
  const held = new Promise((resolve) => {
    release = resolve;
  });
  const other = { user_id: 'editor-2', email: 'other@example.test' };
  let reads = 0;
  fakeSupabase((request) => {
    if (rpc(request) !== 'list_garden_members') return { data: null };
    reads += 1;
    return reads === 1 ? { data: [editor] } : held.then(() => ({ data: [editor, other] }));
  });
  await show();
  await share('other@example.test');
  assert.match(text(), /Editors \(1\)/);
  assert.match(text(), /editor@example\.test/);
  await act(async () => {
    release();
    await tick();
  });
  assert.match(text(), /Editors \(2\)/);
});

const focusWindow = () =>
  act(async () => {
    window.dispatchEvent(new window.Event('focus'));
    await tick();
  });

const offline = { data: { code: '', message: 'Offline' }, status: 503 };

test('a read of the editors the store makes on a focus fails quietly while they are shown', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() });
  let failing = false;
  fakeSupabase((request) => (failing && rpc(request) === 'list_garden_members' ? offline : { data: [editor] }));
  await show();
  failing = true;
  t.mock.timers.setTime(Date.now() + 61_000);
  await focusWindow();
  assert.match(text(), /Editors \(1\)/);
  assert.doesNotMatch(text(), /Could not connect|Refresh access list|Loading editors/);
});

test('the failed read after a change is gone once a later read answers', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() });
  let failing = false;
  let members = [editor];
  fakeSupabase((request) => {
    if (rpc(request) !== 'list_garden_members') {
      members = [];
      return { data: null };
    }
    return failing ? offline : { data: members };
  });
  await show();
  failing = true;
  await act(async () => button('Remove access for editor@example.test').click());
  await confirmRemoval();
  await act(tick);
  assert.match(text(), /Could not connect/);
  failing = false;
  t.mock.timers.setTime(Date.now() + 61_000);
  await focusWindow();
  assert.match(text(), /This garden is currently private/);
  assert.doesNotMatch(text(), /Could not connect|Refresh access list/);
});

test('an earlier failed read is not shown while the next change runs', async () => {
  let failing = false;
  let release;
  fakeSupabase((request) => {
    if (rpc(request) === 'list_garden_members') return failing ? offline : { data: [editor] };
    if (failing) return { data: null };
    return new Promise((resolve) => (release = () => resolve({ data: null })));
  });
  await show();
  failing = true;
  await share('a@example.test');
  assert.match(text(), /Could not connect/);
  failing = false;
  await share('b@example.test');
  assert.doesNotMatch(text(), /Could not connect/);
  await act(async () => release());
  await act(tick);
});

test('removing an editor asks first', async () => {
  answering([editor]);
  await show();
  await act(async () => button('Remove access for editor@example.test').click());
  assert.equal(document.querySelector('dialog[open] h2').textContent, 'Remove editor@example.test?');
  assert.match(document.querySelector('dialog[open]').textContent, /They lose access to this garden now\./);
});

test('a removal given up at its question removes nobody', async () => {
  const { requests } = answering([editor]);
  await show();
  await act(async () => button('Remove access for editor@example.test').click());
  await act(async () => button('Cancel').click());
  assert.equal(document.querySelector('dialog[open]'), null);
  assert.equal(
    requests.some((request) => rpc(request) === 'unshare_garden'),
    false,
  );
});

// Asks to remove the editor and confirms it.
async function removeEditor(email) {
  await act(async () => button(`Remove access for ${email}`).click());
  await confirmRemoval();
  await act(tick);
}

test('after a removal the focus is on the next editor, then on the heading', async () => {
  const other = { user_id: 'editor-2', email: 'other@example.test' };
  let members = [editor, other];
  fakeSupabase((request) => {
    if (rpc(request) === 'list_garden_members') return { data: members };
    members = members.filter((member) => member.user_id !== request.body.p_user_id);
    return { data: null };
  });
  await show();
  await removeEditor('editor@example.test');
  assert.equal(document.activeElement, button('Remove access for other@example.test'));
  await removeEditor('other@example.test');
  assert.equal(document.activeElement.tagName, 'H3');
  assert.match(document.activeElement.textContent, /Editors \(0\)/);
});

// The removal of the editor, confirmed and refused; what it returns lets the next try through.
async function refusedRemoval() {
  let refused = true;
  fakeSupabase((request) => {
    if (rpc(request) === 'list_garden_members') return { data: refused ? [editor] : [] };
    return refused ? { data: { code: '', message: 'Offline' }, status: 503 } : { data: null };
  });
  await show();
  await removeEditor('editor@example.test');
  return () => {
    refused = false;
  };
}

test('a refused removal says why in the question', async () => {
  await refusedRemoval();
  assert.match(document.querySelector('dialog[open] [role="alert"]').textContent, /Could not connect/);
});

test('a refused removal can be tried again from its question', async () => {
  const allow = await refusedRemoval();
  allow();
  await confirmRemoval();
  await act(tick);
  assert.equal(document.querySelector('dialog[open]'), null);
  assert.match(text(), /Access removed/);
});
