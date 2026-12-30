/*
 * Opens the dialog for what is selected in the garden workspace, and sends what the dialog
 * answers as the change it belongs to, one change of the workspace at a time. Once saved, the
 * dialog closes, a plan asked for earlier opens in a new draft, and the work is loaded again.
 */

import type { GardenDraft } from '@/domain/activities/drafts';
import type { SavedGarden } from '@/domain/gardens/gardenDocument';
import type { SelectionAction } from '@/features/actual-state/components/VersionActions';
import type { ChangeSubmission, SubmitChange } from '@/features/actual-state/types/gardenChange';
import { shownScene, undoable } from '@/features/actual-state/utils/shownState';
import type { ShownState } from '@/features/actual-state/utils/shownState';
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
  'action' | 'actualGarden' | 'leaveFullCalendar' | 'garden' | 'otherWorkChanged' | 'now' | 'send' | 'sendChange'
> &
  Pick<WorkspaceSteps, 'leave'>;

// Where work without a draft starts, and what shows it once it is saved.
type AddedStart = Pick<WorkspaceAction, 'date' | 'bedId' | 'surface'> & Required<Pick<WorkspaceAction, 'onAdded'>>;

export type ActionSubmit = {
  submit: SubmitChange;
  /** Undoes the completed activity the open dialog asks about. A failure is thrown for it to show. */
  undo: () => Promise<void>;
  /** Deletes the planned or cancelled activity the open dialog asks about. A failure is thrown for it to show. */
  deleteActivity: () => Promise<void>;
  /** Opens the dialog for an action on a selection, in `garden` (the workspace's garden by default). */
  handleSelection: (
    kind: SelectionAction,
    selection: ShownState,
    surface?: WorkspaceAction['surface'],
    garden?: SavedGarden,
  ) => void;
  /** Opens the dialog that adds work without a draft, on a bed when it is one of the recorded garden. */
  addActivity: (start: AddedStart) => void;
};

type SubmitSteps = {
  drafts: DraftSubmits;
  records: RecordSubmits;
  choice: DraftChoice;
  correction: CorrectionFlow;
  refresh: WorkspaceRefresh;
};

/** Opens and saves the dialogs. */
export function useActionSubmit(
  workspace: Parts,
  { drafts, records, choice, correction, refresh }: SubmitSteps,
): ActionSubmit {
  const { action, send } = workspace;

  async function submit({ details, recordDetails, actual, done, amendments, withPlanned }: ChangeSubmission) {
    if (!action) return;
    const input = {
      action,
      current: action.garden,
      selected: workspace.now().openDraft?.saved,
      details,
      recordDetails,
      actual,
      done,
      amendments,
      withPlanned,
    };
    const opened: { draft?: GardenDraft } = {};
    const change = dialogChange(input, (draft) => {
      opened.draft = draft;
    });
    await saveDialog(change, action, () => {
      if (opened.draft) choice.reviewRequestedPlan(opened.draft);
    });
  }

  async function undo() {
    if (action) await saveDialog(records.undo({ action }), action);
  }

  async function deleteActivity() {
    if (action) await saveDialog(records.deleteActivity({ action }), action);
  }

  async function saveDialog(change: WorkspaceChange | undefined, { surface }: WorkspaceAction, onClosed?: () => void) {
    const sent = change && (await workspace.sendChange(change));
    // The dialog shows why it was not saved.
    if (sent?.status === 'busy') throw dataError('workspace.busy');
    if (sent?.status === 'failed') throw sent.failure;
    if (surface === 'fullCalendar') workspace.otherWorkChanged();
    send({ type: 'dialogClosed' });
    onClosed?.();
    // A save from the full calendar shows its result there alone: Actual state behind it reads its day again.
    void refresh.refresh(surface === 'fullCalendar' ? 'readDayAgain' : 'keepDay');
  }

  // The change the dialog of `input` sends.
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
      case 'add':
        return records.add(input);
      // Planning opens the planner; undoing and deleting an activity each ask in a dialog of their own.
      case 'plan':
      case 'undo':
      case 'deleteActivity':
        return undefined;
    }
  }

  function handleSelection(
    kind: SelectionAction,
    selection: ShownState,
    surface?: WorkspaceAction['surface'],
    shownGarden?: typeof workspace.garden,
  ) {
    const garden = shownGarden ?? workspace.garden;
    if (kind === 'copy' || kind === 'startCorrection') {
      // The garden's pages take the full calendar's place once the step has started, so a Stay or a
      // failure keeps it open.
      const onStart = surface === 'fullCalendar' ? workspace.leaveFullCalendar : undefined;
      const begin = () =>
        kind === 'copy' ? choice.beginCopy(selection, { onStart }) : correction.startCorrection(selection, onStart);
      workspace.leave('newDraft', begin);
      return;
    }
    const planned = selection.kind === 'planned' ? selection.activity : undefined;
    const activity = kind === 'undo' ? undoable(selection) : planned;
    const record = selection.kind === 'recorded' ? selection.record : undefined;
    const document = shownScene(selection) ?? { name: garden.name, dimensions: garden.dimensions, beds: [] };
    send({
      type: 'dialogOpened',
      action: {
        kind,
        garden: { ...garden, ...document },
        title: record?.title ?? activity?.title ?? garden.name,
        areaNumbers: record ? record.areaNumbers : activity?.areaNumbers,
        date: kind === 'done' ? localDay() : (record?.date ?? activity?.plannedDate ?? selection.date),
        notes: record?.notes ?? activity?.notes,
        record,
        activity,
        surface,
      },
    });
  }

  function addActivity({ bedId, ...start }: AddedStart) {
    const garden = workspace.actualGarden;
    const known = garden.beds.some((bed) => bed.id === bedId);
    send({
      type: 'dialogOpened',
      action: { ...start, kind: 'add', garden, title: '', bedId: known ? bedId : undefined },
    });
  }

  return { submit, undo, deleteActivity, handleSelection, addActivity };
}
