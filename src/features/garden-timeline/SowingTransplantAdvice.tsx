import { useI18n } from '../../shared/i18n/I18nProvider';
import { Button } from '../../shared/ui/Button';
import { useCatalogueText } from '../catalogue-localization/CatalogueTranslationsProvider';
import { formatPlanningDay, formatPlanningRange } from '../suggestions/activityTiming';
import type { ActivityTiming } from '../suggestions/activityTiming';
import { ActivityTimingNotes, ActivityWindow } from './ActivityTimingAdvice';
import type { transplantBatches } from './transplantReadiness';

type TransplantPreview = {
  id: string;
  scope: string;
  existing: boolean;
  batches: ReturnType<typeof transplantBatches>;
  timing: ActivityTiming;
  onUse: (date: string) => void;
};

export function SowingTransplantAdvice({ transplants }: { transplants: TransplantPreview[] }) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  return <section aria-label={t('planning.transplantAdvice')} className="space-y-3 rounded-lg bg-stone-100 p-3 text-sm dark:bg-stone-800">
    {transplants.map(({ id, scope, existing, batches, timing, onUse }) => {
      const { suggestedDay } = timing;
      return <div key={id} className="space-y-1">
        <p className="font-medium">{t('timeline.transplant')} · {scope}</p>
        {batches.map(({ key, plant, window, issue }) => (window || issue) && <div key={key}>
          <p>{display.plant(plant)}</p>
          {window && <p>{t('planning.seedlingReadyWindow', { range: formatPlanningRange(locale, window) })}</p>}
          {issue && <p className="text-amber-800 dark:text-amber-300">{t(`planning.transplantBatch.${issue}`)}</p>}
        </div>)}
        {!timing.regional && <ActivityWindow timing={timing} />}
        <ActivityTimingNotes timing={timing} activity="transplant" showMoonNote={false} />
        {suggestedDay && <div className="inline-block">
          <Button type="button" variant="secondary" onClick={() => onUse(suggestedDay)}>{t(
            existing ? 'planning.fillTransplantDate' : 'planning.addTransplantActivity',
            { date: formatPlanningDay(locale, suggestedDay) },
          )}</Button>
        </div>}
      </div>;
    })}
  </section>;
}
