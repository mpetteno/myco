/*
 * Crop ideas for an area: every crop and seed mixture of the catalogue weighed against
 * the regional calendar, what grew on the same ground, the neighbours and the room there is,
 * then ranked. They are for what to plant next: how to look after what stands there is said by
 * the recorded garden. Missing history or calendar data reads as unknown, never as a point in favour.
 * See docs/suggestions.md, "Choosing plants and green manure".
 */

import type { PlantCatalogue } from '@/domain/catalogue/catalogue';
import { regionalCalendar } from '@/domain/catalogue/plantingCalendar';
import type { ReferenceTablesWithCrops } from '@/domain/catalogue/referenceTables';
import type { SeedMixture } from '@/domain/catalogue/seedMixture';
import type { GardenLocation } from '@/domain/gardens/gardenLocation';
import type { AreaPlan, PlanArea } from '@/domain/layout/areaPlan';
import type { RectCm } from '@/domain/layout/geometry';
import { areaCm2 } from '@/domain/layout/geometry';
import { pickerKey } from '@/domain/layout/pickerKey';
import { previewPlan } from '@/domain/layout/planPreview';
import type { PlanPreview } from '@/domain/layout/planPreview';
import type { RowComponent } from '@/domain/layout/rowPattern';
import { monthNumberOf } from '@/shared/units/days';

import { cropGround } from './cropRelatives';
import type { CropGround } from './cropRelatives';
import type { GroundObservation } from './groundHistory';
import { areaCrops } from './groundHistory';
import { groundStory } from './groundStory';
import type { GroundStory } from './groundStory';
import { groupIdeas } from './ideaGroups';
import type { IdeaGroups } from './ideaGroups';
import { precedingEvidence, rotationGround } from './rotationReasons';
import { cropCandidates, mixtureCandidates, sortCandidates } from './suggestionCandidates';
import type { PlantingSuggestion } from './suggestionCandidates';
import { addPatternWarnings } from './suggestionReasons';
import type { SuggestionReason, SuggestionScope } from './suggestionReasons';

export type SuggestionInput = {
  /** Where the bed is in the garden, and its size. */
  readonly bed: RectCm;
  readonly plan: AreaPlan;
  readonly selectedId: string | null;
  readonly componentId?: string | null;
  /** The day the advice is for: what grew on the ground is read up to it. */
  readonly date: string;
  /** The months the crop is to be sown or planted in; the month of the day when not said. */
  readonly months?: readonly number[];
  readonly location?: GardenLocation;
  readonly catalogue: PlantCatalogue;
  readonly references: ReferenceTablesWithCrops | null;
  readonly mixtures: readonly SeedMixture[];
  readonly history: readonly GroundObservation[] | null;
};

/**
 * The notices of a piece of advice, by where a screen shows them: where the advice is for (the
 * region and its calendar) and the rest. Each group keeps the order the notices were found in.
 */
export type AdviceNotices = {
  readonly location: readonly SuggestionReason[];
  readonly other: readonly SuggestionReason[];
};

export type SuggestionResult = {
  readonly candidates: readonly PlantingSuggestion[];
  /** The candidates as a screen offers them: a row for each crop, in groups. */
  readonly groups: IdeaGroups;
  /** What the ground has had; null when the history could not be read or there is no ground. */
  readonly story: GroundStory | null;
  readonly notices: AdviceNotices;
  readonly cover: boolean;
};

export function suggest(input: SuggestionInput): SuggestionResult {
  const scope = suggestionScope(input);
  const { selected, mixed, component } = scope;
  const planned = plannedIds(scope);
  const candidates = (
    selected && (!mixed || component)
      ? [...cropCandidates(scope, selected), ...mixtureCandidates(scope, selected, mixed ? [] : input.mixtures)]
      : []
  ).map((candidate) => (planned.has(candidate.id) ? inDraft(scope, candidate) : candidate));
  sortCandidates(candidates);
  return {
    candidates,
    groups: groupIdeas(candidates, input.history ?? []),
    story: scopeStory(input, scope),
    notices: scopeNotices(input, scope),
    cover: needsCover(scope),
  };
}

