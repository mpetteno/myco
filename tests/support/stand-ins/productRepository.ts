/*
 * The stand-in for productRepository in the UI tests: the product catalogue is the fixture's
 * `productCatalogue` (`productLoadError` fails its load, `productLoadWait` holds it), and a save is logged in `writes` and
 * stored as the database would keep it.
 */

import type { Product, ProductCategory, ProductUnit } from '@/domain/catalogue/productCatalogue';
import { productSaveTexts } from '@/features/catalogue/products/api/productErrors';
import type * as Real from '@/features/catalogue/products/api/productRepository';
import { dataErrorOfKind, toDataError } from '@/shared/errors/dataError';

import { wordedBy } from './failures';
import {
  answer,
  catalogueWrite,
  clone,
  createdBefore,
  fixture,
  noteRead,
  offline,
  savedRevision,
  standsInFor,
} from './fixture';

export const loadProductCatalogue: typeof Real.loadProductCatalogue = async () => {
  noteRead('products');
  await fixture().productLoadWait?.();
  const { productCatalogue, productLoadError } = fixture();
  if (productLoadError) throw toDataError(offline);
  if (!productCatalogue) throw new Error('No product catalogue in the stand-in fixture');
  return clone(productCatalogue);
};

// The columns a form's details save, as the real repository writes them.
const rateColumns = (rate: { amount: number; unit: ProductUnit } | null) => ({
  rate_amount: rate?.amount ?? null,
  rate_unit: rate?.unit ?? null,
});

// Keeps a saved entry in the fixture's product catalogue, in place of its old version, and
// answers it; a new one named as another of `section` is refused as the database's names are,
// and one an earlier press wrote is written over (createdBefore).
async function keep<Entry extends { readonly id: string; readonly name: string; readonly version: number }>(
  section: 'products' | 'categories',
  {
    values,
    current,
    created,
  }: {
    values: Record<string, unknown> & { name: string };
    current?: { id: string; version: number };
    created?: string;
  },
): Promise<Entry> {
  const mapError = wordedBy(productSaveTexts);
  await catalogueWrite(
    { table: section === 'products' ? 'products' : 'product_categories', details: values, current, created },
    mapError,
  );
  const data = fixture();
  const stored = (data.productCatalogue?.[section] ?? []) as readonly Entry[];
  const changed = () => dataErrorOfKind('conflict', productSaveTexts);
  const base = current ?? createdBefore(stored, { created, name: values.name }, { mapError, changed });
  const saved = { ...base, ...values, ...savedRevision(base, created ?? 'new-product') } as unknown as Entry;
  if (data.productCatalogue)
    data.productCatalogue = {
      ...data.productCatalogue,
      [section]: [...stored.filter((item) => item.id !== saved.id), saved],
    };
  answer('saveCatalogueEntry', mapError);
  return saved;
}

export const saveProduct: typeof Real.saveProduct = async (details, current, created) => {
  const { photoPath } = details;
  const values = {
    name: details.name.trim(),
    category_id: details.categoryId,
    notes: details.notes.trim(),
    ...rateColumns(details.rate),
    ...(photoPath === undefined ? {} : { photo_path: photoPath }),
  };
  return keep<Product>('products', { values, current, created });
};

export const saveProductCategory: typeof Real.saveProductCategory = async (details, current, created) =>
  keep<ProductCategory>('categories', {
    values: { name: details.name.trim(), ...rateColumns(details.rate) },
    current,
    created,
  });

export const archiveProduct: typeof Real.archiveProduct = async (current, archived) =>
  keep<Product>('products', { values: { name: current.name, archived }, current });

standsInFor<typeof Real>({ loadProductCatalogue, saveProduct, saveProductCategory, archiveProduct });
