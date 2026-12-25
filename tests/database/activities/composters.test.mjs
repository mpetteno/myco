/*
 * Composters in a draft: what the planner proposes for them, and how that work is planned,
 * completed, recorded on a past day and refused.
 */

import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';

import { createDatabase, rejectsWith } from '../../support/database.mjs';
import { activityCalls, base, bed, id, owner, users } from '../../support/fixtures/activities.mjs';
import { seedCatalogue } from '../../support/fixtures/catalogue.mjs';

let db;
const { one, user, asService, save, createGarden, latestRecord, recordComposters, review } = activityCalls(() => db);

const bin = { id: id(), name: 'Bin', shape: 'cube', sideCm: 50, xCm: 250, yCm: 0 };
const round = { id: id(), name: 'Round', shape: 'cylinder', radiusCm: 25, heightCm: 70, xCm: 350, yCm: 0 };

const work = (composterId, plannedDate = '2026-03-03', more = {}) => ({
  activityType: 'composter',
  plannedDate,
  title: 'Composter work',
  composterId,
  ...more,
});

const schedule = async (draft, rows) => {
  const info = await review(draft);
  const call = "select * from public.schedule_garden_activities($1,$2,$3,'UTC',$4,$5,$6,$7)";
  return (await db.query(call, [draft.garden_id, draft.id, draft.version, info.baseId, info.baseVersion, id(), rows]))
    .rows;
};

const complete = async (activity, date) =>
  (
    await one("select public.complete_garden_activity($1,$2,$3,$4,$5,'UTC','',true) as result", [
      activity.garden_id,
      activity.id,
      activity.version,
      id(),
      date,
    ])
  ).result.activity;

const change = (before, after) => ({
  bed: null,
  area: null,
  facet: 'composter',
  composter: (after ?? before).id,
  before,
  after,
});

const withoutNulls = ({ bounds: _bounds, ...rest }) => rest;

const proposed = async (draft) =>
  (await review(draft)).proposals.map(({ type, changes }) => [type, changes.map(withoutNulls)]);

before(async () => {
  db = await createDatabase({ users });
  await seedCatalogue(db);
  await user(owner);
});

after(() => db.close());

test('each composter added, moved, changed or removed in a draft is one proposed work', async () => {
  const garden = await createGarden({ ...base, composters: [bin, round] });
  const same = await save(garden, { ...base, composters: [round, bin] });
  assert.deepEqual(await proposed(same), [], 'their order is no change');

  const third = { ...bin, id: id(), name: 'Third', xCm: 440 };
  const moved = { ...bin, yCm: 200 };
  const draft = await save(garden, { ...base, composters: [moved, third] });
  const byId = ([, [a]], [, [b]]) => a.composter.localeCompare(b.composter);
  assert.deepEqual(
    (await proposed(draft)).sort(byId),
    [
      ['composter', [change(bin, moved)]],
      ['composter', [change(round, null)]],
      ['composter', [change(null, third)]],
    ].sort(byId),
  );
});

test('composter work is planned, then changes the garden only on the day it is done', async () => {
  const garden = await createGarden({ ...base, composters: [bin, round] });
  const moved = { ...bin, yCm: 200, name: 'Moved bin' };
  const draft = await save(garden, { ...base, composters: [moved] });
  const [move, removal] = await schedule(draft, [work(bin.id), work(round.id, '2026-03-04')]);
  assert.deepEqual([move.activity_type, move.bed_id], ['composter', null]);
  assert.deepEqual(move.activity_changes.map(withoutNulls), [change(bin, moved)]);
  assert.deepEqual((await latestRecord(garden)).scene.composters, [bin, round]);
  await rejectsWith(schedule(draft, [work(bin.id)]), 'P4513');

  // Done days ago, not today.
  const done = await complete(move, '2026-03-02');
  const record = await one('select record_date::text as day, scene, title from public.garden_records where id=$1', [
    done.completion_record_id,
  ]);
  assert.deepEqual([record.day, record.title], ['2026-03-02', 'Composter work']);
  assert.deepEqual(record.scene.composters, [moved, round]);
  assert.deepEqual(record.scene.beds, [bed]);
  await complete(removal, '2026-03-05');
  assert.deepEqual((await latestRecord(garden)).scene.composters, [moved]);
  assert.deepEqual(await proposed(draft), []);
});

