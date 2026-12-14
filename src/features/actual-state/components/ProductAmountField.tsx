import { useI18n } from '@/shared/i18n/I18nProvider';
import { plainInput } from '@/shared/ui/classNames';

type Props = {
  /** The unit of the product's dose. */
  unit: string;
  value: string;
  onChange: (value: string) => void;
};

/** The amount of product actually applied, in the unit of its dose. */
export function ProductAmountField({ unit, value, onChange }: Props) {
  const { t } = useI18n();
  return (
    <label className="block text-sm">
      {t('ground.actual')} ({unit})
      <input
        type="number"
        step="any"
        min="0"
        required
        className={plainInput}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </label>
  );
}
