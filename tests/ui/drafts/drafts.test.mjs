import assert from 'node:assert/strict';
import { test } from 'node:test';

import { unmount } from '../../support/ui/dom.mjs';
import {
  act,
  agenda,
  button,
  calendar,
  calendarDate,
  canvasProps,
  change,
  choosePlanDate,
  chooser,
  click,
  closeDialog,
  currentForm,
  day,
  documentOf,
  draft,
  draftAction,
  editDraft,
  f,
  field,
  fieldProblem,
  garden,
  inspectAction,
  move,
  open,
  plan,
  planRows,
  record,
  selectedPage,
  stateSelector,
  submit,
  switchPage,
  visible,
} from '../../support/ui/workspace.mjs';

const formatDate = (date, locale = 'en') =>
  new Date(date).toLocaleDateString(locale, { day: 'numeric', month: 'short', year: 'numeric' });

async function create(title = 'New design') {
  if (!button('New draft')) await chooser();
  await click('New draft');
  await change(field('Draft name'), title);
  await submit();
}

test('empty history never shows a draft as actual state, and a fresh garden can create its first named draft', async () => {
  await open({ records: [], drafts: [] });
  assert.equal(canvasProps('garden'), undefined);
  assert.match(document.body.textContent, /No completed garden state/);
  await switchPage('drafts');
  await create('First design');
  assert.equal(selectedPage(), 'drafts');
  assert.equal(f().drafts.length, 1);
  assert.deepEqual(f().drafts[0].document.beds, []);
  assert.equal(f().records.length, 0);
});

test('draft edits, incomplete bed fields and Undo survive browsing Actual state and the calendar without changing draft selection', async () => {
  await open({
    records: [
      record('early', '2026-01-01'),
      record('late', '2026-02-01', { ...garden, beds: [{ ...garden.beds[0], xCm: 200 }] }),
    ],
  });
  await editDraft();
  assert.ok(!canvasProps('garden').mode.readOnly);
  await move(50);
  const writes = f().draftWrites.length;
  await switchPage('actualState');
  await calendar();
  await change(calendarDate(), '2026-01-02');
  assert.equal(canvasProps('garden').beds[0].xCm, 0);
  assert.equal(f().draftWrites.length, writes);
  await switchPage('drafts');
  assert.equal(document.getElementById('garden-draft-choice').value, 'draft-a');
  await editDraft();
  assert.equal(canvasProps('garden').beds[0].xCm, 50);
  await click('Undo');
  assert.equal(canvasProps('garden').beds[0].xCm, 0);
  await click('Select fixture bed');
  await click('Edit bed');
  await click('Settings');
  await change(document.getElementById('bed-name'), 'Unapplied name');
  assert.equal(stateSelector().value, 'drafts');
  assert.equal(document.getElementById('bed-name').value, 'Unapplied name');
  assert.equal(document.querySelector('dialog'), null);
  await click('Back to garden');
  assert.match(document.querySelector('dialog').textContent, /Save and leave/);
  await click('Save and leave');
  assert.equal(f().drafts[0].document.beds[0].name, 'Unapplied name');
});

test('all draft choices are ordinary named drafts; duplicate and rename preserve contents and future autosave revisions', async () => {
  await open({ drafts: [draft(), draft('draft-b', 'Summer', { ...garden, beds: [{ ...garden.beds[0], xCm: 150 }] })] });
  await switchPage('drafts');
  await chooser();
  assert.deepEqual(
    [...document.getElementById('garden-draft-choice').options].map((item) => item.textContent),
    ['Choose draft', ...f().drafts.map((value) => `${value.title} · You · ${formatDate(value.createdAt)}`)],
  );
  await editDraft('draft-b');
  assert.equal(canvasProps('garden').beds[0].xCm, 150);
  await draftAction('Rename draft');
  await change(field('Draft name'), 'Renamed summer');
  await submit();
  assert.equal(f().drafts.find((value) => value.id === 'draft-b').title, 'Renamed summer');
  await move(175);
  assert.equal(f().drafts.find((value) => value.id === 'draft-b').document.beds[0].xCm, 175);
  await draftAction('Duplicate draft');
  await change(field('Draft name'), 'Alternative summer');
  await submit();
  assert.equal(f().drafts.length, 3);
  assert.equal(f().drafts[2].document.beds[0].xCm, 175);
});

