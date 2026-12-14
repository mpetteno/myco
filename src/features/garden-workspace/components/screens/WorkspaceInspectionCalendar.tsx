import type { ReactNode } from 'react';

import { dayKey } from '@/domain/records/gardenHistory';
import { GardenCalendar } from '@/features/actual-state/components/GardenCalendar';
import { TimelineSelectionActions } from '@/features/actual-state/components/TimelineSelectionActions';
import type { WorkspaceScreen } from '@/features/garden-workspace/hooks/useWorkspaceController';
import { readEntry } from '@/features/garden-workspace/utils/workspaceReads';

type Props = { screen: WorkspaceScreen; form: ReactNode };

/** The calendar beside Actual state: a day opens on the garden, an activity opens on its bed. */
export function WorkspaceInspectionCalendar({ screen, form }: Props) {
  const { inspection, inspectionBed, inspectionVisible, workLoaded, workError, activityReturn, props } = screen;
  return (
    <GardenCalendar
      inspection={inspection}
      bedId={inspectionBed?.id}
      entries={screen.entries}
      events={screen.events}
      garden={screen.metadata}
      userId={props.user.id}
      visible={inspectionVisible && props.active !== false && workLoaded && !workError}
      busy={screen.busy || screen.reading}
      reading={!workLoaded || screen.reading}
      refreshing={screen.refreshing}
      historyReady={workLoaded && !workError}
      onDay={screen.showDate}
      onToday={() => screen.returnToCalendarDay(dayKey())}
      onRefresh={() => void screen.refresh()}
      onClose={screen.closeInspectionCalendar}
      onRecord={screen.showCalendarRecord}
      onBackToDay={activityReturn && (() => screen.returnToCalendarDay(activityReturn.date))}
      onEntry={(entry) =>
        screen.openActivity(
          () => readEntry(entry),
          entry.task?.activityType,
          !entry.bedId || entry.bedId === inspectionBed?.id ? inspectionBed : undefined,
          { fromCalendar: true },
        )
      }
      onFullCalendar={screen.openFullCalendar}
      selectionActions={
        <TimelineSelectionActions
          inspection={inspection}
          busy={screen.busy || screen.reading}
          summary="none"
          onAction={(kind, value) => screen.handleSelection(kind, value, 'inspection')}
        />
      }
      form={screen.inline === 'inspection' ? form : undefined}
    />
  );
}
