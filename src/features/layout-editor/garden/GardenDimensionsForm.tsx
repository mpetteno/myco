import { useState } from 'react';
import type { FormEvent } from 'react';

import { GRID_SIZE_CM, parseDimensionCm } from '@/domain/layout/garden';
import type { GardenDimensions } from '@/domain/layout/garden';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { ErrorText } from '@/shared/ui/ErrorText';
import { useScopedId } from '@/shared/ui/FieldScope';
import { Hint } from '@/shared/ui/Hint';
import { NumberField } from '@/shared/ui/NumberField';

type GardenDimensionsFormProps = {
  onApply: (dimensions: GardenDimensions) => string | null;
  dimensions: GardenDimensions | null;
};

export function GardenDimensionsForm({ onApply, dimensions }: GardenDimensionsFormProps) {
  const { t } = useI18n();
  const helpId = useScopedId('dimension-help'),
    errorId = useScopedId('dimension-error');
  const [width, setWidth] = useState(dimensions ? String(dimensions.widthCm) : '');
  const [length, setLength] = useState(dimensions ? String(dimensions.lengthCm) : '');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const widthCm = parseDimensionCm(width);
    const lengthCm = parseDimensionCm(length);
    if (widthCm === null || lengthCm === null) {
      setError(t('editor.dimensionsInvalid'));
      setMessage('');
      return;
    }
    const wasSnapped = widthCm !== Number(width) || lengthCm !== Number(length);
    const problem = onApply({ widthCm, lengthCm });
    if (problem) {
      setError(problem);
      setMessage('');
      return;
    }
    setWidth(String(widthCm));
    setLength(String(lengthCm));
    setError('');
    setMessage(wasSnapped ? t('editor.dimensionsRounded') : t('editor.gardenApplied'));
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
