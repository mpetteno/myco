/*
 * The work a draft still needs, as the planner lists it. The review is the answer of the database
 * function review_garden_draft, read as it arrives, so these types follow that function. A crop
 * that is transplanted gets a transplant in place of the planting, and work already scheduled is
 * not proposed again. See docs/activities.md, "Schedule a draft".
 */

import type { GardenDocument } from '@/domain/gardens/gardenDocument';
import { areaNumbersAmong } from '@/domain/layout/areaOrder';
import { areaPlanFromBed } from '@/domain/layout/areaPlan';
import type { AreaScope } from '@/domain/layout/areaPlan';
import type { Bed } from '@/domain/layout/bed';
import { cropSelectionKey } from '@/domain/layout/cropSnapshot';
import { seedbedLinesFor } from '@/domain/seedbed/recordedSeedbed';
import type { SeedbedLine, SeedbedActivityType } from '@/domain/seedbed/recordedSeedbed';
import type { Translator } from '@/shared/i18n/i18n';
import { isObject } from '@/shared/types/isObject';
import { isOneOf } from '@/shared/types/isOneOf';

import type { ActivityType, ActivityDetails, ActivityStatus } from './activities';
import type { AmendmentToSpread, SpreadAmendment } from './amendments';
import { AREA_MARK } from './areaMark';
import { proposalComposter } from './composterWork';
import { sownCrop } from './cropSowing';
import type { GreenManureCut, GreenManureCutInput } from './greenManurePlan';
import { mulchLayer } from './mulchLayers';
import { placedKeys } from './placedKeys';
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
  'crop-sowing',
  'plant-removal',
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
  /** The positions sown with the only crop of its area that a planting sows, or those of the plants it takes out. */
  readonly positions?: readonly string[];
  /** The layer that a mulch laid a layer at a time lays, counted from the ground, of how many. */
  readonly layer?: Turn;
  /** On a clearing of an area the draft no longer has: the area goes with the last of what it held. */
  readonly leaves?: true;
};

/** Which part of work done a part at a time an activity is: the second `of` three. */
export type Turn = { readonly number: number; readonly of: number };

export type ActivityProposal = AreaScope & {
  readonly type: ActivityType;
  /** The areas of its bed a proposed dressing feeds: they get new crops, and no preparation of theirs feeds them. */
  readonly dressedAreas?: readonly string[];
  readonly changes?: readonly ActivityChange[];
  readonly seedbedLines?: readonly SeedbedLine[];
  readonly transplantCropKey?: string;
  readonly transplantBatch?: TransplantBatch;
  /** The turn of a proposed transplant, in an area planted a part at a time. */
  readonly turn?: Turn;
  readonly sowingBatchId?: string;
  /** The bed's name kept with scheduled work, which still names a bed that is gone. */
  readonly bedName?: string;
  /** The materials scheduled work spreads. */
  readonly amendments?: readonly SpreadAmendment[] | null;
};

/** Where work happens, with the name its bed had when it was scheduled, and what it changes when several areas share it. */
export type WorkPlace = AreaScope & Partial<Pick<ActivityProposal, 'bedName' | 'type' | 'changes'>>;

export type RelatedActivity = ActivityProposal & {
  readonly id: string;
  readonly title: string;
  /** The numbers of the areas the work names, which its title shows where it holds the mark (`areaMark.ts`). */
  readonly areaNumbers?: string;
  readonly date: string;
  readonly status: ActivityStatus;
  readonly sourceVersion: number;
  readonly completedDate?: string;
  readonly completedAmendments?: readonly SpreadAmendment[] | null;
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
  /** The areas of its bed the work is done on together, in place of `areaId`: a mulch they share, plants that go, ground a layout prepares. */
  readonly areaIds?: readonly string[];
  /** The composter that work of the `composter` type is about. */
  readonly composterId?: string;
  readonly seedbedLines?: readonly SeedbedLine[];
  readonly sowingBatchId?: string;
  readonly transplantBatch?: TransplantBatch;
  readonly greenManureCut?: GreenManureCutInput;
  readonly greenManureSowing?: boolean;
  /** The only layer a mulch lays, counted from the ground. */
  readonly mulchLayer?: number;
  /** The only crop of its area a planting sows. */
  readonly sownCropKey?: string;
  /** The planting only takes plants out: those the draft names in its area, and of several areas also all those of the areas it empties. */
  readonly plantRemoval?: true;
  readonly amendments?: readonly AmendmentToSpread[];
};

/** The positions of an area that the transplants and the sowings of one crop already in the plan take. */
export type PositionReservations = { readonly positions: readonly string[] };

// Where a change's value keeps what it puts in place: the crops of a planting, the mulch's materials.
const placedUnder: Partial<Record<ChangeFacet, string>> = { crop: 'crop', mulch: 'material' };

