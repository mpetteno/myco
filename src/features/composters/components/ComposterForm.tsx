import { useState } from 'react';
import type { FormEvent } from 'react';

import { MAX_NAME_LENGTH } from '@/domain/fieldLimits';
import type { Bed } from '@/domain/layout/bed';
import { composterShapes, validComposterShape } from '@/domain/layout/composter';
import type { Composter, ComposterDetails, ComposterShape } from '@/domain/layout/composter';
import { GRID_SIZE_CM } from '@/domain/layout/garden';
import { errorText } from '@/shared/errors/dataError';
import type { DataError } from '@/shared/errors/dataError';
import { useSave } from '@/shared/hooks/useSave';
import type { TranslationKey } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { useFormLeave } from '@/shared/navigation/workspaceNavigationContext';
import { Button } from '@/shared/ui/Button';
import { ErrorText } from '@/shared/ui/ErrorText';
import { useScopedId } from '@/shared/ui/FieldScope';
import { NumberField } from '@/shared/ui/NumberField';
import { SelectField } from '@/shared/ui/SelectField';
import { TextField } from '@/shared/ui/TextField';

import { ComposterCapacity } from './ComposterCapacity';
import { ComposterCoverage } from './ComposterCoverage';

export function ComposterForm({
  composter,
  beds,
  disabled,
  onSave,
  onRemove,
}: {
  composter?: Composter;
  beds: readonly Bed[];
  disabled?: boolean;
  onSave: (details: ComposterDetails) => DataError | null | Promise<DataError | null>;
  onRemove?: () => void;
}) {
  const { t } = useI18n();
  const formId = useScopedId('composter-dimensions');
  const defaults = {
    name: composter?.name ?? t('composter.name'),
    shape: composter?.shape ?? 'cube',
    side: composter?.shape === 'cube' ? String(composter.sideCm) : '',
    radius: composter?.shape === 'cylinder' ? String(composter.radiusCm) : '',
    height: composter?.shape === 'cylinder' ? String(composter.heightCm) : '',
  };
  const [fields, setFields] = useState(defaults);
  // The first field that could not be saved, when the last save was not sent for it.
  const [invalid, setInvalid] = useState<TranslationKey | null>(null);
  const save = useSave<ComposterDetails, void>({
    name: 'composter',
    save: async (details) => {
      const refused = await onSave(details);
      if (refused) throw refused;
    },
  });
  const saving = save.pending;
  const shape: ComposterShape =
    fields.shape === 'cube'
      ? { shape: 'cube', sideCm: Number(fields.side) }
      : { shape: 'cylinder', radiusCm: Number(fields.radius), heightCm: Number(fields.height) };
  const validShape = validComposterShape(shape);
  const dirty =
    fields.name.trim() !== defaults.name ||
    shape.shape !== defaults.shape ||
    (shape.shape === 'cube'
      ? shape.sideCm !== Number(defaults.side)
      : shape.radiusCm !== Number(defaults.radius) || shape.heightCm !== Number(defaults.height));

  async function submit(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    if (disabled) return false;
    if (composter && !dirty) return true;
    const name = fields.name.trim();
    const problem = invalidField(name, shape, validShape);
    setInvalid(problem);
    if (problem) return false;
    const { status } = await save.run({ ...shape, name });
    if (status !== 'saved') return false;
    setFields((current) => ({
      ...current,
      name,
      ...(shape.shape === 'cube'
        ? { side: String(shape.sideCm) }
        : { radius: String(shape.radiusCm), height: String(shape.heightCm) }),
    }));
    return true;
  }
  const form = useFormLeave({
    dirty,
    pending: saving,
    submit,
    discard: () => {
      setFields(defaults);
      setInvalid(null);
      save.clear();
    },
  });
  const refusal = invalid ? t(invalid) : save.failure && errorText(save.failure, t);

  return (
    <>
      <form id={formId} ref={form} onSubmit={submit} noValidate inert={disabled || saving} className="space-y-4">
        <TextField
          id="composter-name"
          label={t('editor.name')}
          value={fields.name}
          required
          maxLength={MAX_NAME_LENGTH}
          onChange={(event) => setFields({ ...fields, name: event.target.value })}
        />
        <SelectField
          id="composter-shape"
          label={t('composter.shape')}
          value={fields.shape}
          values={composterShapes}
          onChoose={(shape) => setFields({ ...fields, shape })}
        >
          <option value="cube">{t('composter.cube')}</option>
          <option value="cylinder">{t('composter.cylinder')}</option>
        </SelectField>
        {fields.shape === 'cube' ? (
          <NumberField
            id="composter-side"
            label={t('composter.side')}
            value={fields.side}
            min={GRID_SIZE_CM}
            step={GRID_SIZE_CM}
            required
            onChange={(event) => setFields({ ...fields, side: event.target.value })}
          />
        ) : (
          <>
            <NumberField
              id="composter-radius"
              label={t('composter.radius')}
              value={fields.radius}
              min={GRID_SIZE_CM / 2}
              step={GRID_SIZE_CM / 2}
              required
              onChange={(event) => setFields({ ...fields, radius: event.target.value })}
            />
            <NumberField
              id="composter-height"
              label={t('composter.height')}
              value={fields.height}
              min={1}
              step={1}
              required
              onChange={(event) => setFields({ ...fields, height: event.target.value })}
            />
          </>
        )}
        {validShape && <ComposterCapacity shape={shape} />}
      </form>
      <ComposterCoverage shape={validShape ? shape : undefined} beds={beds} />
      <div data-phone-form-actions className="space-y-2">
        {refusal && <ErrorText role="alert">{refusal}</ErrorText>}
        <Button type="submit" form={formId} disabled={disabled || saving || (!!composter && !dirty)}>
          {t(composter ? 'composter.save' : 'composter.add')}
        </Button>
      </div>
      {onRemove && (
        <div className="border-t border-stone-200 pt-4 dark:border-stone-800">
          <Button variant="danger" disabled={disabled || saving} onClick={onRemove}>
            {t('composter.remove')}
          </Button>
        </div>
      )}
    </>
  );
}

// The message for the first field that cannot be saved: the name, then the shape.
function invalidField(name: string, shape: ComposterShape, validShape: boolean): TranslationKey | null {
  if (!name || name.length > MAX_NAME_LENGTH) return 'composter.invalidName';
  if (validShape) return null;
  return shape.shape === 'cube' ? 'composter.invalidCube' : 'composter.invalidCylinder';
}
