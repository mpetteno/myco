import { formatMulchEstimate } from '@/domain/layout/mulchEstimate';
import type { MulchTotal } from '@/domain/layout/mulchEstimate';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { mutedText } from '@/shared/ui/classNames';

/** How much of a material the mulch takes, and the layers the amount or the weight leaves out. */
export function MulchTotalAmount({ total }: { total: MulchTotal }) {
  const { t, locale } = useI18n();
  const { layersWithoutDepth, layersWithoutWeight } = total;
  const amount = formatMulchEstimate(total, locale);
  return (
    <>
      {amount && (layersWithoutDepth ? t('mulch.partialEstimate', { quantity: amount }) : amount)}
      {layersWithoutDepth > 0 && (
        <span className={`block text-xs ${mutedText}`}>{t('mulch.missingDepth', { count: layersWithoutDepth })}</span>
      )}
      {layersWithoutWeight > 0 && (
        <span className={`block text-xs ${mutedText}`}>{t('mulch.missingWeight', { count: layersWithoutWeight })}</span>
      )}
    </>
  );
}
