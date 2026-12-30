import type {
  AdjacentDates,
  CalendarHistory,
  CalendarNavigation,
  CalendarPanelState,
} from '@/features/actual-state/types/gardenCalendar';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { IconButton } from '@/shared/ui/IconButton';

type Props = {
  history: CalendarHistory;
  adjacent: AdjacentDates;
  status: CalendarPanelState;
  navigation: CalendarNavigation;
};

type DayStepProps = {
  /** The date the arrow leads to; without one the arrow cannot be pressed. */
  date: string | undefined;
  label: string;
  arrow: string;
  disabled: boolean;
  onDay: (date: string) => void;
};

/** The ways to another day: the dates with activities on either side, the first of the history, and today. */
export function CalendarJumps({ history, adjacent, status, navigation }: Props) {
  const { t } = useI18n();
  const { busy, historyReady } = status;
  const { onDay, onToday } = navigation;
  const { start } = history;
  return (
    <div className="grid grid-cols-[2.75rem_1fr_1fr_2.75rem] items-stretch gap-2 pt-2">
      <DayStep date={adjacent.previous} label={t('workspace.previousDate')} arrow="←" disabled={busy} onDay={onDay} />
      {start ? (
        <Button type="button" variant="secondary" disabled={busy} title={start.label} onClick={() => onDay(start.date)}>
          {t('workspace.historyStart')}
        </Button>
      ) : (
        <p className="self-center text-xs text-stone-600 dark:text-stone-400">
          {historyReady && t('workspace.noActivityHistory')}
        </p>
      )}
      <Button type="button" variant="secondary" disabled={busy} onClick={onToday}>
        {t('workspace.backToToday')}
      </Button>
      <DayStep date={adjacent.next} label={t('workspace.nextDate')} arrow="→" disabled={busy} onDay={onDay} />
    </div>
  );
}

// An arrow to the nearest date with activities on one side.
function DayStep({ date, label, arrow, disabled, onDay }: DayStepProps) {
  return (
    <IconButton label={label} disabled={disabled || !date} onClick={() => date && onDay(date)}>
      <span aria-hidden="true">{arrow}</span>
    </IconButton>
  );
}