test('scheduling stays on Drafts, continuing to edit never changes the frozen plan, and updates are explicit', async () => {
  await open();
  await editDraft();
  await move(50);
  await plan();
  assert.equal(selectedPage(), 'drafts');
  const activity = f().activities[0];
  assert.equal(activity.plannedSnapshot.beds[0].xCm, 50);
  await move(100);
  assert.equal(activity.plannedSnapshot.beds[0].xCm, 50);
  assert.equal(f().drafts[0].document.beds[0].xCm, 100);
  await click('Plan draft');
  assert.match(currentForm().textContent, /Scheduled/);
  assert.equal(planRows().length, 0);
  await click('Add activity');
  await change(field('Title'), 'Independent activity');
  await choosePlanDate(planRows()[0], day());
  await submit();
  assert.equal(f().activities.length, 2);
  assert.equal(f().activities[0].plannedSnapshot.beds[0].xCm, 50);
  assert.equal(f().activities[1].plannedSnapshot.beds[0].xCm, 100);
});

test('a whole draft recorded without its confirmation says the garden must have been arranged so', async () => {
  await open();
  await editDraft();
  await move(75);
  await draftAction('Record this draft without scheduling');
  const words = 'Confirm that this garden arrangement has actually been implemented.';
  assert.ok(currentForm().textContent.includes(words), 'the help is about the garden the draft draws');
  await submit();
  assert.equal(fieldProblem(field('I confirm this work is done')), words);
  assert.equal(f().records.length, 1, 'nothing is recorded');
});

test('a draft recorded without scheduling can be closed from the list of drafts', async () => {
  await open();
  await editDraft();
  await move(75);
  await draftAction('Record this draft without scheduling');
  await act(async () => field('I confirm').click());
  await submit();
  assert.equal(f().activities.length, 0);
  assert.equal(f().records.at(-1).sourceDraftId, 'draft-a');
  await switchPage('drafts');
  await chooser();
  await click('Close draft');
  assert.ok(f().drafts[0].closedAt);
});

test('a draft can be closed from the list of drafts after its last scheduled activity and reopened with its edits', async () => {
  await open();
  await editDraft();
  await move(75);
  await plan();
  await chooser();
  assert.equal(button('Close draft'), undefined);
  await switchPage('actualState');
  await calendar();
  await act(async () =>
    agenda()
      .find((item) => item.querySelector('strong').textContent === f().activities[0].title)
      .click(),
  );
  await click('Record done');
  await act(async () => field('I confirm').click());
  await submit();
  await switchPage('drafts');
  await click('Close draft');
  assert.equal(document.getElementById('garden-draft-choice'), null);
  assert.ok(f().drafts[0].closedAt);
  assert.equal(f().activities[0].status, 'completed');
  await click('Closed drafts');
  assert.equal(document.getElementById('garden-draft-choice').value, 'draft-a');
  assert.equal(button('Go to draft'), undefined);
  await click('Reopen draft');
  await click('Go to draft');
  assert.equal(canvasProps('garden').beds[0].xCm, 75);
  assert.equal(f().drafts[0].closedAt, undefined);
});

