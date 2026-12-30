import assert from 'node:assert/strict';
import { test } from 'node:test';

import { createDatabase } from '../../support/database.mjs';

// Catalogue content comes from an import or from administrators, never from migrations.
test('a fresh database has every catalogue table empty', async () => {
  const db = await createDatabase();
  try {
    const tables = (await db.query('select unnest(private.catalogue_tables()) as name')).rows.map((row) => row.name);
    assert.ok(tables.includes('mulch_types'));
    const seeded = [];
    for (const name of tables) {
      const count = (await db.query(`select count(*)::int as count from public.${name}`)).rows[0].count;
      if (count) seeded.push(`${name}: ${count}`);
    }
    assert.deepEqual(seeded, []);
  } finally {
    await db.close();
  }
});
