import { useId } from 'react';

import { groupByCrop } from '@/domain/layout/cropGroups';
import { cropSelectionKey } from '@/domain/layout/cropSnapshot';
import type { ScopedPlantStatistics } from '@/domain/records/plantOutcomes';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import type { TranslationKey } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Disclosure } from '@/shared/ui/Disclosure';
import { StatusText } from '@/shared/ui/StatusText';
import { formatGrams } from '@/shared/units/mass';

// The counts shown, in order, and the label of each.
const metricFields = [
  'sown',
  'transplanted',
  'harvested',
  'dead',
  'finished',
  'picked',
  'weightGrams',
  'sharedWeightGrams',
] as const;

const metrics = {
  sown: 'plants.sown',
  transplanted: 'plants.transplanted',
  harvested: 'plants.harvested',
  dead: 'plants.dead',
  finished: 'plants.finished',
  picked: 'plants.pickingCount',
  weightGrams: 'plants.weight',
  sharedWeightGrams: 'plants.sharedWeight',
} as const satisfies Record<(typeof metricFields)[number], TranslationKey>;

export function PlantStatistics({
  statistics,
  incomplete,
  scoped,
}: {
  statistics: ScopedPlantStatistics;
  incomplete: boolean;
  scoped?: boolean;
}) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const heading = useId();
  const crops = groupByCrop(statistics.crops, display, locale);
  return (
    <section aria-labelledby={heading} className="space-y-2 text-sm">
      <h3 id={heading} className="font-semibold">
        {t('plants.statistics')}
      </h3>
      {incomplete && <StatusText>{t('plants.statsUnavailable')}</StatusText>}
      {crops.length ? (
        <>
          <div className="rounded-lg border border-stone-200 p-3 dark:border-stone-700">
            <Totals totals={statistics.totals} scoped={scoped} />
          </div>
          <Disclosure title={t('plants.byCrop')}>
            <ul className="space-y-3">
              {crops.map(({ id, name, entries }) => (
                <li key={id} className="space-y-2">
                  <h4 className="font-semibold">{name}</h4>
                  {entries.map(({ item, cultivar }) => (
                    <div key={cropSelectionKey(item.crop)} className="space-y-1">
                      {(cultivar || entries.length > 1) && (
                        <h5 className="font-medium">{cultivar ?? t('editor.withoutCultivar')}</h5>
                      )}
                      <Totals totals={item} scoped={scoped} />
                    </div>
                  ))}
                </li>
              ))}
            </ul>
          </Disclosure>
        </>
      ) : (
        !incomplete && <p>{t('plants.noStatistics')}</p>
      )}
    </section>
  );
}

function Totals({ totals, scoped }: { totals: ScopedPlantStatistics['totals']; scoped?: boolean }) {
  const { t, locale } = useI18n();
  return (
    <dl className="space-y-2">
      {metricFields
        .filter((field) => (!scoped || field !== 'sown') && (field !== 'sharedWeightGrams' || totals[field] !== null))
        .map((field) => {
          const value = totals[field];
          return (
            <div key={field} className="flex justify-between gap-3">
              <dt>{t(metrics[field])}</dt>
              <dd className="shrink-0 tabular-nums">{metricText(field, value, locale)}</dd>
            </div>
          );
        })}
    </dl>
  );
}

// A total as shown: a dash when unknown, grams in their own unit, other counts as numbers.
function metricText(field: string, value: number | null, locale: string): string {
  if (value === null) return '—';
  return field === 'weightGrams' || field === 'sharedWeightGrams'
    ? formatGrams(value, locale)
    : value.toLocaleString(locale);
}
