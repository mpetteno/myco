/*
 * The seedbed of a draft: links that mark a crop of a row area as transplanted, and seeds sown
 * without a destination. Seeds to sow are the plants wanted
 * divided by the catalogue's survival rate, rounded up. The database checks the same limits.
 * See docs/actual-state.md, "Seedbed".
 */

import { seedbedSurvivalPercent } from '@/domain/catalogue/cropGuidance';
import type { ReferenceTablesWithCrops } from '@/domain/catalogue/referenceTables';
import { DATABASE_INTEGER_MAX, MAX_ID_LENGTH } from '@/domain/fieldLimits';
import { rowAreas } from '@/domain/layout/areaPlan';
import { MAX_PLANTS_PER_BED } from '@/domain/layout/areaRows';
import type { Bed } from '@/domain/layout/bed';
import { cropSelectionKey, validCropIdentity } from '@/domain/layout/cropSnapshot';
import type { CropIdentity } from '@/domain/layout/cropSnapshot';
import { previewPlan } from '@/domain/layout/planPreview';
import type { AreaPreview } from '@/domain/layout/planPreview';
import { patternComponents } from '@/domain/layout/rowPattern';
import { hasOnlyFields } from '@/shared/types/hasOnlyFields';
import type { FieldsOf } from '@/shared/types/hasOnlyFields';
import type { Mutable } from '@/shared/types/mutable';
import { FULL_PERCENT } from '@/shared/units/percent';

export type SeedbedCrop = CropIdentity;

/** A crop of a row area raised as seedlings for transplanting; the planner mark says the planner also schedules its sowing. */
export type SeedbedLink = {
  readonly bedId: string;
  readonly areaId: string;
  readonly cropKey: string;
  readonly transplantOnly: true;
  readonly sowingManagedInPlanner?: true;
};

/** The crop of a row area a link points to. */
export type SeedbedLinkTarget = Pick<SeedbedLink, 'bedId' | 'areaId' | 'cropKey'>;

export type ManualSowing = { readonly crop: SeedbedCrop; readonly seeds: number };

// Which row areas to count: the linked ones, or every one.
type SeedbedScope = 'linked' | 'all';

/** How an area's crops start: sown in place, or transplanted from the seedbed. */
export type Establishment = {
  readonly bedId: string;
  readonly areaId: string;
  readonly cropKeys: readonly string[];
  readonly method: 'direct' | 'transplant';
};

export type DraftSeedbed = {
  readonly links: readonly SeedbedLink[];
  readonly manual: readonly ManualSowing[];
};

type Contribution = {
  readonly bedId: string;
  readonly bedName: string;
  readonly areaId: string;
  readonly areaNumber: number;
  readonly count: number;
  readonly transplantTarget?: number;
};

export type SeedbedGroup = {
  readonly key: string;
  readonly crop: SeedbedCrop;
  readonly sources: readonly Contribution[];
};

export const emptySeedbed: DraftSeedbed = { links: [], manual: [] };
export const MAX_MANUAL_SEEDS = DATABASE_INTEGER_MAX;

/** With the lowest survival, one seed in a hundred, every plant of a plan needs a hundred seeds. */
export const MAX_DESTINATION_SEEDS = MAX_PLANTS_PER_BED * FULL_PERCENT;

const linkFields: FieldsOf<SeedbedLink> = {
  bedId: true,
  areaId: true,
  cropKey: true,
  transplantOnly: true,
  sowingManagedInPlanner: true,
};

/** The longest crop key: a crop's and a cultivar's identifiers joined by one character. */
export const MAX_CROP_KEY_LENGTH = 2 * MAX_ID_LENGTH + 1;

export const seedbedLinkKey = ({ bedId, areaId, cropKey }: SeedbedLinkTarget): string =>
  JSON.stringify([bedId, areaId, cropKey]);

/** The links by their `seedbedLinkKey`. */
export function seedbedLinksByKey(links: readonly SeedbedLink[] | undefined): Map<string, SeedbedLink> {
  return new Map(links?.map((link) => [seedbedLinkKey(link), link]));
}

/**
 * The document without the links whose crop no longer grows in that row area: its bed, its area
 * or the crop was removed. The same document when every link is current; the database refuses
 * a draft with a stale link.
 */
export function withoutStaleLinks<Document extends { readonly beds: readonly Bed[]; readonly seedbed?: DraftSeedbed }>(
  document: Document,
): Document {
  const seedbed = document.seedbed;
  if (!seedbed?.links.length) return document;
  const targets = seedbedLinkTargets(document.beds);
  const links = seedbed.links.filter((link) => targets.has(seedbedLinkKey(link)));
  return links.length === seedbed.links.length ? document : { ...document, seedbed: { ...seedbed, links } };
}

export function seedbedRecommendation(
  target: number,
  crop: SeedbedCrop,
  references: ReferenceTablesWithCrops | null,
): { target: number; rate: number; count: number } {
  const rate = seedbedSurvivalPercent(references, crop.id, crop.cultivarId);
  return { target, rate, count: Math.ceil((target * FULL_PERCENT) / rate) };
}

export function seedbedCrop(crop: SeedbedCrop): SeedbedCrop {
  const { id, name, typeVersion, cultivarId, cultivarName, cultivarVersion } = crop;
  return { id, name, typeVersion, ...(cultivarId ? { cultivarId, cultivarName, cultivarVersion } : {}) };
}

