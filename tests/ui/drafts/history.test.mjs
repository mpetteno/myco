import assert from 'node:assert/strict';
import { test } from 'node:test';

import { mulchArea } from '../../support/fixtures/mulch.mjs';
import { patternArea, patternPlan } from '../../support/fixtures/patterns.mjs';
import {
  act,
  agenda,
  button,
  calendar,
  cameraMoves,
  canvasProps,
  change,
  choosePlanDate,
  click,
  closeHistory,
  day,
  draft,
  editDraft,
  f,
  field,
  garden,
  historyPanel,
  inspectAction,
  move,
  open,
  planRows,
  record,
  submit,
  switchPage,
  visible,
} from '../../support/ui/workspace.mjs';

const MINUTE_MS = 60_000;

// The person comes back from another window.
const focusWindow = () => act(async () => window.dispatchEvent(new window.Event('focus')));

// Lets the reads a step started answer, and what follows them.
async function settle() {
  for (let turn = 0; turn < 10; turn++) await act(() => new Promise((resolve) => setImmediate(resolve)));
}

test('area focus, selection and edits survive opening History while area resize mode ends', async () => {
  const doc = {
    ...garden,
    beds: [
      {
        ...garden.beds[0],
        areaPlan: {
          version: 6,
          respectAreaSpacing: false,
          areas: [
            {
              id: 'area-a',
              name: 'Lettuce',
              kind: 'rows',
              purpose: 'crop',
              xCm: 0,
              yCm: 0,
              widthCm: 100,
              lengthCm: 100,
              mulch: [],
              rowDirection: 'length',
              rowCount: 2,
              rowSpacingCm: 40,
              pattern: {
                kind: 'single',
                plantSpacingCm: 30,
                crop: {
                  id: 'type-a',
                  name: 'Lettuce',
                  familyId: 'family-a',
                  familyName: 'Vegetables',
                  typeVersion: 1,
                  familyVersion: 1,
                  plantSpacingCm: 30,
                  rowSpacingCm: 40,
                },
              },
            },
          ],
        },
      },
    ],
  };
  await open({ drafts: [draft('draft-a', 'Spring', doc)] });
  await editDraft();
  await click('Select fixture bed');
  await click('Edit bed');
  await act(async () => canvasProps().selection.onSelect('area-a'));
  await click('Resize area');
  assert.equal(canvasProps().mode.resizing, true);
  await click('History');
  await closeHistory();
  assert.equal(canvasProps().mode.resizing, false);
  assert.equal(canvasProps().selection.selectedId, 'area-a');
  await act(async () => canvasProps().handlers.onOpenArea({ kind: 'planting', id: 'area-a' }));
  assert.deepEqual(cameraMoves(), [{ action: 'focus', targetId: 'area-a' }]);
  assert.equal(f().draftWrites, undefined);
});

test('bed History follows the selected area and leaves the draft canvas editable', async () => {
  const first = patternArea('single', { id: 'first', lengthCm: 100 });
  const second = patternArea('single', { id: 'second', yCm: 100, lengthCm: 100 });
  const layout = { ...garden, beds: [{ ...garden.beds[0], lengthCm: 200, areaPlan: patternPlan(first, second) }] };
  first.pattern.crop = { ...first.pattern.crop, id: 'carrot', name: 'Carrot' };
  second.pattern.crop = { ...second.pattern.crop, id: 'pea', name: 'Pea' };
  const work = {
    bedId: layout.beds[0].id,
    gardenId: garden.id,
    draftActivity: true,
    recordsLayout: false,
    activityType: 'harvest',
    status: 'completed',
    completedDate: '2026-03-05',
    plannedDate: '2026-03-04',
    version: 1,
  };
  await open({
    drafts: [draft('draft-a', 'Spring', layout)],
    records: [record('layout', '2026-01-01', layout)],
    activities: [
      { ...work, id: 'first-work', order: 1, title: 'Carrot harvest', areaId: first.id },
      { ...work, id: 'second-work', order: 2, title: 'Pea harvest', areaId: second.id },
    ],
  });
  await editDraft();
  await click('Select fixture bed');
  await click('Edit bed');
  await click('History');
  assert.ok(!canvasProps().mode.readOnly);
  const groundRows = [...historyPanel().querySelectorAll('details')];
  assert.match(groundRows[0].querySelector('summary').textContent, /Area 1.*Carrot/);
  assert.match(groundRows[1].querySelector('summary').textContent, /Area 2.*Pea/);
  assert.equal(groundRows[0].open, false);
  await act(async () => groundRows[0].querySelector('summary').click());
  assert.equal(groundRows[0].open, true);
  assert.match(groundRows[0].textContent, /Previous crops.*Recorded mulch/s);
  assert.match(historyPanel().textContent, /Carrot harvest/);
  assert.match(historyPanel().textContent, /Pea harvest/);
  await act(async () => canvasProps().selection.onSelect(first.id));
  const scope = document.getElementById('bed-history-area');
  assert.equal(scope.value, first.id);
  assert.match(historyPanel().textContent, /Carrot harvest/);
  assert.doesNotMatch(historyPanel().querySelector('section').textContent, /Pea|Area 2/);
  await change(scope, second.id);
  assert.equal(canvasProps().selection.selectedId, second.id);
  assert.match(historyPanel().textContent, /Pea harvest/);
  assert.doesNotMatch(historyPanel().textContent, /Carrot harvest/);
  await change(scope, '');
  assert.match(historyPanel().textContent, /Carrot harvest/);
  assert.equal(f().draftWrites, undefined);
});

