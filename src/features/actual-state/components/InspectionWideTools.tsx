import { useInspectionCommands, useInspectionShown } from '@/features/actual-state/hooks/inspectionContext';
import { GardenSettingsAction } from '@/features/layout-editor/garden/components/GardenSettingsAction';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { useScopedId } from '@/shared/ui/FieldScope';

import { calendarButtonId, calendarPanelId } from './GardenCalendar';

/** The calendar, settings and more buttons of the Actual state bar, shown on wide screens only. */
export function InspectionWideTools() {
  const { t } = useI18n();
  const calendarTriggerId = useScopedId(calendarButtonId);
  const calendarId = useScopedId(calendarPanelId);
  const scene = useInspectionShown();
  const commands = useInspectionCommands();
  const { screen, navigation, calendar } = scene.props;
  return (
    <>
      <Button
        id={calendarTriggerId}
        variant="secondary"
        aria-pressed={scene.calendarOpen}
        aria-expanded={scene.calendarOpen}
        aria-controls={scene.calendarOpen ? calendarId : undefined}
        onClick={commands.toggleCalendar}
      >
        {t('editor.calendar')}
      </Button>
      {!navigation.bedFocus && (
        <GardenSettingsAction
          open={scene.settingsOpen}
          disabled={screen.busy || calendar.reviewing}
          onClick={commands.toggleSettings}
        />
      )}
      <Button variant="secondary" aria-haspopup="dialog" disabled={calendar.reviewing} onClick={commands.openMore}>
        {t('editor.more')}
      </Button>
    </>
  );
}
