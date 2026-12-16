/*
 * Compares the client's verdict on every plan of the corpus with the
 * database's. They are meant to agree; the plans on which they do not are
 * recorded in plan-corpus.database.json, and that list must not change
 * unnoticed. Record again with UPDATE_PLAN_CORPUS=1.
 */

import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';

import { createDatabase } from '../../support/database.mjs';
import { cleanupModules, loadModule } from '../../support/loader.mjs';
import { readRecords, recording, writeRecords } from '../../support/plan-corpus/plan-corpus-records.mjs';
import { planCorpus } from '../../support/plan-corpus/plan-corpus.mjs';

const model = await loadModule('tests/support/plan-corpus/plan-corpus-modules.ts', 'plan-corpus-database');
let db;

before(async () => {
  db = await createDatabase();
});

after(async () => {
  await db.close();
  cleanupModules();
});

function clientAccepts(plan, bed) {
  try {
    return model.validateAreaPlan(plan, bed) === null;
  } catch {
    return false;
  }
}

async function databaseAccepts(plan, bed) {
  const document = { id: 'bed-a', name: 'Bed', xCm: 0, yCm: 0, ...bed, areaPlan: plan };
  try {
    const result = await db.query('select private.valid_area_plans($1) as valid', [JSON.stringify([document])]);
    return result.rows[0].valid;
  } catch {
    // The validator raises on a few malformed values instead of returning false.
    return false;
  }
}

test(
  'the client and the database judge the plans of the corpus alike, but for the recorded differences',
  { todo: 'red: the database refuses the plan data the client refuses (Stage 4)' },
  async () => {
    const differences = {};
    for (const { name, plan, bed } of planCorpus()) {
      // Both sides judge the plan as it travels: JSON drops undefined fields and turns NaN into null.
      const sent = JSON.parse(JSON.stringify(plan));
      const [client, database] = [clientAccepts(sent, bed), await databaseAccepts(sent, bed)];
      if (client !== database)
        differences[name] = client
          ? 'the client accepts, the database refuses'
          : 'the client refuses, the database accepts';
    }
    if (recording) {
      writeRecords('database', differences);
      return;
    }
    assert.deepEqual(differences, readRecords('database'));
  },
);
