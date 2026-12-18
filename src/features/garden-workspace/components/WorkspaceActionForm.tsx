import { TimelineDialog } from '@/features/actual-state/components/TimelineDialog';
import type { WorkspaceScreen } from '@/features/garden-workspace/hooks/useWorkspaceController';
import { DraftActivityPlanner } from '@/features/planning/components/DraftActivityPlanner';

type Props = { screen: WorkspaceScreen };

/** The open dialog of the workspace: the plan of the open draft, or a dialog that records or changes the work. */
export function WorkspaceActionForm({ screen }: Props) {
  const { action, draft, seedbedEvents, standalonePlanner, bedToOpen } = screen;
  if (action?.kind === 'plan') {
    if (!draft) return null;
    return (
      <DraftActivityPlanner
        key={`${draft.id}:${action.garden.version}`}
        source={{ draftId: draft.id, version: action.garden.version, title: draft.title, garden: action.garden }}
        userId={screen.userId}
        activityFocus={action.activityFocus}
        seedbedEvents={seedbedEvents}
        bedId={action.bedId}
        manualTitle={action.manualTitle}
        manualDate={action.manualDate}
        showHeading={!standalonePlanner}
        onClose={() => screen.send({ type: 'dialogClosed' })}
        onDraftChanged={(value) => screen.adoptDraft(value, action.bedId ?? bedToOpen?.id)}
        onUnplanned={(id) => {
          screen.setTasks((previous) => previous.filter((task) => task.id !== id));
          if (action.surface === 'full') screen.setFullRevision((revision) => revision + 1);
        }}
        onSaved={(scheduled, close) => {
          const ids = new Set(scheduled.map((value) => value.id));
          screen.setTasks((previous) => [...previous.filter((value) => !ids.has(value.id)), ...scheduled]);
          if (action.surface === 'full') screen.setFullRevision((value) => value + 1);
          if (close) screen.send({ type: 'dialogClosed' });
          // Work recorded from the plan changes what Actual state shows, so its view is read again.
          void screen.refresh({ updateInspection: scheduled.some((task) => task.status === 'completed') });
        }}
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
      onClose={() => screen.send({ type: 'dialogClosed' })}
      onSubmit={screen.submit}
    />
  );
}
