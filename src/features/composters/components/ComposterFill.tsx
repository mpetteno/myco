import { useFillReadings } from '@/features/composters/hooks/useFillReadings';
import type { FillOptions } from '@/features/composters/hooks/useFillReadings';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { ErrorText } from '@/shared/ui/ErrorText';
import { FULL_PERCENT } from '@/shared/units/percent';

import { FillHistory } from './FillHistory';
import { FillLevelForm } from './FillLevelForm';

export function ComposterFill(props: FillOptions) {
  const { t, locale } = useI18n();
  const fill = useFillReadings(props);
  const { disabled } = props;
  const { page, percent, loading, saved, conflict, error } = fill;
  const formatLevel = new Intl.NumberFormat(locale, { style: 'percent' });

  return (
    <section className="space-y-3 border-t border-stone-200 pt-4 dark:border-stone-800">
      {page &&
        (props.layout ? (
          <FillLevelForm fill={fill} disabled={disabled} formatLevel={formatLevel} />
        ) : (
          <p className="text-sm">
            {t('composter.filled')} ·{' '}
            {percent === undefined ? t('composter.noReading') : formatLevel.format(percent / FULL_PERCENT)}
          </p>
        ))}
      {loading && (
        <p role="status" className="text-sm">
          {t('composter.loading')}
        </p>
      )}
      {saved && (
        <p role="status" className="text-sm">
          {t('composter.saved')}
        </p>
      )}
      {error && <ErrorText role="alert">{error}</ErrorText>}
      {(conflict || (!page && error)) && (
        <Button type="button" variant="secondary" disabled={loading || disabled} onClick={() => void fill.load()}>
          {t('timeline.refresh')}
        </Button>
      )}
      {page && <FillHistory fill={fill} page={page} formatLevel={formatLevel} />}
    </section>
  );
}
