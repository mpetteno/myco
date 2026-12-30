import { formatMulchEstimate } from '@/domain/layout/mulchEstimate';
import type { MulchLayerEstimate } from '@/domain/layout/mulchEstimate';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Hint } from '@/shared/ui/Hint';

/** How much material a layer needs, on one area or on several, or what is missing to work it out. */
export function MulchAmount({ estimate }: { estimate: MulchLayerEstimate }) {
  const { t, locale } = useI18n();
  return (
    <div aria-live="polite" className="space-y-1 text-sm">
      <p>
        {estimate.quantity === null
          ? t('mulch.depthNeeded')
          : t('mulch.estimate', { quantity: formatMulchEstimate(estimate, locale) })}
      </p>
      {estimate.quantity !== null && estimate.weightKg === null && <Hint>{t('mulch.weightNeeded')}</Hint>}
    </div>
  );
}
