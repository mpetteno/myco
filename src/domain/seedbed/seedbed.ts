/*
 * The seedbed of a draft: links that mark a crop of a row area as transplanted, from the seedbed
 * or from elsewhere, and seeds sown without a destination. Seeds to sow are the plants wanted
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
import { MAX_PREVIEW_PLANTS, plantSelectionKey } from '@/domain/layout/plantingPlan';
import type { PlantSnapshot } from '@/domain/layout/plantingPlan';
import type { Mutable } from '@/shared/types/mutable';
import { FULL_PERCENT } from '@/shared/units/percent';

export type SeedbedPlant = Pick<
  PlantSnapshot,
  'id' | 'name' | 'typeVersion' | 'cultivarId' | 'cultivarName' | 'cultivarVersion'
>;

export type SeedbedLink = {
  readonly bedId: string;
  readonly areaId: string;
  readonly cropKey: string;
  readonly transplantOnly?: true;
  readonly sowingManagedInPlanner?: true;
  readonly sowCount?: number;
  readonly sowTarget?: number;
};

export type ManualSowing = { readonly plant: SeedbedPlant; readonly seeds: number };
export const establishmentMethods = ['direct', 'seedbed', 'transplant'] as const;
export type EstablishmentMethod = (typeof establishmentMethods)[number];

// Which seedlings to count: those still to sow, every linked area, or every row area.
type SeedbedScope = 'sowing' | 'linked' | 'all';

type Establishment = {
  readonly bedId: string;
  readonly areaId: string;
  readonly cropKeys: readonly string[];
  readonly method: EstablishmentMethod;
};

export type DraftSeedbed = {
  readonly links: readonly SeedbedLink[];
  readonly manual: readonly ManualSowing[];
  readonly establishment?: readonly Establishment[];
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
  readonly plant: SeedbedPlant;
  readonly linked: number;
  readonly manual: number;
  readonly sources: readonly Contribution[];
};

export const emptySeedbed: DraftSeedbed = { links: [], manual: [] };
export const MAX_MANUAL_SEEDS = DATABASE_INTEGER_MAX;

/** With the lowest survival, one seed in a hundred, every plant of a plan needs a hundred seeds. */
export const MAX_DESTINATION_SEEDS = MAX_PREVIEW_PLANTS * FULL_PERCENT;

/** The longest text in one field of a seedbed entry: a crop key, two identifiers joined by one character. */
export const MAX_SEEDBED_TEXT_LENGTH = 2 * MAX_ID_LENGTH + 1;

export const seedbedLinkKey = ({ bedId, areaId, cropKey }: SeedbedLink): string =>
  JSON.stringify([bedId, areaId, cropKey]);

export function seedbedRecommendation(
  target: number,
  plant: SeedbedPlant,
  references: ReferenceData | null,
): { target: number; rate: number; count: number } {
  const rate = seedbedSurvivalPercent(references, plant.id, plant.cultivarId);
  return { target, rate, count: Math.ceil((target * FULL_PERCENT) / rate) };
}

export function bufferedSowingSources(
  plant: SeedbedPlant,
  sources: readonly Contribution[],
  links: ReadonlyMap<string, SeedbedLink>,
  references: ReferenceData | null,
): Contribution[] {
  const cropKey = plantSelectionKey(plant);
  return sources.map((source) => {
    const override = links.get(seedbedLinkKey({ ...source, cropKey }))?.sowCount;
    if (override !== undefined) return source;
    const target = source.transplantTarget ?? source.count;
    return { ...source, transplantTarget: target, count: seedbedRecommendation(target, plant, references).count };
  });
}

export function seedbedPlant(plant: SeedbedPlant): SeedbedPlant {
  const { id, name, typeVersion, cultivarId, cultivarName, cultivarVersion } = plant;
  return { id, name, typeVersion, ...(cultivarId ? { cultivarId, cultivarName, cultivarVersion } : {}) };
}

export function setSeedbedLink(seedbed: DraftSeedbed, link: SeedbedLink, enabled: boolean): DraftSeedbed {
  const key = seedbedLinkKey(link);
  const previous = seedbed.links.find((other) => seedbedLinkKey(other) === key);
  if (enabled ? previous && !previous.transplantOnly : !previous) return seedbed;
  const links = seedbed.links.filter((other) => other !== previous);
  return { ...seedbed, links: enabled ? [...links, link] : links };
}

export function setEstablishment(seedbed: DraftSeedbed, choice: Establishment): DraftSeedbed {
  const withinArea = (entry: Pick<SeedbedLink, 'bedId' | 'areaId'>) =>
    entry.bedId === choice.bedId && entry.areaId === choice.areaId;
  const cropKeys = [...new Set(choice.cropKeys)].sort();
  const links = seedbed.links.filter((link) => !withinArea(link));
  if (choice.method !== 'direct') {
    for (const cropKey of cropKeys) {
      links.push({
        bedId: choice.bedId,
        areaId: choice.areaId,
        cropKey,
        ...(choice.method === 'transplant' ? { transplantOnly: true } : {}),
      });
    }
  }
  return {
    ...seedbed,
    links,
    establishment: [...(seedbed.establishment ?? []).filter((entry) => !withinArea(entry)), { ...choice, cropKeys }],
  };
}

