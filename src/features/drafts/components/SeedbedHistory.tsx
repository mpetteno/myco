import { activityTypeLabels } from '@/domain/activities/workModel';
import type { ActivityType } from '@/domain/activities/workModel';
import { remainingInSeedbed } from '@/domain/seedbed/recordedSeedbed';
import type { SeedbedEvent } from '@/domain/seedbed/recordedSeedbed';
import { useCatalogueText } from '@/features/catalogue/localization/components/CatalogueTranslationsProvider';
import { useHistoryDate } from '@/features/drafts/hooks/useHistoryDate';
import type { HistoryRefresh, LoadedRecords } from '@/features/drafts/types/historyPanel';
import { SeedbedEventDetails } from '@/features/seedbed/components/SeedbedEventDetails';
import { useI18n } from '@/shared/i18n/I18nProvider';

import { HistoryLoad } from './HistoryLoad';
import { RecentRecords } from './RecentRecords';

// The activity each kind of seedbed record is listed as.
const seedbedActivityTypes = {
  seedbed_sowing: 'seedbed_sowing',
  transplant: 'transplant',
  loss: 'seedbed_loss',
  discard: 'seedbed_discard',
} as const satisfies Record<SeedbedEvent['kind'], ActivityType>;

type Props = { seedbed: LoadedRecords<SeedbedEvent>; today: string; refresh: HistoryRefresh };

export function SeedbedHistory({ seedbed, today, refresh }: Props) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const date = useHistoryDate();
  const { items: seedbedEvents, error: seedbedError } = seedbed;
  const { refreshing, onRefresh } = refresh;
  if (seedbedError || !seedbedEvents)
    return (
      <HistoryLoad
        waiting={!seedbedEvents}
        disabled={refreshing}
        retry={onRefresh}
        error={seedbedError ? t('draftHistory.loadSeedbedError') : undefined}
      />
    );
  const groups = remainingInSeedbed(seedbedEvents, today).sort((a, b) =>
    display.plant(a.plant).localeCompare(display.plant(b.plant), locale),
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
                {display.plant(group.plant)} · {t('seedbed.remaining', { count: group.count })}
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
          render={(event) => {
            const type = seedbedActivityTypes[event.kind];
            return (
              <li key={event.id}>
                <SeedbedEventDetails event={event} heading={`${t(activityTypeLabels[type])} · ${date(event.date)}`} />
              </li>
            );
          }}
        />
      </section>
    </>
  );
}
