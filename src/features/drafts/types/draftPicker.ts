/* The drafts the picker lists and what it can do with them. */

import type { GardenDraftSummary } from '@/domain/activities/gardenTimeline';

/** The garden's drafts, whether they have loaded, and the error of the last load. */
export type DraftList = {
  drafts: readonly GardenDraftSummary[];
  loaded: boolean;
  error: string;
  onRetry: () => void;
  /** The drafts this user may close. */
  closableIds: ReadonlySet<string>;
};

/** Opening, starting, closing and reopening a draft. */
export type DraftPickerActions = {
  onChoose: (id: string) => void;
  onNew: () => void;
  /** The label of the new-draft button; "New draft" when not given. */
  newLabel?: string;
  onSetClosed: (draft: GardenDraftSummary, closed: boolean) => void;
};

/** Which drafts the picker shows, by status and author, and the draft chosen among them. */
export type DraftPickerView = {
  closed: boolean;
  hasClosedDrafts: boolean;
  shown: readonly GardenDraftSummary[];
  author: string;
  /** The authors of the drafts shown, with their labels, by id. */
  creators: ReadonlyMap<string, string>;
  options: readonly GardenDraftSummary[];
  chosen?: GardenDraftSummary;
  canClose: boolean;
  authorLabel: (draft: GardenDraftSummary) => string;
  /** Shows the active or the closed drafts and forgets the draft chosen. */
  viewDrafts: (closed: boolean) => void;
  /** Goes back to the active drafts and keeps the draft chosen. */
  showActive: () => void;
  chooseAuthor: (author: string) => void;
  choose: (id: string) => void;
};
