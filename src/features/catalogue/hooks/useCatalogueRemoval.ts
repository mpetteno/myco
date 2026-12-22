/*
 * Removing a catalogue entry once its confirmation is accepted: the entry removed through the
 * database function of its kind, then the catalogue read again. A read that fails leaves the
 * entry removed, and the words of the screen say so. A refusal rejects, for the confirmation to
 * show. See docs/catalogues.md, "Remove catalogue entries".
 */

import { useQueryClient } from '@tanstack/react-query';

import type { MulchType } from '@/domain/catalogue/mulchCatalogue';
import type { CatalogueRemovalKind } from '@/features/catalogue/api/catalogueErrors';
import { removeCatalogueEntry } from '@/features/catalogue/api/catalogueRemovalRepository';
import { readCatalogueAgain } from '@/features/catalogue/api/queries';
import { removeMulchType } from '@/features/catalogue/mulch-materials/api/mulchCatalogueRepository';
import type { TranslationKey } from '@/shared/i18n/i18n';

/** An entry to remove, with its kind: a mulch material is checked as one first. */
export type CatalogueRemoval =
  | { readonly kind: 'mulch_type'; readonly entry: MulchType }
  | { readonly kind: Exclude<CatalogueRemovalKind, 'mulch_type'>; readonly entry: { id: string; version: number } };

/** Removes an entry and reads the catalogue again; answers what the screen says of it. */
export function useCatalogueRemoval(): (removal: CatalogueRemoval) => Promise<TranslationKey> {
  const client = useQueryClient();
  return async (removal) => {
    if (removal.kind === 'mulch_type') await removeMulchType(removal.entry);
    else await removeCatalogueEntry(removal.kind, removal.entry);
    return (await readCatalogueAgain(client)) ? 'catalogue.removed' : 'catalogue.removedNotReadAgain';
  };
}
