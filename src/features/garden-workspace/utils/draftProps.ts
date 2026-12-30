/*
 * What the list of drafts and the two editors are given, in their own shapes, from the
 * workspace's values for the drafts screens (types/draftScreens.ts).
 */

import type { SavedGarden } from '@/domain/gardens/gardenDocument';
import type { GardenCorrection } from '@/features/actual-state/utils/shownState';
import type { DraftListActions, ListedDrafts } from '@/features/drafts/types/draftList';
import type { DraftsCommands, DraftsData } from '@/features/garden-workspace/types/draftScreens';

/** The drafts the list shows, and reading them again. */
export function listedDrafts(data: DraftsData, commands: DraftsCommands): ListedDrafts {
  return {
    drafts: data.drafts,
    loaded: data.loaded,
    error: data.listError,
    onRetry: commands.retryList,
    closableIds: data.closableIds,
  };
}

/** What the list does; `newLabel` words the button of a new draft where it is not "New draft". */
export function draftListActions(commands: DraftsCommands, newLabel: string | undefined): DraftListActions {
  return { onSetClosed: commands.setClosed, onChoose: commands.choose, onNew: commands.newDraft, newLabel };
}

/** The garden with the record a correction changes: the editor starts it at version 1. */
export function correctedGarden(garden: SavedGarden, correction: GardenCorrection): SavedGarden {
  return { ...garden, ...correction.record.scene, version: 1 };
}
