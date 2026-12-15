/*
 * What the dialogs on drafts save: a new draft, a new name, a draft recorded as done, and a
 * removed draft. Each request has a token derived from what was submitted, so sending the
 * same dialog again is recognised as the same request.
 */

import { documentOf } from '@/domain/activities/gardenTimeline';
import type { GardenDraft } from '@/domain/activities/gardenTimeline';
import type { TaskDetails } from '@/domain/activities/workModel';
import type { SavedGarden } from '@/domain/gardens/gardenDocument';
import type { GardenEventDetails } from '@/domain/records/gardenHistory';
import type { SeedbedActual } from '@/domain/seedbed/recordedSeedbed';
import { removeDraft, saveDraft } from '@/features/actual-state/api/draftRepository';
import { recordDraft } from '@/features/actual-state/api/timelineRepository';
import type { Workspace, WorkspaceAction } from '@/features/garden-workspace/types/workspaceTypes';
import { clearDraftPlan } from '@/features/planning/utils/draftPlanStorage';

import type { InspectionMoves } from './useInspectionMoves';

/** A dialog's answer, with the draft open when it was sent and the key its tokens are made from. */
export type SubmitInput = {
  action: WorkspaceAction;
  current: SavedGarden;
  selected: GardenDraft | undefined;
  details: TaskDetails;
  event: GardenEventDetails;
  actual?: readonly SeedbedActual[];
  actualProductAmount?: number;
  requestKey: string;
};

export type DraftSubmits = {
  /** Saves a new draft and opens it. Resolves to the new draft. */
  copy: (input: SubmitInput) => Promise<GardenDraft>;
  rename: (input: SubmitInput) => Promise<void>;
  recordFromDraft: (input: SubmitInput) => Promise<void>;
  remove: (input: SubmitInput) => Promise<void>;
};

/** Saves the dialogs on drafts. */
export function useDraftSubmits(ws: Workspace, { showResult }: InspectionMoves): DraftSubmits {
  const { props, metadata, token, setDraft, setDrafts } = ws;

  async function copy({ current, details, requestKey }: SubmitInput) {
    const value = await saveDraft(
      metadata.id,
      {
        id: token(`draft:${requestKey}`),
        currentVersion: undefined,
        title: details.title,
        document: documentOf(current),
      },
      token(requestKey),
    );
    ws.adoptDraft(value, ws.pickerBed());
    ws.setPickerBed(undefined);
    ws.setChooserOpen(false);
    ws.setPage('drafts');
    return value;
  }

  async function rename({ current, selected, details, requestKey }: SubmitInput) {
    if (!selected) return;
    const value = await saveDraft(
      metadata.id,
      { id: selected.id, currentVersion: current.version, title: details.title, document: documentOf(current) },
      token(requestKey),
    );
    ws.setSelectedDraft(value);
    setDraft((previous) => previous && { ...previous, title: value.title });
    setDrafts((previous) =>
      previous.map((item) => (item.id === value.id ? { ...value, creatorLabel: item.creatorLabel } : item)),
    );
    ws.editor.current?.adopt?.({ ...current, version: value.version });
  }

  async function recordFromDraft({ action, current, selected, details, event, requestKey }: SubmitInput) {
    const source = selected && {
      draftId: selected.id,
      version: current.version,
      title: selected.title,
      garden: current,
    };
    if (!source) return;
    const recorded = await recordDraft(source, event, {
      bedId: details.bedId,
      recordId: token(`event:${requestKey}`),
      requestId: token(requestKey),
    });
    if (!details.bedId) clearDraftPlan(props.user.id, source.garden.id, source.draftId);
    showResult({ kind: 'recorded', date: recorded.date, event: recorded }, action.surface);
  }

  async function remove({ current, selected }: SubmitInput) {
    if (!selected) return;
    await removeDraft({ ...selected, version: current.version });
    clearDraftPlan(props.user.id, current.id, selected.id);
    ws.setSelectedDraft(undefined);
    setDraft(undefined);
    setDrafts((previous) => previous.filter((value) => value.id !== selected.id));
  }

  return { copy, rename, recordFromDraft, remove };
}
