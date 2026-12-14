import type { mixedPattern } from '@/features/advice/utils/mixedPattern';
import { useCatalogueText } from '@/features/catalogue/localization/components/CatalogueTranslationsProvider';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { SelectField } from '@/shared/ui/SelectField';

export function ComponentPicker({
  id,
  pattern,
  value,
  onChange,
}: {
  id: string;
  pattern: NonNullable<ReturnType<typeof mixedPattern>>;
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
      {pattern.entries.map((entry, index) => (
        <option key={entry.id} value={entry.id}>
          {t(pattern.kind === 'in-row' ? 'suggestions.sequenceEntry' : 'suggestions.rowEntry', {
            number: index + 1,
            plant: display.plant(entry.plant) || '—',
          })}
        </option>
      ))}
    </SelectField>
  );
}
