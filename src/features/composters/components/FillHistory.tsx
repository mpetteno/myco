import type { ComposterReadings } from '@/features/composters/hooks/useComposterReadings';
import type { FillPage } from '@/features/composters/types/composterReadings';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { FULL_PERCENT } from '@/shared/units/percent';

type Props = { fill: ComposterReadings; page: FillPage; formatLevel: Intl.NumberFormat };

export function FillHistory({ fill, page, formatLevel }: Props) {
  const { t, locale } = useI18n();
  const formatDate = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' });

  return (
    <div className="space-y-2">
      <h3 className="text-sm font-semibold">{t('composter.history')}</h3>
      {page.readings.length ? (
        <ul className="space-y-1 text-sm">
          {page.readings.map((reading) => (
            <li key={reading.id} className="flex flex-wrap justify-between gap-x-2">
              <time dateTime={reading.recordedAt}>{formatDate.format(new Date(reading.recordedAt))}</time>
              <span>{formatLevel.format(reading.percent / FULL_PERCENT)}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm">{t('composter.noReadings')}</p>
      )}
      {page.hasMore && (
        <Button
          type="button"
          variant="secondary"
          disabled={fill.loading || fill.saving || fill.conflict}
          onClick={() => void fill.load(true)}
        >
          {t('composter.loadMore')}
        </Button>
      )}
    </div>
  );
}
