/*
 * The work a draft still needs, as the planner lists it. The review is the answer of the database
 * function review_garden_draft, read as it arrives, so these types follow that function. A crop
 * that is transplanted gets a transplant in place of the planting, and work already scheduled is
 * not proposed again. See docs/activities.md, "Schedule a draft".
 */

import type { GardenDocument } from '@/domain/gardens/gardenDocument';
import { areaPlanFromBed } from '@/domain/layout/areaPlan';
import type { AreaScope } from '@/domain/layout/areaPlan';
import type { Bed } from '@/domain/layout/bed';
import { cropSelectionKey } from '@/domain/layout/cropSnapshot';
import { seedbedLinesFor } from '@/domain/seedbed/recordedSeedbed';
import type { SeedbedLine, SeedbedActivityType } from '@/domain/seedbed/recordedSeedbed';
import type { I18n, Translator } from '@/shared/i18n/i18n';
import { isObject } from '@/shared/types/isObject';
import { isOneOf } from '@/shared/types/isOneOf';

import type { ActivityType, ActivityDetails, ActivityStatus } from './activities';
import { composterInstructions, proposalComposter } from './composterWork';
import type { GreenManureCut, GreenManureCutInput } from './greenManurePlan';
import { validTransplantBatch } from './transplantPositions';
import type { TransplantBatch } from './transplantPositions';

// What a change touches: the facets `private.scene_changes` and scheduling produce.
const changeFacets = [
  'garden',
  'bed',
  'composter',
  'area',
  'prepare-area',
  'crop',
  'mulch',
  'transplant-positions',
  'green-manure-cut',
] as const;

export type ChangeFacet = (typeof changeFacets)[number];

export type ActivityChange = {
  readonly facet: ChangeFacet;
  readonly bed: string | null;
  readonly area: string | null;
  readonly before: unknown;
  readonly after: unknown;
  /** The id of the composter a change of the `composter` facet is about. */
  readonly composter?: string;
  readonly cropKey?: string;
  readonly transplantBatch?: TransplantBatch;
};

export type ActivityProposal = AreaScope & {
  readonly type: ActivityType;
  readonly changes?: readonly ActivityChange[];
  readonly seedbedLines?: readonly SeedbedLine[];
  readonly transplantCropKey?: string;
  readonly transplantBatch?: TransplantBatch;
  readonly sowingBatchId?: string;
  /** The bed's name kept with scheduled work, which still names a bed that is gone. */
  readonly bedName?: string;
};

/** Where work happens, with the name its bed had when it was scheduled. */
export type WorkPlace = AreaScope & Pick<ActivityProposal, 'bedName'>;

export type RelatedActivity = ActivityProposal & {
  readonly id: string;
  readonly title: string;
  readonly date: string;
  readonly status: ActivityStatus;
  readonly sourceVersion: number;
  readonly completedDate?: string;
  readonly greenManureCut?: GreenManureCut;
  readonly completedTransplantPositions?: readonly string[];
  readonly completedTransplantSeedbedCount?: number;
};

export type ActivityReview = {
  readonly base: GardenDocument;
  readonly baseId: string | null;
  readonly baseVersion: number;
  readonly proposals: readonly ActivityProposal[];
  readonly related: readonly RelatedActivity[];
  readonly recorded?: boolean;
  readonly transplantReservations: readonly (AreaScope & {
    readonly id: string;
    readonly changes?: readonly ActivityChange[];
  })[];
};

export type ActivityToSchedule = Omit<ActivityDetails, 'gardenId'> & {
  readonly areaId?: string;
  /** The composter that work of the `composter` type is about. */
  readonly composterId?: string;
  readonly seedbedLines?: readonly SeedbedLine[];
  readonly sowingBatchId?: string;
  readonly transplantBatch?: TransplantBatch;
  readonly greenManureCut?: GreenManureCutInput;
  readonly greenManureSowing?: boolean;
};

/** The positions of an area that the transplants already in the plan take. */
export type PositionReservations = { readonly positions: readonly string[] };

const activityPhase: Record<ActivityType, number> = {
  planting: 0,
  transplant: 0,
  seedbed_sowing: 1,
  layout: 2,
  composter: 2,
  seedbed_loss: 3,
  seedbed_discard: 3,
  mulch: 4,
  care: 5,
  harvest: 6,
  other: 7,
};

// Where a change's value keeps what it puts in place: the crops of a planting, the mulch's materials.
const placedUnder: Partial<Record<ChangeFacet, string>> = { crop: 'crop', mulch: 'material' };

