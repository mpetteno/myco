import { useState } from 'react';

import { useChanged } from '@/shared/hooks/useChanged';
import { useI18n } from '@/shared/i18n/I18nProvider';

import { Button } from './Button';
import { dividedSection } from './classNames';
import { ErrorText } from './ErrorText';
import { useScopedId } from './FieldScope';
import { Hint } from './Hint';
import { NumberField } from './NumberField';

type Geometry = { xCm: number; yCm: number; widthCm: number; lengthCm: number };

type Props = {
  id: string;
  value: Geometry;
  /** What the position is measured from. It chooses the labels. */
  container: 'garden' | 'bed';
  /** The step, in centimetres, that positions and sizes keep to. */
  gridCm: number;
  /** Edits width and length too. Without it, the position only. */
  size?: boolean;
  /** Returns why the geometry is refused, as text to show, or null once it is saved. */
  onSave: (next: Geometry) => string | null;
};

export function GeometryForm({ id, value, container, gridCm, size = false, onSave }: Props) {
  const { t } = useI18n();
  const errorId = useScopedId(`${id}-error`);
  const [fields, setFields] = useState(() =>
    Object.fromEntries(Object.entries(value).map(([key, n]) => [key, String(n)])),
  );
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  if (useChanged([value.xCm, value.yCm, value.widthCm, value.lengthCm])) {
    setFields({
      xCm: String(value.xCm),
      yCm: String(value.yCm),
      widthCm: String(value.widthCm),
      lengthCm: String(value.lengthCm),
    });
  }
  const keys = size ? (['xCm', 'yCm', 'widthCm', 'lengthCm'] as const) : (['xCm', 'yCm'] as const);
  const labels = {
    xCm: t(container === 'garden' ? 'editor.fromGardenLeft' : 'editor.fromBedLeft'),
    yCm: t(container === 'garden' ? 'editor.fromGardenTop' : 'editor.fromBedTop'),
    widthCm: t('editor.width'),
    lengthCm: t('editor.length'),
  };
  return (
    <details className={dividedSection}>
      <summary className="min-h-11 cursor-pointer py-3 text-sm font-semibold">
        {size ? t('editor.areaBounds') : t('editor.gardenPosition')}
      </summary>
      <form
        noValidate
        className="space-y-3"
        onSubmit={(event) => {
          event.preventDefault();
          setError('');
          setMessage('');
          const next = { ...value };
          for (const key of keys) {
            const n = Number(fields[key]);
            if (
              !fields[key]?.trim() ||
              !Number.isSafeInteger(n) ||
              n % gridCm !== 0 ||
              n < (key === 'widthCm' || key === 'lengthCm' ? gridCm : 0)
            ) {
              setError(t('editor.geometryInvalid'));
              return;
            }
            next[key] = n;
          }
          const problem = onSave(next);
          if (problem) setError(problem);
          else setMessage(t('editor.positionUpdated'));
        }}
      >
        <Hint size="sm">
          {t(size ? 'editor.geometryAreaHelp' : 'editor.geometryPositionHelp', {
            container: t(container === 'garden' ? 'editor.containerGarden' : 'editor.containerBed'),
          })}
        </Hint>
        <div className="grid grid-cols-2 gap-3">
          {keys.map((key) => (
            <NumberField
              key={key}
              id={`${id}-${key}`}
              label={labels[key]}
              min={key === 'widthCm' || key === 'lengthCm' ? gridCm : 0}
              step={gridCm}
              value={fields[key] ?? ''}
              aria-describedby={errorId}
              onChange={(event) => {
                setFields({ ...fields, [key]: event.target.value });
                setMessage('');
                setError('');
              }}
            />
          ))}
        </div>
        <ErrorText id={errorId} role="alert">
          {error}
        </ErrorText>
        <Button variant="secondary" type="submit">
          {size ? t('editor.updateBounds') : t('editor.updatePosition')}
        </Button>
        <p role="status" className="text-sm empty:hidden">
          {message}
        </p>
      </form>
    </details>
  );
}
