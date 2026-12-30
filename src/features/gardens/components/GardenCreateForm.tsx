import { useRef, useState } from 'react';
import type { FormEvent } from 'react';

import { MAX_NAME_LENGTH } from '@/domain/fieldLimits';
import { validGardenLocation } from '@/domain/gardens/gardenLocation';
import type { GardenLocation } from '@/domain/gardens/gardenLocation';
import { dimensionProblem, parseDimensionCm, GRID_SIZE_CM } from '@/domain/layout/garden';
import type { NewGarden } from '@/features/gardens/types/newGarden';
import { dataError, errorText } from '@/shared/errors/dataError';
import type { DataError } from '@/shared/errors/dataError';
import type { Save } from '@/shared/hooks/useSave';
import type { TranslationKey } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { useFormLeave } from '@/shared/navigation/workspaceNavigationContext';
import { Button } from '@/shared/ui/Button';
import { ErrorText } from '@/shared/ui/ErrorText';
import { useInvalidFocus } from '@/shared/ui/focusFirstInvalid';
import { Hint } from '@/shared/ui/Hint';
import { LengthUnitField } from '@/shared/ui/LengthUnitField';
import { SideField } from '@/shared/ui/SideField';
import { TextField } from '@/shared/ui/TextField';
import type { LengthUnit } from '@/shared/units/length';

import { GardenLocationFields } from './GardenLocationFields';

// The text fields before anything is typed.
const blankFields = { name: '', width: '', length: '' };

// What is wrong, by the field it is shown under; `form` is for what no single field explains.
// Why each field, and the whole form, was refused: worded while the form draws.
type Problems = {
  name?: TranslationKey;
  width?: TranslationKey;
  length?: TranslationKey;
  region?: TranslationKey;
  form?: DataError;
};

/** The form for a new garden. `create` is the creation's save, which the list that shows the form owns. */
export function GardenCreateForm({ create }: { create: Save<NewGarden, void> }) {
  const { t } = useI18n();
  const [location, setLocation] = useState<GardenLocation>();
  const [{ name, width, length }, setFields] = useState(blankFields);
  // A garden is measured in metres; its sides are kept as typed, in centimetres.
  const [unit, setUnit] = useState<LengthUnit>('m');
  // How often the form was discarded. The location fields keep their own text, so they start again with it.
  const [discards, setDiscards] = useState(0);
  const pending = create.pending;
  const [problems, setProblems] = useState<Problems>({});
  // Leaving the form with something typed, or closing the sheet it is in, asks first.
  const dirty = pending || !!(name || width || length || location);
  const leave = useFormLeave({ dirty, pending, submit, discard });
  const { form, refuse } = useInvalidFocus(leave);
  // One id for every press until a garden is made, so a retry after a lost answer cannot make a second one.
  const gardenId = useRef(crypto.randomUUID());
  // The fields of the first failed press, and the edited fields already warned about: a lost answer
  // may have made that garden, and a press under the same id opens it whatever the fields say now.
  const failedFields = useRef<string>(undefined),
    warnedFields = useRef<string>(undefined);

  function discard() {
    setFields(blankFields);
    setLocation(undefined);
    setProblems({});
    setDiscards((count) => count + 1);
  }

  async function submit(event?: FormEvent<HTMLFormElement>): Promise<boolean> {
    event?.preventDefault();
    const widthCm = parseDimensionCm(width),
      lengthCm = parseDimensionCm(length);
    if (!name.trim() || !widthCm || !lengthCm || !validGardenLocation(location)) {
      setProblems({
        name: name.trim() ? undefined : 'editor.gardenNameInvalid',
        width: widthCm ? undefined : dimensionProblem(width),
        length: lengthCm ? undefined : dimensionProblem(length),
        region: validGardenLocation(location) ? undefined : 'location.required',
      });
      refuse();
      return false;
    }
    const document = { name: name.trim(), dimensions: { widthCm, lengthCm }, beds: [], location };
    const fields = JSON.stringify(document);
    if (failedFields.current !== undefined && fields !== failedFields.current && fields !== warnedFields.current) {
      warnedFields.current = fields;
      setProblems({ form: dataError('gardens.mayExist') });
      return false;
    }
    if (!pending) setProblems({});
    const outcome = await create.run({ document, id: gardenId.current });
    if (outcome.status === 'saved') {
      gardenId.current = crypto.randomUUID();
      failedFields.current = warnedFields.current = undefined;
      return true;
    }
    if (outcome.status === 'failed') {
      if (failedFields.current === undefined) failedFields.current = fields;
      setProblems({ form: outcome.failure });
    }
    return false;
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
        error={problems.name && t(problems.name)}
        onChange={(event) => setFields((fields) => ({ ...fields, name: event.target.value }))}
      />
      <LengthUnitField id="new-garden-unit" unit={unit} onUnit={setUnit} disabled={pending} />
      <SideField
        id="new-garden-width"
        side="widthCm"
        gridCm={GRID_SIZE_CM}
        unit={unit}
        disabled={pending}
        value={width}
        rounded={parseDimensionCm}
        error={problems.width && t(problems.width)}
        onValue={(width) => setFields((fields) => ({ ...fields, width }))}
      />
      <SideField
        id="new-garden-length"
        side="lengthCm"
        gridCm={GRID_SIZE_CM}
        unit={unit}
        disabled={pending}
        value={length}
        rounded={parseDimensionCm}
        error={problems.length && t(problems.length)}
        onValue={(length) => setFields((fields) => ({ ...fields, length }))}
      />
      <Hint>{t('gardens.newDimensions')}</Hint>
      <GardenLocationFields
        key={discards}
        value={location}
        onChange={setLocation}
        disabled={pending}
        error={problems.region && t(problems.region)}
      />
      <div data-phone-form-actions className="space-y-2">
        <ErrorText role="alert">{problems.form && errorText(problems.form, t)}</ErrorText>
        <Button type="submit" busy={pending} busyLabel={t('gardens.creating')}>
          {t('gardens.create')}
        </Button>
      </div>
    </form>
  );
}