export function setManualSowing(seedbed: DraftSeedbed, plant: SeedbedPlant, seeds: number): DraftSeedbed {
  const key = plantSelectionKey(plant);
  const manual = seedbed.manual.filter((entry) => plantSelectionKey(entry.plant) !== key);
  if (seeds === 0 && manual.length === seedbed.manual.length) return seedbed;
  return { ...seedbed, manual: seeds > 0 ? [...manual, { plant: seedbedPlant(plant), seeds }] : manual };
}

/** The plants of one row area by crop. `index` is the area's place among the plan's row areas. */
export function seedbedAreaCrops(
  area: PatternRowArea | undefined,
  preview: PlantingPreview,
  index: number,
): Map<
  string,
  {
    plant: SeedbedPlant;
    count: number;
  }
> {
  const counts = new Map<string, { plant: SeedbedPlant; count: number }>();
  if (!area || preview.error) return counts;
  for (const { plant, plants } of areaPlantCounts(area, preview, index)) {
    if (!plant.id) continue;
    const key = plantSelectionKey(plant);
    const previous = counts.get(key);
    if (previous) previous.count += plants;
    else counts.set(key, { plant, count: plants });
  }
  return counts;
}

export function summarizeSeedbed(
  beds: readonly Bed[],
  seedbed: DraftSeedbed = emptySeedbed,
  scope: SeedbedScope = 'sowing',
): SeedbedGroup[] {
  const groups = new Map<string, Mutable<SeedbedGroup>>();
  for (const { plant, seeds } of seedbed.manual) {
    const key = plantSelectionKey(plant);
    groups.set(key, { key, plant, manual: seeds, linked: 0, sources: [] });
  }
  const included = seedbed.links.filter((link) => scope !== 'sowing' || !link.transplantOnly);
  const linkedBeds = new Set(included.map((link) => link.bedId));
  const links = new Map(included.map((link) => [seedbedLinkKey(link), link]));
  for (const bed of beds) {
    if (scope !== 'all' && !linkedBeds.has(bed.id)) continue;
    addBedSources(groups, bed, { scope, links });
  }
  return [...groups.values()];
}

export function validDraftSeedbed(value: DraftSeedbed): boolean {
  const validText = (text: unknown) =>
    typeof text === 'string' && text.trim().length > 0 && text.length <= MAX_SEEDBED_TEXT_LENGTH;
  const validVersion = (n: unknown) => typeof n === 'number' && Number.isSafeInteger(n) && n > 0;
  if (!value || !Array.isArray(value.links) || !Array.isArray(value.manual)) return false;
  if (
    !value.links.every(
      (link) =>
        link &&
        [link.bedId, link.areaId, link.cropKey].every(validText) &&
        (link.transplantOnly === undefined || link.transplantOnly === true) &&
        (link.sowingManagedInPlanner === undefined || link.sowingManagedInPlanner === true) &&
        (link.sowTarget === undefined ||
          (Number.isSafeInteger(link.sowTarget) && link.sowTarget >= 1 && link.sowTarget <= MAX_PREVIEW_PLANTS)) &&
        (link.sowCount === undefined ||
          (Number.isSafeInteger(link.sowCount) && link.sowCount >= 1 && link.sowCount <= MAX_DESTINATION_SEEDS)),
    )
  )
    return false;
  if (
    !value.manual.every((entry) => {
      const plant = entry?.plant;
      return (
        plant &&
        validText(plant.id) &&
        validText(plant.name) &&
        validVersion(plant.typeVersion) &&
        (plant.cultivarId !== undefined || plant.cultivarName !== undefined || plant.cultivarVersion !== undefined
          ? validText(plant.cultivarId) && validText(plant.cultivarName) && validVersion(plant.cultivarVersion)
          : true) &&
        validVersion(entry.seeds) &&
        entry.seeds <= MAX_MANUAL_SEEDS
      );
    })
  )
    return false;
  return (
    new Set(value.links.map(seedbedLinkKey)).size === value.links.length &&
    new Set(value.manual.map((entry) => plantSelectionKey(entry.plant))).size === value.manual.length
  );
}

// Adds the seedlings each row area of a bed needs to the groups of their crops.
function addBedSources(
  groups: Map<string, Mutable<SeedbedGroup>>,
  bed: Bed,
  { scope, links }: { scope: SeedbedScope; links: ReadonlyMap<string, SeedbedLink> },
): void {
  const rows = rowAreas(bed.areaPlan);
  if (!bed.areaPlan || !rows.length) return;
  const preview = previewPlanting(bed.areaPlan, bed);
  if (preview.error) return;
  const areas = bed.areaPlan.areas;
  for (const [index, area] of rows.entries()) {
    for (const [key, { plant, count: areaCount }] of seedbedAreaCrops(area, preview, index)) {
      const destination = seedbedLinkKey({ bedId: bed.id, areaId: area.id, cropKey: key });
      const link = links.get(destination);
      const count = scope === 'sowing' ? (link?.sowCount ?? link?.sowTarget ?? areaCount) : areaCount;
      if (!count || (scope !== 'all' && !links.has(destination))) continue;
      const group = groups.get(key) ?? { key, plant, manual: 0, linked: 0, sources: [] };
      group.linked += count;
      group.sources.push({
        bedId: bed.id,
        bedName: bed.name,
        areaId: area.id,
        areaNumber: areas.findIndex((candidate) => candidate.id === area.id) + 1,
        count,
      });
      groups.set(key, group);
    }
  }
}
