import { contentLanguageLabels } from '@/domain/catalogue/catalogueTranslation';
import type { ContentLanguage } from '@/domain/catalogue/catalogueTranslation';
import { MAX_NOTES_LENGTH, MAX_NAME_LENGTH } from '@/domain/fieldLimits';
import type { TranslationKey } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { useScopedId } from '@/shared/ui/FieldScope';
import { TextAreaField } from '@/shared/ui/TextAreaField';
import { TextField } from '@/shared/ui/TextField';

export function LanguageField({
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
  const label = t(labelKey(field));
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
          label={t('translation.fieldLanguage', { field: label, language: t(contentLanguageLabels[language]) })}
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
          label={t('translation.fieldLanguage', { field: label, language: t(contentLanguageLabels[language]) })}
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

// The name and the watering notes have labels of their own; every other field is notes.
function labelKey(field: string): TranslationKey {
  if (field === 'name') return 'translation.name';
  if (field === 'watering_notes') return 'translation.watering';
  return 'translation.notes';
}
