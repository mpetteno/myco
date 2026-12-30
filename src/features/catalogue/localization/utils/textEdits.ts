/*
 * A catalogue form shows and edits the text the person reads: the translation in their language
 * where one is shown, else the saved text. What is typed over a translation is kept apart from
 * the saved text, under the row of the form and the field, and written as translations once the
 * entry is saved. A new entry copied from an inherited one takes that one's translations along,
 * for the texts it keeps. See docs/localization.md, "Editing catalogue translations".
 */

import { catalogueText, contentLanguages, translatableCatalogueFields } from '@/domain/catalogue/catalogueTranslation';
import type {
  CatalogueEntity,
  CatalogueTranslation,
  CatalogueTranslations,
  ContentLanguage,
  TranslatedFields,
} from '@/domain/catalogue/catalogueTranslation';

/** The texts typed over translations in one row of a form, by field. */
export type RowTexts = Readonly<Record<string, string>>;

/** The texts typed over translations in a form, for its fields to read and change. */
export type TextEdits = {
  /** What was typed in `field` of the form row `slot`; absent while it is as saved. */
  readonly edited: (slot: string, field: string) => string | undefined;
  /** Keeps what was typed, or drops it when `value` is absent. */
  readonly edit: (slot: string, field: string, value: string | undefined) => void;
};

/** What a save wrote of one catalogue entry, as far as its translations are concerned. */
export type TextSave = {
  readonly entity: CatalogueEntity;
  /** The entry as the save wrote it. */
  readonly written: { readonly id: string; readonly version: number };
  /** The saved text of the entry after the save, by field. */
  readonly saved: object;
  readonly edits?: RowTexts;
  /** The inherited entry this new one was copied from, as it was read. */
  readonly copiedFrom?: object;
};

/** One language of an entry to write: the saved row it replaces, if any, and every translatable field. */
export type TextChange = {
  readonly locale: ContentLanguage;
  readonly current: CatalogueTranslation | undefined;
  readonly fields: TranslatedFields;
};

/** `texts` with `value` for `field`, or without the field; nothing once no field is left. */
export function withText(texts: RowTexts | undefined, field: string, value: string | undefined): RowTexts | undefined {
  const rest = Object.entries(texts ?? {}).filter(([key]) => key !== field);
  const entries = value === undefined ? rest : [...rest, [field, value]];
  return entries.length ? Object.fromEntries(entries) : undefined;
}

/**
 * The languages of an entry to write after its save: the language of the person, when they typed
 * over its translation, and every language of the entry it was copied from, for the texts it
 * kept. A field neither typed nor copied keeps its translation while that still applies. A
 * language already saved as it would be written is left alone: the database copies the words of
 * an inherited care rule to an entry's own one itself.
 */
export function translationChanges(
  translations: CatalogueTranslations,
  language: string,
  save: TextSave,
): TextChange[] {
  const fields = translatableCatalogueFields[save.entity];
  const saved = (name: string) => textOf(save.saved, name);
  return contentLanguages.flatMap((locale): TextChange[] => {
    const edits = language.toLowerCase().startsWith(locale) ? (save.edits ?? {}) : {};
    const text = catalogueText(translations, locale);
    const { copiedFrom } = save;
    const copied = (name: string) =>
      copiedFrom && textOf(copiedFrom, name) === saved(name)
        ? text.translated(save.entity, revisionOf(copiedFrom), name, saved(name))
        : undefined;
    if (!Object.keys(edits).length && fields.every((name) => copied(name) === undefined)) return [];
    const current = translations.translations.find(
      (row) => row.entity === save.entity && row.entry_id === save.written.id && row.locale === locale,
    );
    const values = fields.map((name): [string, string | null] => {
      const value = edits[name]?.trim() ?? copied(name);
      return [name, value ?? text.translated(save.entity, save.written, name, saved(name)) ?? null];
    });
    if (current && values.every(([name, value]) => (current.fields[name] ?? null) === value)) return [];
    return [{ locale, current, fields: Object.fromEntries(values) }];
  });
}

function textOf(entry: object, name: string): string {
  const value = new Map(Object.entries(entry)).get(name);
  return typeof value === 'string' ? value.trim() : '';
}

// The id and version of an entry read from the catalogue.
function revisionOf(entry: object): { id: string; version: number } {
  const values = new Map(Object.entries(entry));
  return { id: String(values.get('id')), version: Number(values.get('version')) };
}
