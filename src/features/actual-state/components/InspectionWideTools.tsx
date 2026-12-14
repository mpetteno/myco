import type { InspectionView } from '@/features/actual-state/hooks/useInspectionPage';
import { GardenSettingsAction } from '@/features/layout-editor/garden/components/GardenSettingsAction';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { useScopedId } from '@/shared/ui/FieldScope';

import { calendarButtonId, calendarPanelId } from './GardenCalendar';

type Props = { view: InspectionView };

/** The calendar, settings and more buttons of the Actual state bar, shown on wide screens only. */
export function InspectionWideTools({ view }: Props) {
  const { t } = useI18n();
  const calendarTriggerId = useScopedId(calendarButtonId);
  const calendarId = useScopedId(calendarPanelId);
  const { scene, props, actions } = view;
  const { screen, navigation, calendar } = props;
  const { setPanel } = scene.panels;
  return (
    <>
      <Button
        id={calendarTriggerId}
        variant="secondary"
        aria-pressed={scene.calendarOpen}
        aria-expanded={scene.calendarOpen}
        aria-controls={scene.calendarOpen ? calendarId : undefined}
        onClick={() => {
          setPanel(undefined);
          calendar.onToggle();
        }}
      >
        {t('editor.calendar')}
      </Button>
      {!navigation.bedFocus && (
        <GardenSettingsAction
          open={scene.settingsOpen}
          disabled={screen.busy || calendar.reviewing}
          onClick={() => {
            actions.closeCalendar();
            setPanel((current) => (current === 'settings' ? undefined : 'settings'));
          }}
        />
      )}
      <Button
        variant="secondary"
        aria-haspopup="dialog"
        disabled={calendar.reviewing}
        onClick={() => {
          actions.closeCalendar();
          setPanel('more');
        }}
      >
        {t('editor.more')}
      </Button>
    </>
  );
}
