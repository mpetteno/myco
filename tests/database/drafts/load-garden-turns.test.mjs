/*
 * The turns Actual state draws on the recorded garden: `load_garden_turns` answers, for each area, the
 * turns of the draft that counts for it, which is the open draft changed last that holds the area,
 * or else the closed one changed last. A record holds no turns, so they are read from the drafts.
 */

import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';
import { setTimeout as pause } from 'node:timers/promises';

import { createDatabase } from '../../support/database.mjs';
import { activityCalls, base, bed, outsider, owner, users } from '../../support/fixtures/activities.mjs';
import { seedCatalogue } from '../../support/fixtures/catalogue.mjs';
import { patternArea, patternPlan } from '../../support/fixtures/patterns.mjs';

let db, own;
const { one, user, save: saveDraft, record } = activityCalls(() => db);

// Which draft changed last is told by the clock, and the test database's clock counts milliseconds.
const save = async (garden, document, ...existing) => {
  await pause(2);
  return saveDraft(garden, document, ...existing);
};

const planted = (areaId, xCm, values = {}) => ({
  ...patternArea('single', { id: areaId, xCm, widthCm: 50, lengthCm: 100, rowCount: 1 }),
  ...values,
});

const lettuces = planted('a', 0);
const beans = planted('b', 100);
const inTurns = (turns, more = {}) => ({ ...lettuces, succession: { turns, ...more } });
const garden = (...areas) => ({ ...base, beds: [{ ...bed, areaPlan: patternPlan(...areas) }] });

// A garden with no draft and nothing recorded.
const newGarden = async () =>
  (
    await one(
      'insert into public.gardens(owner_id,name,width_cm,length_cm,location) values($1,$2,500,500,$3) returning id',
      [owner, 'Garden', { countryCode: 'IT', regionCode: 'IT-25', displayName: 'Lombardia' }],
    )
  ).id;

const turnsOf = async (gardenId = own) => (await one('select public.load_garden_turns($1) as turns', [gardenId])).turns;

const setClosed = async (draft, closed) => {
  await pause(2);
  return one('select * from public.set_garden_draft_closed($1,$2,$3,$4)', [own, draft.id, draft.version, closed]);
};

// A draft closes once something of it is recorded.
const close = async (draft) => {
  await record(draft, '2026-03-01');
  return setClosed(draft, true);
};

before(async () => {
  db = await createDatabase({ users });
  await seedCatalogue(db);
});

beforeEach(async () => {
  await user(owner);
  own = await newGarden();
});

after(() => db.close());

test('a garden without drafts has no turns', async () => {
  assert.deepEqual(await turnsOf(), {});
});

test("an open draft's turns are answered by area, as the draft has them, and an area planted at once is not", async () => {
  await save(own, garden(inTurns(3, { intervalDays: 10, turned: true }), beans));
  assert.deepEqual(await turnsOf(), { a: { turns: 3, intervalDays: 10, turned: true } });
});

test('among open drafts, the one changed last counts', async () => {
  const first = await save(own, garden(inTurns(3), beans));
  await save(own, garden(inTurns(4), beans));
  assert.deepEqual(await turnsOf(), { a: { turns: 4 } });
  await save(own, garden(inTurns(5), beans), first.id, first.version);
  assert.deepEqual(await turnsOf(), { a: { turns: 5 } });
});

test('of open drafts changed at the same moment, the one made first counts', async () => {
  const first = await save(own, garden(inTurns(3), beans));
  const second = await save(own, garden(inTurns(4), beans));
  // One transaction has one moment, as a recording that changes several open drafts has.
  await db.exec('begin');
  await saveDraft(own, garden(inTurns(6), beans), second.id, second.version);
  await saveDraft(own, garden(inTurns(5), beans), first.id, first.version);
  await db.exec('commit');
  assert.deepEqual(await turnsOf(), { a: { turns: 5 } });
});

test('an open draft counts before a closed one, also when it ended the turns', async () => {
  const closed = await close(await save(own, garden(inTurns(3), beans)));
  const open = await save(own, garden(inTurns(4), beans));
  // The closed draft is the one changed last: it still does not count.
  await setClosed(await setClosed(closed, false), true);
  assert.deepEqual(await turnsOf(), { a: { turns: 4 } });
  await save(own, garden(lettuces, beans), open.id, open.version);
  assert.deepEqual(await turnsOf(), {});
});

test("a closed draft's turns are answered when no open draft holds the area, and of two closed drafts the one changed last counts", async () => {
  const older = await close(await save(own, garden(inTurns(3), beans)));
  await save(own, garden(beans));
  assert.deepEqual(await turnsOf(), { a: { turns: 3 } });
  await close(await save(own, garden(inTurns(6), beans)));
  assert.deepEqual(await turnsOf(), { a: { turns: 6 } });
  await setClosed(await setClosed(older, false), true);
  assert.deepEqual(await turnsOf(), { a: { turns: 3 } });
});

test('the turns are those of the garden asked for, and someone who is not a member of it gets none', async () => {
  await save(own, garden(inTurns(3), beans));
  const other = await newGarden();
  assert.deepEqual(await turnsOf(other), {});
  await user(outsider);
  assert.deepEqual(await turnsOf(), {});
});
