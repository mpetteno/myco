/*
 * Why a crop or mixture suits an area, or does not: its planting season, the rotation after
 * what grew on the same ground, its neighbours and whether it fits. suggestionEngine.ts
 * weighs every candidate with these reasons. See docs/suggestions.md, "Choosing plants and green manure".
 */

import { companionAdvice, DEFAULT_BORDER_DISTANCE_CM } from '@/domain/catalogue/catalogue';
import type { PlantCatalogue } from '@/domain/catalogue/catalogue';
import { effectiveGuidance } from '@/domain/catalogue/cropGuidance';
import { plantingWindow } from '@/domain/catalogue/plantingCalendar';
import type { CalendarSource, PlantingSeason } from '@/domain/catalogue/plantingCalendar';
import type { CalendarActivity } from '@/domain/catalogue/referenceOptions';
import type { ReferenceTablesWithCrops } from '@/domain/catalogue/referenceTables';
import { rotationAdvice } from '@/domain/catalogue/rotationRules';
import type { AreaPlan, PlanArea } from '@/domain/layout/areaPlan';
import { defaultRowDirection } from '@/domain/layout/areaRows';
import { balancedAreaLayout } from '@/domain/layout/balancedAreaLayout';
import type { Bed } from '@/domain/layout/bed';
import { cropEntryName, cropLabel } from '@/domain/layout/cropSnapshot';
import type { CropSnapshot } from '@/domain/layout/cropSnapshot';
import type { SizeCm } from '@/domain/layout/garden';
import type { RectCm } from '@/domain/layout/geometry';
import { intersect } from '@/domain/layout/geometry';
import type { PlanPreview } from '@/domain/layout/planPreview';
import type { PatternWarning } from '@/domain/layout/planPreviewRows';
import { validateClearances } from '@/domain/layout/plantClearances';
import type { RowComponent } from '@/domain/layout/rowPattern';
import type { suggestionsMessages } from '@/shared/i18n/messages/suggestionsMessages';
import { shiftYears } from '@/shared/units/days';

import type { GroundObservation } from './groundHistory';

export type SuggestionReason = {
  readonly code: keyof typeof suggestionsMessages;
  readonly values?: Readonly<Record<string, string | number>>;
  readonly sourceIds?: readonly string[];
  readonly caution?: boolean;
  readonly crop?: CropSnapshot;
  readonly family?: CropSnapshot;
};

/** The crops that grew on the target ground before, with how much of it each covered. */
export type PrecedingEvidence = {
  readonly unknownAreaCm2: number;
  readonly crops: readonly { readonly observation: GroundObservation; readonly overlapCm2: number }[];
};

/** What every reason is weighed against: the area, its ground, its history and the catalogue. */
export type SuggestionScope = {
  readonly bed: Bed;
  readonly plan: AreaPlan;
  readonly catalogue: PlantCatalogue;
  readonly references: ReferenceTablesWithCrops | null;
  readonly profileId: string | undefined;
  readonly month: number;
  readonly date: string;
  readonly history: readonly GroundObservation[] | null;
  readonly selected: PlanArea | undefined;
  /** True when the selected area is a row pattern of several crops; advice is then for one of them. */
  readonly mixed: boolean;
  readonly component: RowComponent | undefined;
  readonly patternPreview: PlanPreview | undefined;
  readonly planKey: string | undefined;
  /** The ground the advice is for, in garden coordinates. */
  readonly target: readonly RectCm[];
  readonly preceding: PrecedingEvidence | null;
  /** Crops recorded on the rest of the bed now. */
  readonly recordedNeighbors: readonly CropSnapshot[];
};

// What the season of a crop is read against: the calendar, the month and how it may be planted.
type SeasonCheck = {
  readonly calendar: CalendarSource;
  readonly month: number;
  readonly activities: readonly CalendarActivity[];
};

// What the rotation of a crop is read against: what grew on the target ground, and when.
type RotationCheck = {
  readonly references: ReferenceTablesWithCrops | null;
  readonly target: readonly RectCm[];
  readonly date: string;
  readonly history: readonly GroundObservation[];
  readonly preceding: PrecedingEvidence | null;
};

// What the fit of one crop is read against: the area, unless it holds several crops, and the bed.
type FitCheck = { readonly area: PlanArea | undefined; readonly mixed: boolean; readonly bed: SizeCm };

/** How far a season is from planting now: lower is better. */
export const seasonWeight = { now: 0, unknown: 1, outside: 2, unavailable: 3 } as const satisfies Record<
  PlantingSeason,
  number
