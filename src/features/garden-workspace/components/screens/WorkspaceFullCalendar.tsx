import type { ReactNode } from 'react';

import { CalendarPage } from '@/features/calendar/components/CalendarPage';
import type { WorkspaceScreen } from '@/features/garden-workspace/hooks/useWorkspaceController';
import { loadGardensWork } from '@/features/records/api/activityRepository';
import { KeptScreen } from '@/shared/ui/KeptScreen';

import { WorkspaceFullOverlay } from './WorkspaceFullOverlay';

type Props = { screen: WorkspaceScreen; form: ReactNode };

/** The calendar of all gardens, opened from the workspace. It stays mounted once opened. */
export function WorkspaceFullCalendar({ screen, form }: Props) {
  const { fullOpen, standalonePlanner, props } = screen;
  const shown = fullOpen && !standalonePlanner;
  return (
    <KeptScreen
      shown={shown}
      prefix="hidden-full-calendar-"
      screen="calendar"
      className="min-h-0 flex-1 [--editor-height:100%]"
    >
      <CalendarPage
        garden={screen.actualGarden}
        active={shown && props.active !== false}
        backLabel={props.fullCalendar.backLabel}
        onBack={screen.closeFullCalendar}
        timeline={{
          revision: screen.fullRevision,
          load: loadGardensWork,
          initialDay: screen.inspection.date,
          onEntry: screen.openFullEntry,
          onPlan: screen.planFromFull,
          overlay: (screen.fullSelection || screen.inline === 'full') && (
            <WorkspaceFullOverlay screen={screen} form={form} />
          ),
        }}
      />
    </KeptScreen>
  );
}
