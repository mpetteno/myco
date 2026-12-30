import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { loadModule, cleanupModules } from '../../support/loader.mjs';
import { fakeSupabase } from '../../support/supabase-client.mjs';
const api = await loadModule('tests/support/modules/work-calendar.ts', 'work-repository');
after(cleanupModules);

const row = {
  id: 'activity',
  garden_id: 'garden',
  activity_order: 1,
  bed_id: 'bed',
  bed_name: 'Herbs',
  activity_type: 'care',
  planned_date: '2026-11-24',
  title: 'Water',
  notes: '',
  status: 'planned',
  version: 2,
  green_manure_sowing: false,
  amendments: [],
  completed_amendments: [],
};

// The columns every row of garden_record_summaries has.
const record = {
  garden_id: 'garden',
  record_date: '2026-11-25',
  notes: '',
  recorded_at: '2026-11-25T09:00:00Z',
  actor_id: null,
  bed_id: null,
  bed_name: null,
  activity_planned_date: null,
  source_draft_id: null,
  version: 1,
  updated_at: '2026-11-25T09:00:00Z',
  deleted_at: null,
  plant_outcome: null,
};

const careLink = { ruleId: 'rule', cropIds: ['tomato'], areaIds: ['first', 'second'] };

// What a planting changes: `after` is the scene's own, whatever its shape.
const cropChange = (values) => ({ facet: 'crop', bed: 'bed', area: 'first', before: null, after: null, ...values });

test('a care activity keeps the care rule it carries out, and a planting that is done the crops it put in each area', async () => {
  const basil = { id: 'basil', name: 'Basil' };
  const tomato = { id: 'tomato', name: 'Tomato', cultivarId: 'datterino' };
  const sown = cropChange({ after: { kind: 'rows', pattern: [{ crop: basil }, { crop: tomato }, { crop: basil }] } });
  const set = cropChange({ facet: 'transplant-positions', area: 'second', cropKey: 'tomato:datterino' });
  const one = cropChange({ facet: 'crop-sowing', cropKey: 'basil' });
  const done = { ...row, status: 'completed', completed_date: '2026-11-24' };
  const rows = [
    { ...row, id: 'care', care: careLink },
    { ...done, id: 'sowing', activity_type: 'planting', activity_changes: [sown] },
    { ...done, id: 'transplant', activity_type: 'transplant', activity_changes: [set, one] },
    // Plants taken out, a planting still to do, and a mulch put nothing in the ground.
    { ...done, id: 'removal', activity_type: 'planting', activity_changes: [cropChange({ before: sown.after })] },
    { ...row, id: 'planned', activity_type: 'planting', activity_changes: [sown] },
    { ...done, id: 'mulch', activity_type: 'mulch', activity_changes: [cropChange({ facet: 'mulch' })] },
  ];
  fakeSupabase(({ url }) => ({
    data: url.pathname.endsWith('gardens')
      ? [{ id: 'garden' }]
      : url.pathname.endsWith('garden_activities')
        ? rows.map((item, index) => ({ ...item, activity_order: index + 1 }))
        : [],
  }));
  const { activities } = await api.loadGardensWork(['garden']);
  const place = (areaId, cropKey) => ({ bedId: 'bed', areaId, cropKey });
  assert.deepEqual(
    activities.map(({ id, care, planted }) => [id, care, planted]),
    [
      ['care', careLink, undefined],
      ['sowing', undefined, [place('first', 'basil'), place('first', 'tomato:datterino')]],
      ['transplant', undefined, [place('second', 'tomato:datterino'), place('first', 'basil')]],
      ['removal', undefined, []],
      ['planned', undefined, undefined],
      ['mulch', undefined, undefined],
    ],
  );
});

test('a care link that is not one is refused, never taken as it came', async () => {
  for (const care of [
    { ruleId: 'rule', cropIds: [], areaIds: ['first'] },
    { ruleId: 'rule', cropIds: ['tomato'] },
    [],
  ]) {
    fakeSupabase(({ url }) => ({
      data: url.pathname.endsWith('gardens')
        ? [{ id: 'garden' }]
        : url.pathname.endsWith('garden_activities')
          ? [{ ...row, care }]
          : [],
    }));
    await assert.rejects(api.loadGardensWork(['garden']), { kind: 'unknown', message: /care/ });
  }
});

