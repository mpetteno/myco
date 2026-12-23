import type { PlantOutcomeRecording } from '@/features/actual-state/hooks/usePlantOutcome';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { SelectField } from '@/shared/ui/SelectField';

type Props = { outcome: PlantOutcomeRecording; disabled?: boolean };

/** Picks or drops every plant of one crop of the picked area. */
export function OutcomeCropShortcuts({ outcome, disabled }: Props) {
  const { t } = useI18n();
  const display = useCatalogueText();
  const { crops, selectedCrop, cropKey, positionSet } = outcome;
  return (
    <>
      <SelectField
        id="bed-selection-crop"
        label={t('editor.crop')}
        value={selectedCrop ? cropKey : ''}
        disabled={disabled}
        onChange={(event) => outcome.chooseCrop(event.target.value)}
      >
        <option value="">{t('editor.chooseCrop')}</option>
        {[...crops].map(([key, { crop }]) => (
          <option key={key} value={key}>
            {display.crop(crop)}
          </option>
        ))}
      </SelectField>
      <Button
        type="button"
        variant="secondary"
        className="px-2!"
        disabled={disabled || !selectedCrop || selectedCrop.positions.every((id) => positionSet.has(id))}
        onClick={() => selectedCrop && outcome.addPositions(selectedCrop.positions)}
      >
        {t('plants.selectCrop')}
      </Button>
      <Button
        type="button"
        variant="secondary"
        className="px-2!"
        disabled={disabled || !selectedCrop?.positions.some((id) => positionSet.has(id))}
        onClick={() => selectedCrop && outcome.removePositions(selectedCrop.positions)}
      >
        {t('plants.deselectCrop')}
      </Button>
    </>
  );
}