test('garden History follows selection and preserves draft camera and Undo', async () => {
  await open();
  await editDraft();
  await move(150);
  const writes = f().draftWrites.length;
  await click('History');
  assert.equal(document.getElementById(button('History').getAttribute('aria-controls')), historyPanel());
  assert.equal(button('History').getAttribute('aria-expanded'), 'true');
  assert.match(historyPanel().textContent, /Whole garden/);
  assert.equal(button('Calendar'), undefined);
  await click('Select fixture bed');
  await click('Focus bed');
  const focused = [{ action: 'focus', targetId: canvasProps('garden').selection.selectedId }];
  assert.deepEqual(cameraMoves('garden'), focused);
  assert.match(historyPanel().textContent, /Ground under this draft bed/);
  assert.ok(!canvasProps('garden').mode.readOnly);
  assert.equal(canvasProps('garden').beds[0].xCm, 150);
  await act(async () => canvasProps('garden').selection.onSelect(null, { openDetails: false }));
  assert.match(historyPanel().textContent, /Whole garden/);
  await closeHistory();
  assert.equal(button('History').getAttribute('aria-expanded'), 'false');
  assert.deepEqual(cameraMoves('garden'), focused, 'History moves no camera, on the same drawing');
  assert.equal(f().draftWrites.length, writes);
  await click('Undo');
  assert.equal(canvasProps('garden').beds[0].xCm, 0);
});

test('draft bed crop history follows the proposed ground while completed work follows bed identity', async () => {
  const [herbs] = garden.beds;
  const east = { ...herbs, id: 'east', name: 'East bed', xCm: 150 };
  const layout = (left, right, mulch = []) => {
    const planted = (bed, name, layers) => {
      const area = patternArea('single', { lengthCm: 100, mulch: layers });
      area.pattern.crop = {
        ...area.pattern.crop,
        id: name,
        name,
        familyName: name === 'Pea' ? 'Legumes' : 'Vegetables',
      };
      if (name === 'Bean')
        Object.assign(area.pattern.crop, { cultivarId: 'runner', cultivarName: 'Runner', cultivarVersion: 1 });
      return { ...bed, areaPlan: patternPlan(area) };
    };
    return { ...garden, beds: [planted(herbs, left, []), planted(east, right, mulch)] };
  };
  const harvest = {
    id: 'harvest',
    title: 'Herb harvest',
    completedNotes: 'Left the roots in place',
    bedId: herbs.id,
    gardenId: garden.id,
    draftActivity: true,
    recordsLayout: false,
    activityType: 'harvest',
    status: 'completed',
    completedDate: '2026-03-05',
    plannedDate: '2026-03-04',
    version: 1,
    order: 2,
  };
  const first = record('early', '2026-01-01', layout('Carrot', 'Pea'));
  const latest = record('latest', '2026-03-01', layout('Rosemary', 'Bean', mulchArea().mulch));
  await open({
    records: [first, latest],
    activities: [
      harvest,
      { ...harvest, id: 'east-work', title: 'East harvest', bedId: east.id },
      { ...harvest, id: 'pending', title: 'Future care', status: 'planned' },
      { ...harvest, id: 'cancelled', title: 'Cancelled work', status: 'cancelled' },
      { ...harvest, id: 'removed', title: 'Removed record', recordsLayout: true, completionRecordId: 'missing' },
      { ...harvest, id: 'linked', title: 'Linked completion', recordsLayout: true, completionRecordId: latest.id },
    ],
  });
  await editDraft();
  await click('Select fixture bed');
  await click('History');
  assert.match(historyPanel().textContent, /Rosemary.*Carrot/s);
  await move(150);
  const text = historyPanel().textContent;
  assert.match(text, /Bean · Runner.*Pea · Legumes.*Last recorded Jan 1, 2026.*Straw → Wood chips/s);
  assert.match(text, /Herb harvest.*Mar 5, 2026 · Harvest.*Left the roots in place/s);
  assert.doesNotMatch(text, /Rosemary|Carrot|East harvest|Future care|Cancelled work|Removed record/);
  assert.equal(text.match(/Record latest/g)?.length, 1);
});

