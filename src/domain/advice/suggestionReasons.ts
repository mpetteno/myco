/*
 * Why a crop or mixture suits an area, or does not: its planting season, the rotation after
 * what grew on the same ground, its neighbours in the plan and whether it fits.
 * suggestionEngine.ts weighs every candidate with these reasons. See docs/suggestions.md,
 * "Choosing plants and green manure".
 */

import { companionAdvice, DEFAULT_BORDER_DISTANCE_CM, explainsPair } from '@/domain/catalogue/catalogue';
import type { PlantCatalogue } from '@/domain/catalogue/catalogue';
import { effectiveDepths } from '@/domain/catalogue/cropGuidance';
import { seasonWindow } from '@/domain/catalogue/plantingCalendar';
import type { CalendarSource, PlantingSeason } from '@/domain/catalogue/plantingCalendar';
import type { CalendarActivity } from '@/domain/catalogue/referenceOptions';
import type { ReferenceTablesWithCrops } from '@/domain/catalogue/referenceTables';
import type { AreaPlan, PlanArea } from '@/domain/layout/areaPlan';
import { defaultRowDirection } from '@/domain/layout/areaRows';
import { balancedAreaLayout } from '@/domain/layout/balancedAreaLayout';
import { cropEntryName, cropLabel } from '@/domain/layout/cropSnapshot';
import type { CropIdentity, CropSnapshot } from '@/domain/layout/cropSnapshot';
import type { SizeCm } from '@/domain/layout/garden';
import type { RectCm } from '@/domain/layout/geometry';
import type { PlanPreview } from '@/domain/layout/planPreview';
import type { PatternWarning } from '@/domain/layout/planPreviewRows';
import type { RowComponent } from '@/domain/layout/rowPattern';
import type { suggestionsMessages } from '@/shared/i18n/messages/suggestionsMessages';

import { nearRelatives, RELATIVES_DISTANCE_CM } from './cropRelatives';
import type { CropGround } from './cropRelatives';
import { rotationReasons } from './rotationReasons';
import type { PrecedingEvidence, RotationGround } from './rotationReasons';

export type SuggestionReason = {
  readonly code: keyof typeof suggestionsMessages;
  readonly values?: Readonly<Record<string, string | number>>;
  readonly sourceIds?: readonly string[];
  readonly caution?: boolean;
  /** Worth reading beside the warnings, without being one: it does not move the crop down. */
  readonly note?: boolean;
  readonly crop?: CropSnapshot;
  readonly family?: CropSnapshot;
  /** The crops the reason names together. */
  readonly crops?: readonly CropIdentity[];
};

/** What every reason is weighed against: the area, its ground, its history and the catalogue. */
export type SuggestionScope = {
  readonly bed: RectCm;
  readonly plan: AreaPlan;
  readonly catalogue: PlantCatalogue;
  readonly references: ReferenceTablesWithCrops | null;
  readonly profileId: string | undefined;
  /** The day the advice is for. */
  readonly date: string;
  /** The months the crop is to be sown or planted in. */
  readonly months: readonly number[];
  readonly selected: PlanArea | undefined;
  /** True when the selected area is a row pattern of several crops; advice is then for one of them. */
  readonly mixed: boolean;
  readonly component: RowComponent | undefined;
  readonly patternPreview: PlanPreview | undefined;
  readonly planKey: string | undefined;
  /** The ground the advice is for, in garden coordinates. */
  readonly target: readonly RectCm[];
  /** The crops that grew last on the target ground, green manure included. */
  readonly preceding: PrecedingEvidence | null;
  /** Null when the history could not be read, or there is no ground to ask about. */
  readonly rotation: RotationGround | null;
  /** The crops of the plan on the rest of the bed and their ground, in garden coordinates. */
  readonly plannedNeighbors: readonly CropGround[];
};

/**
 * How the crops are weighed: one by one, or as a seed mixture, sown directly. A mixture is judged
 * as a whole: no reason names one of its crops.
 */
export type CropsAsked = { readonly isMixture?: boolean };

