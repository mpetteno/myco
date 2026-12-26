import { moonPreferenceLabels, moonPreferences } from '@/domain/catalogue/catalogue';
import { formatsText, textFormats } from '@/domain/catalogue/formats';
import { MAX_CALENDAR_CODE_LENGTH } from '@/domain/catalogue/referenceTables';
import type { ReferenceField, ReferenceTablesWithCrops, ReferenceRow } from '@/domain/catalogue/referenceTables';
import { MAX_NAME_LENGTH, MAX_NOTES_LENGTH } from '@/domain/fieldLimits';
import { CatalogueLanguageField } from '@/features/catalogue/localization/components/CatalogueLanguageField';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import type { CatalogueLanguageTarget } from '@/features/catalogue/localization/types/catalogueLanguageTarget';
import { FormatListField } from '@/features/catalogue/plants/components/FormatListField';
import { referenceFieldChoices } from '@/features/catalogue/reference/utils/referenceFieldChoices';
import type { SharedReferenceTable } from '@/features/catalogue/reference/utils/referenceSections';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { NumberField } from '@/shared/ui/NumberField';
import { SelectField } from '@/shared/ui/SelectField';
import { TextAreaField } from '@/shared/ui/TextAreaField';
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
  /** What is wrong with the value. */
  error?: string;
  onChange: (field: ReferenceField, value: string) => void;
};

export function ReferenceFieldInput({
  field,
  table,
  references,
  values,
  editedEntry: savedEntry,
  disabled,
  error,
  onChange,
}: Props) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const inputProps = {
    id: `reference-${field.key}`,
    label: t(field.label),
    value: values[field.key],
    required: field.required,
    disabled,
  };
  if (field.type === 'list')
    return (
      <FormatListField
        id={inputProps.id}
        label={inputProps.label}
        value={textFormats(values[field.key])}
        catalogue={references.plantCatalogue}
        // A cultivar with no formats of its own offers those of the crop chosen.
        inherited={references.plantCatalogue.crops.find((crop) => crop.id === values.crop_id)?.formats}
        disabled={disabled}
        onChange={(formats) => onChange(field, formatsText(formats))}
      />
    );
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
  const choices = referenceFieldChoices(field, { references, t, locale, display });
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
  if (field.key === 'notes')
    return (
      <CatalogueLanguageField target={languageTarget}>
        <TextAreaField {...inputProps} maxLength={MAX_NOTES_LENGTH} onChange={(e) => onChange(field, e.target.value)} />
      </CatalogueLanguageField>
    );
  // The other fields typed in are names and a calendar's code.
  const code = field.key === 'code';
  return (
    <CatalogueLanguageField target={languageTarget}>
      <TextField
        {...inputProps}
        hint={code && !error ? t('catalogue.codeHint') : undefined}
        error={error}
        maxLength={code ? MAX_CALENDAR_CODE_LENGTH : MAX_NAME_LENGTH}
        onChange={(e) => onChange(field, e.target.value)}
      />
    </CatalogueLanguageField>
  );
}