test('composter work names one composter that the draft changes, and no bed', async () => {
  const garden = await createGarden({ ...base, composters: [bin, round] });
  const draft = await save(garden, { ...base, composters: [{ ...bin, yCm: 200 }, round] });
  await rejectsWith(schedule(draft, [work(undefined)]), '22023');
  await rejectsWith(schedule(draft, [work(round.id)]), '22023');
  await rejectsWith(schedule(draft, [work(id())]), '22023');
  await rejectsWith(schedule(draft, [work(bin.id, '2026-03-03', { bedId: bed.id })]), '22023');
  await rejectsWith(schedule(draft, [{ ...work(bin.id), activityType: 'care' }]), '22023');
});

test('a bed and a composter that change places are one work on the whole garden', async () => {
  const small = { ...bed, widthCm: 100, lengthCm: 100 };
  const garden = await createGarden({ ...base, beds: [small], composters: [bin] });
  const swapped = { ...base, beds: [{ ...small, xCm: 250 }], composters: [{ ...bin, xCm: 0 }] };
  const draft = await save(garden, swapped);
  const [[type, changes], ...others] = await proposed(draft);
  assert.deepEqual([type, changes.map(({ facet }) => facet), others], ['layout', ['bed', 'composter'], []]);
  await rejectsWith(schedule(draft, [work(bin.id)]), 'P4511');
  const [activity] = await schedule(draft, [{ activityType: 'layout', plannedDate: '2026-03-03', title: 'Swap' }]);
  await complete(activity, '2026-03-03');
  const { scene } = await latestRecord(garden);
  assert.deepEqual([scene.beds, scene.composters], [swapped.beds, swapped.composters]);
});

test('two composters that change places are one work too', async () => {
  const other = { ...bin, id: id(), name: 'Other', xCm: 400 };
  const garden = await createGarden({ ...base, composters: [bin, other] });
  const draft = await save(garden, {
    ...base,
    composters: [
      { ...bin, xCm: 400 },
      { ...other, xCm: 250 },
    ],
  });
  assert.deepEqual(
    (await proposed(draft)).map(([type, changes]) => [type, changes.length]),
    [['layout', 2]],
  );
});

test('planned composter work no longer applies once the composter was moved elsewhere', async () => {
  const garden = await createGarden({ ...base, composters: [bin] });
  const draft = await save(garden, { ...base, composters: [{ ...bin, yCm: 200 }] });
  const [move] = await schedule(draft, [work(bin.id)]);
  await recordComposters(garden, [{ ...bin, yCm: 300 }]);
  const { day } = await one("select (now() at time zone 'UTC')::date::text as day");
  await rejectsWith(complete(move, day), 'P4510');
});

test('a planned bed that a composter now stands in the way of is refused with both names', async () => {
  const garden = await createGarden();
  const herbs = { id: 'herbs', name: 'Herbs', xCm: 310, yCm: 0, widthCm: 100, lengthCm: 100 };
  const draft = await save(garden, { ...base, beds: [bed, herbs] });
  const [build] = await schedule(draft, [
    { activityType: 'layout', plannedDate: '2026-03-03', title: 'Build', bedId: 'herbs' },
  ]);
  await recordComposters(garden, [round]);
  const { day } = await one("select (now() at time zone 'UTC')::date::text as day");
  await assert.rejects(complete(build, day), (error) => {
    assert.equal(error.code, 'P4511');
    assert.deepEqual(JSON.parse(error.detail), { bed: 'Herbs', composter: 'Round' });
    return true;
  });
});

test('completed composter work is in the subscribed calendar', async () => {
  const garden = await createGarden({ ...base, composters: [bin] });
  const draft = await save(garden, { ...base, composters: [] });
  const [removal] = await schedule(draft, [work(bin.id)]);
  await complete(removal, '2026-03-03');
  const { subscription } = await one(
    "select public.save_garden_calendar_subscription($1,null,array['completed'],array['composter']) as subscription",
    [garden],
  );
  await asService();
  try {
    const { feed } = await one('select public.read_garden_calendar_feed($1) as feed', [subscription.feedId]);
    assert.ok(feed.events.some((event) => event.title === 'Composter work'));
  } finally {
    await user(owner);
  }
});
