import { useState } from 'react';

import { contentLanguages } from '@/domain/catalogue/catalogueTranslation';
import type { ContentLanguage, TranslationEntry } from '@/domain/catalogue/catalogueTranslation';
import { useCatalogueTranslations } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import type { LanguageDraft } from '@/features/catalogue/localization/hooks/useLanguageDraft';
import { languageNameKey } from '@/features/catalogue/localization/utils/languageNameKey';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { useGuardedClose } from '@/shared/navigation/workspaceNavigationContext';
import { Button } from '@/shared/ui/Button';
import { ErrorText } from '@/shared/ui/ErrorText';
import { Hint } from '@/shared/ui/Hint';
import { SelectField } from '@/shared/ui/SelectField';

import { LanguageField } from './LanguageField';

type Props = {
  entry: TranslationEntry;
  /** The entry's translations as edited, from `useLanguageDraft`. */
  draft: LanguageDraft;
  initialField: string;
  readOnly: boolean;
  sourceChanged: boolean;
  onClose: () => void;
  onReload: () => Promise<void>;
};

/**
 * The translations of one entry, one language at a time. Close with changes asks first, in the
 * same leave prompt as the sheet's own close.
 */
export function LanguageForm({ entry, draft, initialField, readOnly, sourceChanged, onClose, onReload }: Props) {
  const { t, locale } = useI18n(),
    state = useCatalogueTranslations();
  const [language, setLanguage] = useState<ContentLanguage>(locale === 'it' ? 'it' : 'en');
  const { fields, changed, original, pending, error, dirty, submit, formRef } = draft;
  const { close } = useGuardedClose(formRef, onClose);
  return (
    <form
      ref={formRef}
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
        values={contentLanguages}
        onChoose={setLanguage}
      >
        {contentLanguages.map((value) => (
          <option key={value} value={value}>
            {t(languageNameKey[value])}
            {changed.includes(value) ? ' *' : ''}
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
      <ErrorText role="alert">{error}</ErrorText>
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
      <Button type="button" variant="secondary" disabled={pending} onClick={close}>
        {t('language.close')}
      </Button>
    </form>
  );
}

// The field the dialog was opened for comes first; the others keep their order.
function initialFirst(a: string, b: string, initialField: string): number {
  if (a === initialField) return -1;
  if (b === initialField) return 1;
  return 0;
}
