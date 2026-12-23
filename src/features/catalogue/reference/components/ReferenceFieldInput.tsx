import { moonPreferenceLabels, moonPreferences } from '@/domain/catalogue/catalogue';
import type { ReferenceField, ReferenceTablesWithCrops, ReferenceRow } from '@/domain/catalogue/referenceTables';
import { MAX_NAME_LENGTH, MAX_NOTES_LENGTH } from '@/domain/fieldLimits';
import { CatalogueLanguageField } from '@/features/catalogue/localization/components/CatalogueLanguageField';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import type { CatalogueLanguageTarget } from '@/features/catalogue/localization/types/catalogueLanguageTarget';
import { referenceFieldChoices } from '@/features/catalogue/reference/utils/referenceFieldChoices';
import type { SharedReferenceTable } from '@/features/catalogue/reference/utils/referenceSections';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { NumberField } from '@/shared/ui/NumberField';
import { SelectField } from '@/shared/ui/SelectField';
import { TextField } from '@/shared/ui/TextField';

type Props = {
  field: ReferenceField;
  table: SharedReferenceTable;
  references: ReferenceTablesWithCrops;
  /** The form's values. */
  values: Record<string, string>;
  /** The entry as last saved, whose translations a text field edits. */
  editedEntry?: ReferenceRow;
  disabled: boolean;
  onChange: (field: ReferenceField, value: string) => void;
};

export function ReferenceFieldInput({
  field,
  table,
  references,
  values,
  editedEntry: savedEntry,
  disabled,
  onChange,
}: Props) {
  const { t } = useI18n();
  const display = useCatalogueText();
  const inputProps = {
    id: `reference-${field.key}`,
    label: t(field.label),
    value: values[field.key],
    required: field.required,
    disabled,
  };
  if (field.key === 'moon_preference')
    return (
      <SelectField {...inputProps} onChange={(event) => onChange(field, event.target.value)}>
        <option value="">{t('catalogue.useCrop')}</option>
        {moonPreferences.map((phase) => (
          <option key={phase} value={phase}>
            {t(moonPreferenceLabels[phase])}
          </option>
        ))}
      </SelectField>
    );
  const choices = referenceFieldChoices(field, { references, t, display });
  if (choices)
    return (
      <SelectField {...inputProps} onChange={(e) => onChange(field, e.target.value)}>
        <option value="">{t(field.required ? 'catalogue.label.choose' : 'catalogue.label.inherit_or_unknown')}</option>
        {choices.map((choice) => (
          <option key={choice.value} value={choice.value}>
            {choice.label}
          </option>
        ))}
      </SelectField>
    );
  if (field.type === 'number')
    return (
      <NumberField
        unit=""
        {...inputProps}
        min={field.min}
        max={field.max}
        step={field.step ?? 'any'}
        onChange={(e) => onChange(field, e.target.value)}
      />
    );
  const languageTarget: CatalogueLanguageTarget = {
    entity: table,
    current: savedEntry,
    field: field.key,
    label: inputProps.label,
    sourceValue: values[field.key],
    disabled,
  };
  return (
    <CatalogueLanguageField target={languageTarget}>
      <TextField
        {...inputProps}
        maxLength={field.key === 'name' ? MAX_NAME_LENGTH : MAX_NOTES_LENGTH}
        onChange={(e) => onChange(field, e.target.value)}
      />
    </CatalogueLanguageField>
  );
}
