import { plantSelectionKey } from '@/domain/layout/plantingPlan';
import type { SeedbedEvent } from '@/domain/seedbed/recordedSeedbed';
import { useCatalogueText } from '@/features/catalogue/localization/components/CatalogueTranslationsProvider';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { keyedByText } from '@/shared/ui/listKeys';

export function SeedbedEventDetails({ event, heading }: { event: SeedbedEvent; heading?: string }) {
  const { t } = useI18n();
  const display = useCatalogueText();
  return (
    <section className="space-y-2 text-sm" aria-label={t('seedbed.recordedQuantities')}>
      <h3 className="font-semibold">{heading ?? `${t('seedbed.recordedQuantities')} · ${event.date}`}</h3>
      <ul className="space-y-1">
        {keyedByText(event.changes, (change) =>
          JSON.stringify([plantSelectionKey(change.plant), change.area?.bedId, change.area?.areaId]),
        ).map(({ key, item: change }) => (
          <li key={key}>
            <strong>{display.plant(change.plant)}</strong>
            {change.area && <> · {t('seedbed.areaName', { bed: change.area.bedName, area: change.area.areaNumber })}</>}
            {event.kind === 'seedbed_sowing' && <> · {t('seedbed.sownCount', { count: change.sown })}</>}
            {event.kind === 'transplant' && <> · {t('seedbed.transplantedCount', { count: change.transplanted })}</>}
            {change.lost > 0 && <> · {t('seedbed.lostCount', { count: change.lost })}</>}
            {change.discarded > 0 && <> · {t('seedbed.discardedCount', { count: change.discarded })}</>}
          </li>
        ))}
      </ul>
      {event.notes && <p className="break-words whitespace-pre-wrap">{event.notes}</p>}
    </section>
  );
}
