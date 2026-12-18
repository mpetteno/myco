/*
 * Opens the dialog for what is selected in the garden workspace, and sends what the dialog
 * answers to the save it belongs to. Once saved, the dialog closes, a plan asked for
 * earlier opens in a new draft, and the work is loaded again.
 */

import type { GardenDraft } from '@/domain/activities/gardenTimeline';
import type { SavedGarden } from '@/domain/gardens/gardenDocument';
import type { SelectionAction } from '@/features/actual-state/components/TimelineSelectionActions';
import type { TimelineSubmission, TimelineSubmit } from '@/features/actual-state/types/timelineAction';
import { inspectionDocument } from '@/features/actual-state/utils/gardenInspection';
import type { GardenInspection } from '@/features/actual-state/utils/gardenInspection';
import type { WorkspaceAction } from '@/features/garden-workspace/types/workspaceModel';
import type { Workspace } from '@/features/garden-workspace/types/workspaceTypes';
import { dayKey } from '@/shared/units/days';

import type { CorrectionFlow } from './useCorrectionFlow';
import type { DraftChoice } from './useDraftChoice';
import type { DraftSubmits } from './useDraftSubmits';
import type { RecordSubmits } from './useRecordSubmits';
import type { WorkspaceRefresh } from './useWorkspaceRefresh';

export type ActionSubmit = {
  submit: TimelineSubmit;
  /** Opens the dialog for an action on a selection, in `garden` (the workspace's garden by default). */
  handleSelection: (
    kind: SelectionAction,
    selection: GardenInspection,
    surface?: WorkspaceAction['surface'],
    garden?: SavedGarden,
  ) => void;
};

type Saves = {
  drafts: DraftSubmits;
  records: RecordSubmits;
  choice: DraftChoice;
  correction: CorrectionFlow;
  refresh: WorkspaceRefresh;
};

/** Opens and saves the dialogs. */
export function useActionSubmit(ws: Workspace, { drafts, records, choice, correction, refresh }: Saves): ActionSubmit {
  const { action, metadata, send } = ws;

  async function submit({ details, event, target, actual }: TimelineSubmission) {
    if (!action) return;
    const current = action.garden;
    const selected = ws.selectedDraft();
    const requestKey = JSON.stringify([action, details, event, target?.id, target?.version, actual]);
    const input = { action, current, selected, details, event, actual, requestKey };
    let created: GardenDraft | undefined;
    switch (action.kind) {
      case 'copy':
        created = await drafts.copy(input);
        break;
      case 'rename':
        await drafts.rename(input);
        break;
      case 'done':
        if (action.task) await records.complete(input);
        else await drafts.recordFromDraft(input);
        break;
      case 'correct':
        await records.correct(input);
        break;
      case 'revise':
      case 'cancel':
        await records.revise(input);
        break;
      case 'deleteRecord':
        await records.deleteRecord(input);
        break;
      case 'remove':
        await drafts.remove(input);
        break;
      case 'plan':
        // Planning opens the planner, not a dialog, so there is nothing to save here.
        break;
    }
    for (const prefix of ['', 'draft:', 'event:']) ws.forgetToken(prefix + requestKey);
    if (action.surface === 'full') ws.setFullRevision((value) => value + 1);
    send({ type: 'dialogClosed' });
    if (created) choice.reviewRequestedPlan(created);
    void refresh.refresh({ updateInspection: false });
  }

  function handleSelection(
    kind: SelectionAction,
    selection: GardenInspection,
    surface?: WorkspaceAction['surface'],
    garden = metadata,
  ) {
    if (kind === 'copy' || kind === 'startCorrection') {
      // The garden's pages take the full calendar's place once the step has started, so a Stay or a
      // failure keeps it open.
      const onStart = surface === 'full' ? ws.leaveFullCalendar : undefined;
      const begin = () =>
        kind === 'copy' ? choice.beginCopy(selection, { onStart }) : correction.startCorrection(selection, onStart);
      if (ws.correctionRef.current)
        correction.leaveCorrection(() => {
          ws.clearCorrection();
          begin();
        });
      else begin();
      return;
    }
    const task = selection.kind === 'planned' ? selection.task : undefined;
    const record = selection.kind === 'recorded' ? selection.event : undefined;
    const document = inspectionDocument(selection) ?? { name: garden.name, dimensions: garden.dimensions, beds: [] };
    send({
      type: 'dialogOpened',
      action: {
        kind,
        garden: { ...garden, ...document },
        title: record?.title ?? task?.title ?? garden.name,
        date: kind === 'done' ? dayKey() : (record?.date ?? task?.plannedDate ?? selection.date),
        notes: record?.notes ?? task?.notes,
        record,
        task,
        surface,
      },
    });
  }

  return { submit, handleSelection };
}
