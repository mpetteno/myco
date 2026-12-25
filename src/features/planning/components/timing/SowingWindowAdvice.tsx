import { sowingWindowIssueMessages } from '@/domain/activities/transplantReadiness';
import type { SowingWindow } from '@/domain/activities/transplantReadiness';
import { cropSelectionKey } from '@/domain/layout/cropSnapshot';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { warningText } from '@/shared/ui/classNames';
import { formatDay, formatDayRange } from '@/shared/units/days';

export type SowingWindowPreview = Omit<SowingWindow, 'transplantDate'> & {
  transplantDate?: string;
  suggestedDay?: string;
  noSuggestedDay?: 'noOverlap' | 'calendar';
};

export function SowingWindowAdvice({
  windows,
  showTransplantDate = false,
}: {
  windows: readonly SowingWindowPreview[];
  showTransplantDate?: boolean;
}) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  return (
    <section
      aria-label={t('planning.sowingWindowAdvice')}
      className="space-y-3 rounded-lg bg-stone-100 p-3 text-sm dark:bg-stone-800"
    >
      {windows.map(({ crop, transplantDate, window, issue, suggestedDay, noSuggestedDay }) => (
        <div key={JSON.stringify([cropSelectionKey(crop), transplantDate])} className="space-y-1">
          <p className="font-medium">{display.crop(crop)}</p>
          {showTransplantDate && transplantDate && (
            <p>{t('planning.linkedTransplantDate', { date: formatDay(transplantDate, locale) })}</p>
          )}
          {window && (
            <p>{t('planning.estimatedSowingWindow', { range: formatDayRange(window.start, window.end, locale) })}</p>
          )}
          {suggestedDay && (
            <p className="font-medium">
              {t('planning.suggestedSowingDate', { date: formatDay(suggestedDay, locale) })}
            </p>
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