>;

// Why a crop is not in season; a crop in season has its active entries as reasons instead.
const seasonCodes = {
  unknown: 'suggestions.seasonUnknown',
  outside: 'suggestions.outSeason',
  unavailable: 'suggestions.unavailable',
} as const satisfies Record<Exclude<PlantingSeason, 'now'>, SuggestionReason['code']>;

const patternWarningCodes = {
  'plant-spacing': 'suggestions.patternPlantSpacing',
  'row-spacing': 'suggestions.patternRowSpacing',
  'transition-spacing': 'suggestions.patternTransitionSpacing',
} as const satisfies Record<PatternWarning['kind'], SuggestionReason['code']>;

/** The season and the reasons for growing `plants` together in the selected area. */
export function evaluateCrops(
  scope: SuggestionScope,
  crops: readonly CropSnapshot[],
  { isMixture = false }: { isMixture?: boolean } = {},
): { season: PlantingSeason; reasons: SuggestionReason[] } {
  const reasons: SuggestionReason[] = [];
  const seasons: PlantingSeason[] = [];
  const season: SeasonCheck = {
    calendar: { references: scope.references, profileId: scope.profileId },
    month: scope.month,
    activities: isMixture || scope.selected?.kind === 'broadcast' ? ['direct_sowing'] : ['direct_sowing', 'transplant'],
  };
  const { references, target, date, history, preceding } = scope;
  const rotation: RotationCheck | null = history ? { references, target, date, history, preceding } : null;
  const fit: FitCheck = { area: scope.selected, mixed: scope.mixed || isMixture, bed: scope.bed };
  for (const crop of crops) {
    const timing = seasonReasons(season, crop);
    seasons.push(timing.season);
    reasons.push(...timing.reasons);
    if (rotation) reasons.push(...rotationReasons(rotation, crop));
    reasons.push(...companionReasons(scope.catalogue, crop, scope.recordedNeighbors));
    reasons.push(
      ...companionReasons(
        scope.catalogue,
        crop,
        crops.filter((other) => other !== crop),
      ),
    );
    reasons.push(...fitReasons(fit, crop));
  }
  // Collapse repeated reasons while retaining their evidence.
  return {
    season: [...seasons].sort((a, b) => seasonWeight[b] - seasonWeight[a])[0] ?? 'unknown',
    reasons: [...new Map(reasons.map((reason) => [JSON.stringify(reason), reason])).values()],
  };
}

/** Adds the spacing warnings a row pattern gives for the advised crop, each once. */
export function addPatternWarnings(
  reasons: SuggestionReason[],
  preview: PlanPreview | undefined,
  { areaId, componentId }: { areaId: string | undefined; componentId: string | undefined },
): void {
  for (const warning of preview?.areas.get(areaId ?? '')?.warnings ?? []) {
    if (!warning.componentIds.includes(componentId ?? '')) continue;
    const code = patternWarningCodes[warning.kind];
    const known = reasons.some(
      (reason) =>
        reason.code === code &&
        reason.values?.actual === warning.actualCm &&
        reason.values?.recommended === warning.recommendedCm,
    );
    if (!known) {
      reasons.push({ code, values: { actual: warning.actualCm, recommended: warning.recommendedCm }, caution: true });
    }
  }
}

function seasonReasons(
  { calendar, month, activities }: SeasonCheck,
  crop: CropSnapshot,
): { season: PlantingSeason; reasons: SuggestionReason[] } {
  const { entries, active, season } = plantingWindow(calendar, crop, month, activities);
  const reasons = active.map((entry): SuggestionReason => ({
    code: 'suggestions.inSeason',
    crop,
    values: { crop: cropLabel(crop), activity: entry.activity, method: entry.planting_method, notes: entry.notes },
    sourceIds: [entry.id],
  }));
  // The season is 'now' exactly when an entry is active.
  if (season !== 'now') {
    reasons.push({
      code: seasonCodes[season],
      crop,
      values: { crop: cropLabel(crop) },
      sourceIds: entries.map((entry) => entry.id),
      caution: season === 'outside' || season === 'unavailable',
    });
  }
  return { season, reasons };
}

function rotationReasons(check: RotationCheck, crop: CropSnapshot): SuggestionReason[] {
  const interval = rotationIntervalReasons(check, crop);
  const reasons = [...interval.reasons];
  for (const { observation } of check.preceding?.crops ?? []) {
    const reason = rotationRuleReason(check.references, crop, observation, interval.observations);
    if (reason) reasons.push(reason);
  }
  return reasons;
}