test('future plans require explicit selection and never become the current garden automatically', async () => {
  const activity = {
    id: 'future',
    gardenId: garden.id,
    bedId: '',
    activityType: 'care',
    plannedDate: '2099-01-01',
    title: 'Future plan',
    notes: '',
    version: 1,
    order: 1,
    status: 'planned',
    plannedSnapshot: documentOf({ ...garden, beds: [{ ...garden.beds[0], xCm: 250 }] }),
  };
  await open({ activities: [activity] });
  assert.equal(canvasProps('garden').beds[0].xCm, 0);
  await calendar();
  await change(calendarDate(), '2099-01-01');
  assert.equal(canvasProps('garden').beds[0].xCm, 0);
  await calendar();
  await act(async () => agenda()[0].click());
  assert.equal(canvasProps('garden').beds[0].xCm, 250);
  await calendar();
  await click('Today');
  assert.equal(canvasProps('garden').beds[0].xCm, 0);
});

test('creating a draft from history preserves the exact arrangement shown and all existing versions', async () => {
  const old = record('old', '2026-01-01', { ...garden, beds: [{ ...garden.beds[0], xCm: 225 }] });
  await open({ records: [old] });
  await inspectAction('New draft from this version');
  await change(field('Draft name'), 'From history');
  await submit();
  assert.equal(selectedPage(), 'drafts');
  assert.equal(f().drafts.at(-1).document.beds[0].xCm, 225);
  assert.deepEqual(f().records, [old]);
  assert.equal(f().drafts[0].title, 'Spring');
});

test('the error of the workspace has a refresh that reads the garden again', async () => {
  await open();
  await editDraft();
  f().failing('saveDraft');
  await move(75);
  await switchPage('actualState');
  const alert = visible('[role="alert"]')[0];
  assert.match(
    alert.textContent,
    /Could not connect\. Check your connection and try again\. Your edits are still here\./,
  );
  const drafts = f().drafts;
  let reads = 0;
  Object.defineProperty(f(), 'drafts', {
    configurable: true,
    get() {
      reads++;
      return drafts;
    },
  });

  await act(async () => alert.querySelector('button').click());

  assert.equal(alert.querySelector('button').textContent, 'Reload');
  assert.ok(reads > 0);
});

test('failed saves preserve fields and save failures remain visible when switching to Actual state', async () => {
  await open();
  await editDraft();
  f().failing('saveDraft');
  await move(75);
  await switchPage('actualState');
  assert.match(visible('[role="alert"]')[0].textContent, /Your edits are still here/);
  await editDraft();
  assert.equal(canvasProps('garden').beds[0].xCm, 75);
  f().draftSave = async () => {};
  await click('Retry save');
  assert.equal(f().drafts[0].document.beds[0].xCm, 75);
});

test('deleting a draft can keep its planned work and the snapshot, and deleting a history record preserves later states', async () => {
  const old = record('old', '2026-01-01'),
    later = record('later', '2026-02-01');
  await open({ records: [old, later] });
  await editDraft();
  await plan();
  await draftAction('Delete draft');
  await act(async () => document.querySelector('dialog[open] input[type="checkbox"]').click());
  await submit();
  assert.equal(f().drafts.length, 0);
  assert.ok(f().activities[0].plannedSnapshot);
  await switchPage('actualState');
  await calendar();
  await change(calendarDate(), '2026-01-01');
  await inspectAction('Delete history record');
  await submit();
  assert.deepEqual(f().records, [later]);
});

test('read errors preserve the selected draft and late answers of Actual state cannot switch the editing page', async () => {
  const old = record('old', '2026-01-01');
  await open();
  await editDraft();
  await move(100);
  await switchPage('actualState');
  let release;
  f().historyLoad = () =>
    new Promise((resolve) => {
      release = resolve;
    });
  await calendar();
  await change(calendarDate(), '2026-01-02');
  await editDraft();
  await act(async () => release(old));
  assert.equal(selectedPage(), 'drafts');
  assert.equal(canvasProps('garden').beds[0].xCm, 100);
});

test('hidden draft shortcuts cannot mutate the draft while Actual state shows and Undo remains available on return', async () => {
  await open();
  await editDraft();
  await move(75);
  await switchPage('actualState');
  await act(async () => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, bubbles: true })));
  await editDraft();
  assert.equal(canvasProps('garden').beds[0].xCm, 75);
  await click('Undo');
  assert.equal(canvasProps('garden').beds[0].xCm, 0);
});

