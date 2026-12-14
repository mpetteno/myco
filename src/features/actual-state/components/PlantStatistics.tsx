import { useId } from 'react';

import { plantSelectionKey } from '@/domain/layout/plantingPlan';
import type { ScopedPlantStatistics } from '@/domain/records/plantOutcomes';
import { useCatalogueText } from '@/features/catalogue/localization/components/CatalogueTranslationsProvider';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { formatGrams } from '@/shared/units/mass';

const metrics = {
  sown: 'plants.sown',
  transplanted: 'plants.transplanted',
  harvested: 'plants.harvested',
  dead: 'plants.dead',
  picked: 'plants.pickingCount',
  weightGrams: 'plants.weight',
} as const;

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
  const crops = [...statistics.crops].sort((a, b) =>
    display.plant(a.plant).localeCompare(display.plant(b.plant), locale),
  );
  return (
    <section aria-labelledby={heading} className="space-y-2 text-sm">
      <h3 id={heading} className="font-semibold">
        {t('plants.statistics')}
      </h3>
      {incomplete && <p role="status">{t('plants.statsUnavailable')}</p>}
      {crops.length ? (
        <>
          <div className="rounded-lg border border-stone-200 p-3 dark:border-stone-700">
            <Totals totals={statistics.totals} scoped={scoped} />
          </div>
          <details className="rounded-lg border border-stone-200 px-3 dark:border-stone-700">
            <summary className="min-h-11 cursor-pointer content-center font-semibold">{t('plants.byCrop')}</summary>
            <ul className="space-y-3 pb-3">
              {crops.map((crop) => (
                <li key={plantSelectionKey(crop.plant)}>
                  <h4 className="mb-1 font-semibold">{display.plant(crop.plant)}</h4>
                  <Totals totals={crop} scoped={scoped} />
                </li>
              ))}
            </ul>
          </details>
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
      {Object.entries(metrics)
        .filter(([field]) => !scoped || field !== 'sown')
        .map(([field, label]) => {
          const value = totals[field as keyof typeof metrics];
          return (
            <div key={field} className="flex justify-between gap-3">
              <dt>{t(label)}</dt>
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
  return field === 'weightGrams' ? formatGrams(value, locale) : value.toLocaleString(locale);
}
