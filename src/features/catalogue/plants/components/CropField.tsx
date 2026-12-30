import { usualCareDose } from '@/domain/catalogue/baseDressing';
import { MAX_SCIENTIFIC_NAME_LENGTH, moonPreferenceLabels, moonPreferences } from '@/domain/catalogue/catalogue';
import type { CatalogueEntity } from '@/domain/catalogue/catalogueTranslation';
import { DEFAULT_SEEDBED_SURVIVAL } from '@/domain/catalogue/cropGuidance';
import { formatsText, textFormats } from '@/domain/catalogue/formats';
import { feedLevels } from '@/domain/catalogue/referenceOptions';
import type { FeedLevel } from '@/domain/catalogue/referenceOptions';
import { seedbedSurvivalKey } from '@/domain/catalogue/referenceTables';
import type { ReferenceField, ReferenceTablesWithCrops, ReferenceRow } from '@/domain/catalogue/referenceTables';
import { MAX_NAME_LENGTH } from '@/domain/fieldLimits';
import { TranslatedTextField } from '@/features/catalogue/localization/components/TranslatedTextField';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import type { CropEditorView } from '@/features/catalogue/plants/types/cropEditorView';
import type { EditorRow } from '@/features/catalogue/plants/utils/cropEditor';
import { formText } from '@/features/catalogue/plants/utils/cropEditor';
import { storedOptionText } from '@/features/catalogue/reference/utils/storedOptionText';
import { referencedRows } from '@/features/catalogue/utils/catalogueColumns';
import type { Translator } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { inTextOrder } from '@/shared/i18n/textOrder';
import { isTextList } from '@/shared/supabase/rows';
import { isOneOf } from '@/shared/types/isOneOf';
import { useFieldPrefix } from '@/shared/ui/FieldScope';
import { NumberField } from '@/shared/ui/NumberField';
import { SelectField } from '@/shared/ui/SelectField';

import { FormatListField } from './FormatListField';

// How a choice field names its options.
type ChoiceLabels = {
  readonly t: Translator;
  readonly locale: string;
  readonly referenceLabel: (value: string) => string;
  readonly referenceName: (row: ReferenceRow, table: NonNullable<ReferenceField['reference']>) => string;
};

// What a field's empty first option says: a cultivar's inherited value, unknown, or choose.
type EmptyChoice = {
  readonly t: Translator;
  readonly cultivarId: string | undefined;
  readonly inherited: unknown;
  readonly inheritedLabel: string;
};

// What an empty text or number field stands for.
type EmptyText = {
  readonly t: Translator;
  readonly locale: string;
  readonly inherited: unknown;
  readonly inheritedLabel: string;
  /** The crop's need for organic feed, which the amounts of a bed preparation follow. */
  readonly level: FeedLevel | undefined;
};

type Props = {
  field: ReferenceField;
  values: Record<string, string>;
  onChange: (key: string, value: string) => void;
  /** `details`, `care`, or the key of the draft row the field belongs to. */
  rowKey: string;
  /** What the field inherits when left empty, if anything. */
  inherited?: unknown;
  view: CropEditorView;
};

export function CropField({ field, values, onChange, rowKey, inherited, view }: Props) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const fieldPrefix = useFieldPrefix();
  const { locked, cultivarId, references, care, baseCare } = view;
  const referenceLabel = (value: string) => storedOptionText(t, value);
  const { ownRow, sourceRow, entity } = fieldSource(view, rowKey);
  const value = values[field.key] ?? '';
  const input = {
    id: `${fieldPrefix}${rowKey}-${field.key}`,
    label: t(field.label),
    value,
    required: field.required,
    disabled: locked,
  };
  const change = (next: string) => onChange(field.key, next);
  if (field.type === 'list')
    return (
      <FormatListField
        id={input.id}
        label={input.label}
        value={textFormats(value)}
        catalogue={view.catalogue}
        inherited={isTextList(inherited) ? inherited : undefined}
        disabled={locked}
        onChange={(formats) => change(formatsText(formats))}
      />
    );
  const inheritedLabel = inheritedText(t, referenceLabel, inherited);
  const choices = fieldChoices(field, references, {
    t,
    locale,
    referenceLabel,
    referenceName: (row, table) => display.field(table, { id: row.id }, 'name', String(row.name)),
  });
  if (choices) {
    const empty = emptyChoice(field, { t, cultivarId, inherited, inheritedLabel });
    return (
      <SelectField {...input} onChange={(event) => change(event.target.value)}>
        {empty !== undefined && <option value="">{empty}</option>}
        {choices.map((item) => (
          <option key={item.value} value={item.value}>
            {item.label}
          </option>
        ))}
      </SelectField>
    );
  }
  const level = careLevel(view);
  const placeholder = fieldPlaceholder(field, { t, locale, inherited, inheritedLabel, level });
  if (field.type === 'number')
    return (
      <NumberField
        {...input}
        unit=""
        min={field.min}
        max={field.max}
        step={field.step ?? 'any'}
        placeholder={placeholder}
        onChange={(e) => change(e.target.value)}
      />
    );
  // A cultivar with no watering notes of its own shows the crop's, in the reader's language.
  const inheritedWatering =
    field.key === 'watering_notes' && cultivarId && !value && care.original?.watering_notes == null
      ? baseCare
      : undefined;
  const languageRow: ReferenceRow | undefined = inheritedWatering ?? sourceRow;
  const editsOriginal = !!ownRow && !inheritedWatering;
  const language = {
    entity,
    current: languageRow,
    field: field.key,
    label: input.label,
    sourceValue: editsOriginal ? value : formText(languageRow?.[field.key] ?? value),
    disabled: locked,
    readOnly: !editsOriginal,
  };
  return (
    <TranslatedTextField
      field={input}
      language={language}
      slot={rowKey}
      entry={languageRow}
      shape={field.key.includes('notes') ? 'notes' : 'line'}
      placeholder={placeholder}
      maxLength={field.key === 'name' ? MAX_NAME_LENGTH : MAX_SCIENTIFIC_NAME_LENGTH}
      onChange={change}
    />
  );
}