// The work of one garden with more activities than a page holds and three records, the first deleted: answers what was read and the requests made.
async function readPagedWork() {
  const { requests } = fakeSupabase(({ url }) => ({
    data: url.pathname.endsWith('gardens')
      ? [{ id: 'garden' }]
      : url.pathname.endsWith('garden_activities')
        ? url.searchParams.get('activity_order') === 'gt.0'
          ? Array.from({ length: 1000 }, (_, i) => ({ ...row, id: `activity-${i}`, activity_order: i + 1 }))
          : [{ ...row, activity_order: 1001 }]
        : [
            { ...record, id: 'record', record_order: 1, kind: 'layout', title: 'Removed', deleted_at: '2026-11-26' },
            { ...record, id: 'move', record_order: 2, kind: 'bed', bed_id: 'bed', title: 'Moved' },
            { ...record, id: 'whole', record_order: 3, kind: 'layout', title: 'Recorded', source_draft_id: 'draft' },
          ],
  }));
  return { result: await api.loadGardensWork(['garden']), requests };
}

test('the activities of the work are read page after page', async () => {
  const { result, requests } = await readPagedWork();
  assert.equal(result.activities.length, 1001);
  assert.ok(requests.some((r) => r.url.searchParams.get('activity_order') === 'gt.1000'));
});

test('every read of the work is narrowed to the gardens the person can open', async () => {
  const { requests } = await readPagedWork();
  assert.ok(
    requests
      .filter((r) => !r.url.pathname.endsWith('gardens'))
      .every((r) => r.url.searchParams.get('garden_id') === 'in.(garden)'),
  );
});

test('a record deleted since stays in the work, marked deleted', async () => {
  const { result, requests } = await readPagedWork();
  assert.equal(result.records[0].deleted, true);
  const records = requests.find((r) => r.url.pathname.endsWith('garden_record_summaries'));
  assert.equal(
    records.url.searchParams.get('deleted_at'),
    null,
    'deleted records stay listed so their activities can say so',
  );
});

test('a record of the work says its kind, its day and the draft it was made from', async () => {
  const { result } = await readPagedWork();
  assert.equal(result.records[1].kind, 'bed');
  assert.equal(result.records[0].date, '2026-11-25');
  assert.equal(result.records[1].sourceDraftId, undefined);
  assert.equal(result.records[2].sourceDraftId, 'draft', 'a record names the draft it was made from');
});

test('the work is read without the drawings of its records', async () => {
  const { requests } = await readPagedWork();
  const records = requests.find((r) => r.url.pathname.endsWith('garden_record_summaries'));
  assert.ok(!records.url.searchParams.get('select').includes('scene'), 'the calendar never downloads whole gardens');
});

test('empty scopes make no requests and lost access fails, whatever the reads beside the check answer', async () => {
  const { requests } = fakeSupabase(() => ({ data: [] }));
  assert.deepEqual(await api.loadGardensWork([]), { activities: [], records: [] });
  assert.equal(requests.length, 0);
  await assert.rejects(api.loadGardensWork(['garden']), /no longer available/);
});

test('activity failures read as a conflict, a lost connection, removed access or an unknown answer', async () => {
  const activityListError = (problem) => api.toDataError(problem, api.activityListTexts);
  const conflict = activityListError({ code: '40001' });
  assert.equal(conflict.kind, 'conflict');
  assert.match(conflict.message, /Reload/);
  assert.match(activityListError(new TypeError('Failed to fetch')).message, /Could not connect/);
  assert.match(activityListError({ code: '42501' }).message, /access to the garden was removed/);
  assert.match(activityListError({ code: 'XX000' }).message, /Something went wrong/);
});

test('a failed activity or record read fails the whole load', async () => {
  fakeSupabase(({ url }) =>
    url.pathname.endsWith('gardens') ? { data: [{ id: 'garden' }] } : { data: { code: '42501' }, status: 403 },
  );
  await assert.rejects(api.loadGardensWork(['garden']), /access to the garden was removed/);
  fakeSupabase(({ url }) =>
    url.pathname.endsWith('gardens')
      ? { data: [{ id: 'garden' }] }
      : url.pathname.endsWith('garden_activities')
        ? { data: [row] }
        : { data: { code: 'PGRST205' }, status: 404 },
  );
  await assert.rejects(api.loadGardensWork(['garden']), /Something went wrong\. Try again\./);
});

