import { useState } from 'react';

import { useChanged } from '@/shared/hooks/useChanged';
import { messageText } from '@/shared/i18n/i18n';
import type { Message } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';

import { Button } from './Button';
import { dividedSection } from './classNames';
import { Disclosure } from './Disclosure';
import { ErrorText } from './ErrorText';
import { useScopedId } from './FieldScope';
import { Hint } from './Hint';
import { NumberField } from './NumberField';
import { StatusText } from './StatusText';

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
  /** Returns why the geometry is refused, or null once it is saved. */
  onSave: (next: Geometry) => Message | null;
};

export function GeometryForm({ id, value, container, gridCm, size = false, onSave }: Props) {
  const { t } = useI18n();
  const errorId = useScopedId(`${id}-error`);
  const [fields, setFields] = useState(() =>
    Object.fromEntries(Object.entries(value).map(([key, sizeCm]) => [key, String(sizeCm)])),
  );
  // Whether the last press saved the geometry, and why it was refused.
  const [updated, setUpdated] = useState(false);
  const [refusal, setRefusal] = useState<Message | null>(null);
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
    <Disclosure inline className={dividedSection} title={size ? t('editor.areaBounds') : t('editor.gardenPosition')}>
      <form
        noValidate
        className="space-y-3"
        onSubmit={(event) => {
          event.preventDefault();
          setRefusal(null);
          setUpdated(false);
          const next = { ...value };
          for (const key of keys) {
            const entered = Number(fields[key]);
            if (
              !fields[key]?.trim() ||
              !Number.isSafeInteger(entered) ||
              entered % gridCm !== 0 ||
              entered < (key === 'widthCm' || key === 'lengthCm' ? gridCm : 0)
            ) {
              setRefusal({ key: 'editor.geometryInvalid' });
              return;
            }
            next[key] = entered;
          }
          const problem = onSave(next);
          setRefusal(problem);
          setUpdated(!problem);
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
                setUpdated(false);
                setRefusal(null);
              }}
            />
          ))}
        </div>
        <ErrorText id={errorId} role="alert">
          {refusal && messageText(t, refusal)}
        </ErrorText>
        <Button variant="secondary" type="submit">
          {size ? t('editor.updateBounds') : t('editor.updatePosition')}
        </Button>
        <StatusText>{updated && t('editor.positionUpdated')}</StatusText>
      </form>
    </Disclosure>
  );
}
