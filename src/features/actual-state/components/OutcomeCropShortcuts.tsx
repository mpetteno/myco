import type { PlantPicking } from '@/features/actual-state/hooks/usePlantPicking';
import { useCatalogueText } from '@/features/catalogue/localization/components/CatalogueTranslationsProvider';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { SelectField } from '@/shared/ui/SelectField';

type Props = { picking: PlantPicking; disabled?: boolean };

export function OutcomeCropShortcuts({ picking, disabled }: Props) {
  const { t } = useI18n();
  const display = useCatalogueText();
  const { crops, selectedCrop, selectedCropKey, positionSet, setPositions } = picking;
  return (
    <>
      <SelectField
        id="bed-selection-crop"
        label={t('editor.crop')}
        value={selectedCrop ? selectedCropKey : ''}
        disabled={disabled}
        onChange={(event) => picking.setSelectedCropKey(event.target.value)}
      >
        <option value="">{t('editor.chooseCrop')}</option>
        {[...crops].map(([key, { crop: plant }]) => (
          <option key={key} value={key}>
            {display.plant(plant)}
          </option>
        ))}
      </SelectField>
      <Button
        type="button"
        variant="secondary"
        className="px-2!"
        disabled={disabled || !selectedCrop || selectedCrop.positions.every((id) => positionSet.has(id))}
        onClick={() =>
          selectedCrop && setPositions((previous) => [...new Set([...previous, ...selectedCrop.positions])])
        }
      >
        {t('plants.selectCrop')}
      </Button>
      <Button
        type="button"
        variant="secondary"
        className="px-2!"
        disabled={disabled || !selectedCrop?.positions.some((id) => positionSet.has(id))}
        onClick={() => {
          if (!selectedCrop) return;
          const cropPositions = new Set(selectedCrop.positions);
          setPositions((previous) => previous.filter((id) => !cropPositions.has(id)));
        }}
      >
        {t('plants.deselectCrop')}
      </Button>
    </>
  );
}
