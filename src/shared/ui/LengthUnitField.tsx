import type { TranslationKey } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { lengthUnits } from '@/shared/units/length';
import type { LengthUnit } from '@/shared/units/length';

import { SelectField } from './SelectField';

type LengthUnitFieldProps = {
  id: string;
  unit: LengthUnit;
  onUnit: (unit: LengthUnit) => void;
  disabled?: boolean;
};

const unitNames = { m: 'common.metres', cm: 'common.centimetres' } as const satisfies Record<
  LengthUnit,
  TranslationKey
>;

/**
 * The unit the sides of a garden are typed in. It is chosen and not typed, as the number keyboard
 * of a phone has no letter m.
 */
export function LengthUnitField({ id, unit, onUnit, disabled }: LengthUnitFieldProps) {
  const { t } = useI18n();
  return (
    <SelectField
      id={id}
      label={t('common.unit')}
      value={unit}
      disabled={disabled}
      values={lengthUnits}
      onChoose={onUnit}
    >
      {lengthUnits.map((item) => (
        <option key={item} value={item}>
          {t(unitNames[item])}
        </option>
      ))}
    </SelectField>
  );
}
