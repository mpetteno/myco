import { useActualStateCommands, useActualStateShown } from '@/features/actual-state/hooks/actualStateContext';
import { GardenSettingsAction } from '@/features/layout-editor/garden/components/GardenSettingsAction';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { useScopedId } from '@/shared/ui/FieldScope';

import { calendarButtonId, calendarPanelId } from './GardenCalendar';

/** The calendar, settings and more buttons of the Actual state bar, shown on wide screens only. */
export function ActualStateWideTools() {
  const { t } = useI18n();
  const calendarTriggerId = useScopedId(calendarButtonId);
  const calendarId = useScopedId(calendarPanelId);
  const shown = useActualStateShown();
  const commands = useActualStateCommands();
  const { screen, navigation, calendar } = shown.props;
  return (
    <>
      <Button
        id={calendarTriggerId}
        variant="secondary"
        aria-pressed={shown.calendarOpen}
        aria-expanded={shown.calendarOpen}
        aria-controls={shown.calendarOpen ? calendarId : undefined}
        onClick={commands.toggleCalendar}
      >
        {t('editor.calendar')}
      </Button>
      {!navigation.bedFocus && (
        <GardenSettingsAction
          open={shown.settingsOpen}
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
