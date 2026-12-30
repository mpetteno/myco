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
import { useInvalidFocus } from '@/shared/ui/focusFirstInvalid';
import { Hint } from '@/shared/ui/Hint';
import { SelectField } from '@/shared/ui/SelectField';
import { TextField } from '@/shared/ui/TextField';

import { ComposterCapacity } from './ComposterCapacity';
import { ComposterCoverage } from './ComposterCoverage';
import { ComposterSizeFields } from './ComposterSizeFields';

// Why each field cannot be saved. Another shape's sizes are not looked at.
type FieldProblems = {
  name?: TranslationKey;
  side?: TranslationKey;
  radius?: TranslationKey;
  height?: TranslationKey;
};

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
  // The last save was not sent: the fields that are wrong say why, until they are right.
  const [refused, setRefused] = useState(false);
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
  const name = fields.name.trim();
  const problems = fieldProblems(name, shape);
  const wrong = Object.values(problems).some(Boolean);
  const errorOf = (field: keyof FieldProblems) => {
    const problem = refused ? problems[field] : undefined;
    return problem && t(problem);
  };
  const dirty =
    name !== defaults.name ||
    shape.shape !== defaults.shape ||
    (shape.shape === 'cube'
      ? shape.sideCm !== Number(defaults.side)
      : shape.radiusCm !== Number(defaults.radius) || shape.heightCm !== Number(defaults.height));

  async function submit(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    if (disabled) return false;
    if (composter && !dirty) return true;
    setRefused(wrong);
    if (wrong) {
      save.clear();
      refuse();
      return false;
    }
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
  const leave = useFormLeave({
    dirty,
    pending: saving,
    submit,
    discard: () => {
      setFields(defaults);
      setRefused(false);
      save.clear();
    },
  });
  const { form, refuse } = useInvalidFocus(leave);

  return (
    <>
      {composter && <Hint>{t('composter.moveHelp')}</Hint>}
      <form id={formId} ref={form} onSubmit={submit} noValidate inert={disabled || saving} className="space-y-4">
        <TextField
          id="composter-name"
          label={t('editor.name')}
          value={fields.name}
          required
          maxLength={MAX_NAME_LENGTH}
          error={errorOf('name')}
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
        <ComposterSizeFields
          shape={fields.shape}
          sizes={fields}
          errorOf={errorOf}
          onChange={(size) => setFields({ ...fields, ...size })}
        />
        {validShape && <ComposterCapacity shape={shape} />}
      </form>
      <ComposterCoverage shape={validShape ? shape : undefined} beds={beds} />
      <div data-phone-form-actions className="space-y-2">
        {save.failure && <ErrorText role="alert">{errorText(save.failure, t)}</ErrorText>}
        <Button
          type="submit"
          form={formId}
          disabled={disabled || (!!composter && !dirty)}
          busy={saving}
          busyLabel={t('common.saving')}
        >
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

function fieldProblems(name: string, shape: ComposterShape): FieldProblems {
  const named = { name: name && name.length <= MAX_NAME_LENGTH ? undefined : 'composter.invalidName' } as const;
  if (shape.shape === 'cube')
    return { ...named, side: validComposterShape(shape) ? undefined : 'composter.invalidCube' };
  // Each size is checked beside a right one of the other.
  return {
    ...named,
    radius: validComposterShape({ ...shape, heightCm: 1 }) ? undefined : 'composter.invalidRadius',
    height: validComposterShape({ ...shape, radiusCm: GRID_SIZE_CM }) ? undefined : 'composter.invalidHeight',
  };
}
