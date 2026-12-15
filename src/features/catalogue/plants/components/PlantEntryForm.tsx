import { useState } from 'react';
import type { FormEvent, ReactNode } from 'react';

import { parseSpacingCm, validateDetails, validatePlantDetails } from '@/domain/catalogue/catalogue';
import type { FamilyDetails, PlantDetails, PlantFamily, PlantType } from '@/domain/catalogue/catalogue';
import { MAX_NOTES_LENGTH, MAX_NAME_LENGTH } from '@/domain/fieldLimits';
import { GRID_SIZE_CM } from '@/domain/layout/garden';
import { CatalogueBack } from '@/features/catalogue/components/CatalogueBack';
import { CatalogueLanguageField } from '@/features/catalogue/localization/components/CatalogueLanguageField';
import { useCatalogueText } from '@/features/catalogue/localization/components/CatalogueTranslationsProvider';
import { useEntrySave } from '@/features/catalogue/plants/hooks/useEntrySave';
import {
  entryFieldsKey,
  initialEntryFields,
  newEntryHeading,
} from '@/features/catalogue/plants/utils/plantEntryFields';
import type { PlantEntryFields } from '@/features/catalogue/plants/utils/plantEntryFields';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { useFormLeave } from '@/shared/navigation/workspaceNavigationContext';
import { Button } from '@/shared/ui/Button';
import { ErrorText } from '@/shared/ui/ErrorText';
import { focusFirstInvalid } from '@/shared/ui/focusFirstInvalid';
import { Hint } from '@/shared/ui/Hint';
import { NumberField } from '@/shared/ui/NumberField';
import { SelectField } from '@/shared/ui/SelectField';
import { TextField } from '@/shared/ui/TextField';

import { CropTraitFields } from './CropTraitFields';
import { SpacingFields } from './SpacingFields';

type PlantEntryFormProps = {
  kind: 'family' | 'plant';
  families: readonly PlantFamily[];
  current?: PlantFamily | PlantType;
  onSave: (details: PlantDetails | FamilyDetails) => Promise<void>;
  cancelLabel?: string;
  onCancel: () => void;
  readOnly?: boolean;
  navigation?: ReactNode;
};

export function PlantEntryForm({
  kind,
  families,
  current,
  onSave,
  onCancel,
  cancelLabel,
  readOnly = false,
  navigation,
}: PlantEntryFormProps) {
  const { t } = useI18n();
  const display = useCatalogueText();
  const [fields, setFields] = useState(() => initialEntryFields(current));
  const [originalFields, setOriginalFields] = useState(() => entryFieldsKey(fields));
  const save = useEntrySave();
  const { pending } = save;
  const { name, notes, familyId, plant, row, border } = fields;
  const table = kind === 'family' ? 'plant_families' : 'plant_types';
  const formRef = useFormLeave({
    dirty: !readOnly && entryFieldsKey(fields) !== originalFields,
    pending,
    submit,
    discard: onCancel,
  });
  function change(next: Partial<PlantEntryFields>) {
    save.clearMessage();
    setFields((value) => ({ ...value, ...next }));
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (save.busy() || readOnly) return;
    const form = formRef.current;
    const plantSpacingCm = spacingCm(form, 'catalogue-plant-spacing', plant);
    const details = { name, notes, plantSpacingCm, rowSpacingCm: spacingCm(form, 'catalogue-row-spacing', row) };
    const { scientificName, livingMulchEnabled, moonPreference } = fields;
    const plantDetails = {
      ...details,
      familyId,
      borderDistanceCm: Number(border),
      scientificName,
      livingMulchEnabled,
      moonPreference,
    };
    const problem = kind === 'plant' ? validatePlantDetails(plantDetails, t) : validateDetails(details, t);
    if (problem) {
      save.fail(problem);
      focusFirstInvalid(formRef.current);
      return;
    }
    return save.run(async () => {
      await onSave(kind === 'plant' ? plantDetails : details);
      setOriginalFields(entryFieldsKey(fields));
    });
  }
  return (
    <form ref={formRef} noValidate onSubmit={submit} className="space-y-4">
      <CatalogueBack onBack={onCancel} disabled={pending} label={cancelLabel} />
      <h3 className="font-semibold">{current ? display.name(table, current) : t(newEntryHeading(kind, readOnly))}</h3>
      {navigation && <fieldset disabled={pending}>{navigation}</fieldset>}
      {!readOnly && <Hint size="sm">{t('translation.editHint')}</Hint>}
      <CatalogueLanguageField
        entity={table}
        current={current}
        field="name"
        label={t('catalogue.label.name')}
        sourceValue={name}
        disabled={pending}
        readOnly={readOnly}
      >
        <TextField
          id="catalogue-entry-name"
          label={t('catalogue.label.name')}
          required
          maxLength={MAX_NAME_LENGTH}
          value={readOnly && current ? display.name(table, current) : name}
          disabled={pending || readOnly}
          onChange={(event) => change({ name: event.target.value })}
        />
      </CatalogueLanguageField>
      {kind === 'plant' && (
        <SelectField
          id="catalogue-family"
          label={t('catalogue.label.family')}
          required
          value={familyId}
          disabled={pending || readOnly}
          onChange={(event) => change({ familyId: event.target.value })}
        >
          <option value="">{t('translation.chooseFamily')}</option>
          {families.map((family) => (
            <option key={family.id} value={family.id}>
              {display.name('plant_families', family)}
            </option>
          ))}
        </SelectField>
      )}
      {kind === 'plant' && <CropTraitFields fields={fields} disabled={pending || readOnly} onChange={change} />}
      <SpacingFields
        plant={plant}
        row={row}
        onPlant={(value) => change({ plant: value })}
        onRow={(value) => change({ row: value })}
        disabled={pending || readOnly}
        inherits={kind === 'plant'}
      />
      {kind === 'plant' && (
        <NumberField
          id="catalogue-border-distance"
          label={t('translation.minimumBorder')}
          min={GRID_SIZE_CM}
          step={GRID_SIZE_CM}
          required
          value={border}
          disabled={pending || readOnly}
          onChange={(event) => change({ border: event.target.value })}
        />
      )}
      <CatalogueLanguageField
        entity={table}
        current={current}
        field="notes"
        label={t('translation.notesOptional')}
        sourceValue={notes}
        disabled={pending}
        readOnly={readOnly}
      >
        <TextField
          id="catalogue-entry-notes"
          label={t('translation.notesOptional')}
          maxLength={MAX_NOTES_LENGTH}
          value={readOnly && current ? display.field(table, { id: current.id }, 'notes', notes) : notes}
          disabled={pending || readOnly}
          onChange={(event) => change({ notes: event.target.value })}
        />
      </CatalogueLanguageField>
      <ErrorText role="alert">{save.error}</ErrorText>
      <p role="status" className="text-sm empty:hidden">
        {save.message}
      </p>
      {!readOnly && (
        <div data-phone-form-actions>
          <Button type="submit" disabled={pending || readOnly}>
            {pending ? t('translation.savingEntry') : t('translation.saveEntry')}
          </Button>
        </div>
      )}
    </form>
  );
}

// A field the browser cannot read (`30cm`) reports an empty value: it is refused, not saved as no spacing.
function spacingCm(form: HTMLFormElement | null, id: string, value: string): number | null {
  const field = form?.elements.namedItem(id) as HTMLInputElement | null;
  return field?.validity.badInput ? Number.NaN : parseSpacingCm(value);
}