// What work done on several areas of a bed changes in each of them, by its type.
const sharedFacets: Partial<Record<ActivityType, readonly ChangeFacet[]>> = {
  mulch: ['mulch'],
  planting: ['crop', 'plant-removal'],
  layout: ['area', 'prepare-area'],
};

/**
 * Whether a stored value is a list of an activity's changes: each its facet, its bed and area or
 * none, and a crop or a transplant batch where it has one. What came before and after is the
 * scene's own, read where the change is applied.
 */
export function validActivityChanges(value: unknown): value is readonly ActivityChange[] {
  return Array.isArray(value) && value.every(validActivityChange);
}

/** Whether work gets the ground ready for what is planted: a preparation, or care that spreads materials. */
export const preparesGround = (activity: ActivityProposal): boolean =>
  activity.type === 'layout' || dressesGround(activity);

/** Whether an activity is a dressing on its own, proposed or scheduled. */
export const dressesGround = ({ type, dressedAreas, amendments }: ActivityProposal): boolean =>
  type === 'care' && (!!dressedAreas || !!amendments?.length);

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
export function scopeLabel(garden: GardenDocument, base: GardenDocument, place: WorkPlace, t: Translator): string {
  return placeLabel({ garden, base }, place, activityAreaLabel(garden, base, place, t), t);
}

/**
 * Where a work happens, as a text saved with it writes it: by name, with the mark where the
 * numbers of its areas go (`writtenAreaLabel`).
 */
export function writtenScopeLabel(
  garden: GardenDocument,
  base: GardenDocument,
  place: WorkPlace,
  t: Translator,
): string {
  return placeLabel({ garden, base }, place, writtenAreaLabel(garden, base, place, t), t);
}

/**
 * The area of a work, or the areas that share it, as a text saved with the work writes them: with
 * the mark where their numbers go (`areaMark.ts`), which follow the areas as data of the work. The
 * areas a layout prepares are no data of it, and are written with the numbers they have.
 */
export function writtenAreaLabel(
  garden: GardenDocument,
  base: GardenDocument,
  place: WorkPlace,
  t: Translator,
): string | undefined {
  const numbers = workAreaNumbers(garden, base, place);
  if (!numbers || !namesAreas(garden, base, place)) return undefined;
  const kept = !!place.areaId || place.type === 'mulch' || place.type === 'planting';
  return areaWords(place, kept ? AREA_MARK : numbers, t);
}

/**
 * The numbers of the areas a work names, its own or those that share it, as its texts show them:
 * each as the draft numbers it, and one the draft no longer has as the garden does. Nothing for
 * work that names no area, or one that is in neither.
 */
export function workAreaNumbers(garden: GardenDocument, base: GardenDocument, place: WorkPlace): string | undefined {
  return areaNumbersAmong(placeBeds(garden, base, place), place.areaId ? [place.areaId] : sharedAreas(place));
}

/**
 * The areas of work done on several areas of a bed at once: a mulch they share, plants taken out of
 * them, or ground a layout prepares area by area. None for the work of one area, nor for any other.
 */
export function sharedAreas({ type, areaId, changes = [] }: WorkPlace): string[] {
  if (areaId || !changes.length) return [];
  const facets = sharedFacets[type ?? 'other'];
  const shared = !!facets && changes.every((change) => facets.includes(change.facet) && takenTogether(change));
  return shared ? [...new Set(changes.flatMap(({ area }) => (area ? [area] : [])))] : [];
}

export function scopedSeedbed(garden: GardenDocument, type: SeedbedActivityType, scope: AreaScope): SeedbedLine[] {
  const lines = seedbedLinesFor(garden, type, scope.bedId);
  return scope.areaId ? lines.filter((line) => line.sources.some((source) => source.areaId === scope.areaId)) : lines;
}

/**
 * Identifies a proposal across reviews: its type, its place, its crops, and for each change the bed,
 * area or composter it touches, whether it adds or removes them, and the crops or mulch it puts in place.
 * Never their values, so a new spacing, depth or seed count keeps the key. Each turn of a crop, and
 * each layer of a mulch laid a layer at a time, has its own, whatever their number. The planner saves its unscheduled rows with the draft
 * under this key.
 */
export function activityKey(proposal: ActivityProposal): string {
  const crops = proposal.transplantCropKey
    ? [proposal.transplantCropKey]
    : distinctSorted((proposal.seedbedLines ?? []).map((line) => cropSelectionKey(line.crop)));
  const changes = distinctSorted((proposal.changes ?? []).map(changeKey));
  const parts = [proposal.type, proposal.bedId ?? null, proposal.areaId ?? null, crops, changes];
  return JSON.stringify(proposal.turn ? [...parts, proposal.turn.number] : parts);
}

