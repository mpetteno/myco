/*
 * Choosing, closing and starting drafts in the garden workspace, and opening the dialogs
 * that act on the open draft. A draft chosen for a phone bed must hold that bed, and a
 * plan asked for before a draft was chosen opens once one is.
 */

import type { GardenDraft, DraftListItem } from '@/domain/activities/drafts';
import { documentOf } from '@/domain/gardens/gardenDocument';
import type { GardenDocument } from '@/domain/gardens/gardenDocument';
import { withoutBedMarks } from '@/domain/layout/spentPlants';
import { latestRecorded } from '@/domain/records/records';
import type { ChangeAction } from '@/features/actual-state/types/gardenChange';
import { shownScene } from '@/features/actual-state/utils/shownState';
import type { ShownState } from '@/features/actual-state/utils/shownState';
import type { WorkspaceAction } from '@/features/garden-workspace/types/workspaceModel';
import type { WorkspaceState, WorkspaceSteps } from '@/features/garden-workspace/types/workspaceTypes';
import { loadDraft, setDraftClosed } from '@/features/records/api/draftRepository';
import { loadRecord } from '@/features/records/api/recordRepository';
import { dataError } from '@/shared/errors/dataError';
import { localDay } from '@/shared/units/days';

import type { WorkspaceRefresh } from './useWorkspaceRefresh';

// The parts of the workspace this hook reads.
type Parts = Pick<
  WorkspaceState,
  | 'draftListed'
  | 'drafts'
  | 'draftEditor'
  | 'records'
  | 'garden'
  | 'phoneBedEdit'
  | 'bedForNextDraft'
  | 'requestedPlan'
  | 'now'
  | 'send'
> &
  Pick<WorkspaceSteps, 'adoptDraft' | 'saveDraftThen'>;

/** Where a dialog on the open draft starts: its day (today by default), bed, title and focus. */
export type DraftStart = {
  readonly date?: string;
  readonly bedId?: string;
  readonly title?: string;
  readonly surface?: WorkspaceAction['surface'];
  readonly manualDate?: string;
};

export type DraftChoice = {
  /** Opens the plan asked for before a draft was chosen, in `value`. */
  reviewRequestedPlan: (value: GardenDraft) => void;
  chooseDraft: (id: string) => void;
  changeDraftClosed: (target: DraftListItem, closed: boolean) => void;
  /**
   * Starts a new draft from a shown state, the open draft (`duplicate`) or the garden as recorded.
   * `onStart` runs once the copy has started: after any question and the save of the open draft.
   */
  beginCopy: (selection?: ShownState, options?: { duplicate?: boolean; onStart?: () => void }) => void;
  /** Opens a dialog on the open draft, once it is saved. */
  openDraftDialog: (kind: ChangeAction, start?: DraftStart) => void;
};

