import type { KeyboardEvent } from 'react';

import type { AmendmentTarget } from '@/domain/activities/preparationAmendments';
import { formatAmount } from '@/domain/catalogue/productCatalogue';
import type { AmendmentAmount } from '@/features/planning/hooks/useAmendmentAmount';
import { amendmentSurface } from '@/features/planning/utils/amendmentSurface';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { plainInput } from '@/shared/ui/classNames';
import { keepValueOnWheel } from '@/shared/ui/numberInput';
import { Select } from '@/shared/ui/Select';
import { massUnits } from '@/shared/units/mass';

type Props = {
  target: AmendmentTarget;
  /** Grams per square metre the estimate uses, when the product has a rate. */
  rate: number | undefined;
  /** The reference material the rate comes from, when it is the starter rate. */
  material: string | undefined;
  amount: AmendmentAmount;
  onEnter: (event: KeyboardEvent<HTMLInputElement>) => void;
};

/** The estimate of an amendment and the amount and unit to add. */
export function AmendmentAmountFields({ target, rate, material, amount, onEnter }: Props) {
  const { t, locale } = useI18n();
  return (
    <>
      {rate !== undefined && (
        <p>
          {t('amendment.estimate', {
            rate: formatAmount(rate, 'g', locale),
            area: amendmentSurface(target, locale),
          })}
        </p>
      )}
      {material && <p>{t('amendment.reference', { material })}</p>}
      <p>{t('amendment.reviewAmount')}</p>
      <div className="grid grid-cols-2 gap-2">
        <label>
          {t('amendment.total')}
          <input
            className={`mt-1 ${plainInput}`}
            type="number"
            onWheel={keepValueOnWheel}
            step="any"
            min={0}
            value={amount.amount}
            aria-invalid={amount.invalid || undefined}
            onKeyDown={onEnter}
            onChange={(event) => amount.edit(event.target.value)}
          />
        </label>
        <label>
          {t('product.unit')}
          <Select className="mt-1 w-full" value={amount.unit} values={massUnits} onChoose={amount.changeUnit}>
            <option>g</option>
            <option>kg</option>
          </Select>
        </label>
      </div>
    </>
  );
}
