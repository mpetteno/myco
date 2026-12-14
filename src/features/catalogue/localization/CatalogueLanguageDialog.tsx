import { useEffect, useImperativeHandle, useRef, useState } from 'react';
import type { FormEvent, Ref } from 'react';

import { contentLanguages } from '@/domain/catalogue/catalogueTranslation';
import type {
  CatalogueEntity,
  CatalogueTranslation,
  ContentLanguage,
  TranslatedFields,
  TranslationEntry,
} from '@/domain/catalogue/catalogueTranslation';
import { MAX_NOTES_LENGTH, MAX_NAME_LENGTH } from '@/domain/fieldLimits';
import { storageErrorText } from '@/shared/errors/gardenErrors';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { useFormLeave } from '@/shared/navigation/WorkspaceNavigation';
import { Button } from '@/shared/ui/Button';
import { useScopedId } from '@/shared/ui/FieldScope';
import { SelectField } from '@/shared/ui/SelectField';
import { Sheet } from '@/shared/ui/Sheet';
import { TextAreaField } from '@/shared/ui/TextAreaField';
import { TextField } from '@/shared/ui/TextField';

import { useCatalogueTranslations } from './CatalogueTranslationsProvider';
import { saveEntryTranslations, translationError } from './translationRepository';

const languageMessage = { en: 'translation.english', it: 'translation.italian' } as const;
type Bridge = { close: () => void };
export function CatalogueLanguageDialog({
  entity,
  current,
  field,
  sourceValue,
  readOnly = false,
  onClose,
}: {
  entity: CatalogueEntity;
  current?: { id: string; version: number };
  field: string;
  sourceValue: string;
  readOnly?: boolean;
  onClose: () => void;
}) {
  const { t } = useI18n(),
    state = useCatalogueTranslations();
  const [ready, setReady] = useState(false),
    [revision, setRevision] = useState(0),
    [pending, setPending] = useState(false);
  const bridge = useRef<Bridge>(null),
    alive = useRef(true);
  // Fetch before mounting the form; an external catalogue save may have changed
  // both the source revision and independent translation versions.
  async function reload() {
    setReady(false);
    await state.refresh();
    if (alive.current) {
      setRevision((value) => value + 1);
      setReady(true);
    }
  }
  useEffect(() => {
    alive.current = true;
    if (current) void reload();
    else setReady(true);
    return () => {
      alive.current = false;
    };
  }, [entity, current?.id]);
  const entry = state.data.entries.find((row) => row.entity === entity && row.entry_id === current?.id);
  const sourceChanged = entry && current && (entry.source[field] ?? '').trim() !== sourceValue.trim();
  return (
    <Sheet
      phoneFull
      onNavigateAway={onClose}
      title={t('language.dialog')}
      dismissible={!pending}
      onClose={() => (bridge.current ? bridge.current.close() : onClose())}
    >
      {!current ? (
        <p>{t('language.saveFirst')}</p>
      ) : state.error ? (
        <div className="space-y-3">
          <p role="alert">{storageErrorText(state.error, t)}</p>
          <Button variant="secondary" disabled={state.loading} onClick={() => void reload()}>
            {t('translation.refresh')}
          </Button>
        </div>
      ) : ready && !entry ? (
        <p role="alert">{t('translation.unavailable')}</p>
      ) : ready && entry ? (
        <LanguageForm
          key={`${entry.entry_id}:${revision}`}
          entry={entry}
          initialField={field}
          readOnly={readOnly || !!sourceChanged}
          sourceChanged={!!sourceChanged}
          bridge={bridge}
          onClose={onClose}
          onReload={reload}
          onPending={setPending}
        />
      ) : null}
      {(!current || !ready || !!state.error || !entry) && (
        <Button type="button" variant="secondary" disabled={pending} onClick={onClose}>
          {t('language.close')}
        </Button>
      )}
    </Sheet>
  );
}
function LanguageForm({
  entry,
  initialField,
  readOnly,
  sourceChanged,
  bridge,
  onClose,
  onReload,
  onPending,
}: {
  entry: TranslationEntry;
  initialField: string;
  readOnly: boolean;
  sourceChanged: boolean;
  bridge: Ref<Bridge>;
  onClose: () => void;
  onReload: () => Promise<void>;
  onPending: (pending: boolean) => void;
}) {
  const { t, locale } = useI18n(),
    state = useCatalogueTranslations();
  const [original, setOriginal] = useState(
    () =>
      Object.fromEntries(
        contentLanguages.map((language) => [
          language,
          state.data.translations.find(
            (row) => row.entity === entry.entity && row.entry_id === entry.entry_id && row.locale === language,
          ),
        ]),
      ) as Record<ContentLanguage, CatalogueTranslation | undefined>,
  );
  const initial = () =>
    Object.fromEntries(
      contentLanguages.map((language) => [
        language,
        Object.fromEntries(Object.keys(entry.source).map((key) => [key, original[language]?.fields[key] ?? null])),
      ]),
    ) as Record<ContentLanguage, TranslatedFields>;
  const [baseline, setBaseline] = useState(initial),
    [fields, setFields] = useState(initial);
  const [language, setLanguage] = useState<ContentLanguage>(locale === 'it' ? 'it' : 'en');
  const [pending, setPending] = useState(false),
    [error, setError] = useState(''),
    [confirm, setConfirm] = useState(false),
    [conflict, setConflict] = useState(false);
  const busy = useRef(false),
    dirty = JSON.stringify(fields) !== JSON.stringify(baseline);
  const disabled = readOnly || !state.data.isAdmin || pending;
  const reset = () => {
    setFields(structuredClone(baseline));
    setError('');
    setConflict(false);
  };
  const form = useFormLeave(!readOnly && state.data.isAdmin && dirty, pending, submit, reset);
  useEffect(() => {
    onPending(pending);
  }, [pending, onPending]);
  useImperativeHandle(bridge, () => ({
    close: () => {
      if (busy.current) return;
      if (dirty) setConfirm(true);
      else onClose();
    },
  }));
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    event.stopPropagation?.();
    if (busy.current || disabled || !dirty) return false;
    if (
      contentLanguages.some(
        (value) => fields[value].name !== undefined && fields[value].name !== null && !fields[value].name.trim(),
      )
    ) {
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
  return (
    <>
      <div hidden={confirm} inert={confirm}>
        <form
          ref={form}
          onSubmit={(event) =>
            void (async () => {
              if (await submit(event)) onClose();
            })()
          }
          className="space-y-4"
        >
          <h3 className="font-semibold break-words">{entry.label}</h3>
          <p className="text-sm text-stone-600 dark:text-stone-400">
            {t(sourceChanged ? 'language.sourceChanged' : 'language.dialogHelp')}
          </p>
          <SelectField
            id="translation-language"
            label={t('translation.language')}
            value={language}
            disabled={pending}
            onChange={(event) => setLanguage(event.target.value as ContentLanguage)}
          >
            {contentLanguages.map((value) => (
              <option key={value} value={value}>
                {t(languageMessage[value])}
                {JSON.stringify(fields[value]) !== JSON.stringify(baseline[value]) ? ' *' : ''}
              </option>
            ))}
          </SelectField>
          {original[language] && original[language].source_version !== entry.source_version && (
            <p className="text-sm">{t('translation.reviewSource')}</p>
          )}
          {Object.entries(entry.source)
            .sort(([a], [b]) => (a === initialField ? -1 : b === initialField ? 1 : 0))
            .map(([key, source]) => (
              <LanguageField
                key={key}
                field={key}
                source={source ?? ''}
                value={fields[language][key]}
                language={language}
                disabled={disabled}
                onChange={(value) =>
                  setFields((previous) => ({ ...previous, [language]: { ...previous[language], [key]: value } }))
                }
              />
            ))}
          {error && (
            <p role="alert" className="text-sm text-red-700 dark:text-red-400">
              {error}
            </p>
          )}
          {!state.data.isAdmin && <p className="text-sm">{t('translation.readOnly')}</p>}
          {conflict && (
            <Button type="button" variant="secondary" disabled={pending} onClick={() => void onReload()}>
              {t('language.reloadDiscard')}
            </Button>
          )}
          {!readOnly && state.data.isAdmin && (
            <div data-phone-form-actions>
              <Button type="submit" disabled={pending || !dirty}>
                {t('translation.save')}
              </Button>
            </div>
          )}
          <Button
            type="button"
            variant="secondary"
            disabled={pending}
            onClick={() => (dirty ? setConfirm(true) : onClose())}
          >
            {t('language.close')}
          </Button>
        </form>
      </div>
      {confirm && (
        <div className="space-y-3">
          <p>{t('translation.leaveHelp')}</p>
          {error && <p role="alert">{error}</p>}
          <Button
            disabled={pending}
            onClick={() => {
              if (!form.current?.checkValidity()) {
                setConfirm(false);
                return;
              }
              void (async () => {
                if (await submit({ preventDefault() {} } as FormEvent<HTMLFormElement>)) onClose();
              })();
            }}
          >
            {t('translation.saveLeave')}
          </Button>
          <Button variant="danger" disabled={pending} onClick={onClose}>
            {t('translation.discardLeave')}
          </Button>
          <Button variant="secondary" disabled={pending} onClick={() => setConfirm(false)}>
            {t('translation.stay')}
          </Button>
        </div>
      )}
    </>
  );
}
function LanguageField({
  field,
  source,
  value,
  language,
  disabled,
  onChange,
}: {
  field: string;
  source: string;
  value: string | null;
  language: ContentLanguage;
  disabled: boolean;
  onChange: (value: string | null) => void;
}) {
  const { t } = useI18n(),
    fallbackId = useScopedId(`translation-${field}-fallback`);
  const label = t(
    field === 'name' ? 'translation.name' : field === 'watering_notes' ? 'translation.watering' : 'translation.notes',
  );
  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-semibold">{label}</legend>
      <p className="text-sm break-words whitespace-pre-wrap text-stone-600 dark:text-stone-400">
        {t('translation.original', { text: source || '—' })}
      </p>
      <label className="flex min-h-11 items-center gap-2 text-sm" htmlFor={fallbackId}>
        <input
          id={fallbackId}
          type="checkbox"
          checked={value === null}
          disabled={disabled}
          onChange={(event) => onChange(event.target.checked ? null : source)}
        />
        {t('translation.useOriginal')}
      </label>
      {field === 'name' ? (
        <TextField
          id={`translation-${field}`}
          label={t('translation.fieldLanguage', { field: label, language: t(languageMessage[language]) })}
          lang={language}
          dir="auto"
          maxLength={MAX_NAME_LENGTH}
          required={value !== null}
          disabled={disabled || value === null}
          value={value ?? ''}
          placeholder={source}
          onChange={(event) => onChange(event.target.value)}
        />
      ) : (
        <TextAreaField
          id={`translation-${field}`}
          label={t('translation.fieldLanguage', { field: label, language: t(languageMessage[language]) })}
          lang={language}
          dir="auto"
          rows={3}
          maxLength={MAX_NOTES_LENGTH}
          disabled={disabled || value === null}
          value={value ?? ''}
          placeholder={source}
          onChange={(event) => onChange(event.target.value)}
        />
      )}
    </fieldset>
  );
}
