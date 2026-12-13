import { useI18n } from '../../shared/i18n/I18nProvider';
import { NumberField } from '../../shared/ui/NumberField';

type SpacingFieldsProps = {
  plant: string;
  row: string;
  onPlant: (value: string) => void;
  onRow: (value: string) => void;
  disabled: boolean;
  inherits: boolean;
};

export function SpacingFields({ plant, row, onPlant, onRow, disabled, inherits }: SpacingFieldsProps) {
  const { t } = useI18n();
  return (
    <fieldset disabled={disabled} className="space-y-3">
      <legend className="mb-2 text-sm font-medium">{t('translation.spacing')}</legend>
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
      <p className="text-xs text-stone-600 dark:text-stone-400">
        {inherits ? t('translation.familySpacingHelp') : t('translation.defaultSpacingHelp')}
      </p>
    </fieldset>
  );
}
