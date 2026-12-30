import type { HarvestMatch } from '@/domain/calendar/harvestSeason';
import type { HarvestCalendar } from '@/features/calendar/hooks/useHarvestCalendar';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { formatList } from '@/shared/i18n/lists';
import { Hint } from '@/shared/ui/Hint';
import { formatDay, formatMonth } from '@/shared/units/days';

export function HarvestAgenda({ harvest, showGarden = false }: { harvest: HarvestCalendar; showGarden?: boolean }) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const names = (items: readonly string[]) => formatList(items, locale);
  const byGarden = new Map<string, HarvestMatch[]>();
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
          {harvest.month && <Hint>{t('harvest.month', { month: formatMonth(harvest.month, locale) })}</Hint>}
          <Hint>{t('harvest.checkPlants')}</Hint>
          {[...byGarden.entries()].map(([id, matches]) => (
            <div key={id} className="space-y-1">
              {showGarden && <p className="text-xs font-medium break-words">{matches[0].gardenName}</p>}
              {harvest.future && <Hint>{t('harvest.future', { date: formatDay(matches[0].recordDate, locale) })}</Hint>}
              <ul className="divide-y divide-stone-200 rounded-lg border border-stone-200 text-sm dark:divide-stone-700 dark:border-stone-700">
                {matches
                  .map((match) => ({
                    match,
                    label: match.role === 'crop' ? display.crop(match.crop) : display.material(match.material),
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
                      <Hint>{names(match.beds.map((bed) => bed.name))}</Hint>
                    </li>
                  ))}
              </ul>
            </div>
          ))}
        </>
      )}
      {!!harvest.uncovered.length && (
        <p className="text-xs break-words text-stone-600 dark:text-stone-400">
          {t('harvest.noCoverage', { gardens: names(harvest.uncovered.map((garden) => garden.name)) })}
        </p>
      )}
      {harvest.failed && <Hint role="status">{t('harvest.loadFailed')}</Hint>}
    </section>
  );
}
