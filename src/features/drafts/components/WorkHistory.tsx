import { activityTypeLabels } from '@/domain/activities/activities';
import type { ActivityType } from '@/domain/activities/activities';
import type { CalendarEntry } from '@/domain/calendar/calendarEntries';
import type { Bed } from '@/domain/layout/bed';
import { PlantOutcomeDetails } from '@/features/actual-state/components/PlantOutcomeDetails';
import type { HistoryRefresh, LoadedRecords } from '@/features/drafts/types/historyPanel';
import { completedWorkFor } from '@/features/drafts/utils/groundSummary';
import type { Translator } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Hint } from '@/shared/ui/Hint';
import { formatDay } from '@/shared/units/days';

import { HistoryLoadStatus } from './HistoryLoadStatus';
import { RecentRecords } from './RecentRecords';

type Props = {
  work: LoadedRecords<CalendarEntry>;
  refresh: HistoryRefresh;
  today: string;
  bed?: Bed;
  areaId?: string;
  /** The names of the beds of the latest recorded layout, by id. */
  names: ReadonlyMap<string, string>;
};

export function WorkHistory({ work, refresh, today, bed, areaId, names }: Props) {
  const { t, locale } = useI18n();
  const entries = work.items;
  return (
    <section className="space-y-2 border-t border-stone-200 pt-3 dark:border-stone-800">
      <h3 className="font-semibold">{t('draftHistory.work')}</h3>
      {work.loadFailed || !entries ? (
        <HistoryLoadStatus
          loading={entries ? undefined : t('draftHistory.loadingWork')}
          disabled={refresh.refreshing}
          retry={refresh.onRefresh}
          error={work.loadFailed ? t('draftHistory.loadWorkError') : undefined}
        />
      ) : (
        <RecentRecords
          key={areaId ?? bed?.id ?? 'garden'}
          items={completedWorkFor(entries, today, bed?.id, areaId)}
          empty={t('draftHistory.noWork')}
          render={(entry) => (
            <li key={entry.id}>
              <p className="font-medium">{entry.title}</p>
              <Hint>
                {formatDay(entry.date, locale)} · {t(activityTypeLabels[historyType(entry)])}
                {' · '}
                {bedLabel(entry, { names, bed, t })}
                {entry.activity?.areaNumber
                  ? ` · ${t('editor.areaNumber', { number: entry.activity.areaNumber })}`
                  : ''}
              </Hint>
              {entry.record?.plantOutcome ? (
                <PlantOutcomeDetails outcome={entry.record.plantOutcome} notes={entry.notes} showDate={false} />
              ) : (
                entry.notes && <p className="mt-1 whitespace-pre-wrap">{entry.notes}</p>
              )}
            </li>
          )}
        />
      )}
    </section>
  );
}

// The kind of a line: a recorded layout that no activity stands for is layout work, unless it changed a composter.
function historyType({ record, activity, activityType }: CalendarEntry): ActivityType {
  return record?.kind === 'layout' && !activity && !record.composterChange ? 'layout' : activityType;
}

// The bed a record names: its saved name, its name in the latest layout, the open bed's, or that it is gone; or the garden.
function bedLabel(
  entry: CalendarEntry,
  { names, bed, t }: { names: ReadonlyMap<string, string>; bed?: Bed; t: Translator },
): string {
  if (!entry.bedId) return t('draftHistory.garden');
  return entry.bedName ?? names.get(entry.bedId) ?? (bed?.id === entry.bedId ? bed.name : t('activity.removedBed'));
}
