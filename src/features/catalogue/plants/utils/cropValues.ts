/*
 * What a crop or a cultivar holds, in words, for a person who may only read the catalogue: the
 * values the crop editor's form has, in its order, each with its label, in the reader's language.
 * One the entry takes from its crop or its family is shown as it applies and says so; one nobody
 * recorded is empty, and is left out where it is shown. See docs/catalogues.md, "Crops, cultivars
 * and reference guidance".
 */

import { formatWindows } from '@/domain/catalogue/calendarMonths';
import { moonPreferenceLabels, moonPreferences } from '@/domain/catalogue/catalogue';
import { isTranslatableCatalogueField } from '@/domain/catalogue/catalogueTranslation';
import type { CatalogueEntity, CatalogueText } from '@/domain/catalogue/catalogueTranslation';
import { textFormats } from '@/domain/catalogue/formats';
import { referenceSections } from '@/domain/catalogue/referenceTables';
import type { ReferenceField, ReferenceRow, ReferenceTablesWithCrops } from '@/domain/catalogue/referenceTables';
import type { EditedCrop } from '@/features/catalogue/plants/types/cropEditorView';
import { storedOptionText } from '@/features/catalogue/reference/utils/storedOptionText';
import type { Translator } from '@/shared/i18n/i18n';
import type { LabelledValue } from '@/shared/ui/ValueList';
import { formatLength } from '@/shared/units/length';

import { formText } from './cropEditor';
import type { EditorRow } from './cropEditor';
import { inheritedDetail } from './cropInheritance';

/** The reader's language: its messages, the catalogue's own names and texts in it, and its locale. */
export type ReaderWords = {
  readonly t: Translator;
  readonly display: CatalogueText;
  readonly locale: string;
};

// A field of an entry: whether the entry has a value of its own, that value, and the one it takes without it.
type FieldValue = {
  readonly field: ReferenceField;
  readonly owned: boolean;
  readonly own: string;
  readonly inherited: string;
};

/** The details of the crop or cultivar, but its name, which titles its page. */
export function detailValues(view: EditedCrop, words: ReaderWords): LabelledValue[] {
  const { draft, owner, cultivarId, family } = view;
  const { t, display } = words;
  const entity = cultivarId ? 'plant_cultivars' : 'crops';
  const ofCrop: LabelledValue[] = cultivarId
    ? []
    : [
        {
          label: t('catalogue.label.family'),
          value: family ? display.name('plant_families', { ...family, name: formText(family.name) }) : '',
        },
        { label: t('catalogue.label.scientific_name'), value: draft.details.scientific_name },
      ];
  return [
    ...ofCrop,
    ...referenceSections.plant_cultivars.fields
      .filter((field) => !['name', 'crop_id'].includes(field.key))
      .map((field) =>
        labelled(
          {
            field,
            owned: hasOwnValue(owner[field.key]),
            own: inLanguage({ entity, row: owner, key: field.key }, draft.details[field.key], words),
            inherited: formText(inheritedDetail(view, field.key)),
          },
          words,
        ),
      ),
  ];
}

/** The care guidance of the crop, or of the cultivar over its crop's. */
export function careValues({ care, baseCare, cultivarId }: EditedCrop, words: ReaderWords): LabelledValue[] {
  const entity = 'plant_guidance';
  // The guidance names each field by its column.
  const base: ReferenceRow | undefined = cultivarId ? baseCare : undefined;
  return referenceSections.plant_guidance.fields
    .filter((field) => !field.reference)
    .map((field) => {
      const { key } = field;
      const own = inLanguage({ entity, row: care.original, key }, care.values[key], words);
      const inherited = inLanguage({ entity, row: base, key }, formText(base?.[key]), words);
      return labelled({ field, owned: care.original?.[key] != null, own, inherited }, words);
    });
}

/** The depth and the notes of each planting method that has one. */
export function depthValues(rows: readonly EditorRow[], { t, display, locale }: ReaderWords): LabelledValue[] {
  return rows.map((row) => {
    const saved = row.original ?? row.source;
    const depthCm = saved?.depth_cm;
    const depth = depthCm == null ? '' : formatLength(Number(depthCm), locale);
    const notes = saved ? display.field('plant_depths', { id: saved.id }, 'notes', formText(saved.notes)) : '';
    return {
      label: storedOptionText(t, row.values.planting_method),
      value: [depth, notes].filter(Boolean).join('\n'),
      note: inheritedNote(row.inherited, t),
    };
  });
}

/** One activity of the growing calendar: its calendar, what is done, how, in which months, and its notes. */
export function calendarValues(
  row: EditorRow,
  references: ReferenceTablesWithCrops,
  words: ReaderWords,
): LabelledValue[] {
  const { t, display, locale } = words;
  const { values, windows } = row;
  const profile = references.calendar_profiles.find((item) => item.id === values.calendar_profile_id);
  const saved = { entity: 'plant_calendar_entries', row: row.original ?? row.source, key: 'notes' } as const;
  return [
    {
      label: t('catalogue.label.calendar'),
      value: profile ? display.field('calendar_profiles', { id: profile.id }, 'name', profile.name) : '',
    },
    { label: t('catalogue.label.activity'), value: storedOptionText(t, values.activity) },
    { label: t('catalogue.label.planting_method'), value: storedOptionText(t, values.planting_method) },
    { label: t('catalogue.label.months'), value: formatWindows(windows, locale) || t('catalogue.doesNotApply') },
    { label: t('catalogue.label.notes'), value: inLanguage(saved, values.notes, words), wide: true },
  ];
}

function labelled({ field, owned, own, inherited }: FieldValue, words: ReaderWords): LabelledValue {
  const { t } = words;
  return {
    label: t(field.label),
    value: fieldWords(field, owned ? own : inherited, words),
    note: inheritedNote(!owned && inherited !== '', t),
    wide: field.key.includes('notes'),
  };
}

// Whether an entry has a detail of its own: a value, or a list with something in it.
function hasOwnValue(value: unknown): boolean {
  return Array.isArray(value) ? value.length > 0 : value != null;
}

function inheritedNote(inherited: boolean, t: Translator): string | undefined {
  return inherited ? t('catalogue.inherited') : undefined;
}

// A field's saved text in words: yes or no, an option's word, a number as the language writes it, or the text.
function fieldWords(field: ReferenceField, value: string, { t, locale }: ReaderWords): string {
  if (value === '') return '';
  if (field.key === 'moon_preference') {
    const phase = moonPreferences.find((item) => item === value);
    return phase ? t(moonPreferenceLabels[phase]) : value;
  }
  if (field.type === 'boolean') return t(value === 'true' ? 'catalogue.label.yes' : 'catalogue.label.no');
  if (field.type === 'number') return new Intl.NumberFormat(locale).format(Number(value));
  if (field.type === 'list') return textFormats(value).join(', ');
  return field.choices ? storedOptionText(t, value) : value;
}

// A saved text in the reader's language, where its field has a translation.
function inLanguage(
  {
    entity,
    row,
    key,
  }: { readonly entity: CatalogueEntity; readonly row: ReferenceRow | undefined; readonly key: string },
  saved: string,
  { display }: ReaderWords,
): string {
  if (!row || !isTranslatableCatalogueField(entity, key)) return saved;
  return display.field(entity, { id: row.id, version: row.version }, key, saved);
}
