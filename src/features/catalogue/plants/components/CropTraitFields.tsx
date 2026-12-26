import { MAX_SCIENTIFIC_NAME_LENGTH, moonPreferenceLabels, moonPreferences } from '@/domain/catalogue/catalogue';
import type { PlantCatalogue } from '@/domain/catalogue/catalogue';
import type { PlantEntryFields } from '@/features/catalogue/plants/utils/plantEntryFields';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { SelectField } from '@/shared/ui/SelectField';
import { TextField } from '@/shared/ui/TextField';

import { FormatListField } from './FormatListField';

type Props = {
  fields: PlantEntryFields;
  /** The catalogue whose formats are offered while typing one. */
  catalogue: PlantCatalogue;
  disabled: boolean;
  onChange: (change: Partial<PlantEntryFields>) => void;
};

export function CropTraitFields({ fields, catalogue, disabled, onChange }: Props) {
  const { t } = useI18n();
  return (
    <>
      <TextField
        id="crop-scientific-name"
        label={t('catalogue.scientificName')}
        maxLength={MAX_SCIENTIFIC_NAME_LENGTH}
        value={fields.scientificName}
        disabled={disabled}
        onChange={(event) => onChange({ scientificName: event.target.value })}
      />
      <label className="flex min-h-11 items-center gap-2">
        <input
          type="checkbox"
          checked={fields.livingMulchEnabled}
          disabled={disabled}
          onChange={(event) => onChange({ livingMulchEnabled: event.target.checked })}
        />
        {t('catalogue.livingEligible')}
      </label>
      <SelectField
        id="crop-moon-preference"
        label={t('planning.moonPreference')}
        value={fields.moonPreference}
        disabled={disabled}
        values={moonPreferences}
        onChoose={(moonPreference) => onChange({ moonPreference })}
      >
        {moonPreferences.map((value) => (
          <option key={value} value={value}>
            {t(moonPreferenceLabels[value])}
          </option>
        ))}
      </SelectField>
      <FormatListField
        id="crop-formats"
        label={t('catalogue.label.formats')}
        value={fields.formats}
        catalogue={catalogue}
        disabled={disabled}
        onChange={(formats) => onChange({ formats })}
      />
    </>
  );
}
