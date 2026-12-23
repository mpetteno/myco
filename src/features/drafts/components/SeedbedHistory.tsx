import { activityTypeLabels } from '@/domain/activities/activities';
import { remainingInSeedbed } from '@/domain/seedbed/recordedSeedbed';
import type { SeedbedEvent } from '@/domain/seedbed/recordedSeedbed';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import type { HistoryRefresh, LoadedRecords } from '@/features/drafts/types/historyPanel';
import { SeedbedEventDetails } from '@/features/seedbed/components/SeedbedEventDetails';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { formatDay } from '@/shared/units/days';

import { HistoryLoadStatus } from './HistoryLoadStatus';
import { RecentRecords } from './RecentRecords';

type Props = { seedbed: LoadedRecords<SeedbedEvent>; today: string; refresh: HistoryRefresh };

export function SeedbedHistory({ seedbed, today, refresh }: Props) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const { items: seedbedEvents, loadFailed } = seedbed;
  const { refreshing, onRefresh } = refresh;
  if (loadFailed || !seedbedEvents)
    return (
      <HistoryLoadStatus
        loading={seedbedEvents ? undefined : t('seedbed.loadingRecorded')}
        disabled={refreshing}
        retry={onRefresh}
        error={loadFailed ? t('draftHistory.loadSeedbedError') : undefined}
      />
    );
  const groups = remainingInSeedbed(seedbedEvents, today).sort((a, b) =>
    display.crop(a.crop).localeCompare(display.crop(b.crop), locale),
  );
  const events = seedbedEvents
    .filter((event) => event.date <= today)
    .sort((a, b) => b.date.localeCompare(a.date) || b.order - a.order);
  return (
    <>
      <section className="space-y-2">
        <h3 className="font-semibold">{t('draftHistory.balance')}</h3>
        {groups.length ? (
          <ul className="space-y-1">
            {groups.map((group) => (
              <li key={group.key}>
                {display.crop(group.crop)} · {t('seedbed.remaining', { count: group.count })}
              </li>
            ))}
          </ul>
        ) : (
          <p>{t('seedbed.noRemaining')}</p>
        )}
      </section>
      <section>
        <h3 className="font-semibold">{t('draftHistory.seedbedWork')}</h3>
        <RecentRecords
          items={events}
          empty={t('draftHistory.noSeedbedWork')}
          render={(event) => (
            // A seedbed record's kind is the activity it is listed as.
            <li key={event.id}>
              <SeedbedEventDetails
                event={event}
                heading={`${t(activityTypeLabels[event.kind])} · ${formatDay(event.date, locale)}`}
              />
            </li>
          )}
        />
      </section>
    </>
  );
}
