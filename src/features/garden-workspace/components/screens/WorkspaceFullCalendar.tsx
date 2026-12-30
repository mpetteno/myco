import type { ReactNode } from 'react';

import { CalendarPage } from '@/features/calendar/components/CalendarPage';
import type {
  FullCalendarScreen,
  FullCalendarSelectionScreen,
} from '@/features/garden-workspace/types/workspaceScreens';
import { fullCalendarHost } from '@/features/garden-workspace/utils/dialogProps';
import { KeptScreen } from '@/shared/ui/KeptScreen';

import { FullCalendarOverlay } from './FullCalendarOverlay';

type Props = FullCalendarScreen & { fullCalendarSelection: FullCalendarSelectionScreen; form: ReactNode };

/** The calendar of all gardens, opened from the workspace. It stays mounted once opened. */
export function WorkspaceFullCalendar({ shown, data, commands, fullCalendarSelection, form }: Props) {
  const visible = data.open && !shown.draftPlanVisible;
  const host = fullCalendarHost(
    data,
    commands,
    (data.selection || shown.inlineDialogSurface === 'fullCalendar') && (
      <FullCalendarOverlay
        shown={shown}
        data={data}
        commands={commands}
        fullCalendarSelection={fullCalendarSelection}
        form={form}
      />
    ),
  );
  return (
    <KeptScreen
      shown={visible}
      prefix="hidden-full-calendar-"
      screen="calendar"
      className="min-h-0 flex-1 [--editor-height:100%]"
    >
      <CalendarPage
        garden={data.garden}
        care={data.care}
        active={visible && shown.active}
        backLabel={data.backLabel}
        onBack={commands.close}
        host={host}
      />
    </KeptScreen>
  );
}
