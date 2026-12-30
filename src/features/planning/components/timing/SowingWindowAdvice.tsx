import { sowingWindowIssueMessages, sowingWindowKey } from '@/domain/activities/transplantReadiness';
import type { SowingWindow } from '@/domain/activities/transplantReadiness';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { warningText } from '@/shared/ui/classNames';
import { formatDay, formatDayRange } from '@/shared/units/days';

type Props = { windows: readonly SowingWindow[] };

/** When to sow in the seedbed for each transplant a sowing feeds: the transplant's day, the window that fits it, or why none does. */
export function SowingWindowAdvice({ windows }: Props) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  return (
    <section
      aria-label={t('planning.sowingWindowAdvice')}
      className="space-y-3 rounded-lg bg-stone-100 p-3 text-sm dark:bg-stone-800"
    >
      {windows.map(({ crop, transplantDate, window, issue }) => (
        <div key={sowingWindowKey({ crop, transplantDate })} className="space-y-1">
          <p className="font-medium">{display.crop(crop)}</p>
          <p>{t('planning.linkedTransplantDate', { date: formatDay(transplantDate, locale) })}</p>
          {window && (
            <p>{t('planning.estimatedSowingWindow', { range: formatDayRange(window.start, window.end, locale) })}</p>
          )}
          {issue && <p className={warningText}>{t(sowingWindowIssueMessages[issue])}</p>}
        </div>
      ))}
    </section>
  );
}
