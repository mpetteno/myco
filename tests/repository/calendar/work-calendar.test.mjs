import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { createClient } from '@supabase/supabase-js';

import { loadModule, cleanupModules } from '../../support/loader.mjs';
const api = await loadModule('tests/support/modules/work-calendar.ts', 'work-repository');
after(cleanupModules);

const row = {
  id: 'task',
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
};

function fixture(handler) {
  const requests = [];
  globalThis.__mycoAuthClient = createClient('https://fixture.supabase.co', 'sb_publishable_fixture', {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: {
      fetch: async (input, init = {}) => {
        const request = {
          url: new URL(input),
          body: init.body ? JSON.parse(init.body) : null,
          accept: new Headers(init.headers).get('Accept'),
        };
        requests.push(request);
        const { data, status = 200 } = handler(request);
        return new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });
      },
    },
  });
  return requests;
}

test('work reads are permission-checked and paginated independently, retaining deleted and layout-only records', async () => {
  const requests = fixture(({ url }) => ({
    data: url.pathname.endsWith('gardens')
      ? [{ id: 'garden' }]
      : url.pathname.endsWith('garden_activities')
        ? url.searchParams.get('activity_order') === 'gt.0'
          ? Array.from({ length: 200 }, (_, i) => ({ ...row, id: `task-${i}`, activity_order: i + 1 }))
          : [{ ...row, activity_order: 201 }]
        : [
            {
              id: 'event',
              garden_id: 'garden',
              record_order: 1,
              record_date: '2026-11-25',
              kind: 'layout',
              title: 'Removed',
              notes: '',
              deleted_at: '2026-11-26',
            },
            {
              id: 'move',
              garden_id: 'garden',
              record_order: 2,
              record_date: '2026-11-25',
              kind: 'bed',
              title: 'Moved',
              notes: '',
              layout_only: true,
            },
          ],
  }));
  const result = await api.loadWork(['garden']);
  assert.equal(result.tasks.length, 201);
  assert.equal(result.events[0].deleted, true);
  assert.equal(result.events[1].layoutOnly, true);
  assert.equal(result.events[1].kind, 'bed');
  assert.equal(result.events[0].date, '2026-11-25');
  assert.ok(requests.some((r) => r.url.searchParams.get('activity_order') === 'gt.200'));
  assert.ok(
    requests
      .filter((r) => !r.url.pathname.endsWith('gardens'))
      .every((r) => r.url.searchParams.get('garden_id') === 'in.(garden)'),
  );
  const records = requests.find((r) => r.url.pathname.endsWith('garden_record_summaries'));
  assert.equal(
    records.url.searchParams.get('deleted_at'),
    null,
    'deleted records stay listed so their activities can say so',
  );
  assert.ok(!records.url.searchParams.get('select').includes('scene'), 'the calendar never downloads whole gardens');
});

test('empty scopes make no requests and lost access fails without reading private activity or record rows', async () => {
  const requests = fixture(() => ({ data: [] }));
  assert.deepEqual(await api.loadWork([]), { tasks: [], events: [] });
  assert.equal(requests.length, 0);
  await assert.rejects(api.loadWork(['garden']), /no longer available/);
  assert.equal(requests.length, 1);
});

test('storage errors preserve conflicts, permission failures and connection messages', async () => {
  const conflict = api.taskError({ code: '40001' });
  assert.equal(conflict.conflict, true);
  assert.match(conflict.message, /Reload/);
  assert.match(api.taskError(new Error('This task is no longer planned.')).message, /no longer planned/);
  assert.match(api.taskError(new TypeError('Failed to fetch')).message, /task storage/);
  assert.match(api.taskError({ code: '42501' }).message, /access|permission/i);
});

test('a failed activity or record read fails the whole load', async () => {
  fixture(({ url }) =>
    url.pathname.endsWith('gardens') ? { data: [{ id: 'garden' }] } : { data: { code: '42501' }, status: 403 },
  );
  await assert.rejects(api.loadWork(['garden']), /access was removed/);
  fixture(({ url }) =>
    url.pathname.endsWith('gardens')
      ? { data: [{ id: 'garden' }] }
      : url.pathname.endsWith('garden_activities')
        ? { data: [row] }
        : { data: { code: 'PGRST205' }, status: 404 },
  );
  await assert.rejects(api.loadWork(['garden']), /task storage/);
});

test('activity reads carry the checklist, area scope, seedbed plan and green manure links', async () => {
  const plan = [{ plant: { id: 'tomato', name: 'Tomato' }, planned: 1, buffer: 0, sources: [] }];
  const cut = { profile: 'spring', sowingId: 'sowing' };
  const requests = fixture(({ url }) => {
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
          seedbed_plan: plan,
          green_manure_sowing: true,
          green_manure_cut: cut,
          completion_record_id: 'record',
        },
      ],
    };
  });
  const current = (await api.loadWork(['garden'])).tasks[0];
  assert.deepEqual(current.seedbedPlan, plan);
  assert.equal(current.greenManureSowing, true);
  assert.deepEqual(current.greenManureCut, cut);
  assert.equal(current.areaNumber, 1);
  assert.equal(current.workRecap, 'Recap');
  assert.equal(current.completionEventId, 'record');
  assert.equal(current.recordsLayout, true, 'a cut changes the layout even without frozen area changes');
  assert.equal(
    requests.filter((r) => r.url.pathname.endsWith('garden_activities')).length,
    1,
    'one read, no fallbacks',
  );
});
