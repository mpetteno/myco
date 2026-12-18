import type { ReactNode } from 'react';

import { CalendarPage } from '@/features/calendar/components/CalendarPage';
import type { FullCalendarScreen, FullSelectionScreen } from '@/features/garden-workspace/types/workspaceScreens';
import { loadGardensWork } from '@/features/records/api/activityRepository';
import { KeptScreen } from '@/shared/ui/KeptScreen';

import { WorkspaceFullOverlay } from './WorkspaceFullOverlay';

type Props = FullCalendarScreen & { fullSelection: FullSelectionScreen; form: ReactNode };

/** The calendar of all gardens, opened from the workspace. It stays mounted once opened. */
export function WorkspaceFullCalendar({ shown, data, commands, fullSelection, form }: Props) {
  const visible = data.open && !shown.standalonePlanner;
  return (
    <KeptScreen
      shown={visible}
      prefix="hidden-full-calendar-"
      screen="calendar"
      className="min-h-0 flex-1 [--editor-height:100%]"
    >
      <CalendarPage
        garden={data.garden}
        active={visible && shown.active}
        backLabel={data.backLabel}
        onBack={commands.close}
        timeline={{
          revision: data.revision,
          load: loadGardensWork,
          initialDay: data.initialDay,
          onEntry: commands.openEntry,
          onPlan: commands.plan,
          overlay: (data.selection || shown.inline === 'full') && (
            <WorkspaceFullOverlay
              shown={shown}
              data={data}
              commands={commands}
              fullSelection={fullSelection}
              form={form}
            />
          ),
        }}
      />
    </KeptScreen>
  );
}
