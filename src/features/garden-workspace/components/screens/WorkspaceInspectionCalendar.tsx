import type { ReactNode } from 'react';

import { GardenCalendar } from '@/features/actual-state/components/GardenCalendar';
import { TimelineSelectionActions } from '@/features/actual-state/components/TimelineSelectionActions';
import type { InspectionScreen } from '@/features/garden-workspace/types/workspaceScreens';

type Props = InspectionScreen & { form: ReactNode };

/** The calendar beside Actual state: a day opens on the garden, an activity opens on its bed. */
export function WorkspaceInspectionCalendar({ model, shown, data, commands, form }: Props) {
  const { inspection, activityReturn } = model;
  const { workLoaded, workError } = data;
  return (
    <GardenCalendar
      source={{
        inspection,
        bedId: model.inspectionBed?.id,
        entries: data.entries,
        events: data.events,
        garden: data.garden,
        userId: data.userId,
      }}
      status={{
        visible: shown.inspectionVisible && shown.active && workLoaded && !workError,
        busy: data.busy || data.reading,
        reading: !workLoaded || data.reading,
        refreshing: data.refreshing,
        historyReady: workLoaded && !workError,
      }}
      navigation={{
        onDay: commands.showDate,
        onToday: commands.showToday,
        onRecord: commands.showCalendarRecord,
        onBackToDay: activityReturn && (() => commands.returnToCalendarDay(activityReturn.date)),
        onEntry: commands.openEntry,
      }}
      panel={{
        onRefresh: commands.refreshDay,
        onClose: commands.closeCalendar,
        onFullCalendar: commands.openFullCalendar,
      }}
      selectionActions={
        <TimelineSelectionActions
          inspection={inspection}
          busy={data.busy || data.reading}
          summary="none"
          onAction={commands.act}
        />
      }
      form={shown.inline === 'inspection' ? form : undefined}
    />
  );
}
