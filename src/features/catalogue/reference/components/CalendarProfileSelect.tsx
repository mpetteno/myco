import type { CalendarProfile } from '@/domain/catalogue/referenceModel';
import { useCatalogueText } from '@/features/catalogue/localization/components/CatalogueTranslationsProvider';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { SelectField } from '@/shared/ui/SelectField';

type Props = {
  profiles: readonly CalendarProfile[];
  /** The profile shown, or empty when there is none. */
  value: string;
  onChange: (profileId: string) => void;
};

export function CalendarProfileSelect({ profiles, value, onChange }: Props) {
  const { t } = useI18n();
  const display = useCatalogueText();
  return (
    <SelectField
      id="growing-profile"
      label={t('seasonal.regional')}
      value={value}
      onChange={(event) => onChange(event.target.value)}
    >
      {profiles.map((item) => (
        <option key={item.id} value={item.id}>
          {display.field('calendar_profiles', { id: item.id }, 'name', String(item.name))}
        </option>
      ))}
    </SelectField>
  );
}
