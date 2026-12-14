import type { ReactNode } from 'react';

import { loadTimelineWork } from '@/features/actual-state/api/timelineRepository';
import { CalendarPage } from '@/features/calendar/components/CalendarPage';
import type { WorkspaceScreen } from '@/features/garden-workspace/hooks/useWorkspaceController';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { FieldScope } from '@/shared/ui/FieldScope';

import { WorkspaceFullOverlay } from './WorkspaceFullOverlay';

type Props = { screen: WorkspaceScreen; form: ReactNode };

/** The calendar of all gardens, opened from the workspace. It stays mounted once opened. */
export function WorkspaceFullCalendar({ screen, form }: Props) {
  const { t } = useI18n();
  const { fullOpen, standalonePlanner, props } = screen;
  const shown = fullOpen && !standalonePlanner;
  return (
    <FieldScope prefix={shown ? '' : 'hidden-full-calendar-'}>
      <div
        data-workspace-screen="calendar"
        hidden={!shown}
        inert={!shown}
        className="min-h-0 flex-1 [--editor-height:100%]"
      >
        <CalendarPage
          user={props.user}
          garden={screen.actualGarden}
          active={shown && props.active !== false}
          backLabel={props.fullCalendar?.backLabel ?? t('editor.backGarden')}
          onBack={screen.closeFullCalendar}
          timeline={{
            revision: screen.fullRevision,
            load: loadTimelineWork,
            initialDay: screen.inspection.date,
            onEntry: screen.openFullEntry,
            onPlan: screen.planFromFull,
            overlay: (screen.fullSelection || screen.inline === 'full') && (
              <WorkspaceFullOverlay screen={screen} form={form} />
            ),
          }}
        />
      </div>
    </FieldScope>
  );
}
