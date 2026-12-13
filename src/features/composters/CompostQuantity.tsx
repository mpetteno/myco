import { compostWeightReference } from '@/domain/layout/composter';
import { useI18n } from '@/shared/i18n/I18nProvider';

// Each centimetre of depth over one square metre uses ten litres.
const kilogramsPerLitre = compostWeightReference.kilogramsPerSquareMetre / (compostWeightReference.depthCm * 10);

export function createCompostQuantityFormatter(locale: string) {
  const litresFormat = new Intl.NumberFormat(locale, { style: 'unit', unit: 'liter', maximumFractionDigits: 0 });
  const kgFormat = new Intl.NumberFormat(locale, { style: 'unit', unit: 'kilogram', maximumFractionDigits: 0 });
  return (litres: number) => `${litresFormat.format(litres)} (${kgFormat.format(litres * kilogramsPerLitre)})`;
}

export function CompostWeightBasis() {
  const { t, locale } = useI18n();
  return (
    <p className="text-xs text-stone-600 dark:text-stone-400">
      {t('composter.weightBasis', {
        depth: compostWeightReference.depthCm.toLocaleString(locale),
        weight: compostWeightReference.kilogramsPerSquareMetre.toLocaleString(locale),
      })}
    </p>
  );
}
