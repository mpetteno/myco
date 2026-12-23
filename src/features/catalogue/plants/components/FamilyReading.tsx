import type { ReactNode } from 'react';

import type { PlantFamily } from '@/domain/catalogue/catalogue';
import { EntryReading } from '@/features/catalogue/components/EntryReading';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { formatLength } from '@/shared/units/length';

type Props = { family: PlantFamily; onBack: () => void; navigation: ReactNode };

/** A family's page for a person who may only read the catalogue. */
export function FamilyReading({ family, onBack, navigation }: Props) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const spacing = (cm: number | null | undefined) => (cm == null ? '' : formatLength(cm, locale));
  return (
    <EntryReading
      title={display.name('plant_families', family)}
      onBack={onBack}
      navigation={navigation}
      values={[
        { label: t('editor.betweenPlants'), value: spacing(family.plantSpacingCm) },
        { label: t('editor.betweenRows'), value: spacing(family.rowSpacingCm) },
        {
          label: t('catalogue.label.notes'),
          value: display.field('plant_families', { id: family.id }, 'notes', family.notes),
          wide: true,
        },
      ]}
    />
  );
}