/**
 * Whether a stored value is a list of an activity's changes: each its facet, its bed and area or
 * none, and a crop or a transplant batch where it has one. What came before and after is the
 * scene's own, read where the change is applied.
 */
export function validActivityChanges(value: unknown): value is readonly ActivityChange[] {
  return Array.isArray(value) && value.every(validActivityChange);
}

export function orderSeedbedBeforeTransplants<T>(
  items: readonly T[],
  activityFor: (item: T) => Pick<ActivityProposal, 'type' | 'seedbedLines'>,
): T[] {
  const sowingByCrop = new Map<string, T[]>();
  for (const item of items) {
    const activity = activityFor(item);
    if (activity.type !== 'seedbed_sowing') continue;
    for (const { crop } of activity.seedbedLines ?? []) {
      const key = cropSelectionKey(crop);
      const sowing = sowingByCrop.get(key) ?? [];
      sowing.push(item);
      sowingByCrop.set(key, sowing);
    }
  }
  const ordered = new Set<T>();
  for (const item of items) {
    const activity = activityFor(item);
    if (activity.type === 'transplant')
      for (const sowing of (activity.seedbedLines ?? []).flatMap(
        ({ crop }) => sowingByCrop.get(cropSelectionKey(crop)) ?? [],
      ))
        ordered.add(sowing);
    ordered.add(item);
  }
  return [...ordered];
}

export function orderDraftActivities<T>(items: readonly T[], activityFor: (item: T) => ActivityProposal): T[] {
  function phase(activity: ActivityProposal) {
    const clearsCrop =
      activity.type === 'planting' &&
      activity.changes?.some((change) => change.facet === 'crop' && change.after === null);
    return activityPhase[clearsCrop ? 'layout' : activity.type];
  }
  return [...items].sort((a, b) => phase(activityFor(a)) - phase(activityFor(b)));
}

/** '' is the whole garden; null is a seedbed sowing that does not feed exactly one bed. */
export function draftActivityBed(activity: ActivityProposal): string | null {
  if (activity.bedId || activity.type !== 'seedbed_sowing') return activity.bedId || '';
  const beds = new Set((activity.seedbedLines ?? []).flatMap((line) => line.sources.map((source) => source.bedId)));
  return beds.size === 1 ? [...beds][0] : null;
}

export function scopeAreas(bed: Bed): string[] {
  return areaPlanFromBed(bed).areas.map(({ id }) => id);
}

/** Where work happens, by name. A bed neither document has goes by the name kept with the work, else as a removed bed. */
export function scopeLabel(
  garden: GardenDocument,
  base: GardenDocument,
  { bedId, areaId, bedName }: WorkPlace,
  t: Translator,
): string {
  const bed = garden.beds.find((bed) => bed.id === bedId) ?? base.beds.find((bed) => bed.id === bedId);
  if (!bed) return bedId ? (bedName ?? t('activity.removedBed')) : t('activity.wholeGarden');
  const area = activityAreaLabel(garden, base, { bedId, areaId }, t);
  return area ? `${bed.name} · ${area}` : bed.name;
}

export function activityAreaLabel(
  garden: GardenDocument,
  base: GardenDocument,
  { bedId, areaId }: AreaScope,
  t: Translator,
): string | undefined {
  if (!areaId) return;
  for (const document of [garden, base]) {
    const bed = document.beds.find((bed) => bed.id === bedId);
    const number = bed ? scopeAreas(bed).indexOf(areaId) + 1 : 0;
    if (number) return t('editor.areaNumber', { number });
  }
  return undefined;
}

export function scopedSeedbed(garden: GardenDocument, type: SeedbedActivityType, scope: AreaScope): SeedbedLine[] {
  const lines = seedbedLinesFor(garden, type, scope.bedId);
  return scope.areaId ? lines.filter((line) => line.sources.some((source) => source.areaId === scope.areaId)) : lines;
}

/**
 * Identifies a proposal across reviews: its type, its place, its crops, and for each change the bed,
 * area or composter it touches, whether it adds or removes them, and the crops or mulch it puts in place.
 * Never their values, so a new spacing, depth or seed count keeps the key. The planner saves its
 * unscheduled rows with the draft under this key.
 */
export function activityKey(proposal: ActivityProposal): string {
  const crops = proposal.transplantCropKey
    ? [proposal.transplantCropKey]
    : distinctSorted((proposal.seedbedLines ?? []).map((line) => cropSelectionKey(line.crop)));
  const changes = distinctSorted((proposal.changes ?? []).map(changeKey));
  return JSON.stringify([proposal.type, proposal.bedId ?? null, proposal.areaId ?? null, crops, changes]);
}

