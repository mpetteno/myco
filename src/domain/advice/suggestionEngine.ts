/*
 * Crop ideas for an area: every crop, variety and seed mixture of the catalogue weighed against
 * the regional calendar, what grew on the same ground, the neighbours and the room there is,
 * then ranked. Missing history or calendar data reads as unknown, never as a point in favour.
 * See docs/suggestions.md, "Choosing plants and green manure".
 */

import { monthNumberOf, shiftYears } from '@/domain/calendar/days';
import { monthInWindow } from '@/domain/catalogue/calendarMonths';
import type { PlantingSeason } from '@/domain/catalogue/plantingCalendar';
import type { PatternPreview } from '@/domain/layout/patternGeometry';
import { previewAreaPlan } from '@/domain/layout/patternGeometry';
import { FULL_PERCENT } from '@/shared/units/percent';

import { replacePatternCrop } from './patternReplacement';
export { monthInWindow } from '@/domain/catalogue/calendarMonths';
import { companionAdvice, DEFAULT_BORDER_DISTANCE_CM } from '@/domain/catalogue/catalogue';
import type { Catalogue } from '@/domain/catalogue/catalogue';
import { plantingWindow, regionalCalendar } from '@/domain/catalogue/plantingCalendar';
import { effectiveCalendar, effectiveGuidance } from '@/domain/catalogue/referenceModel';
import type { ReferenceData } from '@/domain/catalogue/referenceModel';
import { rotationAdvice } from '@/domain/catalogue/rotationRules';
export { rotationAdvice } from '@/domain/catalogue/rotationRules';
import type { SeedMixture } from '@/domain/catalogue/seedMixture';
import { snapshotSeedMixture } from '@/domain/catalogue/seedMixture';
import type { GardenLocation } from '@/domain/gardens/gardenLocation';
import { patternMinimum } from '@/domain/layout/areaPlan';
import type { BedAreaPlan, AreaPurpose } from '@/domain/layout/areaPlan';
import { balancedAreaLayout } from '@/domain/layout/balancedAreaLayout';
import type { Bed, BedBounds } from '@/domain/layout/bed';
import { defaultRowDirection, plantLabel, snapshotPlant } from '@/domain/layout/plantingPlan';
import type { PlantSnapshot } from '@/domain/layout/plantingPlan';
import type { suggestionMessages } from '@/shared/i18n/messages/suggestionMessages';

import type { GroundObservation } from './groundHistory';
import { areaPlants, groundArea, intersection, precedingCrops, subtract } from './groundHistory';

export type SuggestionReason = {
  readonly code: keyof typeof suggestionMessages;
  readonly values?: Record<string, string | number>;
  readonly sourceIds?: readonly string[];
  readonly caution?: boolean;
  readonly plant?: PlantSnapshot;
  readonly family?: PlantSnapshot;
};

export type PlantingSuggestion = {
  readonly id: string;
  readonly category: 'planting' | 'green_manure';
  readonly label: string;
  readonly plants: readonly PlantSnapshot[];
  readonly areaId: string;
  readonly reasons: readonly SuggestionReason[];
  readonly season: PlantingSeason;
  readonly action?: {
    readonly selectionKey: string;
    readonly purpose: AreaPurpose;
    readonly componentId?: string;
    readonly planKey?: string;
  };
};

export type CareReference = {
  readonly plant: PlantSnapshot;
  readonly guidance: Record<string, unknown>;
  readonly reasons: readonly SuggestionReason[];
};

export type SuggestionInput = {
  readonly bed: Bed;
  readonly plan: BedAreaPlan;
  readonly selectedId: string | null;
  readonly componentId?: string | null;
  readonly date: string;
  readonly location?: GardenLocation;
  readonly catalogue: Catalogue;
  readonly references: ReferenceData | null;
  readonly mixtures: readonly SeedMixture[];
  readonly history: readonly GroundObservation[] | null;
};

