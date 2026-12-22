import { useState } from 'react';
import type { FormEvent } from 'react';

import { GRID_SIZE_CM, parseDimensionCm } from '@/domain/layout/garden';
import type { GardenDimensions } from '@/domain/layout/garden';
import { useChanged } from '@/shared/hooks/useChanged';
import { messageText } from '@/shared/i18n/i18n';
import type { Message, TranslationKey } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { ErrorText } from '@/shared/ui/ErrorText';
import { useScopedId } from '@/shared/ui/FieldScope';
import { Hint } from '@/shared/ui/Hint';
import { NumberField } from '@/shared/ui/NumberField';

type GardenDimensionsFormProps = {
  onApply: (dimensions: GardenDimensions) => Message | null;
  dimensions: GardenDimensions;
  /** Called after a size is applied exactly as typed. A rounded size keeps the form open so its message is seen. */
  onApplied?: () => void;
};

export function GardenDimensionsForm({ onApply, dimensions, onApplied }: GardenDimensionsFormProps) {
  const { t } = useI18n();
  const helpId = useScopedId('dimension-help'),
    errorId = useScopedId('dimension-error');
  const [width, setWidth] = useState(String(dimensions.widthCm));
  const [length, setLength] = useState(String(dimensions.lengthCm));
  // Why the last apply was refused, and what an apply said with the size it applied: both worded while the form draws.
  const [refusal, setRefusal] = useState<Message | null>(null);
  const [applied, setApplied] = useState<{ key: TranslationKey; size: string }>();
  const size = `${dimensions.widthCm}×${dimensions.lengthCm}`;
  // Undo, Redo or another editor can change the size while the form is open: show the size now in
  // force, and drop the message of a size no longer in force.
  if (useChanged([dimensions.widthCm, dimensions.lengthCm])) {
    setWidth(String(dimensions.widthCm));
    setLength(String(dimensions.lengthCm));
    setRefusal(null);
    if (applied && applied.size !== size) setApplied(undefined);
  }
  const message = applied ? t(applied.key) : '';
  const error = refusal ? messageText(t, refusal) : '';

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const widthCm = parseDimensionCm(width);
    const lengthCm = parseDimensionCm(length);
    if (widthCm === null || lengthCm === null) {
      setRefusal({ key: 'editor.dimensionsInvalid' });
      setApplied(undefined);
      return;
    }
    const wasSnapped = widthCm !== Number(width) || lengthCm !== Number(length);
    const problem = onApply({ widthCm, lengthCm });
    if (problem) {
      setRefusal(problem);
      setApplied(undefined);
      return;
    }
    setWidth(String(widthCm));
    setLength(String(lengthCm));
    setRefusal(null);
    setApplied({
      key: wasSnapped ? 'editor.dimensionsRounded' : 'editor.gardenApplied',
      size: `${widthCm}×${lengthCm}`,
    });
    if (!wasSnapped) onApplied?.();
  }

  return (
    <form noValidate onSubmit={handleSubmit} className="space-y-5">
      <Hint size="sm" id={helpId}>
        {t('editor.dimensionsSnap')}
      </Hint>
      <NumberField
        id="garden-width"
        label={t('editor.width')}
        min={GRID_SIZE_CM}
        step={GRID_SIZE_CM}
        required
        value={width}
        onChange={(event) => setWidth(event.target.value)}
        aria-describedby={`${helpId} ${errorId}`}
        aria-invalid={error ? true : undefined}
      />
      <NumberField
        id="garden-length"
        label={t('editor.length')}
        min={GRID_SIZE_CM}
        step={GRID_SIZE_CM}
        required
        value={length}
        onChange={(event) => setLength(event.target.value)}
        aria-describedby={`${helpId} ${errorId}`}
        aria-invalid={error ? true : undefined}
      />
      <ErrorText id={errorId} role="alert">
        {error}
      </ErrorText>
      <Button type="submit">{dimensions ? t('editor.updateGarden') : t('editor.createGarden')}</Button>
      <p role="status" className="text-sm text-stone-600 empty:hidden dark:text-stone-400">
        {message}
      </p>
    </form>
  );
}
