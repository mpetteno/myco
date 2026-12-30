import { compostWeightReference } from '@/domain/layout/composter';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Hint } from '@/shared/ui/Hint';

export function CompostWeightBasis() {
  const { t, locale } = useI18n();
  return (
    <Hint>
      {t('composter.weightBasis', {
        depth: compostWeightReference.depthCm.toLocaleString(locale),
        weight: compostWeightReference.kilogramsPerSquareMetre.toLocaleString(locale),
      })}
    </Hint>
  );
}
