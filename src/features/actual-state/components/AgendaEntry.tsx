import type { CalendarEntry } from '@/domain/calendar/calendarEntries';
import { workStatusLabels } from '@/domain/calendar/calendarEntries';
import { isSeedbedOnlyActivity } from '@/domain/seedbed/recordedSeedbed';
import { ActivityWorkPreview } from '@/features/calendar/components/ActivityWorkPreview';
import { WorkAmendments } from '@/features/calendar/components/WorkAmendments';
import { activityPlaceLabel } from '@/features/calendar/utils/activityPlace';
import { EntryPhotos } from '@/features/records/components/EntryPhotos';
import { useI18n } from '@/shared/i18n/I18nProvider';

const statusTones = {
  completed: 'bg-green-100 text-green-950 dark:bg-green-900 dark:text-green-100',
  planned: 'bg-amber-100 text-amber-950 dark:bg-amber-900 dark:text-amber-100',
  overdue: 'bg-red-100 text-red-950 dark:bg-red-900 dark:text-red-100',
  cancelled: 'bg-stone-200 text-stone-900 dark:bg-stone-700 dark:text-stone-100',
} satisfies Record<CalendarEntry['status'], string>;

type Props = {
  entry: CalendarEntry;
  selected: boolean;
  /** Whether the notes are left out, because the plant outcome above already shows them. */
  hideNotes: boolean;
  busy: boolean;
  onEntry: (entry: CalendarEntry) => void;
};

/** One activity of the day in the agenda; choosing it opens it. */
export function AgendaEntry({ entry, selected, hideNotes, busy, onEntry }: Props) {
  const { t } = useI18n();
  return (
    <li
      className={`space-y-2 rounded-lg border border-s-4 p-2 ${
        selected
          ? 'border-green-600 bg-green-50 dark:border-green-500 dark:bg-green-950'
          : 'border-stone-200 bg-white dark:border-stone-700 dark:bg-stone-900'
      }`}
    >
      <button
        type="button"
        className="flex min-h-11 w-full cursor-pointer items-center justify-between gap-2 rounded p-1 text-start text-sm hover:bg-stone-100 focus-visible:outline-2 focus-visible:outline-green-600 disabled:opacity-50 dark:hover:bg-stone-800"
        aria-current={selected ? 'true' : undefined}
        disabled={
          busy || (entry.status === 'completed' && entry.historyRemoved && !isSeedbedOnlyActivity(entry.activityType))
        }
        onClick={() => onEntry(entry)}
      >
        <span className="min-w-0 space-y-1">
          <strong className="block break-words">{entry.title}</strong>
          <span className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-xs">
            <span className={`rounded-full px-2 py-0.5 font-medium ${statusTones[entry.status]}`}>
              {t(workStatusLabels[entry.status])}
            </span>
            <span>
              {activityPlaceLabel(
                { bedName: entry.bedName, bedId: entry.bedId, areaNumber: entry.activity?.areaNumber },
                t,
              )}
            </span>
            {selected && (
              <span className="font-semibold text-green-800 dark:text-green-200">
                {t('workspace.selectedActivity')}
              </span>
            )}
          </span>
        </span>
        <span aria-hidden="true" className="shrink-0 text-lg">
          {selected ? '✓' : '›'}
        </span>
      </button>
      {entry.historyRemoved && <p className="text-xs">{t('record.linkRemoved')}</p>}
      {entry.notes && !hideNotes && <p className="text-sm break-words whitespace-pre-wrap">{entry.notes}</p>}
      {entry.activity && <ActivityWorkPreview work={entry.activity} />}
      {entry.activity && <WorkAmendments activity={entry.activity} disabled={busy} />}
      <EntryPhotos entry={entry} disabled={busy} />
    </li>
  );
}