test('activity reads carry the checklist, area scope, seedbed lines and green manure links', async () => {
  const plan = [{ crop: { id: 'tomato', name: 'Tomato' }, planned: 1, buffer: 0, sources: [] }];
  const cut = { profile: 'spring', sowingId: 'sowing' };
  const { requests } = fakeSupabase(({ url }) => {
    if (url.pathname.endsWith('gardens')) return { data: [{ id: 'garden' }] };
    if (!url.pathname.endsWith('garden_activities')) return { data: [] };
    return {
      data: [
        {
          ...row,
          area_id: 'area',
          area_number: 1,
          activity_changes: [],
          work_recap: 'Recap',
          work_items: [],
          seedbed_lines: plan,
          green_manure_sowing: true,
          green_manure_cut: cut,
          completion_record_id: 'record',
        },
      ],
    };
  });
  const current = (await api.loadGardensWork(['garden'])).activities[0];
  assert.deepEqual(current.seedbedLines, plan);
  assert.equal(current.greenManureSowing, true);
  assert.deepEqual(current.greenManureCut, cut);
  assert.equal(current.areaNumber, 1);
  assert.equal(current.workRecap, 'Recap');
  assert.equal(current.completionRecordId, 'record');
  assert.equal(current.recordsLayout, true, 'a cut changes the layout even without frozen area changes');
  assert.equal(
    requests.filter((r) => r.url.pathname.endsWith('garden_activities')).length,
    1,
    'one read, no fallbacks',
  );
});

test("a garden's work reads its activities once, with their source draft and transplant count", async () => {
  const { requests } = fakeSupabase(({ url }) => {
    if (url.pathname.endsWith('gardens')) return { data: [{ id: 'garden' }] };
    if (!url.pathname.endsWith('garden_activities')) return { data: [] };
    return {
      data: [
        { ...row, source_draft_id: 'draft', source_draft_version: 3, completed_transplant_count: 12 },
        { ...row, id: 'other', activity_order: 2, source_draft_id: null, source_draft_version: null },
      ],
    };
  });
  const { activities } = await api.loadGardensWork(['garden']);
  const reads = requests.filter((r) => r.url.pathname.endsWith('garden_activities'));
  assert.equal(reads.length, 1);
  const columns = reads[0].url.searchParams.get('select').split(',');
  for (const column of ['source_draft_id', 'source_draft_version', 'completed_transplant_count'])
    assert.ok(columns.includes(column), `${column} is read`);
  assert.deepEqual(
    activities.map((activity) => [
      activity.sourceDraftId,
      activity.plannedSourceVersion,
      activity.completedTransplantCount,
    ]),
    [
      ['draft', 3, 12],
      [undefined, undefined, undefined],
    ],
  );
});

test('an activity of a type the app does not know, or a work list of another shape, is refused as unreadable', async () => {
  const answering = (values) =>
    fakeSupabase(({ url }) => {
      if (url.pathname.endsWith('gardens')) return { data: [{ id: 'garden' }] };
      if (!url.pathname.endsWith('garden_activities')) return { data: [] };
      return { data: [{ ...row, ...values }] };
    });
  answering({ activity_type: 'pruning' });
  await assert.rejects(api.loadGardensWork(['garden']), { kind: 'unknown', message: /activity_type/ });
  answering({ work_recap: '', work_items: [{ id: 'item', text: 'Weed' }] });
  await assert.rejects(api.loadGardensWork(['garden']), { kind: 'unknown', message: /work_items/ });
});

test("an activity whose changes or seedbed lines have another shape is refused by the calendar's read", async () => {
  const answering = (values) =>
    fakeSupabase(({ url }) => {
      if (url.pathname.endsWith('gardens')) return { data: [{ id: 'garden' }] };
      if (!url.pathname.endsWith('garden_activities')) return { data: [] };
      return { data: [{ ...row, ...values }] };
    });
  answering({ activity_changes: {} });
  await assert.rejects(api.loadGardensWork(['garden']), { kind: 'unknown', message: /activity_changes/ });
  answering({ activity_type: 'transplant', seedbed_lines: [{ crop: 5, planned: 3, buffer: 0, sources: [] }] });
  await assert.rejects(api.loadGardensWork(['garden']), { kind: 'unknown', message: /seedbed_lines/ });
});

// Runs `read` with the check of the garden's access unanswered, and says which tables were asked meanwhile.
async function askedBesideTheCheck(read) {
  let answer;
  const checked = new Promise((resolve) => {
    answer = () => resolve({ data: [{ id: 'garden' }] });
  });
  const { requests } = fakeSupabase(({ url }) => {
    if (!url.pathname.endsWith('gardens')) return { data: [] };
    // One garden is asked for as one row.
    return url.searchParams.get('id')?.startsWith('eq.') ? checked.then(() => ({ data: { id: 'garden' } })) : checked;
  });
  const reading = read();
  await new Promise((resolve) => setTimeout(resolve, 20));
  const asked = requests.map(({ url }) => url.pathname.split('/').at(-1)).sort();
  answer();
  await reading;
  return asked;
}

test('the check of a garden’s access and the reads of its work leave together', async () => {
  assert.deepEqual(await askedBesideTheCheck(() => api.loadGardensWork(['garden'])), [
    'garden_activities',
    'garden_record_summaries',
    'gardens',
  ]);
});
