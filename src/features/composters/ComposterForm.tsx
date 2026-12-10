import { useState } from 'react';
import type { FormEvent } from 'react';
import { useI18n } from '../../shared/i18n/I18nProvider';
import { useFormLeave } from '../../shared/navigation/WorkspaceNavigation';
import { Button } from '../../shared/ui/Button';
import { useScopedId } from '../../shared/ui/FieldScope';
import { NumberField } from '../../shared/ui/NumberField';
import { SelectField } from '../../shared/ui/SelectField';
import { TextField } from '../../shared/ui/TextField';
import type { Bed } from '../beds/bed';
import { Capacity, ComposterCoverage } from './ComposterCapacity';
import { validComposterShape } from './composter';
import type { Composter, ComposterDetails, ComposterShape } from './composter';

export function ComposterForm({ bin, beds, onSave, onRemove }: {
  bin?: Composter; beds: readonly Bed[]; onSave: (details: ComposterDetails) => string | null; onRemove?: () => void;
}) {
  const { t } = useI18n();
  const formId = useScopedId('composter-dimensions');
  const defaults = {
    name: bin?.name ?? t('composter.name'), shape: bin?.shape ?? 'cube',
    side: bin?.shape === 'cube' ? String(bin.sideCm) : '',
    radius: bin?.shape === 'cylinder' ? String(bin.radiusCm) : '',
    height: bin?.shape === 'cylinder' ? String(bin.heightCm) : '',
  };
  const [fields, setFields] = useState(defaults);
  const [error, setError] = useState('');
  const shape: ComposterShape = fields.shape === 'cube'
    ? { shape: 'cube', sideCm: Number(fields.side) }
    : { shape: 'cylinder', radiusCm: Number(fields.radius), heightCm: Number(fields.height) };
  const validShape = validComposterShape(shape);
  const dirty = fields.name.trim() !== defaults.name || shape.shape !== defaults.shape ||
    (shape.shape === 'cube' ? shape.sideCm !== Number(defaults.side)
      : shape.radiusCm !== Number(defaults.radius) || shape.heightCm !== Number(defaults.height));

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (bin && !dirty) return true;
    const name = fields.name.trim();
    const problem = !name || name.length > 100 ? t('composter.invalidName')
      : !validShape ? t(shape.shape === 'cube' ? 'composter.invalidCube' : 'composter.invalidCylinder')
        : onSave({ ...shape, name });
    setError(problem ?? '');
    if (!problem) setFields(current => ({ ...current, name: current.name.trim(),
      ...(shape.shape === 'cube' ? { side: String(shape.sideCm) } : { radius: String(shape.radiusCm), height: String(shape.heightCm) }) }));
    return !problem;
  }
  const form = useFormLeave(dirty, false, async event => submit(event), () => { setFields(defaults); setError(''); });

  return <>
    <form id={formId} ref={form} onSubmit={submit} noValidate className="space-y-4">
      <TextField id="composter-name" label={t('editor.name')} value={fields.name} required maxLength={100}
        onChange={event => setFields({ ...fields, name: event.target.value })} />
      <SelectField id="composter-shape" label={t('composter.shape')} value={fields.shape}
        onChange={event => setFields({ ...fields, shape: event.target.value === 'cylinder' ? 'cylinder' : 'cube' })}>
        <option value="cube">{t('composter.cube')}</option>
        <option value="cylinder">{t('composter.cylinder')}</option>
      </SelectField>
      {fields.shape === 'cube' ? <NumberField id="composter-side" label={t('composter.side')} value={fields.side} min={5} step={5} required
        onChange={event => setFields({ ...fields, side: event.target.value })} /> : <>
        <NumberField id="composter-radius" label={t('composter.radius')} value={fields.radius} min={2.5} step={2.5} required
          onChange={event => setFields({ ...fields, radius: event.target.value })} />
        <NumberField id="composter-height" label={t('composter.height')} value={fields.height} min={1} step={1} required
          onChange={event => setFields({ ...fields, height: event.target.value })} />
      </>}
      {validShape && <Capacity shape={shape} />}
    </form>
    <ComposterCoverage shape={validShape ? shape : undefined} beds={beds} />
    <div className="space-y-2">
      {error && <p role="alert" className="text-sm text-red-700 dark:text-red-400">{error}</p>}
      <Button type="submit" form={formId} disabled={!!bin && !dirty}>{t(bin ? 'composter.save' : 'composter.add')}</Button>
      {onRemove && <Button type="button" variant="danger" onClick={onRemove}>{t('composter.remove')}</Button>}
    </div>
  </>;
}
