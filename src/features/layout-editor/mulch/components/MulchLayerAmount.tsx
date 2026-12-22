import type { GardenDimensions } from '@/domain/layout/garden';
import { estimateMulchLayer, formatMulchEstimate } from '@/domain/layout/mulchEstimate';
import type { MulchLayer } from '@/domain/layout/mulchPlan';
import { useI18n } from '@/shared/i18n/I18nProvider';

export function MulchLayerAmount({ area, layer }: { area: GardenDimensions; layer: MulchLayer }) {
  const { t, locale } = useI18n();
  const estimate = estimateMulchLayer(area, layer);
  if (!estimate) return null;
  return <> · {formatMulchEstimate(estimate, locale) || t('mulch.depthNeeded')}</>;
}
