/*
 * The stand-in for groundRepository in the UI tests: the product catalogue is the fixture's
 * `groundCatalogue`, and a save is logged in `writes` and stored as the database would keep it.
 */

import { productSaveTexts } from '@/features/catalogue/products/api/groundErrors';
import type * as Real from '@/features/catalogue/products/api/groundRepository';

import { wordedBy } from './failures';
import { catalogueWrite, clone, fixture, noteRead, savedRevision, standsInFor } from './fixture';

export const loadGroundCatalogue: typeof Real.loadGroundCatalogue = async () => {
  noteRead('products');
  const { groundCatalogue } = fixture();
  if (!groundCatalogue) throw new Error('No product catalogue in the stand-in fixture');
  return clone(groundCatalogue);
};

export const saveGroundCatalogue: typeof Real.saveGroundCatalogue = async (table, details, current) => {
  await catalogueWrite({ table, details, current }, wordedBy(productSaveTexts));
  const data = fixture();
  const saved = { ...current, ...details, ...savedRevision(current, 'new-product') };
  if (table === 'products' && data.groundCatalogue)
    data.groundCatalogue = {
      ...data.groundCatalogue,
      products: [...data.groundCatalogue.products.filter((item) => item.id !== saved.id), saved as never],
    };
  if (table === 'product_categories' && data.groundCatalogue)
    data.groundCatalogue = {
      ...data.groundCatalogue,
      categories: [...data.groundCatalogue.categories.filter((item) => item.id !== saved.id), saved as never],
    };
  return saved as never;
};

standsInFor<typeof Real>({ loadGroundCatalogue, saveGroundCatalogue });
