/*
 * What the dialogs on drafts save: a new draft, a new name, a draft recorded as done, and a
 * removed draft. Each is a change of the workspace whose key names what it sends, so sending
 * the same dialog again, even from a dialog opened again, is recognised as the same request.
 */

import { documentOf, withListedCreator } from '@/domain/activities/gardenTimeline';
import type { GardenDraft } from '@/domain/activities/gardenTimeline';
import type { TaskDetails } from '@/domain/activities/workModel';
import type { SavedGarden } from '@/domain/gardens/gardenDocument';
import type { GardenEventDetails } from '@/domain/records/gardenHistory';
import type { SeedbedActual } from '@/domain/seedbed/recordedSeedbed';
import type { WorkspaceAction } from '@/features/garden-workspace/types/workspaceModel';
import type { Workspace, WorkspaceChange } from '@/features/garden-workspace/types/workspaceTypes';
import { clearDraftPlan } from '@/features/planning/utils/draftPlanStorage';
import { removeDraft, saveDraft } from '@/features/records/api/draftRepository';
import { recordDraft } from '@/features/records/api/recordingRepository';

import type { InspectionMoves } from './useInspectionMoves';

/** A dialog's answer, with the draft open when it was sent. */
export type SubmitInput = {
  action: WorkspaceAction;
  current: SavedGarden;
  selected: GardenDraft | undefined;
  details: TaskDetails;
  event: GardenEventDetails;
  actual?: readonly SeedbedActual[];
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
export function useDraftSubmits(ws: Workspace, { showResult }: InspectionMoves): DraftSubmits {
  const { metadata, setDraft, setDrafts } = ws;

  function copy({ current, details }: SubmitInput, opened: (draft: GardenDraft) => void): WorkspaceChange {
    const document = documentOf(current);
    return {
      key: JSON.stringify(['copy', metadata.id, details.title, document]),
      // The new draft's id, then the request's.
      ids: 2,
      send: async ([draftId, requestId]) => {
        const value = await saveDraft(
          metadata.id,
          { id: draftId, currentVersion: undefined, title: details.title, document },
          requestId,
        );
        ws.adoptDraft(value, ws.pickerBed());
        ws.send({ type: 'draftCopied' });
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
          metadata.id,
          { id: selected.id, currentVersion: current.version, title: details.title, document },
          requestId,
        );
        ws.setSelectedDraft(value);
        setDraft((previous) => previous && { ...previous, title: value.title });
        setDrafts((previous) => previous.map((item) => (item.id === value.id ? withListedCreator(value, item) : item)));
        ws.editor.current?.adopt?.({ ...current, version: value.version });
      },
    };
  }

  function recordFromDraft({ action, current, selected, details, event }: SubmitInput): WorkspaceChange {
    return {
      key: JSON.stringify(['record draft', selected?.id, current.version, event, details.bedId]),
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
        const recorded = await recordDraft(source, event, { bedId: details.bedId, recordId, requestId });
        if (!details.bedId) clearDraftPlan(ws.userId, source.garden.id, source.draftId);
        showResult({ kind: 'recorded', date: recorded.date, event: recorded }, action.surface);
      },
    };
  }

  // A removal sends no request id: the draft's version says which it removes.
  function remove({ current, selected }: SubmitInput): WorkspaceChange {
    return {
      send: async () => {
        if (!selected) return;
        await removeDraft({ ...selected, version: current.version });
        clearDraftPlan(ws.userId, current.id, selected.id);
        ws.setSelectedDraft(undefined);
        setDraft(undefined);
        setDrafts((previous) => previous.filter((value) => value.id !== selected.id));
      },
    };
  }

  return { copy, rename, recordFromDraft, remove };
}
