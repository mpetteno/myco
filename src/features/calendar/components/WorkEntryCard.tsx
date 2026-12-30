import { activityTypeLabels } from '@/domain/activities/activities';
import { workStatusLabels } from '@/domain/calendar/calendarEntries';
import type { CalendarEntry, WorkStatus } from '@/domain/calendar/calendarEntries';
import { ActivityWorkPreview } from '@/features/calendar/components/ActivityWorkPreview';
import { WorkAmendments } from '@/features/calendar/components/WorkAmendments';
import { activityPlaceLabel } from '@/features/calendar/utils/activityPlace';
import { EntryPhotos } from '@/features/records/components/EntryPhotos';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { faintText, warningText, mutedText } from '@/shared/ui/classNames';
import { formatDay } from '@/shared/units/days';

type Props = {
  entry: CalendarEntry;
  gardenName: (id: string) => string;
  loading: boolean;
  /** Another entry is opening. The buttons keep the focus, as one switched off would lose it: a press does nothing. */
  disabled: boolean;
  onOpen: (entry: CalendarEntry) => void;
  /** Records the work as done; only for work whose day has come. */
  onRecord?: (entry: CalendarEntry) => void;
};

// The colour of the status line.
const statusClasses = {
  overdue: 'text-red-700 dark:text-red-300',
  completed: 'text-green-800 dark:text-green-300',
  planned: warningText,
  cancelled: mutedText,
} satisfies Record<WorkStatus, string>;

export function WorkEntryCard({ entry, gardenName, loading, disabled, onOpen, onRecord }: Props) {
  const { t, locale } = useI18n();
  return (
    <li
      data-focus-place={entry.id}
      className="min-w-0 space-y-2 rounded-xl border border-stone-200 bg-white p-3 text-sm dark:border-stone-700 dark:bg-stone-900"
    >
      <h3 tabIndex={-1} className="font-semibold break-words focus:outline-none">
        {entry.title}
      </h3>
      <p className={`font-medium ${statusClasses[entry.status]}`}>
        {t(workStatusLabels[entry.status])} · {formatDay(entry.date, locale)} ·{' '}
        {t(activityTypeLabels[entry.activityType])}
        {(entry.record?.version ?? 0) > 1 && ` · ${t('calendar.corrected')}`}
      </p>
      <p className="break-words">
        {gardenName(entry.gardenId)} ·{' '}
        {activityPlaceLabel({ bedName: entry.bedName, bedId: entry.bedId, areaNumber: entry.activity?.areaNumber }, t)}
      </p>
      {entry.status === 'completed' && entry.plannedDate && (
        <p className={faintText}>{t('calendar.plannedFor', { date: formatDay(entry.plannedDate, locale) })}</p>
      )}
      {entry.notes && <p className="break-words whitespace-pre-wrap">{entry.notes}</p>}
      {entry.activity && <ActivityWorkPreview work={entry.activity} />}
      {entry.activity && <WorkAmendments activity={entry.activity} disabled={disabled} />}
      <EntryPhotos entry={entry} disabled={disabled} />
      {entry.historyRemoved && !loading && <p className={faintText}>{t('calendar.removedHistory')}</p>}
      {(entry.record || (entry.activity && !entry.historyRemoved)) && (
        <div className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            className="flex-1 basis-40 aria-disabled:cursor-not-allowed aria-disabled:opacity-50"
            aria-disabled={disabled || undefined}
            onClick={() => onOpen(entry)}
          >
            {t(entry.record ? 'calendar.openHistory' : 'calendar.openActivity')}
          </Button>
          {onRecord && (
            <Button
              variant="secondary"
              className="flex-1 basis-40 aria-disabled:cursor-not-allowed aria-disabled:opacity-50"
              aria-disabled={disabled || undefined}
              onClick={() => onRecord(entry)}
            >
              {t('activity.recordDone')}
            </Button>
          )}
        </div>
      )}
    </li>
  );
}