/** Chooses and starts drafts. */
export function useDraftChoice(workspace: Parts, { refresh }: WorkspaceRefresh): DraftChoice {
  const { garden, drafts, draftEditor, phoneBedEdit, requestedPlan, saveDraftThen, bedForNextDraft, send } = workspace;

  // The plan asked for before a draft was chosen, opened in `value`.
  function requestedPlanIn(value: GardenDraft): WorkspaceAction | undefined {
    if (!requestedPlan) return undefined;
    return {
      kind: 'plan',
      garden: { ...garden, ...value.document, version: value.version },
      title: requestedPlan.title ?? value.title,
      manualTitle: requestedPlan.title,
      manualDate: requestedPlan.date,
      date: requestedPlan.date,
    };
  }

  function reviewRequestedPlan(value: GardenDraft) {
    const plan = requestedPlanIn(value);
    if (plan) send({ type: 'requestedPlanOpened', action: plan });
  }

  function missingBed(key: 'draft.missingBed' | 'record.missingBed', name: string) {
    send({ type: 'bedMissing', message: { key, values: { name } } });
  }

  function openDraftDialog(
    kind: ChangeAction,
    { date = localDay(), bedId, title, surface, manualDate }: DraftStart = {},
  ) {
    saveDraftThen(async (inFront) => {
      const current = draftEditor.current?.lastSavedGarden();
      const selected = workspace.now().openDraft?.saved;
      if (!current || !selected) return;
      // The plan is a page of the drafts; the others are dialogs, which would open over what is in front.
      if (kind !== 'plan' && !inFront()) return;
      send({
        type: 'dialogOpened',
        action: {
          kind,
          garden: { ...current, location: garden.location },
          title: title ?? selected.title,
          date,
          bedId,
          surface,
          manualTitle: title,
          manualDate,
        },
      });
    });
  }

  function chooseDraft(id: string) {
    if (!id) return;
    if (drafts.some((value) => value.id === id && value.closedAt)) return;
    const selected = workspace.now().openDraft?.saved;
    if (id === selected?.id) {
      const bedId = bedForNextDraft();
      if (bedId) {
        const document = draftEditor.current?.lastSavedGarden() ?? selected.document;
        if (document.beds.some((bed) => bed.id === bedId)) send({ type: 'bedOpened', id: bedId });
        else if (phoneBedEdit?.id === bedId) return missingBed('draft.missingBed', phoneBedEdit.name);
      }
      send({ type: 'draftChosen' });
      if (requestedPlan)
        openDraftDialog('plan', {
          date: requestedPlan.date,
          title: requestedPlan.title,
          manualDate: requestedPlan.date,
        });
      return;
    }
    saveDraftThen(async () => {
      const value = await loadDraft(id);
      if (value.closedAt) {
        workspace.draftListed(value);
        throw dataError('draft.reopenRequired');
      }
      if (
        phoneBedEdit &&
        bedForNextDraft() === phoneBedEdit.id &&
        !value.document.beds.some((bed) => bed.id === phoneBedEdit.id)
      )
        return missingBed('draft.missingBed', phoneBedEdit.name);
      workspace.adoptDraft(value, bedForNextDraft());
      send({ type: 'draftChosen', plan: requestedPlanIn(value) });
    });
  }

  function changeDraftClosed(target: DraftListItem, closed: boolean) {
    saveDraftThen(async () => {
      const selected = workspace.now().openDraft?.saved;
      const current = closed && selected?.id === target.id ? selected : target;
      const updated = await setDraftClosed(current, closed);
      if (closed && workspace.now().openDraft?.saved?.id === updated.id) {
        send({ type: 'openDraftGone' });
      }
      workspace.draftListed(updated);
      void refresh('keepDay');
    });
  }

  async function initialDocument(): Promise<GardenDocument> {
    const current = latestRecorded(workspace.records, localDay());
    return current
      ? (await loadRecord(garden.id, current.id)).scene
      : { name: garden.name, dimensions: garden.dimensions, beds: [] };
  }

  // The layout shown, or else the open draft.
  function shownDocument(selection: ShownState | undefined) {
    return selection ? shownScene(selection) : draftEditor.current?.lastSavedGarden();
  }

  function beginCopy(
    selection?: ShownState,
    { duplicate = false, onStart }: { duplicate?: boolean; onStart?: () => void } = {},
  ) {
    saveDraftThen(async (inFront) => {
      const document = selection || duplicate ? shownDocument(selection) : await initialDocument();
      if (!document) throw dataError('workspace.noState');
      if (
        phoneBedEdit &&
        bedForNextDraft() === phoneBedEdit.id &&
        !document.beds.some((bed) => bed.id === phoneBedEdit.id)
      )
        return missingBed('record.missingBed', phoneBedEdit.name);
      if (!inFront()) return;
      onStart?.();
      const action: WorkspaceAction = {
        kind: 'copy',
        surface: duplicate ? undefined : 'draftList',
        // A draft holds no marks of spent plants: it shows those of the recorded garden.
        garden: { ...garden, ...documentOf(document), beds: withoutBedMarks(document.beds) },
        title: duplicate ? (workspace.now().openDraft?.saved?.title ?? garden.name) : garden.name,
        date: selection?.date ?? localDay(),
      };
      send({ type: 'copyStarted', action, inDraftList: !duplicate });
    });
  }

  return { reviewRequestedPlan, chooseDraft, changeDraftClosed, beginCopy, openDraftDialog };
}
