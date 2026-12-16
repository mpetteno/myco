/*
 * The seedbed of a draft: links that mark a crop of a row area as transplanted, and seeds sown
 * without a destination. Seeds to sow are the plants wanted
 * divided by the catalogue's survival rate, rounded up. The database checks the same limits.
 * See docs/history.md, "Seedbed".
 */

import { seedbedSurvivalPercent } from '@/domain/catalogue/referenceModel';
import type { ReferenceData } from '@/domain/catalogue/referenceModel';
import { DATABASE_INTEGER_MAX, MAX_ID_LENGTH } from '@/domain/fieldLimits';
import { rowAreas } from '@/domain/layout/areaPlan';
import type { PatternRowArea } from '@/domain/layout/areaPlan';
import type { Bed } from '@/domain/layout/bed';
import { areaPlantCounts, previewPlanting } from '@/domain/layout/plantingGeometry';
import type { PlantingPreview } from '@/domain/layout/plantingGeometry';
import { MAX_PREVIEW_PLANTS, plantSelectionKey, validCropIdentity } from '@/domain/layout/plantingPlan';
import type { CropIdentity } from '@/domain/layout/plantingPlan';
import { patternComponents } from '@/domain/layout/rowPattern';
import type { Mutable } from '@/shared/types/mutable';
import { FULL_PERCENT } from '@/shared/units/percent';

export type SeedbedPlant = CropIdentity;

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

export type ManualSowing = { readonly crop: SeedbedPlant; readonly seeds: number };

// Which row areas to count: the linked ones, or every one.
type SeedbedScope = 'linked' | 'all';

// How an area's crops start: sown in place, or transplanted from the seedbed.
type Establishment = {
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
  readonly crop: SeedbedPlant;
  readonly sources: readonly Contribution[];
};

export const emptySeedbed: DraftSeedbed = { links: [], manual: [] };
export const MAX_MANUAL_SEEDS = DATABASE_INTEGER_MAX;

/** With the lowest survival, one seed in a hundred, every plant of a plan needs a hundred seeds. */
export const MAX_DESTINATION_SEEDS = MAX_PREVIEW_PLANTS * FULL_PERCENT;

/** The longest crop key: a crop's and a cultivar's identifiers joined by one character. */
export const MAX_CROP_KEY_LENGTH = 2 * MAX_ID_LENGTH + 1;

export const seedbedLinkKey = ({ bedId, areaId, cropKey }: SeedbedLinkTarget): string =>
  JSON.stringify([bedId, areaId, cropKey]);

/** The keys of every crop of every row area of the beds: the places a link may point to. */
export function seedbedLinkTargets(beds: readonly Bed[]): Set<string> {
  return new Set(
    beds.flatMap((bed) =>
      rowAreas(bed.areaPlan).flatMap((area) =>
        patternComponents(area.pattern).map(({ crop: plant }) =>
          seedbedLinkKey({ bedId: bed.id, areaId: area.id, cropKey: plantSelectionKey(plant) }),
        ),
      ),
    ),
  );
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
  plant: SeedbedPlant,
  references: ReferenceData | null,
): { target: number; rate: number; count: number } {
  const rate = seedbedSurvivalPercent(references, plant.id, plant.cultivarId);
  return { target, rate, count: Math.ceil((target * FULL_PERCENT) / rate) };
}

export function seedbedPlant(plant: SeedbedPlant): SeedbedPlant {
  const { id, name, typeVersion, cultivarId, cultivarName, cultivarVersion } = plant;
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

export function setManualSowing(seedbed: DraftSeedbed, plant: SeedbedPlant, seeds: number): DraftSeedbed {
  const key = plantSelectionKey(plant);
  const manual = seedbed.manual.filter((entry) => plantSelectionKey(entry.crop) !== key);
  if (seeds === 0 && manual.length === seedbed.manual.length) return seedbed;
  return { ...seedbed, manual: seeds > 0 ? [...manual, { crop: seedbedPlant(plant), seeds }] : manual };
}

/** The plants of one row area by crop. `index` is the area's place among the plan's row areas. */
export function seedbedAreaCrops(
  area: PatternRowArea | undefined,
  preview: PlantingPreview,
  index: number,
): Map<
  string,
  {
    crop: SeedbedPlant;
    count: number;
  }
> {
  const counts = new Map<string, { crop: SeedbedPlant; count: number }>();
  if (!area || preview.error) return counts;
  for (const { crop: plant, plants } of areaPlantCounts(area, preview, index)) {
    if (!plant.id) continue;
    const key = plantSelectionKey(plant);
    const previous = counts.get(key);
    if (previous) previous.count += plants;
    else counts.set(key, { crop: plant, count: plants });
  }
  return counts;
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
    new Set(value.manual.map((entry) => plantSelectionKey(entry.crop))).size === value.manual.length
  );
}

// Adds the seedlings each row area of a bed needs to the groups of their crops.
function addBedSources(
  groups: Map<string, Mutable<SeedbedGroup>>,
  bed: Bed,
  { scope, links }: { scope: SeedbedScope; links: ReadonlySet<string> },
): void {
  const rows = rowAreas(bed.areaPlan);
  if (!bed.areaPlan || !rows.length) return;
  const preview = previewPlanting(bed.areaPlan, bed);
  if (preview.error) return;
  const areas = bed.areaPlan.areas;
  for (const [index, area] of rows.entries()) {
    for (const [key, { crop: plant, count: areaCount }] of seedbedAreaCrops(area, preview, index)) {
      const destination = seedbedLinkKey({ bedId: bed.id, areaId: area.id, cropKey: key });
      if (!areaCount || (scope !== 'all' && !links.has(destination))) continue;
      const group = groups.get(key) ?? { key, crop: plant, sources: [] };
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