// The saved rows behind a field: the entry's own row, the row it inherits, and their table.
function fieldSource({ draft, owner, cultivarId, baseCare }: CropEditorView, rowKey: string) {
  const draftRow: EditorRow | undefined = draft.rows.find((row) => row.key === rowKey);
  const ownRow = rowKey === 'details' ? owner : draftRow?.original;
  const sourceRow = ownRow ?? draftRow?.source ?? (rowKey === 'care' ? baseCare : undefined);
  return { ownRow, sourceRow, entity: fieldEntity(rowKey, cultivarId, draftRow) };
}

function fieldEntity(
  rowKey: string,
  cultivarId: string | undefined,
  draftRow: EditorRow | undefined,
): CatalogueEntity | undefined {
  if (rowKey !== 'details') return draftRow?.table;
  return cultivarId ? 'plant_cultivars' : 'crops';
}

// The options of a choice field: the moon's phases, the field's own values, a reference table's
// rows, or yes and no.
function fieldChoices(
  field: ReferenceField,
  references: ReferenceTablesWithCrops,
  { t, locale, referenceLabel, referenceName }: ChoiceLabels,
) {
  if (field.key === 'moon_preference')
    return moonPreferences.map((phase) => ({ value: phase, label: t(moonPreferenceLabels[phase]) }));
  let choices = field.choices?.map((value) => ({ value, label: referenceLabel(value) }));
  const table = field.reference;
  if (table)
    choices = inTextOrder(
      referencedRows(references, table).map((row) => ({ value: row.id, label: referenceName(row, table) })),
      (choice) => choice.label,
      locale,
    );
  if (field.type === 'boolean')
    choices = [
      { value: 'true', label: t('catalogue.label.yes') },
      { value: 'false', label: t('catalogue.label.no') },
    ];
  return choices;
}

// The empty first option of a choice field, when it has one. A cultivar's moon preference may
// take the crop's; a field that names another table, or that may stay empty, starts empty.
function emptyChoice(
  field: ReferenceField,
  { t, cultivarId, inherited, inheritedLabel }: EmptyChoice,
): string | undefined {
  if (field.key === 'moon_preference') {
    const phase = inherited === 'waxing' || inherited === 'waning' ? inherited : 'any';
    return cultivarId ? t('planning.inheritMoon', { phase: t(moonPreferenceLabels[phase]) }) : undefined;
  }
  if (field.required && !field.reference) return undefined;
  if (field.required) return t('catalogue.label.choose');
  return cultivarId ? `${t('catalogue.useCrop')}: ${inheritedLabel}` : t('catalogue.label.unknown');
}

// An inherited value in words: yes or no, a reference value's name, or unknown when there is none.
function inheritedText(t: Translator, referenceLabel: (value: string) => string, inherited: unknown): string {
  if (inherited === '') return '';
  if (inherited == null) return t('catalogue.label.unknown');
  if (typeof inherited === 'boolean') return t(inherited ? 'catalogue.label.yes' : 'catalogue.label.no');
  return referenceLabel(formText(inherited));
}

// The feed level typed in the care, else the crop's for a cultivar without one.
function careLevel({ care, cultivarId, baseCare }: CropEditorView): FeedLevel | undefined {
  const typed = care.values.organic_feed_level;
  if (typed) return isOneOf(feedLevels, typed) ? typed : undefined;
  return (cultivarId && baseCare?.organic_feed_level) || undefined;
}

// What an empty field shows: the inherited value, the amount of the feed level, or the seedbed survival default.
function fieldPlaceholder(field: ReferenceField, { t, locale, inherited, inheritedLabel, level }: EmptyText): string {
  if (inherited != null && inherited !== '') return `${t('catalogue.inherited')}: ${inheritedLabel}`;
  const dose = usualCareDose(field.key, level);
  if (dose !== undefined) return dose.toLocaleString(locale);
  return field.key === seedbedSurvivalKey
    ? t('planning.seedbedSurvivalDefault', { rate: DEFAULT_SEEDBED_SURVIVAL })
    : '';
}
