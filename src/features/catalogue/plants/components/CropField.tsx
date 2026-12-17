import { MAX_SCIENTIFIC_NAME_LENGTH } from '@/domain/catalogue/catalogue';
import { isTranslatableCatalogueField } from '@/domain/catalogue/catalogueTranslation';
import type { Field, ReferenceData, ReferenceRow } from '@/domain/catalogue/referenceModel';
import { MAX_NAME_LENGTH } from '@/domain/fieldLimits';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import type { CropEditorView } from '@/features/catalogue/plants/types/cropEditorScope';
import type { EditorRow } from '@/features/catalogue/plants/utils/cropEditor';
import { formText } from '@/features/catalogue/plants/utils/cropEditor';
import { fieldPlaceholder, inheritedText } from '@/features/catalogue/plants/utils/cropFieldText';
import { referenceText } from '@/features/catalogue/reference/utils/referenceText';
import { referencedRows } from '@/features/catalogue/utils/catalogueColumns';
import type { Translator } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { useFieldPrefix } from '@/shared/ui/FieldScope';
import { NumberField } from '@/shared/ui/NumberField';

import { ChoiceSelect } from './ChoiceSelect';
import { CropTextField } from './CropTextField';
import { MoonPreferenceSelect } from './MoonPreferenceSelect';

// How a choice field names its options.
type ChoiceLabels = {
  readonly t: Translator;
  readonly text: (value: string) => string;
  readonly referenceName: (row: ReferenceRow) => string;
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
  if (spec.key === 'moon_preference')
    return <MoonPreferenceSelect field={field} inherited={inherited} inheritable={!!cultivarId} onChange={change} />;
  const choices = fieldChoices(spec, data, {
    t,
    text,
    referenceName: (row) => display.field(spec.reference!, { id: row.id }, 'name', String(row.name)),
  });
  if (choices) {
    const emptyLabel = cultivarId ? `${t('catalogue.useCrop')}: ${inheritedLabel}` : t('catalogue.label.unknown');
    const emptyChoice = spec.required ? t('catalogue.label.choose') : emptyLabel;
    return (
      <ChoiceSelect
        field={field}
        choices={choices}
        emptyChoice={!spec.required || spec.reference ? emptyChoice : undefined}
        onChange={change}
      />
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

// The options of a choice field: the field's own values, a reference table's rows, or yes and no.
function fieldChoices(spec: Field, data: ReferenceData, { t, text, referenceName }: ChoiceLabels) {
  let choices = spec.choices?.map((value) => ({ value, label: text(value) }));
  if (spec.reference)
    choices = referencedRows(data, spec.reference).map((row) => ({ value: row.id, label: referenceName(row) }));
  if (spec.type === 'boolean')
    choices = [
      { value: 'true', label: t('catalogue.label.yes') },
      { value: 'false', label: t('catalogue.label.no') },
    ];
  return choices;
}
