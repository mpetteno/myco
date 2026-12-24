/*
 * Named drafts: a garden as the person would like it, saved beside the records until it is
 * recorded, and the source the planner reads one as. See docs/actual-state.md, "Drafts: design and
 * schedule".
 */

import type { GardenDocument, SavedGarden } from '@/domain/gardens/gardenDocument';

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

export type GardenDraft = DraftListItem & { readonly document: GardenDocument };

export type DraftSource = {
  readonly draftId?: string;
  readonly version: number;
  readonly title: string;
  readonly garden: SavedGarden;
};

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
