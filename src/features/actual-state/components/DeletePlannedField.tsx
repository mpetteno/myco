import { useI18n } from '@/shared/i18n/I18nProvider';
import { CheckboxField } from '@/shared/ui/CheckboxField';
import { Hint } from '@/shared/ui/Hint';

type Props = {
  /** How many activities are still planned from the draft; undefined when that is not known. */
  count: number | undefined;
  checked: boolean;
  onChange: (checked: boolean) => void;
};

/** Whether the work a deleted draft put in the calendar goes with it. */
export function DeletePlannedField({ count, checked, onChange }: Props) {
  const { t } = useI18n();
  return (
    <div>
      <CheckboxField
        label={t('draft.deletePlanned')}
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
      />
      {count !== undefined && <Hint>{t('draft.deletePlannedCount', { count })}</Hint>}
    </div>
  );
}