// What the season of a crop is read against: the calendar, the months and how it may be planted.
type SeasonCheck = {
  readonly calendar: CalendarSource;
  readonly months: readonly number[];
  readonly activities: readonly CalendarActivity[];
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

// Why a seed mixture is not in season.
const mixSeasonCodes = {
  unknown: 'suggestions.mixSeasonUnknown',
  outside: 'suggestions.mixOutSeason',
  unavailable: 'suggestions.mixUnavailable',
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
  { isMixture = false }: CropsAsked = {},
): { season: PlantingSeason; reasons: SuggestionReason[] } {
  const reasons: SuggestionReason[] = [];
  const seasons: PlantingSeason[] = [];
  const season: SeasonCheck = {
    calendar: { references: scope.references, profileId: scope.profileId },
    months: scope.months,
    activities: isMixture ? ['direct_sowing'] : ['direct_sowing', 'transplant'],
  };
  const neighbours = scope.plannedNeighbors.map((ground) => ground.crop);
  const fit: FitCheck = { area: scope.selected, mixed: scope.mixed || isMixture, bed: scope.bed };
  for (const crop of crops) {
    const timing = seasonReasons(season, crop);
    seasons.push(timing.season);
    if (!isMixture) reasons.push(...timing.reasons);
    if (scope.rotation) reasons.push(...rotationReasons(scope.references, scope.rotation, crop));
    // A green manure is cut before what comes next: nothing to say of who stands beside whom.
    if (isMixture) continue;
    reasons.push(...companionReasons(scope.catalogue, crop, neighbours));
    reasons.push(
      ...companionReasons(
        scope.catalogue,
        crop,
        crops.filter((other) => other !== crop),
      ),
    );
    reasons.push(...relativeReasons(scope, crop));
    reasons.push(...fitReasons(fit, crop));
  }
  const [worst] = [...seasons].sort((a, b) => seasonWeight[b] - seasonWeight[a]);
  if (isMixture && worst && worst !== 'now')
    reasons.push({ code: mixSeasonCodes[worst], caution: worst !== 'unknown' });
  // Collapse repeated reasons while retaining their evidence. The crops of a mixture say the same
  // of their family once.
  const same = isMixture ? readAs : (reason: SuggestionReason) => JSON.stringify(reason);
  return {
    season: worst ?? 'unknown',
    reasons: [...new Map(reasons.map((reason) => [same(reason), reason])).values()],
  };
}

/** The depth a crop goes in at, a reason for each way of planting it that says one. */
export function depthReasons(
  references: ReferenceTablesWithCrops,
  crop: Pick<CropSnapshot, 'id' | 'cultivarId'>,
): SuggestionReason[] {
  return effectiveDepths(references, crop.id, crop.cultivarId).map((depth) => ({
    code: 'suggestions.depth',
    values: { method: depth.planting_method, depth: depth.depth_cm, notes: depth.notes },
    sourceIds: [depth.id],
  }));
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

// What a reason reads as, whichever crop of a mixture it was found for.
function readAs({ code, values, crop, family }: SuggestionReason): string {
  return JSON.stringify([code, values, crop?.id, family?.familyId]);
}

function seasonReasons(
  { calendar, months, activities }: SeasonCheck,
  crop: CropSnapshot,
): { season: PlantingSeason; reasons: SuggestionReason[] } {
  const { entries, active, season } = seasonWindow(calendar, crop, months, activities);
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
            .filter((notes) => explainsPair(notes, [crop.name, other.name]))
            .join(' '),
        },
        caution: result.relationship === 'caution',
        sourceIds: result.rules.map((rule) => rule.id),
      },
    ];
  });
}

// Other crops of the family that the plan has too close to the target ground.
function relativeReasons(
  { catalogue, target, plannedNeighbors }: SuggestionScope,
  crop: CropSnapshot,
): SuggestionReason[] {
  const crops = nearRelatives(crop, target, { ground: plannedNeighbors, rules: catalogue.rules });
  if (!crops.length) return [];
  const values = { distanceCm: RELATIVES_DISTANCE_CM, family: crop.familyName };
  return [{ code: 'suggestions.familyNear', family: crop, crops, values, caution: true }];
}

// Whether a single crop fits the selected planted area at its own spacing.
function fitReasons({ area: selected, mixed, bed }: FitCheck, crop: CropSnapshot): SuggestionReason[] {
  if (!selected || mixed || selected.kind === 'broadcast') return [];
  if (!crop.plantSpacingCm || !crop.rowSpacingCm) return [{ code: 'suggestions.spacingUnknown' }];
  // The candidate brings its own border distance to the sides the area sets none for.
  const defaultClearanceCm = crop.borderDistanceCm ?? DEFAULT_BORDER_DISTANCE_CM;
  const clearancesCm = selected.kind === 'rows' ? selected.clearancesCm : undefined;
  const layout = balancedAreaLayout({
    ...selected,
    clearancesCm,
    plantSpacingCm: crop.plantSpacingCm,
    rowSpacingCm: crop.rowSpacingCm,
    rowDirection: selected.kind === 'rows' ? selected.rowDirection : defaultRowDirection(bed),
    rowCount: selected.kind === 'rows' ? selected.rowCount : 2,
    defaultClearanceCm,
    cropName: cropEntryName(crop),
  });
  const fits = !layout.error && layout.columns && layout.rows;
  return fits ? [] : [{ code: 'suggestions.noFit', caution: true }];
}
