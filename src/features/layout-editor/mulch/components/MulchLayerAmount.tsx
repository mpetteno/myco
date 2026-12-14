import { estimateMulchLayer, formatMulchEstimate } from '@/domain/layout/mulchEstimate';
import type { MulchArea, MulchLayer } from '@/domain/layout/mulchPlan';
import { useI18n } from '@/shared/i18n/I18nProvider';

export function MulchLayerAmount({
  area,
  layer,
}: {
  area: Pick<MulchArea, 'widthCm' | 'lengthCm'>;
  layer: MulchLayer;
}) {
  const { t, locale } = useI18n();
  const estimate = estimateMulchLayer(area, layer);
  if (!estimate) return null;
  return <> · {formatMulchEstimate(estimate, locale) || t('mulch.depthNeeded')}</>;
}
