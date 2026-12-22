import type { Composter } from '@/domain/layout/composter';
import { capacityLitres, COVERAGE_CAPACITY_FRACTION, DEFAULT_COMPOST_DEPTH_CM } from '@/domain/layout/composter';
import { CompostWeightBasis } from '@/features/composters/components/CompostWeightBasis';
import { createCompostQuantityFormatter } from '@/features/composters/utils/compostQuantity';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { summaryBox } from '@/shared/ui/classNames';
import { Hint } from '@/shared/ui/Hint';
import { CM3_PER_LITRE } from '@/shared/units/volume';

type Props = { occupiedAreaCm2: number; composters: readonly Composter[] | undefined };

/** The compost the garden's beds need, what its composters make, and the shortfall. */
export function CompostSummary({ occupiedAreaCm2, composters }: Props) {
  const { t, locale } = useI18n();
  const neededLitres = (occupiedAreaCm2 * DEFAULT_COMPOST_DEPTH_CM) / CM3_PER_LITRE;
  const estimatedLitres =
    (composters ?? []).reduce((total, composter) => total + capacityLitres(composter), 0) * COVERAGE_CAPACITY_FRACTION;
  const shortfallLitres = neededLitres - estimatedLitres;
  const additionalLitres = shortfallLitres > Number.EPSILON * neededLitres ? shortfallLitres : 0;
  const formatQuantity = createCompostQuantityFormatter(locale);
  return (
    <section aria-label={t('composter.summary')} className="space-y-2">
      <h3 className="font-semibold">{t('composter.summary')}</h3>
      <dl className={summaryBox}>
        <div className="flex justify-between gap-3">
          <dt>{t('composter.summaryRequired', { depth: DEFAULT_COMPOST_DEPTH_CM.toLocaleString(locale) })}</dt>
          <dd className="shrink-0 text-right tabular-nums">{formatQuantity(neededLitres)}</dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt>{t('composter.summaryOutput')}</dt>
          <dd className="shrink-0 text-right tabular-nums">{formatQuantity(estimatedLitres)}</dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt>{t('composter.summaryShortfall')}</dt>
          <dd className="shrink-0 text-right tabular-nums">{formatQuantity(additionalLitres)}</dd>
        </div>
      </dl>
      <Hint>
        {t('composter.summaryBasis', {
          percent: COVERAGE_CAPACITY_FRACTION.toLocaleString(locale, { style: 'percent' }),
        })}
      </Hint>
      <CompostWeightBasis />
    </section>
  );
}
