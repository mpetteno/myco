/*
 * What the dialogs on drafts save: a new draft, a new name, a draft recorded as done, and a
 * removed draft. Each is a change of the workspace whose key names what it sends, so sending
 * the same dialog again, even from a dialog opened again, is recognised as the same request.
 */

import type { ActivityDetails } from '@/domain/activities/activities';
import type { AmendmentToSpread } from '@/domain/activities/amendments';
import type { GardenDraft } from '@/domain/activities/drafts';
import { documentOf } from '@/domain/gardens/gardenDocument';
import type { SavedGarden } from '@/domain/gardens/gardenDocument';
import type { RecordedWork } from '@/domain/records/records';
import type { SeedbedActual } from '@/domain/seedbed/recordedSeedbed';
import type { WorkspaceAction } from '@/features/garden-workspace/types/workspaceModel';
import type { WorkspaceChange, WorkspaceState, WorkspaceSteps } from '@/features/garden-workspace/types/workspaceTypes';
import { deleteDraft, saveDraft } from '@/features/records/api/draftRepository';
import { recordDraft } from '@/features/records/api/recordingRepository';

import type { ActualStateMoves } from './useActualStateMoves';

// The parts of the workspace this hook reads.
type Parts = Pick<
  WorkspaceState,
  'draftListed' | 'draftUnlisted' | 'draftEditor' | 'garden' | 'bedForNextDraft' | 'send'
> &
  Pick<WorkspaceSteps, 'adoptDraft'>;

/** A dialog's answer, with the draft open when it was sent. */
export type SubmitInput = {
  action: WorkspaceAction;
  current: SavedGarden;
  selected: GardenDraft | undefined;
  details: ActivityDetails;
  recordDetails: RecordedWork;
  actual?: readonly SeedbedActual[];
  done?: boolean;
  withPlanned?: boolean;
  amendments?: readonly AmendmentToSpread[];
};

/** The change a dialog's answer sends. */
export type DialogChange = (input: SubmitInput) => WorkspaceChange;

export type DraftSubmits = {
  /** Saves a new draft and opens it; `opened` is told the new draft. */
  copy: (input: SubmitInput, opened: (draft: GardenDraft) => void) => WorkspaceChange;
  rename: DialogChange;
  recordFromDraft: DialogChange;
  remove: DialogChange;
};

/** Saves the dialogs on drafts. */
export function useDraftSubmits(workspace: Parts, { showResult }: ActualStateMoves): DraftSubmits {
  const { garden } = workspace;

  function copy({ current, details }: SubmitInput, opened: (draft: GardenDraft) => void): WorkspaceChange {
    const document = documentOf(current);
    return {
      key: JSON.stringify(['copy', garden.id, details.title, document]),
      // The new draft's id, then the request's.
      ids: 2,
      send: async ([draftId, requestId]) => {
        const value = await saveDraft(
          garden.id,
          { id: draftId, currentVersion: undefined, title: details.title, document },
          requestId,
        );
        workspace.adoptDraft(value, workspace.bedForNextDraft());
        workspace.send({ type: 'draftCopied' });
        opened(value);
      },
    };
  }

  function rename({ current, selected, details }: SubmitInput): WorkspaceChange {
    const document = documentOf(current);
    return {
      key: JSON.stringify(['rename', selected?.id, current.version, details.title, document]),
      send: async ([requestId]) => {
        if (!selected) return;
        const value = await saveDraft(
          garden.id,
          { id: selected.id, currentVersion: current.version, title: details.title, document },
          requestId,
        );
        workspace.send({ type: 'openDraftSaved', draft: value });
        workspace.draftListed(value);
        workspace.draftEditor.current?.adopt?.({ ...current, version: value.version });
      },
    };
  }

  function recordFromDraft({ action, current, selected, details, recordDetails }: SubmitInput): WorkspaceChange {
    return {
      key: JSON.stringify(['record draft', selected?.id, current.version, recordDetails, details.bedId]),
      // The new record's id, then the request's.
      ids: 2,
      send: async ([recordId, requestId]) => {
        const source = selected && {
          draftId: selected.id,
          version: current.version,
          title: selected.title,
          garden: current,
        };
        if (!source) return;
        const recorded = await recordDraft(source, recordDetails, { bedId: details.bedId, recordId, requestId });
        showResult({ kind: 'recorded', date: recorded.date, record: recorded }, action.surface);
      },
    };
  }

  // A removal sends no request id: the draft's version says which it removes.
  function remove({ current, selected, withPlanned = false }: SubmitInput): WorkspaceChange {
    return {
      send: async () => {
        if (!selected) return;
        await deleteDraft({ ...selected, version: current.version }, withPlanned);
        workspace.send({ type: 'openDraftGone' });
        workspace.draftUnlisted(selected.id);
      },
    };
  }

  return { copy, rename, recordFromDraft, remove };
}
