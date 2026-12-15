/*
 * The stand-in for groundRepository in the UI tests: the product catalogue is the fixture's
 * `groundCatalogue`, always loaded, and a save is logged in `writes` and stored as the database
 * would keep it.
 */

import type * as Real from '@/features/catalogue/products/api/groundRepository';

import { catalogueWrite, clone, fixture, logTo, savedRevision, standsInFor } from './fixture';

export const loadGroundCatalogue: typeof Real.loadGroundCatalogue = async () => {
  const { groundCatalogue } = fixture();
  if (!groundCatalogue) throw new Error('No product catalogue in the stand-in fixture');
  return clone(groundCatalogue);
};

export const useGroundCatalogue: typeof Real.useGroundCatalogue = () => ({
  data: fixture().groundCatalogue,
  loading: false,
  error: false,
  retry: () => {},
});

export const saveGroundCatalogue: typeof Real.saveGroundCatalogue = async (table, details, current) => {
  // The real repository throws the database's refusal as it is; the screen picks the message.
  await catalogueWrite({ table, details, current }, (problem) => problem);
  const data = fixture();
  const saved = { ...current, ...details, ...savedRevision(current, 'new-product') };
  if (table === 'products' && data.groundCatalogue)
    data.groundCatalogue = {
      ...data.groundCatalogue,
      products: [...data.groundCatalogue.products.filter((item) => item.id !== saved.id), saved as never],
    };
  return saved as never;
};

export const removePreparationRate: typeof Real.removePreparationRate = async (rate) => {
  logTo('removals', { kind: 'preparation_rate', current: rate });
};

standsInFor<typeof Real>({ loadGroundCatalogue, useGroundCatalogue, saveGroundCatalogue, removePreparationRate });
