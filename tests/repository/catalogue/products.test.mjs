import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';
import { fakeSupabase } from '../../support/supabase-client.mjs';

const { saveGroundCatalogue } = await loadModule(
  'tests/repository/catalogue/products-modules.ts',
  'catalogue-products',
);

after(cleanupModules);

test('saving a product whose version changed meanwhile is a conflict', async () => {
  const { requests } = fakeSupabase([{ data: [], status: 200 }]);
  await assert.rejects(saveGroundCatalogue('products', { name: 'Pine biochar' }, { id: 'product', version: 3 }), {
    kind: 'conflict',
    messageKey: 'catalogue.saveConflict',
  });
  const [request] = requests;
  assert.equal(request.method, 'PATCH');
  assert.equal(request.url.searchParams.get('id'), 'eq.product');
  assert.equal(request.url.searchParams.get('version'), 'eq.3');
});
