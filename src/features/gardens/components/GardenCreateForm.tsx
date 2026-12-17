import { useRef, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';

import { MAX_NAME_LENGTH } from '@/domain/fieldLimits';
import type { GardenDocument } from '@/domain/gardens/gardenDocument';
import { validGardenLocation } from '@/domain/gardens/gardenLocation';
import type { GardenLocation } from '@/domain/gardens/gardenLocation';
import { parseDimensionCm, GRID_SIZE_CM } from '@/domain/layout/garden';
import { useCoveredRegions } from '@/features/gardens/hooks/useCoveredRegions';
import { errorText } from '@/shared/errors/dataError';
import { useSave } from '@/shared/hooks/useSave';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { useFormLeave } from '@/shared/navigation/workspaceNavigationContext';
import { Button } from '@/shared/ui/Button';
import { ErrorText } from '@/shared/ui/ErrorText';
import { useInvalidFocus } from '@/shared/ui/focusFirstInvalid';
import { Hint } from '@/shared/ui/Hint';
import { NumberField } from '@/shared/ui/NumberField';
import { TextField } from '@/shared/ui/TextField';

import { GardenLocationFields } from './GardenLocationFields';

// The text fields before anything is typed.
const blankFields = { name: '', width: '', length: '' };

// What is wrong, by the field it is shown under; `form` is for what no single field explains.
type Problems = { name?: string; width?: string; length?: string; region?: string; form?: string };

type Props = {
  onCreate: (document: GardenDocument, id: string) => Promise<void>;
  /** What can be done when no region has a planting calendar, shown in place of the fields. */
  withoutCalendars?: ReactNode;
};

export function GardenCreateForm({ onCreate, withoutCalendars }: Props) {
  const { t } = useI18n();
  // With no region covered by the planting calendar, the database refuses every new garden.
  const noRegion = useCoveredRegions().none;
  const [location, setLocation] = useState<GardenLocation>();
  const [{ name, width, length }, setFields] = useState(blankFields);
  // How often the form was discarded. The location fields keep their own text, so they start again with it.
  const [discards, setDiscards] = useState(0);
  const create = useSave<{ document: GardenDocument; id: string }, void>({
    save: ({ document, id }) => onCreate(document, id),
  });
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

  async function submit(event: FormEvent<HTMLFormElement>): Promise<boolean> {
    event.preventDefault();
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
      return false;
    }
    const document = { name: name.trim(), dimensions: { widthCm, lengthCm }, beds: [], location };
    const fields = JSON.stringify(document);
    if (failedFields.current !== undefined && fields !== failedFields.current && fields !== warnedFields.current) {
      warnedFields.current = fields;
      setProblems({ form: t('workspace.gardenMayExist') });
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
      setProblems({ form: errorText(outcome.failure, t) });
    }
    return false;
  }

  if (noRegion)
    return (
      <div className="space-y-4">
        <p>{t('location.noCoverage')}</p>
        {withoutCalendars}
      </div>
    );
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
        onChange={(event) => setFields((fields) => ({ ...fields, name: event.target.value }))}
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
        onChange={(event) => setFields((fields) => ({ ...fields, width: event.target.value }))}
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
        onChange={(event) => setFields((fields) => ({ ...fields, length: event.target.value }))}
      />
      <GardenLocationFields
        key={discards}
        value={location}
        onChange={setLocation}
        disabled={pending}
        error={problems.region}
      />
      <Hint>{t('workspace.newGardenDimensions')}</Hint>
      <div data-phone-form-actions className="space-y-2">
        <ErrorText role="alert">{problems.form}</ErrorText>
        <Button type="submit" busy={pending} busyLabel={t('workspace.creatingGarden')}>
          {t('workspace.createGarden')}
        </Button>
      </div>
    </form>
  );
}
