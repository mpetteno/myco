import type { PlantCatalogue } from '@/domain/catalogue/catalogue';
import type { CropSnapshot } from '@/domain/layout/cropSnapshot';
import { pickerKey, snapshotFromPickerKey } from '@/domain/layout/pickerKey';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { chosenCropText } from '@/features/catalogue/plants/utils/cropChoices';
import type { ChosenCrop } from '@/features/catalogue/plants/utils/cropChoices';
import { usePhoneLayout } from '@/shared/hooks/usePhoneLayout';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Hint } from '@/shared/ui/Hint';

import { CropComboBox } from './CropComboBox';
import { CropPage } from './CropPage';

type CropPickerFieldProps = {
  catalogue: PlantCatalogue;
  /** The crop planted; without one the field asks for it. */
  crop?: ChosenCrop;
  onCrop: (crop: CropSnapshot) => void;
  idPrefix?: string;
  /** What is wrong with the crop. */
  error?: string;
};

/**
 * Picks a crop or one of its cultivars in one field, by the name of either or of the family: from a
 * list under the field or, on a phone, from one that fills the screen. It hands back the crop.
 */
export function CropPickerField({ catalogue, crop, onCrop, idPrefix = 'planting', error }: CropPickerFieldProps) {
  const { t } = useI18n();
  const display = useCatalogueText();
  const phoneLayout = usePhoneLayout();
  const Picker = phoneLayout ? CropPage : CropComboBox;
  return (
    <div className="space-y-2">
      <Picker
        id={`${idPrefix}-crop`}
        catalogue={catalogue}
        shown={chosenCropText(crop, catalogue, display, t)}
        chosen={crop?.cultivarId ? pickerKey('cultivar', crop.cultivarId) : (crop?.id ?? '')}
        chosenCrop={crop?.id ?? ''}
        error={error}
        onPick={(key) => {
          const next = snapshotFromPickerKey(key, catalogue);
          if (next) onCrop(next);
        }}
      />
      {!catalogue.crops.length && <Hint size="sm">{t('planting.noCrops')}</Hint>}
    </div>
  );
}
