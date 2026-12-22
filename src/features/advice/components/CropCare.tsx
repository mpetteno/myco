import type { CareReference } from '@/domain/advice/suggestionEngine';
import { plantSelectionKey } from '@/domain/layout/plantingPlan';
import { careGroups, hasCareValue } from '@/features/advice/utils/cropCare';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Disclosure } from '@/shared/ui/Disclosure';

import { CropCareDetails } from './CropCareDetails';

export function CropCare({ care }: { care: readonly CareReference[] }) {
  const { t } = useI18n();
  const display = useCatalogueText();
  const entries = care.filter(
    ({ guidance, reasons }) =>
      reasons.length || careGroups.some(({ keys }) => keys.some((key) => hasCareValue(guidance[key]))),
  );
  const firstCrop = entries[0];
  if (!firstCrop) return null;
  const names = entries.map(({ crop: plant }) => display.plant(plant));
  return (
    <Disclosure
      title={t('planning.careDetails')}
      description={entries.length === 1 ? names[0] : t('planning.careCropCount', { count: entries.length })}
    >
      {entries.length === 1 ? (
        <CropCareDetails {...firstCrop} />
      ) : (
        entries.map((entry, index) => (
          <Disclosure
            key={plantSelectionKey(entry.crop)}
            inline
            title={names[index]}
            className="border-b border-stone-200 last:border-b-0 dark:border-stone-700"
          >
            <CropCareDetails {...entry} />
          </Disclosure>
        ))
      )}
    </Disclosure>
  );
}
