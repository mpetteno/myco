import { activityTypeLabels } from '@/domain/activities/workModel';
import type { WorkEntry } from '@/domain/activities/workModel';
import type { Bed } from '@/domain/layout/bed';
import { PlantOutcomeDetails } from '@/features/actual-state/components/PlantOutcomeDetails';
import { completedDraftWork } from '@/features/drafts/hooks/draftHistory';
import { useHistoryDate } from '@/features/drafts/hooks/useHistoryDate';
import type { HistoryRefresh, LoadedRecords } from '@/features/drafts/types/historyPanel';
import type { Translator } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Hint } from '@/shared/ui/Hint';

import { HistoryLoad } from './HistoryLoad';
import { RecentRecords } from './RecentRecords';

type Props = {
  work: LoadedRecords<WorkEntry>;
  refresh: HistoryRefresh;
  today: string;
  bed?: Bed;
  areaId?: string;
  /** The names of the beds of the latest recorded layout, by id. */
  names: ReadonlyMap<string, string>;
};

export function WorkHistory({ work, refresh, today, bed, areaId, names }: Props) {
  const { t } = useI18n();
  const date = useHistoryDate();
  const entries = work.items;
  return (
    <section className="space-y-2 border-t border-stone-200 pt-3 dark:border-stone-800">
      <h3 className="font-semibold">{t('draftHistory.work')}</h3>
      {work.error || !entries ? (
        <HistoryLoad
          waiting={!entries}
          disabled={refresh.refreshing}
          retry={refresh.onRefresh}
          error={work.error ? t('draftHistory.loadWorkError') : undefined}
        />
      ) : (
        <RecentRecords
          key={areaId ?? bed?.id ?? 'garden'}
          items={completedDraftWork(entries, today, bed?.id, areaId)}
          empty={t('draftHistory.noWork')}
          render={(entry) => (
            <li key={entry.id}>
              <p className="font-medium">{entry.title}</p>
              <Hint>
                {date(entry.date)} ·{' '}
                {t(activityTypeLabels[entry.event?.kind === 'layout' && !entry.task ? 'layout' : entry.activityType])}
                {' · '}
                {bedLabel(entry, { names, bed, t })}
                {entry.task?.areaNumber ? ` · ${t('editor.areaNumber', { number: entry.task.areaNumber })}` : ''}
              </Hint>
              {entry.event?.plantOutcome ? (
                <PlantOutcomeDetails outcome={entry.event.plantOutcome} notes={entry.notes} showDate={false} />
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

// The bed a record names: its saved name, its name in the latest layout, the open bed's, or the garden.
function bedLabel(
  entry: WorkEntry,
  { names, bed, t }: { names: ReadonlyMap<string, string>; bed?: Bed; t: Translator },
): string {
  if (!entry.bedId) return t('draftHistory.garden');
  return entry.bedName ?? names.get(entry.bedId) ?? (bed?.id === entry.bedId ? bed.name : t('editor.bed'));
}