export function setEstablishment(seedbed: DraftSeedbed, choice: Establishment): DraftSeedbed {
  const withinArea = (entry: Pick<SeedbedLink, 'bedId' | 'areaId'>) =>
    entry.bedId === choice.bedId && entry.areaId === choice.areaId;
  const cropKeys = [...new Set(choice.cropKeys)].sort();
  const links = seedbed.links.filter((link) => !withinArea(link));
  if (choice.method === 'transplant')
    for (const cropKey of cropKeys)
      links.push({ bedId: choice.bedId, areaId: choice.areaId, cropKey, transplantOnly: true });
  return { ...seedbed, links };
}

export function setManualSowing(seedbed: DraftSeedbed, crop: SeedbedCrop, seeds: number): DraftSeedbed {
  const key = cropSelectionKey(crop);
  const manual = seedbed.manual.filter((entry) => cropSelectionKey(entry.crop) !== key);
  if (seeds === 0 && manual.length === seedbed.manual.length) return seedbed;
  return { ...seedbed, manual: seeds > 0 ? [...manual, { crop: seedbedCrop(crop), seeds }] : manual };
}

/** The seedlings each row area needs, by crop: of the linked areas, or of every row area. */
export function summarizeSeedbed(
  beds: readonly Bed[],
  seedbed: DraftSeedbed = emptySeedbed,
  scope: SeedbedScope,
): SeedbedGroup[] {
  const groups = new Map<string, Mutable<SeedbedGroup>>();
  const linkedBeds = new Set(seedbed.links.map((link) => link.bedId));
  const links = new Set(seedbed.links.map(seedbedLinkKey));
  for (const bed of beds) {
    if (scope !== 'all' && !linkedBeds.has(bed.id)) continue;
    addBedSources(groups, bed, { scope, links });
  }
  return [...groups.values()];
}

export function validDraftSeedbed(value: DraftSeedbed): boolean {
  const validText = (text: unknown, limit: number) =>
    typeof text === 'string' && text.trim().length > 0 && text.length <= limit;
  if (!value || !Array.isArray(value.links) || !Array.isArray(value.manual)) return false;
  if (
    !value.links.every(
      (link) =>
        link &&
        hasOnlyFields(link, linkFields) &&
        validText(link.bedId, MAX_ID_LENGTH) &&
        validText(link.areaId, MAX_ID_LENGTH) &&
        validText(link.cropKey, MAX_CROP_KEY_LENGTH) &&
        link.transplantOnly === true &&
        (link.sowingManagedInPlanner === undefined || link.sowingManagedInPlanner === true),
    )
  )
    return false;
  if (
    !value.manual.every(
      (entry) =>
        entry &&
        validCropIdentity(entry.crop) &&
        Number.isSafeInteger(entry.seeds) &&
        entry.seeds > 0 &&
        entry.seeds <= MAX_MANUAL_SEEDS,
    )
  )
    return false;
  return (
    new Set(value.links.map(seedbedLinkKey)).size === value.links.length &&
    new Set(value.manual.map((entry) => cropSelectionKey(entry.crop))).size === value.manual.length
  );
}

// Adds the seedlings each row area of a bed needs to the groups of their crops.
function addBedSources(
  groups: Map<string, Mutable<SeedbedGroup>>,
  bed: Bed,
  { scope, links }: { scope: SeedbedScope; links: ReadonlySet<string> },
): void {
  const preview = previewPlan(bed.areaPlan, bed);
  if (!bed.areaPlan || preview.error) return;
  const areas = bed.areaPlan.areas;
  for (const area of rowAreas(bed.areaPlan)) {
    for (const [key, { crop, count: areaCount }] of seedbedAreaCrops(preview.areas.get(area.id))) {
      const destination = seedbedLinkKey({ bedId: bed.id, areaId: area.id, cropKey: key });
      if (!areaCount || (scope !== 'all' && !links.has(destination))) continue;
      const group = groups.get(key) ?? { key, crop, sources: [] };
      group.sources.push({
        bedId: bed.id,
        bedName: bed.name,
        areaId: area.id,
        areaNumber: areas.findIndex((candidate) => candidate.id === area.id) + 1,
        count: areaCount,
      });
      groups.set(key, group);
    }
  }
}

// The plants of one row area by crop.
function seedbedAreaCrops(area: AreaPreview | undefined): Map<string, { crop: SeedbedCrop; count: number }> {
  const counts = new Map<string, { crop: SeedbedCrop; count: number }>();
  for (const { crop, plants } of area?.components ?? []) {
    if (!crop.id) continue;
    const key = cropSelectionKey(crop);
    const previous = counts.get(key);
    if (previous) previous.count += plants;
    else counts.set(key, { crop, count: plants });
  }
  return counts;
}

// The keys of every crop of every row area of the beds: the places a link may point to.
function seedbedLinkTargets(beds: readonly Bed[]): Set<string> {
  return new Set(
    beds.flatMap((bed) =>
      rowAreas(bed.areaPlan).flatMap((area) =>
        patternComponents(area.pattern).map(({ crop }) =>
          seedbedLinkKey({ bedId: bed.id, areaId: area.id, cropKey: cropSelectionKey(crop) }),
        ),
      ),
    ),
  );
}
