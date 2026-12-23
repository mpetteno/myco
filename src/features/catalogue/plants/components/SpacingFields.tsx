import { useI18n } from '@/shared/i18n/I18nProvider';
import { Hint } from '@/shared/ui/Hint';
import { NumberField } from '@/shared/ui/NumberField';

type SpacingFieldsProps = {
  plantSpacingCm: string;
  rowSpacingCm: string;
  onPlantSpacing: (value: string) => void;
  onRowSpacing: (value: string) => void;
  disabled: boolean;
  inherits: boolean;
};

export function SpacingFields({
  plantSpacingCm: plant,
  rowSpacingCm: row,
  onPlantSpacing: onPlant,
  onRowSpacing: onRow,
  disabled,
  inherits,
}: SpacingFieldsProps) {
  const { t } = useI18n();
  return (
    <fieldset disabled={disabled} className="space-y-3">
      <legend className="mb-2 text-sm font-medium">{t('catalogue.recommendedSpacing')}</legend>
      <NumberField
        id="catalogue-plant-spacing"
        label={t('editor.betweenPlants')}
        min={0}
        step="any"
        value={plant}
        onChange={(event) => onPlant(event.target.value)}
      />
      <NumberField
        id="catalogue-row-spacing"
        label={t('editor.betweenRows')}
        min={0}
        step="any"
        value={row}
        onChange={(event) => onRow(event.target.value)}
      />
      <Hint>{inherits ? t('catalogue.familySpacingHelp') : t('catalogue.defaultSpacingHelp')}</Hint>
    </fieldset>
  );
}
