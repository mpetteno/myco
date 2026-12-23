import { useState } from 'react';
import type { ComponentProps } from 'react';

import { useI18n } from '@/shared/i18n/I18nProvider';

import { NumberField } from './NumberField';
import { roundedSideText } from './savedSizes';
import { StatusText } from './StatusText';
import { usePressEnd } from './usePressEnd';

type SideFieldProps = Pick<
  ComponentProps<typeof NumberField>,
  'id' | 'error' | 'min' | 'step' | 'required' | 'disabled' | 'aria-describedby'
> & {
  side: 'widthCm' | 'lengthCm';
  value: string;
  onValue: (typed: string) => void;
  /**
   * The size the layout keeps of a typed one, or null when it cannot be one. The side is then brought
   * to it on leaving the field; without it the form rounds and says so when it is sent.
   */
  rounded?: (typed: string) => number | null;
};

/**
 * The width or the length of something. With `rounded`, for something new, a side off the grid is
 * rounded once the field is left, and the field says so, as nothing would after the form is sent.
 */
export function SideField({ side, value, onValue, rounded, ...props }: SideFieldProps) {
  const { t, locale } = useI18n();
  const [roundedCm, setRoundedCm] = useState<number>();
  const press = usePressEnd(true);
  return (
    <div className="space-y-1.5">
      <NumberField
        {...props}
        label={t(side === 'widthCm' ? 'editor.width' : 'editor.length')}
        value={value}
        onFocus={press.cancel}
        onChange={(event) => {
          setRoundedCm(undefined);
          onValue(event.target.value);
        }}
        onBlur={(event) => {
          const field = event.currentTarget;
          // The press that left the field may have sent the form, which empties it: read what it holds then.
          press.afterPress(() => {
            const sizeCm = rounded?.(field.value) ?? null;
            if (sizeCm === null || sizeCm === Number(field.value)) return;
            setRoundedCm(sizeCm);
            onValue(String(sizeCm));
          });
        }}
      />
      <StatusText>
        {roundedCm !== undefined && value === String(roundedCm) && roundedSideText(side, roundedCm, { t, locale })}
      </StatusText>
    </div>
  );
}