test('entering Drafts requires an explicit selection and filters by the original creator', async () => {
  const collaborator = {
    ...draft('draft-b', 'Summer'),
    createdBy: 'editor-b',
    creatorLabel: 'Alex',
    createdAt: '2026-11-26T12:00:00Z',
  };
  const newest = { ...draft('draft-c', 'Winter'), createdAt: '2026-11-14T12:00:00Z', updatedAt: '2026-11-14' };
  // Spring is edited after Winter was created. Recent edits must leave Winter as the default.
  await open({ drafts: [draft(), collaborator, newest] });
  await editDraft();
  await move(75);
  await switchPage('actualState');
  await switchPage('drafts');
  const author = document.getElementById('garden-draft-author');
  const choice = () => document.getElementById('garden-draft-choice');
  assert.equal(author.value, 'owner-a');
  assert.equal(choice().value, 'draft-c');
  assert.equal(button('Choose draft'), undefined);
  assert.equal(visible('[data-page-header] h1')[0].textContent, 'Garden');
  assert.deepEqual(
    [...choice().options].map((option) => option.value),
    ['', 'draft-c', 'draft-a'],
  );
  assert.equal(choice().selectedOptions[0].textContent, `Winter · You · ${formatDate(newest.createdAt)}`);
  assert.equal(button('Go to draft').disabled, false);
  assert.equal(canvasProps('garden'), undefined);
  assert.ok(
    visible('[aria-labelledby="garden-draft-heading"] p').some(
      (item) => item.textContent === `Created by You · ${formatDate(newest.createdAt)}`,
    ),
  );
  await change(author, 'all');
  assert.deepEqual(
    [...choice().options].map((option) => option.value),
    ['', 'draft-b', 'draft-c', 'draft-a'],
  );
  assert.match(choice().textContent, /Summer · Alex/);
  await change(author, 'editor-b');
  assert.equal(choice().value, '');
  await change(choice(), 'draft-b');
  assert.equal(canvasProps('garden'), undefined);
  assert.ok(
    visible('[aria-labelledby="garden-draft-heading"] p').some(
      (item) => item.textContent === `Created by Alex · ${formatDate(collaborator.createdAt)}`,
    ),
  );
  await click('Go to draft');
  assert.equal(canvasProps('garden').beds[0].xCm, 0);
  await draftAction('Rename draft');
  assert.equal(field('Draft name').value, 'Summer');
  await closeDialog();
  await switchPage('actualState');
  await editDraft();
  assert.equal(canvasProps('garden').beds[0].xCm, 75);
});