test('History retries failed snapshots and refreshes after corrections and deletion', async () => {
  await open();
  f().suggestionHistoryLoad = async () => {
    throw Error('Unavailable');
  };
  await editDraft();
  await click('History');
  assert.match(historyPanel().textContent, /Could not load recorded layouts/);
  assert.doesNotMatch(historyPanel().textContent, /No garden layout/);
  f().suggestionHistoryLoad = undefined;
  await click('Try again');
  assert.match(historyPanel().textContent, /Record existing/);
  await switchPage('actualState');
  await inspectAction('Correct record');
  await click('Save correction');
  await change(field('Title'), 'Corrected layout');
  await submit();
  await editDraft();
  assert.match(historyPanel().textContent, /Corrected layout/);
  await switchPage('actualState');
  await inspectAction('Delete history record');
  await submit();
  await editDraft();
  assert.match(historyPanel().textContent, /No garden layout has been recorded yet/);
  assert.doesNotMatch(historyPanel().textContent, /Corrected layout/);
  assert.equal(f().suggestionReads, 4);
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

test('bed History swaps the inspector without a leave prompt and retains incomplete fields', async () => {
  await open();
  await editDraft();
  await click('Select fixture bed');
  await click('Edit bed');
  await click('Settings');
  await change(document.getElementById('bed-name'), 'Pending');
  await click('History');
  assert.equal(document.querySelector('dialog'), null);
  assert.equal(visible('#bed-inspector').length, 0);
  await closeHistory();
  assert.equal(document.getElementById('bed-name').value, 'Pending');
  assert.equal(f().draftWrites, undefined);
});

test('bed History scopes completed work and Plan draft defaults new work to that bed', async () => {
  const activity = (id, bedId) => ({
    id,
    gardenId: garden.id,
    bedId,
    title: id,
    notes: '',
    activityType: 'care',
    plannedDate: day(),
    completedDate: day(),
    status: 'completed',
    draftActivity: true,
    recordsLayout: false,
    version: 1,
    order: 1,
  });
  await open({
    activities: [activity('This bed', 'bed-a'), activity('Other bed', 'bed-b'), activity('Whole garden', '')],
  });
  await editDraft();
  await click('Select fixture bed');
  await click('Edit bed');
  await click('History');
  assert.match(historyPanel().textContent, /This bed.*Whole garden/s);
  assert.doesNotMatch(historyPanel().textContent, /Other bed/);
  assert.ok(button('Plan draft').closest('[data-page-header]'));
  await click('Plan draft');
  await click('Add activity');
  assert.equal(field('Scope').value, 'bed-a');
  assert.match(visible('[data-page-header]')[0].textContent, /Spring · Herbs/);
  assert.equal(Number(!!historyPanel()), 0);
  await change(field('Title'), 'Unsaved activity');
  await click('Back to draft');
  assert.match(document.querySelector('dialog').textContent, /Unsaved changes/);
  await click('Stay');
  assert.equal(field('Title').value, 'Unsaved activity');
  await click('Back to draft');
  await click('Discard and leave');
  assert.equal(!!document.querySelector('dialog'), false);
  assert.equal(visible('form[data-timeline-form]').length, 0);
  assert.equal(visible('[data-page-header] h1')[0].textContent, 'Herbs');
  assert.equal(f().planWrites, undefined);
  assert.ok(historyPanel());
  await closeHistory();
  await click('Plan draft');
  await click('Add activity');
  assert.equal(field('Scope').value, 'bed-a');
  await choosePlanDate(planRows()[0], day());
  await submit();
  assert.equal(visible('[data-workspace-screen="draft-plan"]').length, 0);
  assert.equal(visible('[data-page-header] h1')[0].textContent, 'Herbs');
  assert.equal(Number(!!historyPanel()), 0);
  assert.equal(f().planWrites[0].details.bedId, 'bed-a');
});

test('closing History while a read is pending leaves the draft editable and caches the result', async () => {
  await open();
  await editDraft();
  let release;
  f().suggestionHistoryLoad = () =>
    new Promise((resolve) => {
      release = resolve;
    });
  await click('History');
  assert.ok(historyPanel().querySelector('[role="status"]'));
  await closeHistory();
  await act(async () => release(f().records));
  assert.ok(!canvasProps('garden').mode.readOnly);
  assert.equal(historyPanel(), undefined);
  await click('History');
  assert.match(historyPanel().textContent, /Record existing/);
  assert.equal(f().suggestionReads, 1);
});

test('the History panel reads the layouts again when a focus brings a record made in another tab', async (t) => {
  const start = Date.now();
  t.mock.timers.enable({ apis: ['Date'], now: start });
  await open();
  await editDraft();
  // The layouts are read later than the work, so only the work is a minute old at the focus.
  t.mock.timers.setTime(start + 50_000);
  await click('History');
  assert.match(historyPanel().textContent, /Last recorded Jan 1, 2026/);
  const reads = f().suggestionReads;
  const moved = { ...garden, beds: [{ ...garden.beds[0], xCm: 10 }] };
  f().records = [...f().records, { ...record('elsewhere', '2026-02-01', moved), order: 2 }];
  t.mock.timers.setTime(start + MINUTE_MS + 10_000);
  await focusWindow();
  await settle();
  assert.equal(f().suggestionReads, reads + 1);
  assert.match(historyPanel().textContent, /Last recorded Feb 1, 2026/);
});

test('a deletion whose new read of the layouts fails says so in the History panel', async () => {
  await open();
  await editDraft();
  await click('History');
  assert.match(historyPanel().textContent, /Record existing/);
  await switchPage('actualState');
  f().suggestionHistoryLoad = async () => {
    throw Error('Unavailable');
  };
  await inspectAction('Delete history record');
  await submit();
  await editDraft();
  await settle();
  assert.match(historyPanel().textContent, /Could not load recorded layouts/);
  f().suggestionHistoryLoad = undefined;
  await click('Try again');
  assert.match(historyPanel().textContent, /No garden layout has been recorded yet/);
  assert.doesNotMatch(historyPanel().textContent, /Could not load recorded layouts/);
});

test('the layouts are read on a focus only while the History panel shows', async (t) => {
  const start = Date.now();
  t.mock.timers.enable({ apis: ['Date'], now: start });
  await open();
  await editDraft();
  await click('History');
  await closeHistory();
  const reads = f().suggestionReads;
  t.mock.timers.setTime(start + MINUTE_MS + 1);
  await focusWindow();
  await settle();
  assert.equal(f().suggestionReads, reads);
  // Opened again once they are a minute old, they are read again.
  await click('History');
  await settle();
  assert.equal(f().suggestionReads, reads + 1);
  await switchPage('actualState');
  t.mock.timers.setTime(start + 2 * MINUTE_MS + 2);
  await focusWindow();
  await settle();
  assert.equal(f().suggestionReads, reads + 1);
});

test('History calls a bed that is gone a removed bed', async () => {
  const water = {
    id: 'water',
    title: 'Water',
    gardenId: 'garden-a',
    bedId: 'gone',
    activityType: 'care',
    plannedDate: day(),
    completedDate: day(),
    notes: '',
    status: 'completed',
    draftActivity: true,
    recordsLayout: false,
    version: 1,
    order: 1,
  };
  await open({ records: [record('first', day())], activities: [water] });
  await editDraft();
  await click('History');
  assert.match(historyPanel().textContent, /Water/);
  assert.match(historyPanel().textContent, /Removed bed/);
});

test('the History panel says it is loading the work', { todo: 'red: it says the garden arrangement' }, async () => {
  let answer;
  await open({
    timelineLoad: () =>
      new Promise((resolve) => {
        answer = resolve;
      }),
  });
  await editDraft();
  await click('History');
  assert.match(historyPanel().textContent, /Loading the work…/);
  await act(async () => answer());
});
