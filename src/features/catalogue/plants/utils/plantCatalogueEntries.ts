/*
 * The loaded plant catalogue after a save or a removal, without loading it again: a saved
 * entry replaces its old version or joins the list, and families and crops stay sorted by name.
 */

import type { Catalogue } from '@/domain/catalogue/catalogue';
import type { CatalogueSection, CatalogueSelection } from '@/features/catalogue/components/CatalogueEntries';

/** The catalogue with a saved entry in its list. */
export function withSavedEntry(
  current: Catalogue | null,
  key: CatalogueSection,
  entry: CatalogueSelection,
): Catalogue | null {
  if (!current) return current;
  const entries: readonly CatalogueSelection[] = current[key];
  const next = entries.some((item) => item.id === entry.id)
    ? entries.map((item) => (item.id === entry.id ? entry : item))
    : [...entries, entry];
  next.sort((a, b) => a.name.localeCompare(b.name));
  return { ...current, [key]: next };
}

/** The catalogue without a removed family or crop. */
export function withoutEntry(current: Catalogue | null, key: CatalogueSection, id: string): Catalogue | null {
  return current && { ...current, [key]: current[key].filter((item) => item.id !== id) };
}
