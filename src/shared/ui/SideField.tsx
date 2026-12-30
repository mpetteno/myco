import { useState } from 'react';
import type { ComponentProps } from 'react';

import { useI18n } from '@/shared/i18n/I18nProvider';
import { cmAsTyped, typedAsCm } from '@/shared/units/length';
import type { LengthUnit } from '@/shared/units/length';

import { NumberField } from './NumberField';
import { roundedSideText } from './savedSizes';
import type { SizeKey } from './savedSizes';
import { StatusText } from './StatusText';
import { usePressEnd } from './usePressEnd';

type SideFieldProps = Pick<ComponentProps<typeof NumberField>, 'id' | 'error' | 'disabled' | 'aria-describedby'> & {
  side: Extract<SizeKey, 'widthCm' | 'lengthCm'>;
  /** The side as typed, in centimetres whatever the unit of the field. */
  value: string;
  onValue: (typedCm: string) => void;
  /** The step, in centimetres, that sizes keep to, which is the smallest side too. */
  gridCm: number;
  /** The unit it is shown and typed in: centimetres unless given. */
  unit?: LengthUnit;
  /**
   * The size the layout keeps of a typed one, or null when it cannot be one. The side is then brought
   * to it on leaving the field; without it the form rounds and says so when it is sent.
   */
  rounded?: (typedCm: string) => number | null;
};

/**
 * The width or the length of something. With `rounded`, for something new, a side off the grid is
 * rounded once the field is left, and the field says so, as nothing would after the form is sent.
 */
export function SideField({ side, value, onValue, gridCm, unit = 'cm', rounded, ...props }: SideFieldProps) {
  const { t, locale } = useI18n();
  const [roundedCm, setRoundedCm] = useState<number>();
  // The text as typed, which its centimetres cannot give back: the "12.50" of 1250.
  const [typed, setTyped] = useState<{ readonly text: string; readonly unit: LengthUnit }>();
  const kept = typed?.unit === unit && typedAsCm(typed.text, unit) === value;
  const press = usePressEnd(true);
  const step = cmAsTyped(String(gridCm), unit);
  return (
    <div className="space-y-1.5">
      <NumberField
        {...props}
        label={t(side === 'widthCm' ? 'editor.width' : 'editor.length')}
        unit={unit}
        min={step}
        step={step}
        required
        value={kept ? typed.text : cmAsTyped(value, unit)}
        onFocus={press.cancel}
        onChange={(event) => {
          setRoundedCm(undefined);
          setTyped({ text: event.target.value, unit });
          onValue(typedAsCm(event.target.value, unit));
        }}
        onBlur={(event) => {
          const field = event.currentTarget;
          // The press that left the field may have sent the form, which empties it: read what it holds then.
          press.afterPress(() => {
            const typedCm = typedAsCm(field.value, unit);
            const sizeCm = rounded?.(typedCm) ?? null;
            if (sizeCm === null || sizeCm === Number(typedCm)) return;
            setRoundedCm(sizeCm);
            onValue(String(sizeCm));
          });
        }}
      />
      {rounded && (
        <StatusText>
          {roundedCm !== undefined &&
            value === String(roundedCm) &&
            roundedSideText(side, roundedCm, { t, locale }, unit)}
        </StatusText>
      )}
    </div>
  );
}
