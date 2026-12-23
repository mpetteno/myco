import { useState } from 'react';
import type { FormEvent } from 'react';

import { dimensionProblem, GRID_SIZE_CM, parseDimensionCm } from '@/domain/layout/garden';
import type { SizeCm } from '@/domain/layout/garden';
import { useChanged } from '@/shared/hooks/useChanged';
import { messageText } from '@/shared/i18n/i18n';
import type { Message } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { useFormLeave } from '@/shared/navigation/workspaceNavigationContext';
import { Button } from '@/shared/ui/Button';
import { ErrorText } from '@/shared/ui/ErrorText';
import { useScopedId } from '@/shared/ui/FieldScope';
import { useInvalidFocus } from '@/shared/ui/focusFirstInvalid';
import { Hint } from '@/shared/ui/Hint';
import { LengthUnitField } from '@/shared/ui/LengthUnitField';
import { followed, roundedSizes, roundedText } from '@/shared/ui/savedSizes';
import type { RoundedSizes } from '@/shared/ui/savedSizes';
import { SideField } from '@/shared/ui/SideField';
import { StatusText } from '@/shared/ui/StatusText';
import { readingUnit } from '@/shared/units/length';

type GardenDimensionsFormProps = {
  onApply: (dimensions: SizeCm) => Message | null;
  dimensions: SizeCm;
  /** Called after a size is applied exactly as typed. A rounded size keeps the form open so its message is seen. */
  onApplied?: () => void;
};

// Why the last press applied nothing: the sides to correct, or the reason of the whole size.
type Refusal = { readonly width?: boolean; readonly length?: boolean; readonly whole?: Message };

export function GardenDimensionsForm({ onApply, dimensions, onApplied }: GardenDimensionsFormProps) {
  const { t, locale } = useI18n();
  const helpId = useScopedId('dimension-help'),
    errorId = useScopedId('dimension-error');
  const [width, setWidth] = useState(String(dimensions.widthCm));
  const [length, setLength] = useState(String(dimensions.lengthCm));
  // The unit the sides are typed in; they are kept as typed, in centimetres.
  const [unit, setUnit] = useState(() => readingUnit(Math.max(dimensions.widthCm, dimensions.lengthCm)));
  // The size the fields were last brought to.
  const [shown, setShown] = useState(dimensions);
  const [refusal, setRefusal] = useState<Refusal>({});
  // The size of the last press that applied one, and the sides it rounded.
  const [applied, setApplied] = useState<{ size: string; rounded: RoundedSizes }>();
  const size = sizeKey(dimensions);
  // Undo, Redo or another editor can change the size while the form is open: show the size now in
  // force, but for a side still being typed, and drop the message of a size no longer in force.
  if (useChanged([dimensions.widthCm, dimensions.lengthCm])) {
    setWidth(followed(width, shown.widthCm, dimensions.widthCm));
    setLength(followed(length, shown.lengthCm, dimensions.lengthCm));
    setShown(dimensions);
    setRefusal({});
    if (applied && applied.size !== size) setApplied(undefined);
  }

  const leave = useFormLeave({
    dirty: width !== String(dimensions.widthCm) || length !== String(dimensions.lengthCm),
    submit: async (event) => handleSubmit(event),
    discard: () => {
      setWidth(String(dimensions.widthCm));
      setLength(String(dimensions.lengthCm));
      setRefusal({});
    },
  });
  const { form, refuse } = useInvalidFocus(leave);

  // Answers whether the size was applied, as the leave prompt asks.
  function handleSubmit(event?: FormEvent<HTMLFormElement>): boolean {
    event?.preventDefault();
    setApplied(undefined);
    const widthCm = parseDimensionCm(width);
    const lengthCm = parseDimensionCm(length);
    if (widthCm === null || lengthCm === null) {
      setRefusal({ width: widthCm === null, length: lengthCm === null });
      refuse();
      return false;
    }
    const next = { widthCm, lengthCm };
    const problem = onApply(next);
    setRefusal(problem ? { whole: problem } : {});
    if (problem) return false;
    const rounded = roundedSizes({ widthCm: width, lengthCm: length }, next);
    setWidth(String(widthCm));
    setLength(String(lengthCm));
    setShown(next);
    setApplied({ size: sizeKey(next), rounded });
    if (!Object.keys(rounded).length) onApplied?.();
    return true;
  }

  return (
    <form ref={form} noValidate onSubmit={handleSubmit} className="space-y-5">
      <Hint size="sm" id={helpId}>
        {t('editor.dimensionsSnap')}
      </Hint>
      <LengthUnitField id="garden-unit" unit={unit} onUnit={setUnit} />
      <SideField
        id="garden-width"
        side="widthCm"
        gridCm={GRID_SIZE_CM}
        unit={unit}
        value={width}
        error={refusal.width ? t(dimensionProblem(width)) : undefined}
        onValue={(typed) => {
          setWidth(typed);
          setApplied(undefined);
          setRefusal({ ...refusal, width: false });
        }}
        aria-describedby={`${helpId} ${errorId}`}
      />
      <SideField
        id="garden-length"
        side="lengthCm"
        gridCm={GRID_SIZE_CM}
        unit={unit}
        value={length}
        error={refusal.length ? t(dimensionProblem(length)) : undefined}
        onValue={(typed) => {
          setLength(typed);
          setApplied(undefined);
          setRefusal({ ...refusal, length: false });
        }}
        aria-describedby={`${helpId} ${errorId}`}
      />
      <ErrorText id={errorId} role="alert">
        {refusal.whole && messageText(t, refusal.whole)}
      </ErrorText>
      <Button type="submit">{t('editor.updateGarden')}</Button>
      <StatusText>
        {applied && (roundedText(applied.rounded, { t, locale }, unit) || t('editor.gardenApplied'))}
      </StatusText>
    </form>
  );
}

const sizeKey = ({ widthCm, lengthCm }: SizeCm) => `${widthCm}×${lengthCm}`;
