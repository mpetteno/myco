import { capacityLitres } from '@/domain/layout/composter';
import type { ComposterShape } from '@/domain/layout/composter';
import { createCompostQuantityFormatter } from '@/features/composters/utils/compostQuantity';
import { useI18n } from '@/shared/i18n/I18nProvider';

import { CompostWeightBasis } from './CompostWeightBasis';

export function ComposterCapacity({ shape }: { shape: ComposterShape }) {
  const { t, locale } = useI18n();
  const formatQuantity = createCompostQuantityFormatter(locale);
  return (
    <div className="space-y-1">
      <p className="text-sm">
        {t('composter.capacity')} · <output>{formatQuantity(capacityLitres(shape))}</output>
      </p>
      <CompostWeightBasis />
    </div>
  );
}
