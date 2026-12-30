import type { ReactNode } from 'react';

import { mulchLookLabels } from '@/domain/catalogue/mulchCatalogue';
import type { MulchCatalogue, MulchType } from '@/domain/catalogue/mulchCatalogue';
import { mulchEstimateSettings } from '@/domain/layout/mulchEstimate';
import { EntryReading } from '@/features/catalogue/components/EntryReading';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { formatLength } from '@/shared/units/length';

type Props = { catalogue: MulchCatalogue; material: MulchType; onBack: () => void; navigation: ReactNode };

/** A mulch material's page for a person who may only read the catalogue. */
export function MulchTypeReading({ catalogue, material, onBack, navigation }: Props) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const category = catalogue.categories?.find((item) => item.id === material.categoryId);
  const settings = mulchEstimateSettings(material);
  const depthCm = settings?.defaultDepthCm;
  return (
    <EntryReading
      title={display.material(material, { captured: false })}
      onBack={onBack}
      navigation={navigation}
      values={[
        { label: t('catalogue.category'), value: category ? display.name('mulch_categories', category) : '' },
        { label: t('mulch.look'), value: material.look ? t(mulchLookLabels[material.look]) : '' },
        {
          label: t('mulch.estimateType'),
          value: settings ? t(settings.estimateMode === 'sheet' ? 'mulch.sheet' : 'mulch.bulk') : '',
        },
        {
          label: t('mulch.defaultDepth'),
          value: depthCm === undefined ? '' : formatLength(depthCm, locale),
        },
        {
          label: t('catalogue.label.notes'),
          value: display.field('mulch_types', { id: material.id }, 'notes', material.notes),
          wide: true,
        },
      ]}
    />
  );
}