function suggestionScope(input: SuggestionInput): SuggestionScope {
  const { bed, plan, catalogue, references, location, date, history } = input;
  const selected = plan.areas.find((area) => area.id === input.selectedId);
  const mixedPattern = selected?.kind === 'rows' && selected.pattern.kind !== 'single' ? selected.pattern : undefined;
  const mixed = !!mixedPattern;
  const component = mixedPattern ? patternComponent(mixedPattern.components, input.componentId) : undefined;
  const patternPreview = mixed ? previewPlan(plan, bed) : undefined;
  const target = mixed
    ? componentRegions(bed, patternPreview, { areaId: selected?.id, componentId: component?.id })
    : [selected ? { ...selected, xCm: bed.xCm + selected.xCm, yCm: bed.yCm + selected.yCm } : bed];
  return {
    bed,
    plan,
    catalogue,
    references,
    profileId: regionalCalendar(references, location)?.id,
    date,
    months: input.months ?? [monthNumberOf(date)],
    selected,
    mixed,
    component,
    patternPreview,
    planKey: mixed ? JSON.stringify(plan) : undefined,
    target,
    preceding: history && target.length ? precedingEvidence(history, target) : null,
    rotation: history && target.length ? rotationGround(history, target, date) : null,
    plannedNeighbors: selected ? plannedNeighbours(plan, bed, { areaId: selected.id, componentId: component?.id }) : [],
  };
}

// The pattern entry the advice is for: the one asked for, or else the first.
function patternComponent(entries: readonly RowComponent[], componentId: string | null | undefined) {
  return componentId ? entries.find((entry) => entry.id === componentId) : entries[0];
}

// Where one crop of a row pattern grows, in garden coordinates.
function componentRegions(
  bed: RectCm,
  preview: PlanPreview | undefined,
  { areaId, componentId }: { areaId: string | undefined; componentId: string | undefined },
): RectCm[] {
  return (preview?.areas.get(areaId ?? '')?.regions ?? [])
    .filter((region) => region.componentId === componentId)
    .map((region) => ({ ...region, xCm: bed.xCm + region.xCm, yCm: bed.yCm + region.yCm }));
}

// The crops the plan has outside the selected area, or outside its chosen pattern entry.
function plannedNeighbours(
  plan: AreaPlan,
  bed: RectCm,
  { areaId, componentId }: { areaId: string; componentId: string | undefined },
): CropGround[] {
  return cropGround(plan, bed)
    .filter((ground) => ground.areaId !== areaId || ground.componentId !== componentId)
    .map(({ region, ...ground }) => ({
      ...ground,
      region: { ...region, xCm: bed.xCm + region.xCm, yCm: bed.yCm + region.yCm },
    }));
}

function scopeNotices(input: SuggestionInput, scope: SuggestionScope): AdviceNotices {
  const { mixed, component, patternPreview } = scope;
  const location: SuggestionReason[] = [];
  if (!input.location) location.push({ code: 'suggestions.regionMissing' });
  else if (input.references && !scope.profileId) location.push({ code: 'suggestions.calendarMissing' });
  const other: SuggestionReason[] = [];
  if (mixed && patternPreview?.error) other.push({ code: 'suggestions.patternIncomplete' });
  if (mixed && !component) other.push({ code: 'suggestions.componentMissing' });
  return { location, other };
}

function scopeStory({ history }: SuggestionInput, scope: SuggestionScope): GroundStory | null {
  const { references, date, target } = scope;
  return history && target.length ? groundStory(history, target, { references, date }) : null;
}

// The ids of the ideas the draft has in the selected area already: the mixture it is sown with,
// or else its crops, or the crop of its chosen pattern entry.
function plannedIds({ mixed, component, selected }: SuggestionScope): ReadonlySet<string> {
  if (!selected) return new Set();
  const mixture = sownMixture(selected);
  if (mixture) return new Set([pickerKey('mixture', mixture.id)]);
  const chosen = component ? [component.crop] : [];
  return new Set((mixed ? chosen : areaCrops(selected)).map((crop) => pickerKey('crop', crop.id)));
}

// An idea the draft has in the area already, with the spacing warnings its row pattern gives it.
function inDraft(
  { mixed, selected, component, patternPreview }: SuggestionScope,
  candidate: PlantingSuggestion,
): PlantingSuggestion {
  const reasons = [...candidate.reasons];
  if (mixed) addPatternWarnings(reasons, patternPreview, { areaId: selected?.id, componentId: component?.id });
  return { ...candidate, reasons, planned: true };
}

// The mixture an area of green manure is sown with.
function sownMixture(area: PlanArea) {
  if (area.kind !== 'broadcast' || area.purpose !== 'green_manure' || area.sowing.kind !== 'mixture') return undefined;
  return area.sowing.mixture;
}

// Whether the selected area, or else the bed, has ground left without mulch or green manure.
function needsCover({ selected, plan, bed }: SuggestionScope): boolean {
  if (selected) return selected.mulch.length === 0 && selected.purpose !== 'green_manure';
  const assigned = plan.areas.reduce((sum, area) => sum + areaCm2(area), 0);
  return assigned < areaCm2(bed) || plan.areas.some((area) => !area.mulch.length && area.purpose !== 'green_manure');
}
