import type { ProductUnit } from '@/domain/catalogue/productCatalogue';
import { productUnits } from '@/domain/catalogue/productCatalogue';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { NumberField } from '@/shared/ui/NumberField';
import { SelectField } from '@/shared/ui/SelectField';

export function RateInput({
  amount,
  unit,
  onAmount,
  onUnit,
  label,
  required,
  readOnly,
}: {
  amount: string;
  unit: ProductUnit;
  onAmount: (value: string) => void;
  onUnit: (value: ProductUnit) => void;
  label: string;
  required?: boolean;
  readOnly?: boolean;
}) {
  const { t } = useI18n();
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <NumberField
        id="ground-rate-amount"
        label={label}
        unit=""
        required={required}
        disabled={readOnly}
        min={Number.MIN_VALUE}
        max={Number.MAX_SAFE_INTEGER}
        step="any"
        value={amount}
        onChange={(e) => onAmount(e.target.value)}
      />
      <SelectField
        id="ground-rate-unit"
        label={t('ground.unit')}
        value={unit}
        disabled={readOnly}
        onChange={(e) => onUnit(e.target.value as ProductUnit)}
      >
        {productUnits.map((value) => (
          <option key={value}>{value}</option>
        ))}
      </SelectField>
    </div>
  );
}
