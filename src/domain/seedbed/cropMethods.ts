/*
 * How each crop of a draft's row area goes in, as the bed editor shows and switches it: as a
 * transplant while the seedbed has a link for it, else sown in place along its rows. Plan draft
 * reads the same links, so a choice made in either place is the choice of both.
 * See docs/areas.md, "Transplant or direct sowing".
 */

import { rowAreas } from '@/domain/layout/areaPlan';
import type { PatternRowArea } from '@/domain/layout/areaPlan';
import type { Bed } from '@/domain/layout/bed';
import { cropSelectionKey } from '@/domain/layout/cropSnapshot';
import { patternComponents } from '@/domain/layout/rowPattern';
import { everyValue } from '@/shared/types/everyValue';

import { emptySeedbed, seedbedLinkKey, setEstablishment, withLinkedSuccession } from './seedbed';
import type { DraftSeedbed, Establishment, SeedbedLinkTarget } from './seedbed';

/** How a crop goes in: as a transplant, or sown in place. */
export type CropMethod = Establishment['method'];

/** The methods, in the order a field offers them: the one every new crop starts with first. */
export const cropMethods = everyValue<CropMethod>()(['transplant', 'direct']);

/**
 * The method of a crop of a row area. `saved` is the bed as the draft has it: a crop it does not
 * grow there yet joins as a transplant when the plan shown is saved.
 */
export function cropMethod(seedbed: DraftSeedbed | undefined, saved: Bed, target: SeedbedLinkTarget): CropMethod {
  const linked = (seedbed ?? emptySeedbed).links.some((link) => seedbedLinkKey(link) === seedbedLinkKey(target));
  if (linked) return 'transplant';
  const area = rowAreas(saved.areaPlan).find(({ id }) => id === target.areaId);
  return area && cropKeys(area).includes(target.cropKey) ? 'direct' : 'transplant';
}

/** Whether the choice leaves the area no crop to transplant, which ends the turns of an area planted in turns. */
export function leavesNoTransplant(seedbed: DraftSeedbed | undefined, choice: Establishment): boolean {
  if (choice.method !== 'direct') return false;
  return !(seedbed ?? emptySeedbed).links.some(
    ({ bedId, areaId, cropKey }) =>
      bedId === choice.bedId && areaId === choice.areaId && !choice.cropKeys.includes(cropKey),
  );
}

/**
 * The document after crops of a row area are switched to a method: only crops the area grows, and
 * only those that go in another way now, so a link that stays keeps what the planner marked on it.
 * An area in turns left with no crop to transplant is planted at once. The same document when
 * nothing changes.
 */
export function withCropMethod<Document extends { readonly beds: readonly Bed[]; readonly seedbed?: DraftSeedbed }>(
  document: Document,
  choice: Establishment,
): Document {
  const bed = document.beds.find(({ id }) => id === choice.bedId);
  const area = rowAreas(bed?.areaPlan).find(({ id }) => id === choice.areaId);
  if (!bed || !area) return document;
  const grown = cropKeys(area);
  const switched = choice.cropKeys.filter(
    (cropKey) => grown.includes(cropKey) && cropMethod(document.seedbed, bed, { ...choice, cropKey }) !== choice.method,
  );
  if (!switched.length) return document;
  const seedbed = setEstablishment(document.seedbed ?? emptySeedbed, { ...choice, cropKeys: switched });
  return withLinkedSuccession({ ...document, seedbed });
}

// The crops chosen in a row area, by their keys.
const cropKeys = ({ pattern }: PatternRowArea): string[] =>
  patternComponents(pattern)
    .filter(({ crop }) => crop.id)
    .map(({ crop }) => cropSelectionKey(crop));
