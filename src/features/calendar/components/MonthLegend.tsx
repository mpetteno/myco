import { useI18n } from '@/shared/i18n/I18nProvider';
import { Hint } from '@/shared/ui/Hint';

/** The legend of a grid that shows work: what the colours of the dots mean, and the harvest mark when days carry it. */
export function MonthLegend({ harvest = false }: { harvest?: boolean }) {
  const { t } = useI18n();
  return (
    <>
      <Hint>{t('timeline.legend')}</Hint>
      {harvest && (
        <Hint>
          <span className="text-violet-700 dark:text-violet-300" aria-hidden="true">
            ◆{' '}
          </span>
          {t('harvest.title')}
        </Hint>
      )}
    </>
  );
}
