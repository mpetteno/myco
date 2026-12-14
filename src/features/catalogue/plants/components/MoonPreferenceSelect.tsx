import { moonPreferenceLabels, moonPreferences } from '@/domain/catalogue/catalogue';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { SelectField } from '@/shared/ui/SelectField';

type Props = {
  field: { id: string; label: string; value: string; required?: boolean; disabled: boolean };
  /** The crop's moon preference, shown on the cultivar's "inherit" option. */
  inherited: unknown;
  /** Whether the entry is a cultivar, which can inherit the crop's preference. */
  inheritable: boolean;
  onChange: (value: string) => void;
};

export function MoonPreferenceSelect({ field, inherited, inheritable, onChange }: Props) {
  const { t } = useI18n();
  return (
    <SelectField {...field} onChange={(event) => onChange(event.target.value)}>
      {inheritable && (
        <option value="">
          {t('planning.inheritMoon', {
            phase: t(moonPreferenceLabels[inherited === 'waxing' || inherited === 'waning' ? inherited : 'any']),
          })}
        </option>
      )}
      {moonPreferences.map((phase) => (
        <option key={phase} value={phase}>
          {t(moonPreferenceLabels[phase])}
        </option>
      ))}
    </SelectField>
  );
}
