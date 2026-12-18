import type { ReactNode } from 'react';

import { GardenCalendar } from '@/features/actual-state/components/GardenCalendar';
import { TimelineSelectionActions } from '@/features/actual-state/components/TimelineSelectionActions';
import type { WorkspaceScreen } from '@/features/garden-workspace/hooks/useWorkspaceController';
import { readEntry } from '@/features/garden-workspace/utils/workspaceReads';
import { dayKey } from '@/shared/units/days';

type Props = { screen: WorkspaceScreen; form: ReactNode };

/** The calendar beside Actual state: a day opens on the garden, an activity opens on its bed. */
export function WorkspaceInspectionCalendar({ screen, form }: Props) {
  const { inspection, inspectionBed, inspectionVisible, workLoaded, workError, activityReturn, props } = screen;
  return (
    <GardenCalendar
      source={{
        inspection,
        bedId: inspectionBed?.id,
        entries: screen.entries,
        events: screen.events,
        garden: screen.metadata,
        userId: screen.userId,
      }}
      status={{
        visible: inspectionVisible && props.active !== false && workLoaded && !workError,
        busy: screen.busy || screen.dayRead.reading,
        reading: !workLoaded || screen.dayRead.reading,
        refreshing: screen.refreshing,
        historyReady: workLoaded && !workError,
      }}
      navigation={{
        onDay: screen.showDate,
        onToday: () => screen.returnToCalendarDay(dayKey()),
        onRecord: screen.showCalendarRecord,
        onBackToDay: activityReturn && (() => screen.returnToCalendarDay(activityReturn.date)),
        onEntry: (entry) =>
          screen.openActivity(
            () => readEntry(entry),
            entry.task?.activityType,
            !entry.bedId || entry.bedId === inspectionBed?.id ? inspectionBed : undefined,
            { fromCalendar: true },
          ),
      }}
      panel={{
        onRefresh: () => void screen.refresh(),
        onClose: screen.closeInspectionCalendar,
        onFullCalendar: screen.openFullCalendar,
      }}
      selectionActions={
        <TimelineSelectionActions
          inspection={inspection}
          busy={screen.busy || screen.dayRead.reading}
          summary="none"
          onAction={(kind, value) => screen.handleSelection(kind, value, 'inspection')}
        />
      }
      form={screen.inline === 'inspection' ? form : undefined}
    />
  );
}
