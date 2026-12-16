/*
 * The translations of one catalogue entry while its language form is open: the rows as saved,
 * the values as last saved and as edited, and the save that writes only the languages changed.
 * See docs/localization.md, "Editing catalogue translations".
 */

import { useEffect, useRef, useState } from 'react';
import type { FormEvent, RefObject } from 'react';

import { contentLanguages } from '@/domain/catalogue/catalogueTranslation';
import type {
  CatalogueTranslation,
  ContentLanguage,
  TranslatedFields,
  TranslationEntry,
} from '@/domain/catalogue/catalogueTranslation';
import { saveEntryTranslations, translationError } from '@/features/catalogue/localization/api/translationRepository';
import { useCatalogueTranslations } from '@/features/catalogue/localization/components/CatalogueTranslationsProvider';
import { storageErrorText } from '@/shared/errors/gardenErrors';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { useFormLeave } from '@/shared/navigation/workspaceNavigationContext';

type LanguageValues = Record<ContentLanguage, TranslatedFields>;

export type LanguageDraftOptions = {
  readonly entry: TranslationEntry;
  readonly readOnly: boolean;
  readonly onPending: (pending: boolean) => void;
};

export type LanguageDraft = {
  /** The saved translation row of each language, if it has one. */
  readonly original: Record<ContentLanguage, CatalogueTranslation | undefined>;
  /** The values as last saved, by language and field; null uses the original text. */
  readonly baseline: LanguageValues;
  /** The values as edited. */
  readonly fields: LanguageValues;
  readonly pending: boolean;
  readonly error: string;
  /** The last save met a newer version, so the form offers to reload. */
  readonly conflict: boolean;
  readonly dirty: boolean;
  /** The fields take no input: read-only, not an administrator, or saving. */
  readonly disabled: boolean;
  readonly form: RefObject<HTMLFormElement | null>;
  readonly change: (language: ContentLanguage, field: string, value: string | null) => void;
  /** Saves the changed languages; true when they were saved. */
  readonly submit: (event: FormEvent<HTMLFormElement>) => Promise<boolean>;
  readonly isBusy: () => boolean;
};

/** The edited translations of one entry and their save. */
export function useLanguageDraft({ entry, readOnly, onPending }: LanguageDraftOptions): LanguageDraft {
  // The React Compiler cannot compile this: a `try` with `finally`.
  'use no memo';
  const { t } = useI18n();
  const state = useCatalogueTranslations();
  const [original, setOriginal] = useState(() => savedRows(entry, state.data.translations));
  const initial = () => initialValues(entry, original);
  const [baseline, setBaseline] = useState(initial);
  const [fields, setFields] = useState(initial);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [conflict, setConflict] = useState(false);
  const busy = useRef(false);
  const dirty = JSON.stringify(fields) !== JSON.stringify(baseline);
  const disabled = readOnly || !state.data.isAdmin || pending;
  const reset = () => {
    setFields(structuredClone(baseline));
    setError('');
    setConflict(false);
  };
  const form = useFormLeave({ dirty: !readOnly && state.data.isAdmin && dirty, pending, submit, discard: reset });
  useEffect(() => {
    onPending(pending);
  }, [pending, onPending]);
  function change(language: ContentLanguage, field: string, value: string | null) {
    setFields((previous) => ({ ...previous, [language]: { ...previous[language], [field]: value } }));
  }
  async function submit(event: FormEvent<HTMLFormElement>): Promise<boolean> {
    event.preventDefault();
    event.stopPropagation?.();
    if (busy.current || disabled || !dirty) return false;
    if (contentLanguages.some((value) => blankName(fields[value]))) {
      setError(t('translation.invalid'));
      return false;
    }
    busy.current = true;
    setPending(true);
    setError('');
    setConflict(false);
    try {
      const changes = contentLanguages.filter(
        (value) => JSON.stringify(fields[value]) !== JSON.stringify(baseline[value]),
      );
      const rows = await saveEntryTranslations(
        entry,
        changes.map((locale) => ({ locale, current: original[locale], fields: fields[locale] })),
      );
      rows.forEach(state.saved);
      setOriginal((value) => ({ ...value, ...Object.fromEntries(rows.map((row) => [row.locale, row])) }));
      setBaseline(structuredClone(fields));
      return true;
    } catch (problem) {
      const failure = translationError(problem);
      setError(storageErrorText(failure, t));
      setConflict(failure.conflict);
      return false;
    } finally {
      busy.current = false;
      setPending(false);
    }
  }
  const isBusy = () => busy.current;
  return { original, baseline, fields, pending, error, conflict, dirty, disabled, form, change, submit, isBusy };
}

// The saved row of the entry in each content language.
function savedRows(
  entry: TranslationEntry,
  translations: readonly CatalogueTranslation[],
): Record<ContentLanguage, CatalogueTranslation | undefined> {
  return Object.fromEntries(
    contentLanguages.map((language) => [
      language,
      translations.find(
        (row) => row.entity === entry.entity && row.entry_id === entry.entry_id && row.locale === language,
      ),
    ]),
  ) as Record<ContentLanguage, CatalogueTranslation | undefined>;
}

// Each field of the entry in each language, as saved; null where the original text is used.
function initialValues(
  entry: TranslationEntry,
  original: Record<ContentLanguage, CatalogueTranslation | undefined>,
): LanguageValues {
  return Object.fromEntries(
    contentLanguages.map((language) => [
      language,
      Object.fromEntries(Object.keys(entry.source).map((key) => [key, original[language]?.fields[key] ?? null])),
    ]),
  ) as LanguageValues;
}

// A name that is translated must not be blank.
function blankName(values: TranslatedFields): boolean {
  return values.name !== undefined && values.name !== null && !values.name.trim();
}
