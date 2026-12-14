import { calendarIconButton } from '@/features/actual-state/utils/calendarClasses';
import { useI18n } from '@/shared/i18n/I18nProvider';

type Props = {
  refreshing: boolean;
  onRefresh: () => void;
  onFullCalendar?: () => void;
};

/** The calendar panel's own buttons: load the work again, and open the full calendar. */
export function CalendarPanelActions({ refreshing, onRefresh, onFullCalendar }: Props) {
  const { t } = useI18n();
  return (
    <>
      <button
        type="button"
        className={calendarIconButton}
        aria-label={t('timeline.refresh')}
        title={t('timeline.refresh')}
        disabled={refreshing}
        onClick={onRefresh}
      >
        ↻
      </button>
      {onFullCalendar && (
        <button
          type="button"
          className={calendarIconButton}
          aria-label={t('workspace.openFullCalendar')}
          title={t('workspace.openFullCalendar')}
          onClick={onFullCalendar}
        >
          ⤢
        </button>
      )}
    </>
  );
}
