import { useImperativeHandle, useState } from 'react';
import type { FormEvent, Ref } from 'react';

import { contentLanguages } from '@/domain/catalogue/catalogueTranslation';
import type { ContentLanguage, TranslationEntry } from '@/domain/catalogue/catalogueTranslation';
import { useCatalogueTranslations } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { useLanguageDraft } from '@/features/catalogue/localization/hooks/useLanguageDraft';
import { languageNameKey } from '@/features/catalogue/localization/utils/languageNameKey';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { ErrorText } from '@/shared/ui/ErrorText';
import { Hint } from '@/shared/ui/Hint';
import { SelectField } from '@/shared/ui/SelectField';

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
  // The React Compiler cannot compile this: it reads, while rendering, an object that holds a ref.
  'use no memo';
  const { t, locale } = useI18n(),
    state = useCatalogueTranslations();
  const [language, setLanguage] = useState<ContentLanguage>(locale === 'it' ? 'it' : 'en');
  const [confirm, setConfirm] = useState(false);
  const draft = useLanguageDraft({ entry, readOnly, onPending });
  const { fields, baseline, original, pending, error, dirty, submit } = draft;
  useImperativeHandle(bridge, () => ({
    close: () => {
      if (draft.isBusy()) return;
      if (dirty) setConfirm(true);
      else onClose();
    },
  }));
  return (
    <>
      <div hidden={confirm} inert={confirm}>
        <form
          ref={draft.form}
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
            .sort(([a], [b]) => initialFirst(a, b, initialField))
            .map(([key, source]) => (
              <LanguageField
                key={key}
                field={key}
                source={source ?? ''}
                value={fields[language][key]}
                language={language}
                disabled={draft.disabled}
                onChange={(value) => draft.change(language, key, value)}
              />
            ))}
          {error && <ErrorText role="alert">{error}</ErrorText>}
          {!state.data.isAdmin && <p className="text-sm">{t('translation.readOnly')}</p>}
          {draft.conflict && (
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
              if (!draft.form.current?.checkValidity()) {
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

// The field the dialog was opened for comes first; the others keep their order.
function initialFirst(a: string, b: string, initialField: string): number {
  if (a === initialField) return -1;
  if (b === initialField) return 1;
  return 0;
}
