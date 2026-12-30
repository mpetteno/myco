/*
 * What a crop picker or a suggestion offers, as the text of an option: a crop, one of its
 * cultivars or a seed mixture, and the snapshot of the crop it names.
 * See docs/code-style.md, "Values".
 */

import type { PlantCatalogue } from '@/domain/catalogue/catalogue';

import { snapshotCrop } from './cropSnapshot';
import type { CropSnapshot } from './cropSnapshot';

// What a crop picker offers: a crop, one of its cultivars, or a seed mixture.
const pickKinds = ['crop', 'cultivar', 'mixture'] as const;

/** What a crop picker offers: a crop, one of its cultivars, or a seed mixture. */
export type PickKind = (typeof pickKinds)[number];

/**
 * The key a crop picker or a suggestion gives a choice: a crop's id as it is, a cultivar's or a
 * seed mixture's after its kind. `parsePickerKey` reads it back.
 */
export const pickerKey = (kind: PickKind, id: string): string => (kind === 'crop' ? id : `${kind}:${id}`);

/** What a picker key names. A key with no kind before it is a crop's id. */
export function parsePickerKey(key: string): { readonly kind: PickKind; readonly id: string } {
  for (const kind of ['cultivar', 'mixture'] as const)
    if (key.startsWith(`${kind}:`)) return { kind, id: key.slice(kind.length + 1) };
  return { kind: 'crop', id: key };
}

/**
 * The crop or cultivar a picker key names, as a snapshot. Undefined when the catalogue lacks
 * it, when there is no catalogue, and for a seed mixture, which is not one crop.
 */
export function snapshotFromPickerKey(
  key: string,
  catalogue: PlantCatalogue | null | undefined,
): CropSnapshot | undefined {
  const { kind, id } = parsePickerKey(key);
  if (!catalogue || kind === 'mixture') return undefined;
  const cultivar = kind === 'cultivar' ? catalogue.cultivars?.find((item) => item.id === id) : undefined;
  if (kind === 'cultivar' && !cultivar) return undefined;
  const crop = catalogue.crops.find((item) => item.id === (cultivar?.cropId ?? id));
  return crop ? snapshotCrop(crop, catalogue, cultivar) : undefined;
}
