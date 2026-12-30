import type { SizeCm } from '@/domain/layout/garden';
import { estimateMulchLayer, formatMulchEstimate } from '@/domain/layout/mulchEstimate';
import type { MulchLayer } from '@/domain/layout/mulchPlan';
import { useMaterialLooks } from '@/features/catalogue/mulch-materials/hooks/useMaterialLooks';
import { useI18n } from '@/shared/i18n/I18nProvider';

/** How much material a layer takes over its area, after the layer's name; nothing for a living mulch. */
export function MulchLayerAmount({ area, layer }: { area: SizeCm; layer: MulchLayer }) {
  const { t, locale } = useI18n();
  const looks = useMaterialLooks();
  const estimate = estimateMulchLayer(area, layer, looks);
  if (!estimate) return null;
  return <> · {formatMulchEstimate(estimate, locale) || t('mulch.depthNeeded')}</>;
}
