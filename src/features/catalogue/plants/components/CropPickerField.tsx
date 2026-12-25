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
import { CultivarField } from './CultivarField';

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
 * Picks a crop and, in a second field, one of its cultivars if wanted. The crop is found by its name
 * or its family's, from a list under the field or, on a phone, from one that fills the screen. Either
 * field hands back the crop with its cultivar.
 */
export function CropPickerField({ catalogue, crop, onCrop, idPrefix = 'planting', error }: CropPickerFieldProps) {
  const { t } = useI18n();
  const display = useCatalogueText();
  const phoneLayout = usePhoneLayout();
  const Picker = phoneLayout ? CropPage : CropComboBox;
  const pick = (key: string) => {
    const next = snapshotFromPickerKey(key, catalogue);
    if (next) onCrop(next);
  };
  return (
    <div className="space-y-3">
      <Picker
        id={`${idPrefix}-crop`}
        catalogue={catalogue}
        shown={chosenCropText(crop, catalogue, display, t)}
        chosen={crop?.id ?? ''}
        error={error}
        // The crop already planted, chosen again, keeps its cultivar.
        onPick={(cropId) => pick(selectionKey(cropId, cropId === crop?.id ? crop.cultivarId : undefined))}
      />
      {!catalogue.crops.length && <Hint size="sm">{t('planting.noCrops')}</Hint>}
      <CultivarField
        id={`${idPrefix}-cultivar`}
        catalogue={catalogue}
        crop={crop}
        onPick={(cultivarId) => pick(selectionKey(crop?.id ?? '', cultivarId))}
      />
    </div>
  );
}

const selectionKey = (cropId: string, cultivarId: string | undefined) =>
  cultivarId ? pickerKey('cultivar', cultivarId) : pickerKey('crop', cropId);
