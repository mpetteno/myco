import { MAX_SCIENTIFIC_NAME_LENGTH, moonPreferenceLabels, moonPreferences } from '@/domain/catalogue/catalogue';
import { isTranslatableCatalogueField } from '@/domain/catalogue/catalogueTranslation';
import { DEFAULT_SEEDBED_SURVIVAL } from '@/domain/catalogue/cropGuidance';
import { seedbedSurvivalKey } from '@/domain/catalogue/referenceModel';
import type { Field, ReferenceTablesWithCrops, ReferenceRow } from '@/domain/catalogue/referenceModel';
import { MAX_NAME_LENGTH } from '@/domain/fieldLimits';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import type { CropEditorView } from '@/features/catalogue/plants/types/cropEditorScope';
import type { EditorRow } from '@/features/catalogue/plants/utils/cropEditor';
import { formText } from '@/features/catalogue/plants/utils/cropEditor';
import { referenceText } from '@/features/catalogue/reference/utils/referenceText';
import { referencedRows } from '@/features/catalogue/utils/catalogueColumns';
import type { Translator } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { useFieldPrefix } from '@/shared/ui/FieldScope';
import { NumberField } from '@/shared/ui/NumberField';
import { SelectField } from '@/shared/ui/SelectField';

import { CropTextField } from './CropTextField';

// How a choice field names its options.
type ChoiceLabels = {
  readonly t: Translator;
  readonly text: (value: string) => string;
  readonly referenceName: (row: ReferenceRow, table: NonNullable<Field['reference']>) => string;
};

// What a field's empty first option says: a cultivar's inherited value, unknown, or choose.
type EmptyChoice = {
  readonly t: Translator;
  readonly cultivarId: string | undefined;
  readonly inherited: unknown;
  readonly inheritedLabel: string;
};

type Props = {
  spec: Field;
  values: Record<string, string>;
  onChange: (key: string, value: string) => void;
  /** `details`, `care`, or the key of the draft row the field belongs to. */
  prefix: string;
  /** What the field inherits when left empty, if anything. */
  inherited?: unknown;
  editor: CropEditorView;
};

export function CropField({ spec, values, onChange, prefix, inherited, editor }: Props) {
  const { t } = useI18n();
  const display = useCatalogueText();
  const fieldPrefix = useFieldPrefix();
  const { admin, locked, cultivarId, data, care, baseCare } = editor;
  const text = (value: string) => referenceText(t, value);
  const { draftRow, ownRow, sourceRow, entity } = fieldSource(editor, prefix);
  const original = values[spec.key] ?? '';
  const value =
    !admin && sourceRow && entity && isTranslatableCatalogueField(entity, spec.key) && (ownRow || draftRow?.source)
      ? display.field(entity, { id: sourceRow.id, version: sourceRow.version }, spec.key, original)
      : original;
  const field = {
    id: `${fieldPrefix}${prefix}-${spec.key}`,
    label: t(spec.label),
    value,
    required: spec.required,
    disabled: !admin || locked,
  };
  const change = (next: string) => onChange(spec.key, next);
  const inheritedLabel = inheritedText(t, text, inherited);
  const choices = fieldChoices(spec, data, {
    t,
    text,
    referenceName: (row, table) => display.field(table, { id: row.id }, 'name', String(row.name)),
  });
  if (choices) {
    const empty = emptyChoice(spec, { t, cultivarId, inherited, inheritedLabel });
    return (
      <SelectField {...field} onChange={(event) => change(event.target.value)}>
        {empty !== undefined && <option value="">{empty}</option>}
        {choices.map((item) => (
          <option key={item.value} value={item.value}>
            {item.label}
          </option>
        ))}
      </SelectField>
    );
  }
  const placeholder = fieldPlaceholder(t, spec, inherited, inheritedLabel);
  if (spec.type === 'number')
    return (
      <NumberField
        {...field}
        unit=""
        min={spec.min}
        max={spec.max}
        step={spec.step ?? 'any'}
        placeholder={placeholder}
        onChange={(e) => change(e.target.value)}
      />
    );
  // A cultivar with no watering notes of its own shows the crop's, in the reader's language.
  const inheritedWatering =
    spec.key === 'watering_notes' && cultivarId && !original && care.original?.watering_notes == null
      ? baseCare
      : undefined;
  const languageRow: ReferenceRow | undefined = inheritedWatering ?? sourceRow;
  const editsOriginal = admin && !!ownRow && !inheritedWatering;
  const language = {
    entity: entity ?? '',
    current: languageRow,
    field: spec.key,
    label: field.label,
    sourceValue: editsOriginal ? original : formText(languageRow?.[spec.key] ?? original),
    disabled: locked,
    readOnly: !editsOriginal,
  };
  return (
    <CropTextField
      field={field}
      language={language}
      multiline={spec.key.includes('notes')}
      showPreview={admin && !!draftRow?.source}
      placeholder={placeholder}
      maxLength={spec.key === 'name' ? MAX_NAME_LENGTH : MAX_SCIENTIFIC_NAME_LENGTH}
      onChange={change}
    />
  );
}

