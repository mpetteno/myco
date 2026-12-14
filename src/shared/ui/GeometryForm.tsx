import { useEffect, useState } from 'react';

import { useI18n } from '@/shared/i18n/I18nProvider';

import { Button } from './Button';
import { useScopedId } from './FieldScope';
import { NumberField } from './NumberField';

type Geometry = { xCm: number; yCm: number; widthCm: number; lengthCm: number };
type Props = {
  id: string;
  value: Geometry;
  container: 'garden' | 'bed';
  /** The step, in centimetres, that positions and sizes keep to. */
  gridCm: number;
  size?: boolean;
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
  useEffect(() => {
    setFields({
      xCm: String(value.xCm),
      yCm: String(value.yCm),
      widthCm: String(value.widthCm),
      lengthCm: String(value.lengthCm),
    });
  }, [value.xCm, value.yCm, value.widthCm, value.lengthCm]);
  const keys = size ? (['xCm', 'yCm', 'widthCm', 'lengthCm'] as const) : (['xCm', 'yCm'] as const);
  const labels = {
    xCm: t(container === 'garden' ? 'editor.fromGardenLeft' : 'editor.fromBedLeft'),
    yCm: t(container === 'garden' ? 'editor.fromGardenTop' : 'editor.fromBedTop'),
    widthCm: t('editor.width'),
    lengthCm: t('editor.length'),
  };
  return (
    <details className="space-y-3 border-t border-stone-200 pt-3 dark:border-stone-700">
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
        <p className="text-sm text-stone-600 dark:text-stone-400">
          {t(size ? 'editor.geometryAreaHelp' : 'editor.geometryPositionHelp', {
            container: t(container === 'garden' ? 'editor.containerGarden' : 'editor.containerBed'),
          })}
        </p>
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
        <p id={errorId} role="alert" className="text-sm text-red-700 empty:hidden dark:text-red-400">
          {error}
        </p>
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
