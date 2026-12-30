import { AddActivityDialog } from '@/features/actual-state/components/AddActivityDialog';
import { GardenChangeDialog } from '@/features/actual-state/components/GardenChangeDialog';
import { DayPhotos } from '@/features/calendar/components/DayPhotos';
import type { ActionFormScreen } from '@/features/garden-workspace/types/workspaceScreens';
import { dialogStart, planSource, recordStart } from '@/features/garden-workspace/utils/dialogProps';
import { DraftPlanPage } from '@/features/planning/components/DraftPlanPage';
import type { RecordDialogProps } from '@/features/planning/types/draftPlan';
import { DeleteActivityDialog } from '@/features/records/components/DeleteActivityDialog';
import { UndoActivityDialog } from '@/features/records/components/UndoActivityDialog';

type Props = ActionFormScreen;

/** The open dialog of the workspace: the plan of the open draft, or a dialog that records or changes the work. */
export function WorkspaceActionForm({ model, shown, data, commands }: Props) {
  const { action } = model;
  const { draft, seedbedEvents } = data;
  if (action?.kind === 'plan') {
    if (!draft) return null;
    return (
      <DraftPlanPage
        key={`${draft.id}:${action.garden.version}`}
        source={planSource(draft, action)}
        openedFor={action}
        seedbedEvents={seedbedEvents}
        showHeading={!shown.draftPlanVisible}
        events={commands}
        recordDialog={planRecordDialog}
        onCloseDraft={data.draftClosable ? commands.closeDraft : undefined}
        renderDay={(day) => (
          <DayPhotos everyBed gardenId={action.garden.id} day={day} entries={data.entries} disabled={data.busy} />
        )}
      />
    );
  }
  if (!action) return null;
  if (action.kind === 'add')
    return (
      <AddActivityDialog
        garden={action.garden}
        date={action.date}
        bedId={action.bedId}
        onClose={commands.close}
        onSubmit={commands.submit}
      />
    );
  if (action.kind === 'undo')
    return action.activity ? (
      <UndoActivityDialog activity={action.activity} onClose={commands.close} onConfirm={commands.undo} />
    ) : null;
  if (action.kind === 'deleteActivity')
    return action.activity ? (
      <DeleteActivityDialog activity={action.activity} onClose={commands.close} onConfirm={commands.deleteActivity} />
    ) : null;
  return (
    <GardenChangeDialog
      key={JSON.stringify([
        action.kind,
        action.garden.id,
        action.date,
        action.garden.version,
        action.activity?.id,
        action.record?.id,
      ])}
      action={action.kind}
      garden={action.garden}
      start={dialogStart(action)}
      activity={action.activity}
      plannedCount={data.draftPlannedCount}
      inline={!!shown.inlineDialogSurface}
      onClose={commands.close}
      onSubmit={commands.submit}
    />
  );
}

// The planner's Record done opens the dialog that records the work everywhere else.
function planRecordDialog({ garden, activity, date, onClose, onSubmit }: RecordDialogProps) {
  return (
    <GardenChangeDialog
      action="done"
      garden={garden}
      activity={activity}
      start={recordStart(activity, date)}
      onClose={onClose}
      onSubmit={({ recordDetails, actual, amendments }) => onSubmit(recordDetails, { actual, amendments })}
    />
  );
}
