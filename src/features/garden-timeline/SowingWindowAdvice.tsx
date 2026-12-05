import { useI18n } from '../../shared/i18n/I18nProvider';
import { Button } from '../../shared/ui/Button';
import { useCatalogueText } from '../catalogue-localization/CatalogueTranslationsProvider';
import { plantSelectionKey } from '../planting/plantingPlan';
import { formatPlanningDay, formatPlanningRange } from '../suggestions/activityTiming';
import type { SowingWindow } from './transplantReadiness';

type Preview = SowingWindow & {
  suggestedDay?: string;
  noSuggestedDay?: 'noOverlap' | 'calendar';
  action?: { kind: 'add' | 'fill'; onUse: () => void };
};

export function SowingWindowAdvice({ windows, showTransplantDate = false }: {
  windows: Preview[];
  showTransplantDate?: boolean;
}) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  return <section aria-label={t('planning.sowingWindowAdvice')} className="space-y-3 rounded-lg bg-stone-100 p-3 text-sm dark:bg-stone-800">
    {windows.map(({ plant, transplantDate, window, issue, suggestedDay, noSuggestedDay, action }) =>
      <div key={JSON.stringify([plantSelectionKey(plant), transplantDate])} className="space-y-1">
        <p className="font-medium">{display.plant(plant)}</p>
        {showTransplantDate && <p>{t('planning.linkedTransplantDate', { date: formatPlanningDay(locale, transplantDate) })}</p>}
        {window && <p>{t('planning.estimatedSowingWindow', { range: formatPlanningRange(locale, window) })}</p>}
        {suggestedDay && (action ? <div className="inline-block">
          <Button type="button" variant="secondary" onClick={action.onUse}>{t(
            action.kind === 'add' ? 'planning.addSowingActivity' : 'planning.fillSowingDate',
            { date: formatPlanningDay(locale, suggestedDay) },
          )}</Button>
        </div> : <p className="font-medium">{t('planning.suggestedSowingDate', { date: formatPlanningDay(locale, suggestedDay) })}</p>)}
        {noSuggestedDay && <p>{t(noSuggestedDay === 'noOverlap' ? 'planning.sowingNoOverlap' : 'planning.sowingNoSuggestedDay')}</p>}
        {issue && <p className="text-amber-800 dark:text-amber-300">{t(`planning.sowingWindow.${issue}`)}</p>}
      </div>)}
  </section>;
}
