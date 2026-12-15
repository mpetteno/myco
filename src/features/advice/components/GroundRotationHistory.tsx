import type { SuggestionReason } from '@/domain/advice/suggestionEngine';
import { parseDay } from '@/domain/records/gardenHistory';
import { useCatalogueText } from '@/features/catalogue/localization/components/CatalogueTranslationsProvider';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { Disclosure } from '@/shared/ui/Disclosure';
import { Hint } from '@/shared/ui/Hint';
import { keyedByText } from '@/shared/ui/listKeys';
import { FULL_PERCENT } from '@/shared/units/percent';

import { AdviceReasons } from './AdviceReasons';

export function isGroundNotice(reason: SuggestionReason): boolean {
  return isObservation(reason) || isRotationNote(reason);
}

export function GroundRotationHistory({
  notices,
  cover,
  onEditMulch,
}: {
  notices: readonly SuggestionReason[];
  cover: boolean;
  onEditMulch?: () => void;
}) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const observations = notices.filter(isObservation);
  const rotationNotes = notices.filter(isRotationNote);
  if (!observations.length && !rotationNotes.length && !cover) return null;
  const cropName = (reason: SuggestionReason) =>
    reason.plant ? display.plant(reason.plant) : String(reason.values?.plant ?? '');
  const crops = [...new Set(observations.map(cropName))].filter(Boolean);
  const summary = new Intl.ListFormat(locale).format(crops);
  const dateFormat = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'UTC' });
  const percentFormat = new Intl.NumberFormat(locale, { style: 'percent' });
  return (
    <Disclosure
      title={t('planning.groundDetails')}
      description={
        crops.length ? (
          <span className="line-clamp-2">{t('planning.lastRecordedCrops', { crops: summary })}</span>
        ) : undefined
      }
    >
      {observations.length > 0 && (
        <section className="space-y-2 rounded-lg bg-stone-50 p-3 dark:bg-stone-800/60">
          <h4 className="font-semibold">{t('planning.groundRecordedCrops')}</h4>
          <ul className="divide-y divide-stone-200 dark:divide-stone-700">
            {keyedByText(observations, JSON.stringify).map(({ key, item: observation }) => {
              const day = String(observation.values?.date ?? '');
              const date = parseDay(day);
              const coverage = observation.values?.percent;
              return (
                <li key={key} className="space-y-0.5 py-2 first:pt-0 last:pb-0">
                  <p className="font-medium">{cropName(observation)}</p>
                  <Hint>{t('planning.groundRecordedOn', { date: date ? dateFormat.format(date) : day })}</Hint>
                  {typeof coverage === 'number' && (
                    <Hint>
                      {t(
                        observation.code === 'suggestions.componentHistoryEvidence'
                          ? 'planning.groundComponentCoverage'
                          : 'planning.groundCoverage',
                        { percent: percentFormat.format(coverage / FULL_PERCENT) },
                      )}
                    </Hint>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}
      {rotationNotes.length > 0 && (
        <section className="space-y-2">
          <h4 className="font-semibold">{t('planning.groundRotationNotes')}</h4>
          <AdviceReasons items={rotationNotes} />
        </section>
      )}
      {cover && (
        <section className="space-y-2 border-t border-stone-200 pt-3 first:border-t-0 first:pt-0 dark:border-stone-700">
          <h4 className="font-semibold">{t('planning.groundCover')}</h4>
          <p>{t('suggestions.cover')}</p>
          {onEditMulch && (
            <Button variant="secondary" width="auto" onClick={onEditMulch}>
              {t('suggestions.mulch')}
            </Button>
          )}
        </section>
      )}
    </Disclosure>
  );
}

function isObservation({ code }: SuggestionReason) {
  return code === 'suggestions.componentHistoryEvidence' || code === 'suggestions.historyEvidence';
}

function isRotationNote({ code }: SuggestionReason) {
  return code === 'suggestions.ongoing' || code === 'suggestions.partialHistory';
}