export function matchesActivityScope(proposal: ActivityProposal, scheduled: ActivityProposal): boolean {
  if (
    proposal.type !== scheduled.type ||
    (proposal.bedId || '') !== (scheduled.bedId || '') ||
    (proposal.areaId || '') !== (scheduled.areaId || '') ||
    proposalComposter(proposal) !== proposalComposter(scheduled)
  )
    return false;
  const crop = (lines: readonly SeedbedLine[] | undefined) =>
    lines?.length === 1 ? cropSelectionKey(lines[0].crop) : undefined;
  if (proposal.type === 'transplant' && (proposal.transplantCropKey || scheduled.transplantCropKey)) {
    return (
      (proposal.transplantCropKey ?? crop(proposal.seedbedLines)) ===
      (scheduled.transplantCropKey ?? crop(scheduled.seedbedLines))
    );
  }
  if (proposal.type !== 'seedbed_sowing') return true;
  return !!crop(proposal.seedbedLines) && crop(proposal.seedbedLines) === crop(scheduled.seedbedLines);
}

export function positionReservations(
  review: ActivityReview,
  scope: AreaScope,
  exceptId?: string,
): PositionReservations {
  const changes = review.transplantReservations.flatMap((row) =>
    row.id === exceptId
      ? []
      : (row.changes ?? []).filter((change) => change.bed === scope.bedId && change.area === scope.areaId),
  );
  return { positions: changes.flatMap((change) => change.transplantBatch?.positions ?? []) };
}

/** The steps a proposal asks for, one work item each: its layout and composter changes, or clearing a crop or a mulch. None for other work. */
export function proposalInstructions(
  proposal: ActivityProposal,
  garden: GardenDocument,
  base: GardenDocument,
  i18n: I18n,
): readonly string[] {
  const { t } = i18n;
  if (proposal.type === 'layout' || proposal.type === 'composter') {
    if (!proposal.changes?.length) return [t('work.layoutInstructions')];
    return proposal.changes.flatMap((change) => {
      if (change.facet === 'composter') return composterInstructions(change, i18n);
      const scope = scopeLabel(garden, base, { bedId: change.bed ?? undefined, areaId: change.area ?? undefined }, t);
      if (change.facet === 'prepare-area') return t('work.layoutClear', { scope });
      if (change.before === null) return t('work.layoutAdd', { scope });
      if (change.after === null) return t('work.layoutRemove', { scope });
      return t('work.layoutAdjust', { scope });
    });
  }
  if (proposal.changes?.some((change) => change.facet === 'crop' && change.after === null))
    return [t('work.clearPlanting')];
  if (
    proposal.changes?.some((change) => change.facet === 'mulch' && Array.isArray(change.after) && !change.after.length)
  ) {
    return [t('work.clearMulch')];
  }
  return [];
}

function distinctSorted(values: readonly string[]): string[] {
  return [...new Set(values)].sort();
}

function changeKey({ facet, bed, area, composter, cropKey, before, after }: ActivityChange): string {
  const placed = placedUnder[facet];
  const ids = placed ? distinctSorted(held(after, placed).flatMap(placedId)) : [];
  const parts = [facet, bed, area, cropKey ?? null, before != null, after != null, ids];
  return JSON.stringify(composter ? [...parts, composter] : parts);
}

// Every value an area's value keeps under `name`, wherever its shape puts it.
function held(value: unknown, name: string): unknown[] {
  if (Array.isArray(value)) return value.flatMap((item) => held(item, name));
  if (typeof value !== 'object' || value === null) return [];
  return Object.entries(value).flatMap(([key, inner]) => (key === name ? [inner] : held(inner, name)));
}

// The id of a crop or a mulch material, with its cultivar.
function placedId(value: unknown): string[] {
  if (typeof value !== 'object' || value === null || !('id' in value) || typeof value.id !== 'string') return [];
  const cultivarId = 'cultivarId' in value && typeof value.cultivarId === 'string' ? value.cultivarId : undefined;
  return [cropSelectionKey({ id: value.id, cultivarId })];
}

function validActivityChange(value: unknown): boolean {
  return (
    isObject(value) &&
    isOneOf(changeFacets, value.facet) &&
    textOrNull(value.bed) &&
    textOrNull(value.area) &&
    (value.composter === undefined || typeof value.composter === 'string') &&
    (value.cropKey === undefined || typeof value.cropKey === 'string') &&
    (value.transplantBatch === undefined || validTransplantBatch(value.transplantBatch))
  );
}

const textOrNull = (value: unknown) => value === null || typeof value === 'string';