test('the draft garden header shows its name and original creation date after renaming', async () => {
  await open();
  await editDraft();
  const subtitle = () => visible('[data-page-header] h1 span').at(-1).textContent;
  const created = new Date(f().drafts[0].createdAt).toLocaleDateString('en', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
  assert.equal(subtitle(), `Draft · Created ${created}`);
  assert.match(visible('[data-page-header] h1')[0].textContent, /^Spring/);
  await draftAction('Rename draft');
  await change(field('Draft name'), 'Updated spring');
  await submit();
  assert.equal(subtitle(), `Draft · Created ${created}`);
  assert.match(visible('[data-page-header] h1')[0].textContent, /^Updated spring/);
});

test('a failed draft list can be retried while the seedbed is still loading', async () => {
  let releaseSeedbed;
  const seedbed = new Promise((resolve) => {
    releaseSeedbed = resolve;
  });
  try {
    await open({
      seedbedLoad: () => seedbed,
      draftListLoad: async () => {
        throw Error('Could not load drafts');
      },
    });
    await switchPage('drafts');
    const chooser = () => visible('section[aria-labelledby="garden-draft-heading"]')[0];
    assert.match(chooser().querySelector('[role="alert"]').textContent, /Check your connection/);
    assert.doesNotMatch(chooser().textContent, /Loading drafts/);
    f().draftListLoad = undefined;
    await click('Try again');
    assert.equal(document.getElementById('garden-draft-choice').value, 'draft-a');
    assert.equal(chooser().querySelector('[role="alert"]'), null);
    await click('Go to draft');
    assert.match(visible('h1')[0].textContent, /^Spring/);
    assert.equal(chooser(), undefined);
  } finally {
    await act(async () => releaseSeedbed());
  }
});

test('the selector has no default draft when the signed-in user owns none', async () => {
  await open({ drafts: [{ ...draft(), createdBy: 'editor-b', creatorLabel: 'Alex' }] });
  await switchPage('drafts');
  assert.equal(document.getElementById('garden-draft-author').value, 'owner-a');
  assert.equal(visible('#garden-draft-choice').length, 0);
  assert.equal(button('Go to draft').disabled, true);
  await change(document.getElementById('garden-draft-author'), 'all');
  assert.equal(visible('#garden-draft-choice')[0].value, '');
});

test('a remembered draft does not open over a new draft once the drafts load', async () => {
  await open();
  await editDraft();
  // The person leaves the app: the next open reads everything again.
  await unmount();
  let failures = 1;
  await open({
    draftListLoad: async () => {
      if (failures-- > 0) throw Error('Could not load drafts');
    },
  });
  assert.equal(selectedPage(), 'drafts');
  await switchPage('actualState');
  await inspectAction('New draft from this version');
  await change(field('Draft name'), 'New design');
  await submit();
  for (let turn = 0; turn < 5; turn++) await act(async () => {});
  assert.match(visible('[data-page-header] h1')[0].textContent, /New design/);
});

test('a remembered draft that opens after a failed work load keeps the work error', async () => {
  await open();
  await editDraft();
  // The person leaves the app: the next open reads everything again.
  await unmount();
  let release;
  const list = new Promise((resolve) => {
    release = resolve;
  });
  await open({
    draftListLoad: () => list,
    timelineLoad: async () => {
      throw Error('Could not load work');
    },
  });
  const workError = () => visible('[role="alert"]').find((item) => /Check your connection/.test(item.textContent));
  assert.ok(workError(), 'the work error shows');
  await act(async () => release());
  for (let turn = 0; turn < 5; turn++) await act(async () => {});
  assert.match(visible('[data-page-header] h1')[0].textContent, /Spring/);
  assert.ok(workError(), 'the work error stays');
});

test('the list of drafts keeps a chosen author whose last draft was closed elsewhere, and the select and the list agree', async () => {
  await open({ drafts: [draft(), { ...draft('draft-b', 'Bob plan'), createdBy: 'editor-b', creatorLabel: 'Bob' }] });
  await switchPage('drafts');
  const author = () => document.getElementById('garden-draft-author');
  await change(author(), 'editor-b');
  f().drafts[1].closedAt = '2026-12-01T00:00:00Z';
  await switchPage('actualState');
  await calendar();
  await click('Refresh calendar');
  await switchPage('drafts');
  assert.equal(author().value, 'editor-b');
  assert.equal(author().selectedOptions[0].textContent, 'Bob');
  assert.match(document.body.textContent, /No drafts from this user/);
});

test('a draft by someone who left the garden is listed under Former member, also after it is opened', async () => {
  await open({ drafts: [draft(), { ...draft('draft-b', 'Old plan'), createdBy: 'editor-b', creatorLeft: true }] });
  await switchPage('drafts');
  const author = () => document.getElementById('garden-draft-author');
  const label = () => [...author().options].find((option) => option.value === 'editor-b')?.textContent;
  assert.equal(label(), 'Former member');
  await change(author(), 'editor-b');
  await change(document.getElementById('garden-draft-choice'), 'draft-b');
  await click('Go to draft');
  assert.match(visible('[data-page-header] h1')[0].textContent, /^Old plan/);
  await switchPage('actualState');
  await switchPage('drafts');
  assert.equal(label(), 'Former member');
});

test('when the creator labels cannot be loaded, the list of drafts lists the drafts and says the names are missing', async () => {
  await open({
    drafts: [draft(), { ...draft('draft-b', 'Bob plan'), createdBy: 'editor-b', creatorLabel: 'Bob' }],
    draftLabelsMissing: true,
  });
  await switchPage('drafts');
  await change(document.getElementById('garden-draft-author'), 'all');
  assert.equal(document.getElementById('garden-draft-choice').options.length, 3);
  assert.match(document.body.textContent, /Creator names could not be loaded/);
});

test('a refresh that lands while a record is being deleted keeps what it brought', async () => {
  const held = () => {
    let release;
    const gate = new Promise((resolve) => {
      release = resolve;
    });
    return { gate: () => gate, release: () => act(async () => release()) };
  };
  await open({ records: [record('existing', day())] });
  // The refresh after a correction is held, so it lands during the delete that follows.
  const refreshing = held();
  f().timelineLoad = refreshing.gate;
  await inspectAction('Correct record');
  await click('Save correction');
  await change(field('Title'), 'Corrected layout');
  await submit();
  const deleting = held();
  f().historyDelete = deleting.gate;
  await inspectAction('Delete history record');
  await submit();
  f().records.push(record('later', day()));
  await refreshing.release();
  // The refresh after the delete fails, so only the delete's own update is left to see.
  f().timelineLoad = () => {
    throw Error('Offline');
  };
  await deleting.release();
  await calendar();
  assert.deepEqual(
    agenda().map((item) => item.textContent.match(/Record [a-z]+/)[0]),
    ['Record later'],
  );
});

// The draft Spring with its bed Herbs open in the bed editor.
async function editDraftBed() {
  await open();
  await editDraft();
  await click('Select fixture bed');
  await click('Edit bed');
}

// The plan of that draft opened from the bed, with a new activity in it.
async function addActivityFromBed() {
  await editDraftBed();
  await click('Plan draft');
  await click('Add activity');
}

test('Plan draft from a bed defaults new work to that bed, under the names of the draft and the bed', async () => {
  await editDraftBed();
  assert.ok(button('Plan draft').closest('[data-page-header]'));
  await click('Plan draft');
  await click('Add activity');
  assert.equal(field('Scope').value, 'bed-a');
  assert.match(visible('[data-page-header]')[0].textContent, /Spring · Herbs/);
});

test('leaving a plan opened from a bed asks about what was typed, and Stay keeps it', async () => {
  await addActivityFromBed();
  await change(field('Title'), 'Unsaved activity');
  await click('Back to draft');
  assert.match(document.querySelector('dialog').textContent, /Unsaved changes/);
  await click('Stay');
  assert.equal(field('Title').value, 'Unsaved activity');
});

test('discarding what was typed in a plan opened from a bed goes back to the bed, with nothing planned', async () => {
  await addActivityFromBed();
  await change(field('Title'), 'Unsaved activity');
  await click('Back to draft');
  await click('Discard and leave');
  assert.equal(!!document.querySelector('dialog'), false);
  assert.equal(visible('form[data-timeline-form]').length, 0);
  assert.equal(visible('[data-page-header] h1')[0].textContent, 'Herbs');
  assert.equal(f().planWrites, undefined);
});

test('scheduling work in a plan opened from a bed plans it for that bed and goes back to the bed', async () => {
  await addActivityFromBed();
  assert.equal(field('Scope').value, 'bed-a');
  await choosePlanDate(planRows()[0], day());
  await submit();
  assert.equal(visible('[data-workspace-screen="draft-plan"]').length, 0);
  assert.equal(visible('[data-page-header] h1')[0].textContent, 'Herbs');
  assert.equal(f().planWrites[0].details.bedId, 'bed-a');
});