// The saved rows behind a field: the entry's own row, the row it inherits, and their table.
function fieldSource({ draft, owner, cultivarId, baseCare }: CropEditorView, prefix: string) {
  const draftRow: EditorRow | undefined = draft.rows.find((row) => row.key === prefix);
  const ownRow = prefix === 'details' ? owner : draftRow?.original;
  const sourceRow = ownRow ?? draftRow?.source ?? (prefix === 'care' ? baseCare : undefined);
  return { draftRow, ownRow, sourceRow, entity: fieldEntity(prefix, cultivarId, draftRow) };
}

function fieldEntity(prefix: string, cultivarId: string | undefined, draftRow: EditorRow | undefined) {
  if (prefix !== 'details') return draftRow?.table;
  return cultivarId ? 'plant_cultivars' : 'crops';
}

// The options of a choice field: the moon's phases, the field's own values, a reference table's
// rows, or yes and no.
function fieldChoices(spec: Field, data: ReferenceTablesWithCrops, { t, text, referenceName }: ChoiceLabels) {
  if (spec.key === 'moon_preference')
    return moonPreferences.map((phase) => ({ value: phase, label: t(moonPreferenceLabels[phase]) }));
  let choices = spec.choices?.map((value) => ({ value, label: text(value) }));
  const table = spec.reference;
  if (table) choices = referencedRows(data, table).map((row) => ({ value: row.id, label: referenceName(row, table) }));
  if (spec.type === 'boolean')
    choices = [
      { value: 'true', label: t('catalogue.label.yes') },
      { value: 'false', label: t('catalogue.label.no') },
    ];
  return choices;
}

// The empty first option of a choice field, when it has one. A cultivar's moon preference may
// take the crop's; a field that names another table, or that may stay empty, starts empty.
function emptyChoice(spec: Field, { t, cultivarId, inherited, inheritedLabel }: EmptyChoice): string | undefined {
  if (spec.key === 'moon_preference') {
    const phase = inherited === 'waxing' || inherited === 'waning' ? inherited : 'any';
    return cultivarId ? t('planning.inheritMoon', { phase: t(moonPreferenceLabels[phase]) }) : undefined;
  }
  if (spec.required && !spec.reference) return undefined;
  if (spec.required) return t('catalogue.label.choose');
  return cultivarId ? `${t('catalogue.useCrop')}: ${inheritedLabel}` : t('catalogue.label.unknown');
}

// An inherited value in words: yes or no, a reference value's name, or unknown when there is none.
function inheritedText(t: Translator, text: (value: string) => string, inherited: unknown): string {
  if (inherited === '') return '';
  if (inherited == null) return t('catalogue.label.unknown');
  if (typeof inherited === 'boolean') return t(inherited ? 'catalogue.label.yes' : 'catalogue.label.no');
  return text(formText(inherited));
}

// What an empty field shows: the inherited value, or the seedbed survival default.
function fieldPlaceholder(t: Translator, spec: Field, inherited: unknown, inheritedLabel: string): string {
  if (inherited != null && inherited !== '') return `${t('catalogue.inherited')}: ${inheritedLabel}`;
  return spec.key === seedbedSurvivalKey
    ? t('planning.seedbedSurvivalDefault', { rate: DEFAULT_SEEDBED_SURVIVAL })
    : '';
}
