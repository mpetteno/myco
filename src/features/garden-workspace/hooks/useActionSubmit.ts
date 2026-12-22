/*
 * Opens the dialog for what is selected in the garden workspace, and sends what the dialog
 * answers as the change it belongs to, one change of the workspace at a time. Once saved, the
 * dialog closes, a plan asked for earlier opens in a new draft, and the work is loaded again.
 */

import type { GardenDraft } from '@/domain/activities/gardenTimeline';
import type { SavedGarden } from '@/domain/gardens/gardenDocument';
import type { SelectionAction } from '@/features/actual-state/components/TimelineSelectionActions';
import type { TimelineSubmission, TimelineSubmit } from '@/features/actual-state/types/timelineAction';
import { inspectionDocument } from '@/features/actual-state/utils/gardenInspection';
import type { GardenInspection } from '@/features/actual-state/utils/gardenInspection';
import type { WorkspaceAction } from '@/features/garden-workspace/types/workspaceModel';
import type { WorkspaceChange, WorkspaceState, WorkspaceSteps } from '@/features/garden-workspace/types/workspaceTypes';
import { dataError } from '@/shared/errors/dataError';
import { localDay } from '@/shared/units/days';

import type { CorrectionFlow } from './useCorrectionFlow';
import type { DraftChoice } from './useDraftChoice';
import type { DraftSubmits, SubmitInput } from './useDraftSubmits';
import type { RecordSubmits } from './useRecordSubmits';
import type { WorkspaceRefresh } from './useWorkspaceRefresh';

// The parts of the workspace this hook reads.
type Parts = Pick<
  WorkspaceState,
  'action' | 'leaveFullCalendar' | 'metadata' | 'otherWorkChanged' | 'selectedDraft' | 'send' | 'sendChange'
> &
  Pick<WorkspaceSteps, 'leave'>;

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
export function useActionSubmit(ws: Parts, { drafts, records, choice, correction, refresh }: Saves): ActionSubmit {
  const { action, metadata, send } = ws;

  async function submit({ details, recordDetails, actual }: TimelineSubmission) {
    if (!action) return;
    const input = { action, current: action.garden, selected: ws.selectedDraft(), details, recordDetails, actual };
    const opened: { draft?: GardenDraft } = {};
    const change = dialogChange(input, (draft) => {
      opened.draft = draft;
    });
    const sent = change && (await ws.sendChange(change));
    // The dialog shows why it was not saved.
    if (sent?.status === 'busy') throw dataError('workspace.busy');
    if (sent?.status === 'failed') throw sent.failure;
    if (action.surface === 'full') ws.otherWorkChanged();
    send({ type: 'dialogClosed' });
    if (opened.draft) choice.reviewRequestedPlan(opened.draft);
    // A save from the full calendar shows its result there alone: Actual state behind it reads its day again.
    void refresh.refresh(action.surface === 'full' ? 'readDayAgain' : 'keepDay');
  }

  // The change the dialog of `input` sends; planning opens the planner, not a dialog, so it has none.
  function dialogChange(input: SubmitInput, opened: (draft: GardenDraft) => void): WorkspaceChange | undefined {
    switch (input.action.kind) {
      case 'copy':
        return drafts.copy(input, opened);
      case 'rename':
        return drafts.rename(input);
      case 'done':
        return input.action.activity ? records.complete(input) : drafts.recordFromDraft(input);
      case 'correct':
        return records.correct(input);
      case 'revise':
      case 'cancel':
        return records.revise(input);
      case 'deleteRecord':
        return records.deleteRecord(input);
      case 'remove':
        return drafts.remove(input);
      case 'plan':
        return undefined;
    }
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
      ws.leave('newDraft', begin);
      return;
    }
    const activity = selection.kind === 'planned' ? selection.activity : undefined;
    const record = selection.kind === 'recorded' ? selection.record : undefined;
    const document = inspectionDocument(selection) ?? { name: garden.name, dimensions: garden.dimensions, beds: [] };
    send({
      type: 'dialogOpened',
      action: {
        kind,
        garden: { ...garden, ...document },
        title: record?.title ?? activity?.title ?? garden.name,
        date: kind === 'done' ? localDay() : (record?.date ?? activity?.plannedDate ?? selection.date),
        notes: record?.notes ?? activity?.notes,
        record,
        activity,
        surface,
      },
    });
  }

  return { submit, handleSelection };
}
