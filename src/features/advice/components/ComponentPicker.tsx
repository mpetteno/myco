import { cropLetter } from '@/domain/layout/cropLetter';
import type { MixedPattern } from '@/domain/layout/rowPattern';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { SelectField } from '@/shared/ui/SelectField';

export function ComponentPicker({
  id,
  pattern,
  value,
  onChange,
}: {
  id: string;
  pattern: MixedPattern;
  value: string;
  onChange: (id: string) => void;
}) {
  const { t } = useI18n();
  const display = useCatalogueText();
  return (
    <SelectField
      id={id}
      label={t('suggestions.component')}
      value={value}
      onChange={(event) => onChange(event.target.value)}
    >
      {pattern.components.map((entry, index) => (
        <option key={entry.id} value={entry.id}>
          {t('suggestions.patternCrop', {
            letter: cropLetter(index),
            crop: display.crop(entry.crop) || '—',
          })}
        </option>
      ))}
    </SelectField>
  );
}
