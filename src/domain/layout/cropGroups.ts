/*
 * A list of plants by crop, then by cultivar, as every summary shows it: each crop once, with
 * what is counted of its cultivars under it, in the order of their names in the reader's language.
 */

import type { CropSnapshot } from './cropSnapshot';

type PlantCrop = Pick<CropSnapshot, 'id' | 'name' | 'typeVersion' | 'cultivarId' | 'cultivarName' | 'cultivarVersion'>;

/** A crop and its entries: one for each cultivar, and one, first, for its plants without a cultivar. */
export type CropGroup<T> = {
  readonly id: string;
  readonly name: string;
  readonly entries: readonly { readonly item: T; readonly cultivar: string | undefined }[];
};

type Names = {
  readonly crop: (crop: PlantCrop) => string;
  readonly cultivar: (crop: PlantCrop) => string | undefined;
};

/** Groups `items`, one for each crop choice, by crop. */
export function groupByCrop<T extends { readonly crop: PlantCrop }>(
  items: readonly T[],
  names: Names,
  locale?: string,
): CropGroup<T>[] {
  const groups = new Map<string, { id: string; name: string; entries: { item: T; cultivar: string | undefined }[] }>();
  for (const item of items) {
    const { crop } = item;
    const { id, name, typeVersion } = crop;
    const group = groups.get(id) ?? { id, name: names.crop({ id, name, typeVersion }), entries: [] };
    group.entries.push({ item, cultivar: names.cultivar(crop) });
    groups.set(id, group);
  }
  for (const { entries } of groups.values())
    entries.sort((a, b) => (a.cultivar ?? '').localeCompare(b.cultivar ?? '', locale));
  return [...groups.values()].sort((a, b) => a.name.localeCompare(b.name, locale));
}