export type SuggestionResult = {
  readonly candidates: readonly PlantingSuggestion[];
  readonly current: PlantingSuggestion | null;
  readonly care: readonly CareReference[];
  readonly notices: readonly SuggestionReason[];
  readonly cover: boolean;
};

export function suggest(input: SuggestionInput): SuggestionResult {
  const { bed, plan, catalogue, references, location, date, history } = input;
  const selected = plan.areas.find((a) => a.id === input.selectedId);
  const mixedPattern = selected?.kind === 'rows' && selected.pattern.kind !== 'single' ? selected.pattern : undefined;
  const mixed = !!mixedPattern;
  const component = mixedPattern
    ? input.componentId
      ? mixedPattern.entries.find((entry) => entry.id === input.componentId)
      : mixedPattern.entries[0]
    : undefined;
  const patternPreview = mixed ? previewAreaPlan(plan, bed) : undefined;
  const planKey = mixed ? JSON.stringify(plan) : undefined;
  const month = monthNumberOf(date);
  const profile = regionalCalendar(references, location);
  const notices: SuggestionReason[] = [];
  if (!location) notices.push({ code: 'suggestions.regionMissing' });
  else if (references && !profile) notices.push({ code: 'suggestions.calendarMissing' });
  const target: BedBounds[] = mixed
    ? (patternPreview?.regions ?? [])
        .filter((region) => region.areaId === selected!.id && region.componentId === component?.id)
        .map((region) => ({ ...region, xCm: bed.xCm + region.xCm, yCm: bed.yCm + region.yCm }))
    : [selected ? { ...selected, xCm: bed.xCm + selected.xCm, yCm: bed.yCm + selected.yCm } : bed];
  const targetSurface = target.reduce((sum, region) => sum + groundArea(region), 0);
  const preceding =
    history && target.length
      ? (() => {
          const crops = new Map<GroundObservation, number>();
          let unknownArea = 0;
          for (const region of target) {
            const evidence = precedingCrops(history, region);
            unknownArea += evidence.unknownArea;
            for (const { observation, overlap } of evidence.crops)
              crops.set(observation, (crops.get(observation) ?? 0) + overlap);
          }
          return { unknownArea, crops: [...crops].map(([observation, overlap]) => ({ observation, overlap })) };
        })()
      : null;
  if (mixed && patternPreview?.error) notices.push({ code: 'suggestions.patternIncomplete' });
  if (mixed && !component) notices.push({ code: 'suggestions.componentMissing' });
  if (preceding?.unknownArea) notices.push({ code: 'suggestions.partialHistory' });
  for (const { observation, overlap } of preceding?.crops ?? []) {
    notices.push({
      code: mixed ? 'suggestions.componentHistoryEvidence' : 'suggestions.historyEvidence',
      plant: observation.plant,
      values: {
        plant: plantLabel(observation.plant),
        date: observation.lastDate,
        percent: Math.round((overlap / targetSurface) * FULL_PERCENT),
      },
      sourceIds: [observation.eventId],
    });
    if (!observation.endedAt)
      notices.push({
        code: 'suggestions.ongoing',
        plant: observation.plant,
        values: { plant: plantLabel(observation.plant) },
        sourceIds: [observation.eventId],
      });
  }
  const neighboringGround = target.reduce<readonly BedBounds[]>(
    (parts, region) => parts.flatMap((part) => subtract(part, region)),
    [bed],
  );
  const recordedNeighbors = (history ?? [])
    .filter(
      (observation) => !observation.endedAt && neighboringGround.some((region) => intersection(observation, region)),
    )
    .map((observation) => observation.plant);

  function evaluate(plants: readonly PlantSnapshot[], { mixture = false }: { mixture?: boolean } = {}) {
    const reasons: SuggestionReason[] = [];
    const seasons: PlantingSuggestion['season'][] = [];
    for (const plant of plants) {
      const { entries, active, season } = plantingWindow(
        references,
        profile?.id,
        plant,
        month,
        mixture || selected?.kind === 'broadcast' ? ['direct_sowing'] : ['direct_sowing', 'transplant'],
      );
      seasons.push(season);
      for (const e of active)
        reasons.push({
          code: 'suggestions.inSeason',
          plant,
          values: { plant: plantLabel(plant), activity: e.activity, method: e.planting_method, notes: e.notes },
          sourceIds: [e.id],
        });
      if (!active.length)
        reasons.push({
          code:
            season === 'outside'
              ? 'suggestions.outSeason'
              : season === 'unavailable'
                ? 'suggestions.unavailable'
                : 'suggestions.seasonUnknown',
          plant,
          values: { plant: plantLabel(plant) },
          sourceIds: entries.map((e) => e.id),
          caution: season === 'outside' || season === 'unavailable',
        });
      if (history) {
        const intervalObservations = new Set<GroundObservation>();
        const years = references ? Number(effectiveGuidance(references, plant.id, plant.cultivarId).rotation_years) : 0;
        if (years > 0)
          for (const observation of history) {
            if (
              observation.plant.familyId !== plant.familyId ||
              !target.some((region) => intersection(observation, region))
            )
              continue;
            // A still-recorded crop has no known removal date. For a closed
            // observation use the next checkpoint as a conservative upper bound.
            const bound = observation.endedAt ?? date;
            const anniversary = shiftYears(bound, years);
            if (anniversary > date) {
              intervalObservations.add(observation);
              reasons.push({
                code: 'suggestions.rotationInterval',
                values: {
                  years,
                  plant: plantLabel(observation.plant),
                  date: observation.endedAt ?? observation.lastDate,
                },
                caution: true,
                sourceIds: [observation.eventId],
              });
            }
          }
        for (const { observation } of preceding?.crops ?? []) {
          const result = rotationAdvice(plant, observation.plant, references?.rotation_rules ?? []);
          if (result.automatic) {
            if (!intervalObservations.has(observation))
              reasons.push({
                code: 'suggestions.rotationFamily',
                family: plant,
                plant: observation.plant,
                values: {
                  plant: plantLabel(observation.plant),
                  family: plant.familyName || observation.plant.familyName,
                },
                caution: true,
                sourceIds: [observation.eventId],
              });
          } else if (result.relationship !== 'unknown')
            reasons.push({
              code: result.relationship === 'avoid_after' ? 'suggestions.rotationAvoid' : 'suggestions.rotationGood',
              plant: observation.plant,
              values: {
                plant: plantLabel(observation.plant),
                notes: result.rules
                  .map((rule) => rule.notes)
                  .filter(Boolean)
                  .join(' '),
              },
              caution: result.relationship === 'avoid_after',
              sourceIds: [...result.rules.map((rule) => rule.id), observation.eventId],
            });
        }
      }
      for (const other of recordedNeighbors) {
        const result = companionAdvice(plant, other, catalogue.rules);
        if (result.relationship !== 'unknown')
          reasons.push({
            code: result.relationship === 'caution' ? 'suggestions.companionCaution' : 'suggestions.companionGood',
            plant: other,
            values: {
              plant: plantLabel(other),
              notes: result.rules
                .map((r) => r.notes)
                .filter(Boolean)
                .join(' '),
            },
            caution: result.relationship === 'caution',
            sourceIds: result.rules.map((r) => r.id),
          });
      }
      for (const other of plants.filter((p) => p !== plant)) {
        const result = companionAdvice(plant, other, catalogue.rules);
        if (result.relationship !== 'unknown')
          reasons.push({
            code: result.relationship === 'caution' ? 'suggestions.companionCaution' : 'suggestions.companionGood',
            plant: other,
            values: {
              plant: plantLabel(other),
              notes: result.rules
                .map((r) => r.notes)
                .filter(Boolean)
                .join(' '),
            },
            caution: result.relationship === 'caution',
            sourceIds: result.rules.map((r) => r.id),
          });
      }
      if (selected && !mixed && !mixture && selected.kind !== 'broadcast') {
        if (!plant.plantSpacingCm || !plant.rowSpacingCm) reasons.push({ code: 'suggestions.spacingUnknown' });
        else {
          const layout = balancedAreaLayout({
            ...selected,
            plantSpacingCm: plant.plantSpacingCm,
            rowSpacingCm: plant.rowSpacingCm,
            rowDirection: selected.kind === 'rows' ? selected.rowDirection : defaultRowDirection(bed),
            rowCount: selected.kind === 'rows' ? selected.rowCount : 2,
            // A row keeps the border distance of the crop it holds now, not the candidate's.
            minimumClearanceCm:
              selected.kind === 'rows'
                ? patternMinimum(selected)
                : (plant.borderDistanceCm ?? DEFAULT_BORDER_DISTANCE_CM),
            cropName: plant.name,
          });
          if (layout.error || !layout.columns || !layout.rows)
            reasons.push({ code: 'suggestions.noFit', caution: true });
        }
      }
    }
    const weight = { now: 0, unknown: 1, outside: 2, unavailable: 3 };
    const season = [...seasons].sort((a, b) => weight[b] - weight[a])[0] ?? 'unknown';
    // Collapse repeated reasons while retaining their evidence.
    return { season, reasons: [...new Map(reasons.map((r) => [JSON.stringify(r), r])).values()] };
  }
  function addPatternWarnings(reasons: SuggestionReason[], preview?: PatternPreview) {
    for (const warning of preview?.warnings ?? [])
      if (warning.areaId === selected?.id && warning.componentIds.includes(component?.id ?? '')) {
        const code =
          warning.kind === 'plant-spacing'
            ? 'suggestions.patternPlantSpacing'
            : warning.kind === 'row-spacing'
              ? 'suggestions.patternRowSpacing'
              : 'suggestions.patternTransitionSpacing';
        if (
          !reasons.some(
            (reason) =>
              reason.code === code &&
              reason.values?.actual === warning.actualCm &&
              reason.values?.recommended === warning.recommendedCm,
          )
        )
          reasons.push({
            code,
            values: { actual: warning.actualCm, recommended: warning.recommendedCm },
            caution: true,
          });
      }
  }
  const candidates: PlantingSuggestion[] = [];
  if (selected && (!mixed || component)) {
    for (const crop of catalogue.plants)
      for (const cultivar of [undefined, ...(catalogue.cultivars ?? []).filter((c) => c.plantTypeId === crop.id)]) {
        const plant = snapshotPlant(crop, catalogue, cultivar),
          id = cultivar ? `cultivar:${cultivar.id}` : crop.id;
        const evaluated = evaluate([plant]);
        const replacement =
          mixed && component
            ? replacePatternCrop(plan, bed, selected.id, component.id, plant, patternPreview)
            : undefined;
        if (replacement?.issue && replacement.issue !== 'suggestions.patternIncomplete')
          evaluated.reasons.push({
            code: replacement.issue,
            caution: replacement.issue !== 'suggestions.alreadySelected',
          });
        if (mixed && (!plant.plantSpacingCm || !plant.rowSpacingCm))
          evaluated.reasons.push({ code: 'suggestions.spacingUnknown' });
        addPatternWarnings(evaluated.reasons, replacement?.preview);
        candidates.push({
          id,
          category: 'planting',
          areaId: selected.id,
          label: plantLabel(plant),
          plants: [plant],
          ...evaluated,
          ...(evaluated.season !== 'unavailable' && (!mixed || replacement?.plan)
            ? {
                action: {
                  selectionKey: id,
                  purpose: 'crop' as const,
                  ...(mixed ? { componentId: component!.id, planKey } : {}),
                },
              }
            : {}),
        });
      }
    for (const mixture of mixed ? [] : input.mixtures) {
      let plants: readonly PlantSnapshot[];
      try {
        plants = snapshotSeedMixture(mixture, catalogue).components.map((c) => c.plant);
      } catch {
        continue;
      }
      const evaluated = evaluate(plants, { mixture: true }),
        id = `mixture:${mixture.id}`;
      candidates.push({
        id,
        category: 'green_manure',
        areaId: selected.id,
        label: mixture.name,
        plants,
        ...evaluated,
        reasons: [...evaluated.reasons, { code: 'suggestions.density' }],
        ...(evaluated.season !== 'unavailable'
          ? { action: { selectionKey: id, purpose: 'green_manure' as const } }
          : {}),
      });
    }
  }
  const rank = (s: PlantingSuggestion) => {
    const caution = s.reasons.some((r) => r.caution);
    const uncertain =
      s.reasons.some((r) => ['suggestions.spacingUnknown', 'suggestions.seasonUnknown'].includes(r.code)) ||
      !history ||
      !!preceding?.unknownArea;
    const goodRotation = s.reasons.some((r) => r.code === 'suggestions.rotationGood');
    const goodCompanion = s.reasons.some((r) => r.code === 'suggestions.companionGood');
    return [
      s.season === 'now' ? 0 : 1,
      caution ? 1 : 0,
      uncertain ? 1 : 0,
      { now: 0, unknown: 1, outside: 2, unavailable: 3 }[s.season],
      goodRotation ? 0 : 1,
      goodCompanion ? 0 : 1,
    ];
  };
  candidates.sort((a, b) => {
    const first = rank(a),
      second = rank(b);
    return (
      first.map((n, i) => n - second[i]).find((n) => n !== 0) ||
      a.label.localeCompare(b.label, 'en') ||
      a.id.localeCompare(b.id)
    );
  });
  const selectedPlants = mixed
    ? component?.plant.id
      ? [component.plant]
      : []
    : selected
      ? areaPlants(selected)
      : plan.areas.flatMap(areaPlants);
  const carePlants = selected ? areaPlants(selected) : selectedPlants;
  const care = references
    ? [...new Map(carePlants.map((p) => [`${p.id}:${p.cultivarId ?? ''}`, p])).values()].map((plant) => {
        const entries = profile ? effectiveCalendar(references, plant.id, profile.id, plant.cultivarId) : [];
        const reasons: SuggestionReason[] = [];
        if (
          entries.some(
            (e) =>
              e.activity === 'harvest' &&
              references.calendar_windows.some(
                (w) => w.calendar_entry_id === e.id && monthInWindow(month, w.start_month, w.end_month),
              ),
          )
        )
          reasons.push({ code: 'suggestions.harvest' });
        const depths = references.plant_depths.filter(
          (d) => d.plant_type_id === plant.id && (!d.cultivar_id || d.cultivar_id === plant.cultivarId),
        );
        for (const d of depths.filter(
          (d) => d.cultivar_id || !depths.some((o) => o.cultivar_id && o.planting_method === d.planting_method),
        ))
          reasons.push({
            code: 'suggestions.depth',
            values: { method: d.planting_method, depth: d.depth_cm, notes: d.notes },
            sourceIds: [d.id],
          });
        return { plant, guidance: effectiveGuidance(references, plant.id, plant.cultivarId), reasons };
      })
    : [];
  const current =
    selected && selectedPlants.length
      ? {
          id: 'current',
          category: selected.purpose === 'green_manure' ? ('green_manure' as const) : ('planting' as const),
          label: selectedPlants.map(plantLabel).join(', '),
          plants: selectedPlants,
          areaId: selected.id,
          ...evaluate(selectedPlants, { mixture: selected.purpose === 'green_manure' }),
        }
      : null;
  if (current && mixed) addPatternWarnings(current.reasons, patternPreview);
  const assigned = plan.areas.reduce((sum, a) => sum + groundArea(a), 0);
  return {
    candidates,
    current,
    care,
    notices,
    cover: selected
      ? selected.mulch.length === 0 && selected.purpose !== 'green_manure'
      : assigned < groundArea(bed) || plan.areas.some((a) => !a.mulch.length && a.purpose !== 'green_manure'),
  };
}
