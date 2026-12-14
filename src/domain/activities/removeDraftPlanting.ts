/*
 * Takes planned sowings and transplants out of a draft's beds and seedbed. A sowing removed on
 * its own leaves the crop in place, to be transplanted from elsewhere. Throws, with a translated
 * message, when the draft no longer holds what is being removed.
 * See docs/suggestions.md, "Transplants from the seedbed".
 */

import type { ReferenceData } from '@/domain/catalogue/referenceModel';
import type { GardenDocument } from '@/domain/gardens/gardenDocument';
import { areaPlanFromBed } from '@/domain/layout/areaPlan';
import type { PlanArea, PatternRowArea } from '@/domain/layout/areaPlan';
import { plantSelectionKey } from '@/domain/layout/plantingPlan';
import { patternComponents } from '@/domain/layout/rowPattern';
import type { RowPattern } from '@/domain/layout/rowPattern';
import type { SeedbedPlanLine, SeedbedPlanType } from '@/domain/seedbed/recordedSeedbed';
import { seedbedLinkKey, seedbedRecommendation, MAX_MANUAL_SEEDS } from '@/domain/seedbed/seedbed';
import type { ManualSowing } from '@/domain/seedbed/seedbed';
import type { Translator } from '@/shared/i18n/i18n';

type Removal = {
  readonly activityType: SeedbedPlanType;
  readonly seedbedPlan: readonly SeedbedPlanLine[];
  readonly removeCrops?: boolean;
};

export function removeDraftPlanting(
  document: GardenDocument,
  removals: readonly Removal[],
  savedSowings: readonly SeedbedPlanLine[],
  t: Translator,
  references: ReferenceData | null,
): GardenDocument {
  const seedbed = document.seedbed;
  if (!seedbed) throw new Error(t('timeline.sowingRemovalChanged'));

  const links = new Map(seedbed.links.map((link) => [seedbedLinkKey(link), link]));
  const manual = new Map(seedbed.manual.map((entry) => [plantSelectionKey(entry.plant), entry]));
  const removedLinks = new Set<string>();
  const removedManual = new Set<string>();
  const transplantOnly = new Set<string>();
  const savedSources = new Set(
    savedSowings.flatMap(({ plant, sources }) =>
      sources.map(({ bedId, areaId }) => seedbedLinkKey({ bedId, areaId, cropKey: plantSelectionKey(plant) })),
    ),
  );
  const explicitSowingRemovals = new Set(
    removals
      .filter((row) => row.activityType === 'seedbed_sowing')
      .flatMap((row) =>
        row.seedbedPlan.flatMap(({ plant, sources }) =>
          sources.map(({ bedId, areaId }) => seedbedLinkKey({ bedId, areaId, cropKey: plantSelectionKey(plant) })),
        ),
      ),
  );
  const destinations = new Map<string, Map<string, Set<string>>>();
  const eligibleToDelete = new Set<string>();
  const unassigned = new Map<string, ManualSowing>();

  for (const { activityType, seedbedPlan, removeCrops } of removals) {
    for (const { plant, buffer, sources } of seedbedPlan) {
      const cropKey = plantSelectionKey(plant);
      if (activityType === 'seedbed_sowing' && buffer > 0) {
        if (manual.get(cropKey)?.seeds !== buffer) throw new Error(t('timeline.sowingRemovalChanged'));
        removedManual.add(cropKey);
      }
      for (const { bedId, areaId, count } of sources) {
        const link = seedbedLinkKey({ bedId, areaId, cropKey });
        const previous = links.get(link);
        if (!previous) throw new Error(t('timeline.sowingRemovalChanged'));
        if (activityType === 'seedbed_sowing' && !removeCrops) {
          transplantOnly.add(link);
          continue;
        }
        if (activityType === 'transplant') {
          eligibleToDelete.add(JSON.stringify([bedId, areaId]));
          if (
            !previous.transplantOnly &&
            !removedLinks.has(link) &&
            !savedSources.has(link) &&
            !explicitSowingRemovals.has(link)
          ) {
            const seeds =
              previous.sowCount ?? seedbedRecommendation(previous.sowTarget ?? count, plant, references).count;
            unassigned.set(cropKey, { plant, seeds: (unassigned.get(cropKey)?.seeds ?? 0) + seeds });
          }
        }
        removedLinks.add(link);
        const areas = destinations.get(bedId) ?? new Map<string, Set<string>>();
        const crops = areas.get(areaId) ?? new Set<string>();
        crops.add(cropKey);
        areas.set(areaId, crops);
        destinations.set(bedId, areas);
      }
    }
  }

  for (const key of removedManual) manual.delete(key);
  for (const [key, moved] of unassigned) {
    const previous = manual.get(key);
    const seeds = (previous?.seeds ?? 0) + moved.seeds;
    if (seeds > MAX_MANUAL_SEEDS) throw new Error(t('seedbed.checkQuantities'));
    manual.set(key, { plant: previous?.plant ?? moved.plant, seeds });
  }

  const beds = document.beds.map((bed) => {
    const targets = destinations.get(bed.id);
    if (!targets) return bed;
    const plan = bed.areaPlan ?? areaPlanFromBed(bed);
    const areas = plan.areas.flatMap((area) => {
      const crops = targets.get(area.id);
      if (!crops) return [area];
      if (area.kind !== 'rows') throw new Error(t('timeline.sowingRemovalChanged'));
      const present = new Set(patternComponents(area.pattern).map((entry) => plantSelectionKey(entry.plant)));
      if ([...crops].some((crop) => !present.has(crop))) throw new Error(t('timeline.sowingRemovalChanged'));
      targets.delete(area.id);
      const next = removeFromArea(area, crops);
      return next.kind === 'unplanted' && !next.mulch.length && eligibleToDelete.has(JSON.stringify([bed.id, area.id]))
        ? []
        : [next];
    });
    if (targets.size) throw new Error(t('timeline.sowingRemovalChanged'));
    destinations.delete(bed.id);
    return { ...bed, areaPlan: { ...plan, areas } };
  });
  if (destinations.size) throw new Error(t('timeline.sowingRemovalChanged'));

  return {
    ...document,
    beds,
    seedbed: {
      links: seedbed.links.flatMap((link) => {
        const key = seedbedLinkKey(link);
        if (removedLinks.has(key)) return [];
        return [transplantOnly.has(key) ? { ...link, transplantOnly: true as const } : link];
      }),
      manual: [...manual.values()],
    },
  };
}

function removeFromArea(area: PatternRowArea, crops: ReadonlySet<string>): PlanArea {
  const { pattern } = area;
  const entries = patternComponents(pattern).filter((entry) => !crops.has(plantSelectionKey(entry.plant)));
  if (!entries.length) {
    const { id, name, xCm, yCm, widthCm, lengthCm, mulch } = area;
    return { id, name, xCm, yCm, widthCm, lengthCm, mulch, kind: 'unplanted', purpose: 'crop', prepared: true };
  }
  // Only mixed rows can have both removed and retained crops.
  if (pattern.kind === 'single') return area;
  const [first] = entries;
  let next: RowPattern;
  if (new Set(entries.map((entry) => plantSelectionKey(entry.plant))).size === 1) {
    next = { kind: 'single', plant: first.plant, plantSpacingCm: first.plantSpacingCm };
  } else {
    next = { ...pattern, entries };
  }
  return { ...area, pattern: next };
}
