import { useState } from 'react';
import type { FormEvent } from 'react';

import { useChanged } from '@/shared/hooks/useChanged';
import { messageText } from '@/shared/i18n/i18n';
import type { Message, TranslationKey } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import type { EditorContext } from '@/shared/navigation/address';
import { useFormLeave } from '@/shared/navigation/workspaceNavigationContext';

import { Button } from './Button';
import { dividedSection } from './classNames';
import { Disclosure } from './Disclosure';
import { ErrorText } from './ErrorText';
import { useScopedId } from './FieldScope';
import { useInvalidFocus } from './focusFirstInvalid';
import { Hint } from './Hint';
import { NumberField } from './NumberField';
import { followed, roundedSizes, roundedText, sizeKeys } from './savedSizes';
import type { RoundedSizes, SizeKey } from './savedSizes';
import { StatusText } from './StatusText';

type Geometry = Readonly<Record<SizeKey, number>>;

type Props = {
  id: string;
  value: Geometry;
  /** What the position is measured from. It chooses the labels. */
  container: EditorContext;
  /** The step, in centimetres, that positions and sizes keep to. */
  gridCm: number;
  /** Edits width and length too. Without it, the position only. */
  size?: boolean;
  /** Returns why the geometry is refused, or null once it is saved. */
  onSave: (next: Geometry) => Message | null;
};

// Why the last press saved nothing: the measures to correct, or the reason of the whole.
type Refusal = { readonly fields?: Partial<Record<SizeKey, TranslationKey>>; readonly whole?: Message };

// What the last press saved, and the measures it rounded.
type Saved = { readonly geometry: Geometry; readonly rounded: RoundedSizes };

const positionKeys = ['xCm', 'yCm'] as const;

/**
 * The position, or the position and the size, of a bed in its garden or of an area in its bed. A
 * measure off the grid is rounded to it, and the form says which; one that cannot be is marked, and
 * the first takes the focus.
 */
export function GeometryForm({ id, value, container, gridCm, size = false, onSave }: Props) {
  const { t, locale } = useI18n();
  const errorId = useScopedId(`${id}-error`);
  const [fields, setFields] = useState(() => asTyped(value));
  // The geometry the fields were last brought to.
  const [shown, setShown] = useState(value);
  const [saved, setSaved] = useState<Saved | null>(null);
  const [refusal, setRefusal] = useState<Refusal>({});
  if (useChanged([value.xCm, value.yCm, value.widthCm, value.lengthCm])) {
    setFields(followedFields(fields, shown, value));
    setShown(value);
    setRefusal({});
    // Undo or the drawing moved it since: what the form said is no longer so.
    if (saved && !sameGeometry(saved.geometry, value)) setSaved(null);
  }
  const keys = size ? sizeKeys : positionKeys;
  const leave = useFormLeave({
    dirty: keys.some((key) => fields[key] !== String(value[key])),
    submit: async (event) => submit(event),
    discard: () => {
      setFields(asTyped(value));
      setRefusal({});
    },
  });
  const { form, refuse } = useInvalidFocus(leave);
  const labels = {
    xCm: t(container === 'garden' ? 'editor.fromGardenLeft' : 'editor.fromBedLeft'),
    yCm: t(container === 'garden' ? 'editor.fromGardenTop' : 'editor.fromBedTop'),
    widthCm: t('editor.width'),
    lengthCm: t('editor.length'),
  };

  // Answers whether the geometry was saved, as the leave prompt asks.
  function submit(event?: FormEvent<HTMLFormElement>): boolean {
    event?.preventDefault();
    setSaved(null);
    const entered = Object.fromEntries(keys.map((key) => [key, gridValue(fields[key], leastCm(key, gridCm), gridCm)]));
    const wrong = keys.filter((key) => entered[key] === null);
    if (wrong.length) {
      setRefusal({ fields: Object.fromEntries(wrong.map((key) => [key, problemOf(key, fields[key], gridCm)])) });
      refuse();
      return false;
    }
    const geometry: Geometry = { ...value, ...entered };
    const problem = onSave(geometry);
    setRefusal(problem ? { whole: problem } : {});
    if (problem) return false;
    setFields(asTyped(geometry));
    setShown(geometry);
    setSaved({ geometry, rounded: roundedSizes(fields, entered) });
    return true;
  }

  const savedText =
    saved && (roundedText(saved.rounded, { t, locale }) || t(size ? 'editor.boundsUpdated' : 'editor.positionUpdated'));
  return (
    <Disclosure inline className={dividedSection} title={size ? t('editor.areaBounds') : t('editor.gardenPosition')}>
      <form ref={form} noValidate className="space-y-3" onSubmit={submit}>
        <Hint size="sm">
          {t(size ? 'editor.geometryAreaHelp' : 'editor.geometryPositionHelp', {
            container: t(container === 'garden' ? 'editor.containerGarden' : 'editor.containerBed'),
          })}
        </Hint>
        <div className="grid grid-cols-2 gap-3">
          {keys.map((key) => {
            const problem = refusal.fields?.[key];
            return (
              <NumberField
                key={key}
                id={`${id}-${key}`}
                label={labels[key]}
                min={leastCm(key, gridCm)}
                step={gridCm}
                value={fields[key]}
                error={problem && t(problem)}
                aria-describedby={errorId}
                onChange={(event) => {
                  setFields({ ...fields, [key]: event.target.value });
                  setSaved(null);
                  setRefusal((current) => ({ fields: { ...current.fields, [key]: undefined } }));
                }}
              />
            );
          })}
        </div>
        <ErrorText id={errorId} role="alert">
          {refusal.whole && messageText(t, refusal.whole)}
        </ErrorText>
        <Button variant="secondary" type="submit">
          {size ? t('editor.updateBounds') : t('editor.updatePosition')}
        </Button>
        <StatusText>{savedText}</StatusText>
      </form>
    </Disclosure>
  );
}

const isSize = (key: SizeKey) => key === 'widthCm' || key === 'lengthCm';

const leastCm = (key: SizeKey, gridCm: number) => (isSize(key) ? gridCm : 0);

function problemOf(key: SizeKey, typed: string, gridCm: number): TranslationKey {
  if (!isSize(key)) return 'editor.positionInvalid';
  return Number(typed) > gridCm ? 'gardens.dimensionTooLarge' : 'gardens.dimensionInvalid';
}

const asTyped = (value: Geometry): Record<SizeKey, string> => ({
  xCm: String(value.xCm),
  yCm: String(value.yCm),
  widthCm: String(value.widthCm),
  lengthCm: String(value.lengthCm),
});

// What was typed and not saved stays when the geometry changes under the form.
function followedFields(fields: Record<SizeKey, string>, before: Geometry, now: Geometry): Record<SizeKey, string> {
  const of = (key: SizeKey) => followed(fields[key], before[key], now[key]);
  return { xCm: of('xCm'), yCm: of('yCm'), widthCm: of('widthCm'), lengthCm: of('lengthCm') };
}

const sameGeometry = (first: Geometry, second: Geometry) => sizeKeys.every((key) => first[key] === second[key]);

// A typed measure brought to the grid, or null when it is not a number or is under the least.
function gridValue(typed: string, leastAllowedCm: number, gridCm: number): number | null {
  const enteredCm = Number(typed);
  const valueCm = Math.round(enteredCm / gridCm) * gridCm;
  if (!typed.trim() || !(enteredCm >= leastAllowedCm) || !Number.isSafeInteger(valueCm)) return null;
  return valueCm;
}
