/*
 * The translations of one catalogue entry while its language form is open: the rows as saved,
 * the values as last saved and as edited, and the save that writes only the languages changed.
 * See docs/localization.md, "Editing catalogue translations".
 */

import { useState } from 'react';
import type { FormEvent, RefObject } from 'react';

import { contentLanguages } from '@/domain/catalogue/catalogueTranslation';
import type {
  CatalogueTranslation,
  ContentLanguage,
  TranslatedFields,
  TranslationEntry,
} from '@/domain/catalogue/catalogueTranslation';
import { catalogueKey } from '@/features/catalogue/api/queries';
import { saveEntryTranslations } from '@/features/catalogue/localization/api/translationRepository';
import type { TranslationChange } from '@/features/catalogue/localization/api/translationRepository';
import { useCatalogueTranslations } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { errorText } from '@/shared/errors/dataError';
import { useSave } from '@/shared/hooks/useSave';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { useFormLeave } from '@/shared/navigation/workspaceNavigationContext';
import { sameData } from '@/shared/types/sameData';
import { useFieldCheck } from '@/shared/ui/useFieldCheck';
import type { FieldCheck } from '@/shared/ui/useFieldCheck';

type LanguageValues = Record<ContentLanguage, TranslatedFields>;

export type LanguageDraftOptions = {
  readonly entry: TranslationEntry;
  readonly readOnly: boolean;
};

export type LanguageDraft = {
  /** The saved translation row of each language, if it has one. */
  readonly savedRows: Record<ContentLanguage, CatalogueTranslation | undefined>;
  /** The values as edited, by language and field; null uses the original text. */
  readonly fields: LanguageValues;
  /** The languages whose values differ from those last saved. */
  readonly changed: readonly ContentLanguage[];
  readonly pending: boolean;
  readonly error: string;
  /** The last save met a newer version, so the form offers to reload. */
  readonly conflict: boolean;
  readonly dirty: boolean;
  /** The fields take no input: read-only or saving. */
  readonly disabled: boolean;
  readonly formRef: RefObject<HTMLFormElement | null>;
  /** What the fields say is wrong with them, for the `CheckedForm`. */
  readonly check: FieldCheck;
  readonly change: (language: ContentLanguage, field: string, value: string | null) => void;
  /** Saves the changed languages; true when they were saved. */
  readonly submit: (event?: FormEvent<HTMLFormElement>) => Promise<boolean>;
};

/** The edited translations of one entry and their save. */
export function useLanguageDraft({ entry, readOnly }: LanguageDraftOptions): LanguageDraft {
  const { t } = useI18n();
  const state = useCatalogueTranslations();
  const [savedRows, setSavedRows] = useState(() => rowsByLanguage(entry, state.translations.translations));
  const initial = () => initialValues(entry, savedRows);
  const [baseline, setBaseline] = useState(initial);
  const [fields, setFields] = useState(initial);
  // A translated name was left blank at the last Save.
  const [blank, setBlank] = useState(false);
  // A saved translation is read again with the rest of the catalogue, while the form is still busy.
  const save = useSave({
    name: 'catalogue translations',
    save: (changes: readonly TranslationChange[]) => saveEntryTranslations(entry, changes),
    marks: () => [catalogueKey],
  });
  const { pending, failure } = save;
  const changed = changedLanguages(fields, baseline);
  const dirty = changed.length > 0;
  const disabled = readOnly || pending;
  const reset = () => {
    setFields(structuredClone(baseline));
    setBlank(false);
    save.clear();
  };
  const formRef = useFormLeave({ dirty: !readOnly && dirty, pending, submit, discard: reset });
  const check = useFieldCheck(formRef);
  function change(language: ContentLanguage, field: string, value: string | null) {
    setFields((previous) => ({ ...previous, [language]: { ...previous[language], [field]: value } }));
  }
  async function submit(event?: FormEvent<HTMLFormElement>): Promise<boolean> {
    event?.preventDefault();
    event?.stopPropagation?.();
    if (disabled || !dirty) return false;
    if (!check.passes()) {
      setBlank(false);
      save.clear();
      return false;
    }
    const missing = contentLanguages.some((value) => blankName(fields[value]));
    setBlank(missing);
    if (missing) {
      save.clear();
      return false;
    }
    const outcome = await save.run(
      changed.map((locale) => ({ locale, current: savedRows[locale], fields: fields[locale] })),
    );
    if (outcome.status !== 'saved') return false;
    const rows = outcome.result;
    setSavedRows((value) => ({ ...value, ...Object.fromEntries(rows.map((row) => [row.locale, row])) }));
    setBaseline(structuredClone(fields));
    return true;
  }
  const failed = failure ? errorText(failure, t) : '';
  const error = blank ? t('translation.invalid') : failed;
  const conflict = failure?.kind === 'conflict';
  return {
    savedRows,
    fields,
    changed,
    pending,
    error,
    conflict,
    dirty,
    disabled,
    formRef,
    check,
    change,
    submit,
  };
}

// The saved row of the entry in each content language.
function rowsByLanguage(
  entry: TranslationEntry,
  translations: readonly CatalogueTranslation[],
): Record<ContentLanguage, CatalogueTranslation | undefined> {
  const saved = (language: ContentLanguage) =>
    translations.find(
      (row) => row.entity === entry.entity && row.entry_id === entry.entry_id && row.locale === language,
    );
  return { en: saved('en'), it: saved('it') };
}

// Each field of the entry in each language, as saved; null where the original text is used.
function initialValues(
  entry: TranslationEntry,
  savedRows: Record<ContentLanguage, CatalogueTranslation | undefined>,
): LanguageValues {
  const values = (language: ContentLanguage): TranslatedFields =>
    Object.fromEntries(Object.keys(entry.source).map((key) => [key, savedRows[language]?.fields[key] ?? null]));
  return { en: values('en'), it: values('it') };
}

// The languages whose values are not those last saved.
function changedLanguages(fields: LanguageValues, baseline: LanguageValues): readonly ContentLanguage[] {
  return contentLanguages.filter((language) => !sameData(fields[language], baseline[language]));
}

// A name that is translated must not be blank.
function blankName(values: TranslatedFields): boolean {
  return values.name !== undefined && values.name !== null && !values.name.trim();
}
