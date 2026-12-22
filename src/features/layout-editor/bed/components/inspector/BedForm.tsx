import { useState } from 'react';
import type { FormEvent } from 'react';

import { MAX_NAME_LENGTH } from '@/domain/fieldLimits';
import type { Bed, BedDetails } from '@/domain/layout/bed';
import { GRID_SIZE_CM, parseDimensionCm } from '@/domain/layout/garden';
import { useChanged } from '@/shared/hooks/useChanged';
import { messageText } from '@/shared/i18n/i18n';
import type { Message } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { useFormLeave } from '@/shared/navigation/workspaceNavigationContext';
import { Button } from '@/shared/ui/Button';
import { ErrorText } from '@/shared/ui/ErrorText';
import { useScopedId } from '@/shared/ui/FieldScope';
import { Hint } from '@/shared/ui/Hint';
import { NumberField } from '@/shared/ui/NumberField';
import { TextField } from '@/shared/ui/TextField';

type BedFormProps = {
  bed?: Bed;
  onSave: (details: BedDetails) => Message | null;
  showHeading?: boolean;
};

export function BedForm({ bed, onSave, showHeading = true }: BedFormProps) {
  const { t } = useI18n();
  const helpId = useScopedId('bed-help'),
    errorId = useScopedId('bed-error');
  const [name, setName] = useState(bed?.name ?? '');
  const [width, setWidth] = useState(bed ? String(bed.widthCm) : '');
  const [length, setLength] = useState(bed ? String(bed.lengthCm) : '');
  // Why the last save was refused, worded while the form draws.
  const [refusal, setRefusal] = useState<Message | null>(null);

  // A bed read again or saved elsewhere replaces what the form shows.
  const bedChanged = useChanged([bed?.name, bed?.widthCm, bed?.lengthCm]);
  if (bedChanged && bed) {
    setName(bed.name);
    setWidth(String(bed.widthCm));
    setLength(String(bed.lengthCm));
    setRefusal(null);
  }

  function handleSubmit(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    const widthCm = parseDimensionCm(width);
    const lengthCm = parseDimensionCm(length);
    if (!name.trim() || name.trim().length > MAX_NAME_LENGTH || widthCm === null || lengthCm === null) {
      setRefusal({ key: 'editor.bedInvalid' });
      return false;
    }
    const problem = onSave({ name: name.trim(), widthCm, lengthCm });
    setRefusal(problem);
    if (problem) return false;
    setName(bed ? name.trim() : '');
    setWidth(bed ? String(widthCm) : '');
    setLength(bed ? String(lengthCm) : '');
    return true;
  }
  const dirty =
    name !== (bed?.name ?? '') ||
    width !== (bed ? String(bed.widthCm) : '') ||
    length !== (bed ? String(bed.lengthCm) : '');
  const form = useFormLeave({
    dirty,
    submit: async (event) => handleSubmit(event),
    discard: () => {
      setName(bed?.name ?? '');
      setWidth(bed ? String(bed.widthCm) : '');
      setLength(bed ? String(bed.lengthCm) : '');
      setRefusal(null);
    },
  });

  return (
    <form ref={form} noValidate onSubmit={handleSubmit} className="space-y-4">
      <div className="space-y-1">
        {showHeading && <h3 className="font-semibold">{bed ? t('editor.editBed') : t('editor.addABed')}</h3>}
        <Hint size="sm" className="leading-relaxed" id={helpId}>
          {bed ? t('editor.positionFixed') : ''}
          {t('editor.dimensionsSnap')}
        </Hint>
      </div>
      <TextField
        id="bed-name"
        label={t('editor.name')}
        required
        maxLength={MAX_NAME_LENGTH}
        value={name}
        onChange={(event) => setName(event.target.value)}
        aria-describedby={errorId}
      />
      <NumberField
        id="bed-width"
        label={t('editor.width')}
        min={GRID_SIZE_CM}
        step={GRID_SIZE_CM}
        required
        value={width}
        onChange={(event) => setWidth(event.target.value)}
        aria-describedby={`${helpId} ${errorId}`}
      />
      <NumberField
        id="bed-length"
        label={t('editor.length')}
        min={GRID_SIZE_CM}
        step={GRID_SIZE_CM}
        required
        value={length}
        onChange={(event) => setLength(event.target.value)}
        aria-describedby={`${helpId} ${errorId}`}
      />
      <div data-phone-form-actions className="space-y-2">
        <ErrorText id={errorId} role="alert">
          {refusal && messageText(t, refusal)}
        </ErrorText>
        <Button type="submit">{bed ? t('editor.saveBed') : t('editor.addBed')}</Button>
      </div>
    </form>
  );
}