// Crops of the same family on the target ground within the rotation interval of `plant`.
function rotationIntervalReasons(
  { references, target, date, history }: RotationCheck,
  crop: CropSnapshot,
): { observations: ReadonlySet<GroundObservation>; reasons: SuggestionReason[] } {
  const observations = new Set<GroundObservation>();
  const reasons: SuggestionReason[] = [];
  const years = references ? (effectiveGuidance(references, crop.id, crop.cultivarId).rotation_years ?? 0) : 0;
  if (years <= 0) return { observations, reasons };
  for (const observation of history) {
    if (observation.crop.familyId !== crop.familyId || !target.some((region) => intersect(observation, region)))
      continue;
    // A still-recorded crop has no known removal date. For a closed
    // observation use the next checkpoint as a conservative upper bound.
    const bound = observation.endedAt ?? date;
    if (shiftYears(bound, years) <= date) continue;
    observations.add(observation);
    reasons.push({
      code: 'suggestions.rotationInterval',
      values: { years, crop: cropLabel(observation.crop), date: observation.endedAt ?? observation.lastDate },
      caution: true,
      sourceIds: [observation.recordId],
    });
  }
  return { observations, reasons };
}

function rotationRuleReason(
  references: ReferenceTablesWithCrops | null,
  crop: CropSnapshot,
  observation: GroundObservation,
  intervalObservations: ReadonlySet<GroundObservation>,
): SuggestionReason | undefined {
  const result = rotationAdvice(crop, observation.crop, references?.rotation_rules ?? []);
  if (result.automatic) {
    if (intervalObservations.has(observation)) return undefined;
    return {
      code: 'suggestions.rotationFamily',
      family: crop,
      crop: observation.crop,
      values: { crop: cropLabel(observation.crop), family: crop.familyName || observation.crop.familyName },
      caution: true,
      sourceIds: [observation.recordId],
    };
  }
  if (result.relationship === 'unknown') return undefined;
  return {
    code: result.relationship === 'avoid_after' ? 'suggestions.rotationAvoid' : 'suggestions.rotationGood',
    crop: observation.crop,
    values: {
      crop: cropLabel(observation.crop),
      notes: result.rules
        .map((rule) => rule.notes)
        .filter(Boolean)
        .join(' '),
    },
    caution: result.relationship === 'avoid_after',
    sourceIds: [...result.rules.map((rule) => rule.id), observation.recordId],
  };
}

function companionReasons(
  catalogue: PlantCatalogue,
  crop: CropSnapshot,
  others: readonly CropSnapshot[],
): SuggestionReason[] {
  return others.flatMap((other): SuggestionReason[] => {
    const result = companionAdvice(crop, other, catalogue.rules);
    if (result.relationship === 'unknown') return [];
    return [
      {
        code: result.relationship === 'caution' ? 'suggestions.companionCaution' : 'suggestions.companionGood',
        crop: other,
        values: {
          crop: cropLabel(other),
          notes: result.rules
            .map((rule) => rule.notes)
            .filter(Boolean)
            .join(' '),
        },
        caution: result.relationship === 'caution',
        sourceIds: result.rules.map((rule) => rule.id),
      },
    ];
  });
}

// Whether a single crop fits the selected planted area at its own spacing.
function fitReasons({ area: selected, mixed, bed }: FitCheck, crop: CropSnapshot): SuggestionReason[] {
  if (!selected || mixed || selected.kind === 'broadcast') return [];
  if (!crop.plantSpacingCm || !crop.rowSpacingCm) return [{ code: 'suggestions.spacingUnknown' }];
  // The candidate brings its own border distance, which the row's clearances must allow.
  const minimumClearanceCm = crop.borderDistanceCm ?? DEFAULT_BORDER_DISTANCE_CM;
  const clearancesCm = selected.kind === 'rows' ? selected.clearancesCm : undefined;
  const layout = balancedAreaLayout({
    ...selected,
    clearancesCm,
    plantSpacingCm: crop.plantSpacingCm,
    rowSpacingCm: crop.rowSpacingCm,
    rowDirection: selected.kind === 'rows' ? selected.rowDirection : defaultRowDirection(bed),
    rowCount: selected.kind === 'rows' ? selected.rowCount : 2,
    minimumClearanceCm,
    cropName: cropEntryName(crop),
  });
  const fits =
    !layout.error && layout.columns && layout.rows && !validateClearances({ clearancesCm, minimumClearanceCm });
  return fits ? [] : [{ code: 'suggestions.noFit', caution: true }];
}
