import type { ReactNode } from 'react';

import { CalendarPage } from '@/features/calendar/components/CalendarPage';
import type {
  FullCalendarScreen,
  FullCalendarSelectionScreen,
} from '@/features/garden-workspace/types/workspaceScreens';
import { KeptScreen } from '@/shared/ui/KeptScreen';

import { FullCalendarOverlay } from './FullCalendarOverlay';

type Props = FullCalendarScreen & { fullCalendarSelection: FullCalendarSelectionScreen; form: ReactNode };

/** The calendar of all gardens, opened from the workspace. It stays mounted once opened. */
export function WorkspaceFullCalendar({ shown, data, commands, fullCalendarSelection, form }: Props) {
  const visible = data.open && !shown.draftPlanVisible;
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
        host={{
          open: data.open,
          initialDay: data.initialDay,
          onEntry: commands.openEntry,
          onRecord: commands.recordEntry,
          onPlan: commands.plan,
          overlay: (data.selection || shown.inlineDialogSurface === 'fullCalendar') && (
            <FullCalendarOverlay
              shown={shown}
              data={data}
              commands={commands}
              fullCalendarSelection={fullCalendarSelection}
              form={form}
            />
          ),
        }}
      />
    </KeptScreen>
  );
}
