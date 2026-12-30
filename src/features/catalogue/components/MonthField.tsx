import type { ComponentProps } from 'react';

import { monthName } from '@/domain/catalogue/calendarMonths';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { SelectField } from '@/shared/ui/SelectField';

type Props = Omit<ComponentProps<typeof SelectField>, 'children' | 'values' | 'onChoose'> & {
  /** What the first option says, for no month, in a field that may stay empty. */
  empty?: string;
};

/** A select of the twelve months, as numbers: a plain control, without a typed choice. */
export function MonthField({ empty, ...props }: Props) {
  const { locale } = useI18n();
  return (
    <SelectField {...props}>
      {empty !== undefined && <option value="">{empty}</option>}
      {Array.from({ length: 12 }, (_, index) => (
        <option key={index + 1} value={index + 1}>
          {monthName(index + 1, locale, 'long')}
        </option>
      ))}
    </SelectField>
  );
}
