/*
 * The value and the change of a text field of a catalogue form: the translation the person reads,
 * and what they type over it, or else the field's own saved text as the form holds it.
 * See docs/localization.md, "Editing catalogue translations".
 */

import { useContext } from 'react';

import { isTranslatableCatalogueField } from '@/domain/catalogue/catalogueTranslation';
import { TextEditsContext } from '@/features/catalogue/localization/hooks/textEditsContext';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';

/** A text field of a form row, and the saved entry whose text it holds. */
export type ShownField = {
  readonly entity: string | undefined;
  /** The saved entry whose text the field holds; none for a new one, or a field left empty to inherit. */
  readonly entry: object | undefined;
  readonly name: string;
  /** The row of the form the field belongs to. */
  readonly slot: string;
};

/** What a field shows and what typing in it does. */
export type FieldText = {
  readonly value: string;
  readonly onChange: (value: string) => void;
  /** Set when the field shows text typed over a translation and not saved yet. */
  readonly unsaved?: boolean;
};

/**
 * The field's text in the person's language; `own` is the saved text as the form holds and
 * changes it. What is typed over a translation is kept by the form around the field.
 */
export function useShownText({ entity, entry, name, slot }: ShownField, own: FieldText): FieldText {
  const display = useCatalogueText();
  const edits = useContext(TextEditsContext);
  if (!edits || !entry || !isTranslatableCatalogueField(entity, name)) return own;
  const values = new Map(Object.entries(entry));
  const value = values.get(name);
  const saved = typeof value === 'string' ? value : '';
  // A field typed in, or one that holds another text than the entry's, shows its own.
  if (own.value !== saved) return own;
  const revision = { id: String(values.get('id')), version: Number(values.get('version')) };
  const translated = display.translated(entity, revision, name, saved);
  // With nothing to translate and no translation, what is typed is the saved text itself.
  if (translated === undefined || (!saved && !translated)) return own;
  const typed = edits.edited(slot, name);
  return {
    value: typed ?? translated,
    unsaved: typed !== undefined,
    onChange: (next) => edits.edit(slot, name, next === translated ? undefined : next),
  };
}
