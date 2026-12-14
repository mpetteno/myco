import { compostWeightReference } from '@/domain/layout/composter';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Hint } from '@/shared/ui/Hint';
import { LITRES_PER_M2_PER_CM } from '@/shared/units/volume';

const KILOGRAMS_PER_LITRE =
  compostWeightReference.kilogramsPerSquareMetre / (compostWeightReference.depthCm * LITRES_PER_M2_PER_CM);

export function createCompostQuantityFormatter(locale: string): (litres: number) => string {
  const litresFormat = new Intl.NumberFormat(locale, { style: 'unit', unit: 'liter', maximumFractionDigits: 0 });
  const kgFormat = new Intl.NumberFormat(locale, { style: 'unit', unit: 'kilogram', maximumFractionDigits: 0 });
  return (litres: number) => `${litresFormat.format(litres)} (${kgFormat.format(litres * KILOGRAMS_PER_LITRE)})`;
}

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
