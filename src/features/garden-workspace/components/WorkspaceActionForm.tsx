import { GardenChangeDialog } from '@/features/actual-state/components/GardenChangeDialog';
import type { ActionFormScreen } from '@/features/garden-workspace/types/workspaceScreens';
import { DraftActivityPlanner } from '@/features/planning/components/DraftActivityPlanner';
import type { RecordDialogProps } from '@/features/planning/types/planDraftTypes';

type Props = ActionFormScreen;

/** The open dialog of the workspace: the plan of the open draft, or a dialog that records or changes the work. */
export function WorkspaceActionForm({ model, shown, data, commands }: Props) {
  const { action } = model;
  const { draft, seedbedEvents } = data;
  if (action?.kind === 'plan') {
    if (!draft) return null;
    return (
      <DraftActivityPlanner
        key={`${draft.id}:${action.garden.version}`}
        source={{ draftId: draft.id, version: action.garden.version, title: draft.title, garden: action.garden }}
        openedFor={action}
        seedbedEvents={seedbedEvents}
        showHeading={!shown.standalonePlanner}
        events={commands}
        recordDialog={planRecordDialog}
      />
    );
  }
  if (!action) return null;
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
      start={{ title: action.title, date: action.date, notes: action.notes, bedId: action.bedId }}
      activity={action.activity}
      inline={!!shown.inline}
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
      start={{ date, title: activity.title, notes: activity.notes }}
      onClose={onClose}
      onSubmit={({ recordDetails, actual }) => onSubmit(recordDetails, actual)}
    />
  );
}
