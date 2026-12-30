/*
 * Named drafts: a garden as the person would like it, saved beside the records until it is
 * recorded, and the source the planner reads one as. See docs/actual-state.md, "Drafts: design and
 * schedule".
 */

import type { GardenDocument, SavedGarden } from '@/domain/gardens/gardenDocument';
import type { PlanArea } from '@/domain/layout/areaPlan';
import { isObject } from '@/shared/types/isObject';
import { isOneOf } from '@/shared/types/isOneOf';

export type DraftListItem = {
  readonly id: string;
  readonly gardenId: string;
  readonly title: string;
  readonly version: number;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly closedAt?: string;
  readonly createdBy?: string;
  /** The creator's account email, sent only with the list. */
  readonly creatorLabel?: string;
  /** The creator labels could not be read with the list: the list says so. */
  readonly creatorLabelMissing?: boolean;
  /** The creator is no longer a member of the garden: the list says "Former member". */
  readonly creatorLeft?: boolean;
};

/** An area changed in an earlier draft that found no room in this one, with the title of that draft. */
export type MissedArea = { readonly title: string; readonly bedId: string; readonly area: PlanArea };

// The changes of the recorded garden that are said by a name: a bed that is new, one moved or resized, a composter.
const namedChanges = ['bed', 'frame', 'composter'] as const;

/**
 * A change recorded in the garden that found no room in this draft: an area, a bed that is new
 * (`bed`) or was moved or resized (`frame`), a composter, or the size of the garden.
 */
export type MissedRecorded =
  | { readonly recorded: true; readonly kind: 'area'; readonly bedId: string; readonly area: PlanArea }
  | { readonly recorded: true; readonly kind: (typeof namedChanges)[number]; readonly name: string }
  | { readonly recorded: true; readonly kind: 'garden' };

export type GardenDraft = DraftListItem & {
  readonly document: GardenDocument;
  /** What earlier drafts and the recorded garden changed that has no room here, until this draft is saved. */
  readonly missedAreas?: readonly (MissedArea | MissedRecorded)[];
};

export type DraftSource = {
  readonly draftId?: string;
  readonly version: number;
  readonly title: string;
  readonly garden: SavedGarden;
};

/** Whether what found no room came from the garden as recorded, and not from an earlier draft. */
export function missedRecorded(missed: MissedArea | MissedRecorded): missed is MissedRecorded {
  return 'recorded' in missed;
}

/**
 * Whether `value`, as a draft is read, is a list of what found no room in it, by its shape: each
 * names its area with its bed, or, for a change of the recorded garden, what kind of change it is.
 */
export function validMissedAreas(value: unknown): value is (MissedArea | MissedRecorded)[] {
  return (
    Array.isArray(value) &&
    value.every(
      (item) =>
        isObject(item) &&
        (item.recorded === true ? validMissedRecorded(item) : typeof item.title === 'string' && namesArea(item)),
    )
  );
}

/** The garden with the design of `draft`, at the draft's version: what its editor and its planner work on. */
export function draftGarden(draft: GardenDraft, garden: SavedGarden): SavedGarden {
  return { ...garden, ...draft.document, version: draft.version };
}

/** The source of `draft` as it was loaded or saved, for the planner: the garden with the draft's design. */
export function savedDraftSource(draft: GardenDraft, garden: SavedGarden): DraftSource {
  const { id, title, version } = draft;
  return { draftId: id, title, version, garden: draftGarden(draft, garden) };
}

/**
 * A draft loaded or saved alone, with what the list knew of its creator: the database sends the
 * creator fields only with the list, so a draft replacing its list entry keeps them from it.
 */
export function withListedCreator<T extends DraftListItem>(value: T, listed: DraftListItem | undefined): T {
  const known = value.creatorLabel || value.creatorLabelMissing || value.creatorLeft ? value : listed;
  return {
    ...value,
    ...(known?.creatorLabel ? { creatorLabel: known.creatorLabel } : {}),
    ...(known?.creatorLabelMissing ? { creatorLabelMissing: true } : {}),
    ...(known?.creatorLeft ? { creatorLeft: true } : {}),
  };
}

// An area with the bed it is in, as both kinds of missed change name one.
const namesArea = (item: Record<string, unknown>) =>
  typeof item.bedId === 'string' && isObject(item.area) && typeof item.area.id === 'string';

// What the recorded garden changed: an area, the size of the garden, or a bed or a composter by its name.
function validMissedRecorded(item: Record<string, unknown>) {
  if (item.kind === 'area') return namesArea(item);
  if (item.kind === 'garden') return true;
  return isOneOf(namedChanges, String(item.kind)) && typeof item.name === 'string';
}
