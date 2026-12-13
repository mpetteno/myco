import { useCatalogueText } from '@/features/catalogue-localization/CatalogueTranslationsProvider';
import { parseDay } from '@/features/history/gardenHistory';
import { useI18n } from '@/shared/i18n/I18nProvider';

import type { useHarvestCalendar } from './useHarvestCalendar';

export function HarvestAgenda({
  harvest,
  showGarden = false,
}: {
  harvest: ReturnType<typeof useHarvestCalendar>;
  showGarden?: boolean;
}) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const names = new Intl.ListFormat(locale);
  const dateFormat = new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
  const month = harvest.month && parseDay(`${harvest.month}-01`);
  const byGarden = new Map<string, typeof harvest.matches>();
  for (const match of harvest.matches) {
    const daily = byGarden.get(match.gardenId) ?? [];
    daily.push(match);
    byGarden.set(match.gardenId, daily);
  }
  if (!byGarden.size && !harvest.failed && !harvest.uncovered.length) return null;

  return (
    <section aria-label={t('harvest.title')} className="space-y-2 border-t border-stone-200 pt-2 dark:border-stone-700">
      {!!byGarden.size && (
        <>
          <h3 className="text-sm font-semibold">{t('harvest.title')}</h3>
          {month && (
            <p className="text-xs text-stone-600 dark:text-stone-400">
              {t('harvest.month', {
                month: month.toLocaleDateString(locale, { month: 'long', year: 'numeric', timeZone: 'UTC' }),
              })}
            </p>
          )}
          <p className="text-xs text-stone-600 dark:text-stone-400">{t('harvest.checkPlants')}</p>
          {[...byGarden.entries()].map(([id, matches]) => (
            <div key={id} className="space-y-1">
              {showGarden && <p className="text-xs font-medium break-words">{matches[0].gardenName}</p>}
              {harvest.future && (
                <p className="text-xs text-stone-600 dark:text-stone-400">
                  {t('harvest.future', { date: dateFormat.format(parseDay(matches[0].snapshotDate)!) })}
                </p>
              )}
              <ul className="divide-y divide-stone-200 rounded-lg border border-stone-200 text-sm dark:divide-stone-700 dark:border-stone-700">
                {matches
                  .map((match) => ({
                    match,
                    label: match.role === 'crop' ? display.plant(match.plant) : display.material(match.material),
                  }))
                  .sort((a, b) => a.label.localeCompare(b.label, locale))
                  .map(({ match, label }) => (
                    <li key={match.key} className="px-3 py-2 break-words">
                      <span className="font-medium">{label}</span>
                      {match.role === 'mulch' && (
                        <span className="ml-2 text-xs text-stone-600 dark:text-stone-400">
                          {t('harvest.livingMulch')}
                        </span>
                      )}
                      <p className="text-xs text-stone-600 dark:text-stone-400">
                        {names.format(match.beds.map((bed) => bed.name))}
                      </p>
                    </li>
                  ))}
              </ul>
            </div>
          ))}
        </>
      )}
      {!!harvest.uncovered.length && (
        <p className="text-xs break-words text-stone-600 dark:text-stone-400">
          {t('harvest.noCoverage', { gardens: names.format(harvest.uncovered.map((garden) => garden.name)) })}
        </p>
      )}
      {harvest.failed && (
        <p role="status" className="text-xs text-stone-600 dark:text-stone-400">
          {t('harvest.loadFailed')}
        </p>
      )}
    </section>
  );
}
