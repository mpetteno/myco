import { useEffect, useImperativeHandle, useRef, useState } from 'react';
import type { FormEvent, Ref } from 'react';

import { contentLanguages } from '@/domain/catalogue/catalogueTranslation';
import type {
  CatalogueTranslation,
  ContentLanguage,
  TranslatedFields,
  TranslationEntry,
} from '@/domain/catalogue/catalogueTranslation';
import { saveEntryTranslations, translationError } from '@/features/catalogue/localization/api/translationRepository';
import { languageNameKey } from '@/features/catalogue/localization/utils/languageNameKey';
import { storageErrorText } from '@/shared/errors/gardenErrors';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { useFormLeave } from '@/shared/navigation/workspaceNavigationContext';
import { Button } from '@/shared/ui/Button';
import { ErrorText } from '@/shared/ui/ErrorText';
import { Hint } from '@/shared/ui/Hint';
import { SelectField } from '@/shared/ui/SelectField';

import { useCatalogueTranslations } from './CatalogueTranslationsProvider';
import { LanguageField } from './LanguageField';

export type LanguageFormHandle = { close: () => void };

export function LanguageForm({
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
  bridge: Ref<LanguageFormHandle>;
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
  const form = useFormLeave({ dirty: !readOnly && state.data.isAdmin && dirty, pending, submit, discard: reset });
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
          <Hint size="sm">{t(sourceChanged ? 'language.sourceChanged' : 'language.dialogHelp')}</Hint>
          <SelectField
            id="translation-language"
            label={t('translation.language')}
            value={language}
            disabled={pending}
            onChange={(event) => setLanguage(event.target.value as ContentLanguage)}
          >
            {contentLanguages.map((value) => (
              <option key={value} value={value}>
                {t(languageNameKey[value])}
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
          {error && <ErrorText role="alert">{error}</ErrorText>}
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
