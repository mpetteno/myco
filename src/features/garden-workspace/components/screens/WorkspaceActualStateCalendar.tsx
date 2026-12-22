import type { ReactNode } from 'react';

import { GardenCalendar } from '@/features/actual-state/components/GardenCalendar';
import { VersionActions } from '@/features/actual-state/components/VersionActions';
import type { WorkspaceActualStateParts } from '@/features/garden-workspace/types/workspaceScreens';

type Props = WorkspaceActualStateParts & { form: ReactNode };

/** The calendar beside Actual state: a day opens on the garden, an activity opens on its bed. */
export function WorkspaceActualStateCalendar({ model, shown, data, commands, form }: Props) {
  const { shownState, activityReturn } = model;
  const { workLoaded, workError } = data;
  return (
    <GardenCalendar
      source={{
        shownState,
        bedId: model.focusedBed?.id,
        entries: data.entries,
        records: data.records,
        garden: data.garden,
      }}
      status={{
        visible: shown.actualStateVisible && shown.active && workLoaded && !workError,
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
        <VersionActions
          shownState={shownState}
          variant="panel"
          busy={data.busy || data.reading}
          canEditLayout
          onAction={commands.act}
        />
      }
      form={shown.inlineDialogSurface === 'actualState' ? form : undefined}
    />
  );
}