export function matchesActivityScope(proposal: ActivityProposal, scheduled: ActivityProposal): boolean {
  if (
    proposal.type !== scheduled.type ||
    (proposal.bedId || '') !== (scheduled.bedId || '') ||
    !sameAreas(proposal, scheduled) ||
    proposalComposter(proposal) !== proposalComposter(scheduled) ||
    mulchLayer(proposal)?.number !== mulchLayer(scheduled)?.number ||
    sownCrop(proposal) !== sownCrop(scheduled) ||
    (proposal.turn && scheduled.turn && proposal.turn.number !== scheduled.turn.number) ||
    dressesGround(proposal) !== dressesGround(scheduled)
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
  return { positions: changes.flatMap((change) => change.transplantBatch?.positions ?? change.positions ?? []) };
}

// Of a planting, only plants that go are taken together: those a draft names, or all those of an area it empties.
const takenTogether = ({ facet, after }: ActivityChange): boolean => facet !== 'crop' || after === null;

// Whether two works are about the same area, or share one when either is done on several: areas are put together anew at each review.
function sameAreas(a: ActivityProposal, b: ActivityProposal): boolean {
  const [ofA, ofB] = [a, b].map((work) => (work.areaId ? [work.areaId] : sharedAreas(work)));
  if (ofA.length && ofB.length && !(a.areaId && b.areaId)) return ofA.some((id) => ofB.includes(id));
  return (a.areaId || '') === (b.areaId || '');
}

function distinctSorted(values: readonly string[]): string[] {
  return [...new Set(values)].sort();
}

function changeKey({ facet, bed, area, composter, cropKey, before, after, layer }: ActivityChange): string {
  const placed = placedUnder[facet];
  const ids = placed ? placedKeys(after, placed).sort() : [];
  const parts = [facet, bed, area, cropKey ?? null, before != null, after != null, ids];
  return JSON.stringify([...parts, ...(composter ? [composter] : []), ...(layer ? [layer.number] : [])]);
}

function validActivityChange(value: unknown): boolean {
  return (
    isObject(value) &&
    isOneOf(changeFacets, value.facet) &&
    textOrNull(value.bed) &&
    textOrNull(value.area) &&
    (value.composter === undefined || typeof value.composter === 'string') &&
    (value.cropKey === undefined || typeof value.cropKey === 'string') &&
    (value.transplantBatch === undefined || validTransplantBatch(value.transplantBatch)) &&
    (value.positions === undefined ||
      (Array.isArray(value.positions) && value.positions.every((position) => typeof position === 'string'))) &&
    (value.layer === undefined || (isObject(value.layer) && typeof value.layer.number === 'number')) &&
    (value.leaves === undefined || value.leaves === true)
  );
}

const textOrNull = (value: unknown) => value === null || typeof value === 'string';

// The area of a work by its number, or the areas that share it; nothing for a whole bed. An area the
// draft no longer has goes by the number it had, and plants taken out always name their areas.
function activityAreaLabel(
  garden: GardenDocument,
  base: GardenDocument,
  place: WorkPlace,
  t: Translator,
): string | undefined {
  const numbers = workAreaNumbers(garden, base, place);
  return numbers && namesAreas(garden, base, place) ? areaWords(place, numbers, t) : undefined;
}

// The bed of a work by its name, with the words for its area when it names one.
function placeLabel(
  { garden, base }: { readonly garden: GardenDocument; readonly base: GardenDocument },
  { bedId, bedName }: WorkPlace,
  area: string | undefined,
  t: Translator,
): string {
  const bed = garden.beds.find((bed) => bed.id === bedId) ?? base.beds.find((bed) => bed.id === bedId);
  if (!bed) return bedId ? (bedName ?? t('activity.removedBed')) : t('activity.wholeGarden');
  return area ? `${bed.name} · ${area}` : bed.name;
}

// Whether a work says its areas: one of its own, or those that share it unless they are its whole bed.
function namesAreas(garden: GardenDocument, base: GardenDocument, place: WorkPlace): boolean {
  if (place.areaId) return true;
  const shared = sharedAreas(place);
  const covered = placeBeds(garden, base, place).some(
    (areas) => areas.length > 0 && areas.every((id) => shared.includes(id)),
  );
  return place.type === 'planting' || !covered;
}

// One area, or several, in words: with their numbers, or with what stands for them.
const areaWords = (place: WorkPlace, numbers: string, t: Translator): string =>
  place.areaId ? t('editor.areaNumber', { number: numbers }) : t('editor.areaNumbers', { numbers });

// The areas of the bed of a work, as the draft has them and as the garden does.
const placeBeds = (garden: GardenDocument, base: GardenDocument, { bedId }: WorkPlace): string[][] =>
  [garden, base].flatMap(({ beds }) => beds.filter((bed) => bed.id === bedId)).map(scopeAreas);
