import type { PlanArea } from '@/domain/layout/areaPlan';
import { totalMulchEstimates } from '@/domain/layout/mulchEstimate';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { useMaterialLooks } from '@/features/catalogue/mulch-materials/hooks/useMaterialLooks';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { summaryBox } from '@/shared/ui/classNames';
import { Hint } from '@/shared/ui/Hint';

import { MulchTotalAmount } from './MulchTotalAmount';

/** How much material the mulch of the areas takes, by type. */
export function MulchEstimateSummary({ areas }: { areas: readonly PlanArea[] }) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const looks = useMaterialLooks({ enabled: areas.some(({ mulch }) => mulch.length > 0) });
  const totals = totalMulchEstimates(areas, looks)
    .map((total) => ({ ...total, name: display.material(total.material) }))
    .sort((a, b) => a.name.localeCompare(b.name, locale) || a.unit.localeCompare(b.unit));
  if (!totals.length) return null;
  return (
    <section aria-label={t('mulch.quantities')} className="space-y-2">
      <h3 className="font-semibold">{t('mulch.quantities')}</h3>
      <dl className={summaryBox}>
        {totals.map((total) => (
          <div key={total.key} className="flex flex-wrap justify-between gap-x-3">
            <dt className="min-w-0 break-words">{total.name}</dt>
            <dd className="tabular-nums">
              <MulchTotalAmount total={total} />
            </dd>
          </div>
        ))}
      </dl>
      <Hint>{t('mulch.basis')}</Hint>
    </section>
  );
}
