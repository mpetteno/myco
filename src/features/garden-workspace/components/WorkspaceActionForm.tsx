import { TimelineDialog } from '@/features/actual-state/components/TimelineDialog';
import type { ActionFormScreen } from '@/features/garden-workspace/types/workspaceScreens';
import { DraftActivityPlanner } from '@/features/planning/components/DraftActivityPlanner';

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
        activityFocus={action.activityFocus}
        seedbedEvents={seedbedEvents}
        bedId={action.bedId}
        manualTitle={action.manualTitle}
        manualDate={action.manualDate}
        showHeading={!shown.standalonePlanner}
        onClose={commands.close}
        onDraftChanged={commands.draftChanged}
        onUnplanned={commands.unplanned}
        onSaved={commands.planSaved}
      />
    );
  }
  if (!action) return null;
  return (
    <TimelineDialog
      key={JSON.stringify([
        action.kind,
        action.garden.id,
        action.date,
        action.garden.version,
        action.task?.id,
        action.record?.id,
      ])}
      action={action.kind}
      garden={action.garden}
      start={{ title: action.title, date: action.date, notes: action.notes, bedId: action.bedId }}
      task={action.task}
      inline={!!action.surface && ['copy', 'rename', 'revise'].includes(action.kind)}
      onClose={commands.close}
      onSubmit={commands.submit}
    />
  );
}
