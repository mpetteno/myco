import { useRef, useState } from 'react';
import type { FormEvent } from 'react';

import { MAX_NAME_LENGTH } from '@/domain/fieldLimits';
import type { GardenDocument } from '@/domain/gardens/gardenDocument';
import { validGardenLocation } from '@/domain/gardens/gardenLocation';
import type { GardenLocation } from '@/domain/gardens/gardenLocation';
import { parseDimensionCm, GRID_SIZE_CM } from '@/domain/layout/garden';
import { errorText } from '@/shared/errors/dataError';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { ErrorText } from '@/shared/ui/ErrorText';
import { useInvalidFocus } from '@/shared/ui/focusFirstInvalid';
import { Hint } from '@/shared/ui/Hint';
import { NumberField } from '@/shared/ui/NumberField';
import { TextField } from '@/shared/ui/TextField';

import { GardenLocationFields } from './GardenLocationFields';

// What is wrong, by the field it is shown under; `form` is for what no single field explains.
type Problems = { name?: string; width?: string; length?: string; region?: string; form?: string };

export function GardenCreateForm({ onCreate }: { onCreate: (document: GardenDocument, id: string) => Promise<void> }) {
  // The React Compiler cannot compile this: a `try` with `finally` and `??=`.
  'use no memo';
  const { t } = useI18n();
  const [location, setLocation] = useState<GardenLocation>();
  const [name, setName] = useState('');
  const [width, setWidth] = useState('');
  const [length, setLength] = useState('');
  const [pending, setPending] = useState(false);
  const [problems, setProblems] = useState<Problems>({});
  const { form, refuse } = useInvalidFocus();
  const busy = useRef(false);
  // One id for every press until a garden is made, so a retry after a lost answer cannot make a second one.
  const gardenId = useRef(crypto.randomUUID());
  // The fields of the first failed press, and the edited fields already warned about: a lost answer
  // may have made that garden, and a press under the same id opens it whatever the fields say now.
  const failedFields = useRef<string>(undefined),
    warnedFields = useRef<string>(undefined);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current) return;
    const widthCm = parseDimensionCm(width),
      lengthCm = parseDimensionCm(length);
    if (!name.trim() || !widthCm || !lengthCm || !validGardenLocation(location)) {
      setProblems({
        name: name.trim() ? undefined : t('editor.gardenNameInvalid'),
        width: widthCm ? undefined : t('workspace.gardenDimensionInvalid'),
        length: lengthCm ? undefined : t('workspace.gardenDimensionInvalid'),
        region: validGardenLocation(location) ? undefined : t('location.required'),
      });
      refuse();
      return;
    }
    const document = { name: name.trim(), dimensions: { widthCm, lengthCm }, beds: [], location };
    const fields = JSON.stringify(document);
    if (failedFields.current !== undefined && fields !== failedFields.current && fields !== warnedFields.current) {
      warnedFields.current = fields;
      setProblems({ form: t('workspace.gardenMayExist') });
      return;
    }
    busy.current = true;
    setPending(true);
    setProblems({});
    try {
      await onCreate(document, gardenId.current);
      gardenId.current = crypto.randomUUID();
      failedFields.current = warnedFields.current = undefined;
    } catch (problem) {
      failedFields.current ??= fields;
      setProblems({ form: errorText(problem, t) });
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  return (
    <form ref={form} onSubmit={submit} noValidate className="space-y-4">
      <TextField
        id="new-garden-name"
        label={t('editor.gardenName')}
        maxLength={MAX_NAME_LENGTH}
        required
        disabled={pending}
        value={name}
        error={problems.name}
        onChange={(event) => setName(event.target.value)}
      />
      <NumberField
        id="new-garden-width"
        label={t('editor.width')}
        min={GRID_SIZE_CM}
        step={GRID_SIZE_CM}
        required
        disabled={pending}
        value={width}
        error={problems.width}
        onChange={(event) => setWidth(event.target.value)}
      />
      <NumberField
        id="new-garden-length"
        label={t('editor.length')}
        min={GRID_SIZE_CM}
        step={GRID_SIZE_CM}
        required
        disabled={pending}
        value={length}
        error={problems.length}
        onChange={(event) => setLength(event.target.value)}
      />
      <GardenLocationFields value={location} onChange={setLocation} disabled={pending} error={problems.region} />
      <Hint>{t('workspace.newGardenDimensions')}</Hint>
      <div data-phone-form-actions className="space-y-2">
        <ErrorText role="alert">{problems.form}</ErrorText>
        <Button type="submit" disabled={pending}>
          {pending ? t('workspace.creatingGarden') : t('workspace.createGarden')}
        </Button>
      </div>
    </form>
  );
}
