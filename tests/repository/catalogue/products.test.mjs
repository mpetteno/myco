import assert from 'node:assert/strict';
import { after, test } from 'node:test';

import { cleanupModules, loadModule } from '../../support/loader.mjs';
import { fakeSupabase } from '../../support/supabase-client.mjs';

const ground = await loadModule('tests/repository/catalogue/products-modules.ts', 'catalogue-products');
const { saveGroundCatalogue } = ground;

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

const productRow = {
  id: 'product-new',
  category_id: 'organic',
  name: 'Pine biochar',
  notes: '',
  rate_amount: 2,
  rate_unit: 'kg',
  archived: false,
  photo_path: null,
  version: 1,
};

const domainValues = { todo: "red: a product's and a category's save take the domain's values (Stage 6zg)" };

test("a product's save takes its details and writes them under the new product's id", domainValues, async () => {
  const { requests } = fakeSupabase(() => ({ data: productRow }));
  const product = await ground.saveProduct(
    { name: ' Pine biochar ', categoryId: 'organic', notes: ' ', rate: { amount: 2, unit: 'kg' } },
    undefined,
    'product-new',
  );
  assert.equal(product.id, 'product-new');
  assert.deepEqual(requests[0].body, {
    id: 'product-new',
    name: 'Pine biochar',
    category_id: 'organic',
    notes: '',
    rate_amount: 2,
    rate_unit: 'kg',
  });
});

test("a category's save takes its name and rate; no rate clears both columns", domainValues, async () => {
  const { requests } = fakeSupabase(() => ({ data: { id: 'organic', name: 'Organic', version: 2 } }));
  await ground.saveProductCategory({ name: 'Organic', rate: null }, { id: 'organic', version: 1 });
  assert.deepEqual(requests[0].body, { name: 'Organic', rate_amount: null, rate_unit: null });
  assert.equal(requests[0].url.searchParams.get('version'), 'eq.1');
});

test('archiving a product saves only its flag, at the version it was read', domainValues, async () => {
  const { requests } = fakeSupabase(() => ({ data: [{ ...productRow, archived: true, version: 2 }] }));
  const product = await ground.archiveProduct({ ...productRow }, true);
  assert.equal(product.archived, true);
  assert.deepEqual(requests[0].body, { archived: true });
  assert.equal(requests[0].url.searchParams.get('id'), 'eq.product-new');
  assert.equal(requests[0].url.searchParams.get('version'), 'eq.1');
});
