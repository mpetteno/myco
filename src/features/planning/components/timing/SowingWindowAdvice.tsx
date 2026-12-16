import { sowingWindowIssueMessages } from '@/domain/activities/transplantReadiness';
import type { SowingWindow } from '@/domain/activities/transplantReadiness';
import { formatPlanningDay, formatPlanningRange } from '@/domain/advice/activityTiming';
import { plantSelectionKey } from '@/domain/layout/plantingPlan';
import { useCatalogueText } from '@/features/catalogue/localization/components/CatalogueTranslationsProvider';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { warningText } from '@/shared/ui/classNames';

type Shortcut = { id: string; kind: 'add' | 'open'; suggestedDay?: string; onUse: () => void };

export type SowingWindowPreview = Omit<SowingWindow, 'transplantDate'> & {
  transplantDate?: string;
  suggestedDay?: string;
  noSuggestedDay?: 'noOverlap' | 'calendar';
  actions?: readonly Shortcut[];
};

export function SowingWindowAdvice({
  windows,
  showTransplantDate = false,
  disabled = false,
}: {
  windows: readonly SowingWindowPreview[];
  showTransplantDate?: boolean;
  disabled?: boolean;
}) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  return (
    <section
      aria-label={t('planning.sowingWindowAdvice')}
      className="space-y-3 rounded-lg bg-stone-100 p-3 text-sm dark:bg-stone-800"
    >
      {windows.map(({ crop: plant, transplantDate, window, issue, suggestedDay, noSuggestedDay, actions }) => (
        <div key={JSON.stringify([plantSelectionKey(plant), transplantDate])} className="space-y-1">
          <p className="font-medium">{display.plant(plant)}</p>
          {showTransplantDate && transplantDate && (
            <p>{t('planning.linkedTransplantDate', { date: formatPlanningDay(locale, transplantDate) })}</p>
          )}
          {window && <p>{t('planning.estimatedSowingWindow', { range: formatPlanningRange(locale, window) })}</p>}
          {suggestedDay && (
            <p className="font-medium">
              {t('planning.suggestedSowingDate', { date: formatPlanningDay(locale, suggestedDay) })}
            </p>
          )}
          {!!actions?.length && (
            <div className="flex flex-wrap gap-2">
              {actions.map((action) => (
                <Button
                  key={action.id}
                  type="button"
                  width="auto"
                  variant="secondary"
                  disabled={disabled}
                  className="max-w-full min-w-0 shrink wrap-anywhere"
                  onClick={action.onUse}
                >
                  {action.suggestedDay
                    ? t(action.kind === 'add' ? 'planning.addSowingActivity' : 'planning.openSowingActivityOn', {
                        date: formatPlanningDay(locale, action.suggestedDay),
                      })
                    : t(action.kind === 'add' ? 'planning.addSowingActivityUndated' : 'planning.openSowingActivity')}
                </Button>
              ))}
            </div>
          )}
          {noSuggestedDay && (
            <p>{t(noSuggestedDay === 'noOverlap' ? 'planning.sowingNoOverlap' : 'planning.sowingNoSuggestedDay')}</p>
          )}
          {issue && <p className={warningText}>{t(sowingWindowIssueMessages[issue])}</p>}
        </div>
      ))}
    </section>
  );
}
