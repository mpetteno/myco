import { useRef, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';

import {
  DEFAULT_BORDER_DISTANCE_CM,
  moonPreferences,
  parseSpacingCm,
  validateDetails,
  validatePlantDetails,
  moonPreferenceLabels,
  MAX_SCIENTIFIC_NAME_LENGTH,
} from '@/domain/catalogue/catalogue';
import type { FamilyDetails, MoonPreference, PlantDetails, PlantFamily, PlantType } from '@/domain/catalogue/catalogue';
import { MAX_NOTES_LENGTH, MAX_NAME_LENGTH } from '@/domain/fieldLimits';
import { GRID_SIZE_CM } from '@/domain/layout/garden';
import { catalogueErrorMessage } from '@/features/catalogue/api/catalogueErrors';
import { CatalogueBack } from '@/features/catalogue/components/CatalogueBack';
import { CatalogueLanguageField } from '@/features/catalogue/localization/components/CatalogueLanguageField';
import { useCatalogueText } from '@/features/catalogue/localization/components/CatalogueTranslationsProvider';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { useFormLeave } from '@/shared/navigation/workspaceNavigationContext';
import { Button } from '@/shared/ui/Button';
import { ErrorText } from '@/shared/ui/ErrorText';
import { Hint } from '@/shared/ui/Hint';
import { NumberField } from '@/shared/ui/NumberField';
import { SelectField } from '@/shared/ui/SelectField';
import { TextField } from '@/shared/ui/TextField';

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
  const [scientificName, setScientificName] = useState(
    current && 'familyId' in current ? (current.scientificName ?? '') : '',
  );
  const [livingMulchEnabled, setLivingMulchEnabled] = useState(
    current && 'familyId' in current ? (current.livingMulchEnabled ?? false) : false,
  );
  const [moonPreference, setMoonPreference] = useState<MoonPreference>(
    current && 'familyId' in current ? (current.moonPreference ?? 'any') : 'any',
  );
  const [name, setName] = useState(current?.name ?? '');
  const [notes, setNotes] = useState(current?.notes ?? '');
  const [familyId, setFamilyId] = useState(current && 'familyId' in current ? current.familyId : '');
  const [plant, setPlant] = useState(current?.plantSpacingCm?.toString() ?? '');
  const [row, setRow] = useState(current?.rowSpacingCm?.toString() ?? '');
  const [border, setBorder] = useState(
    String(current && 'borderDistanceCm' in current ? current.borderDistanceCm : DEFAULT_BORDER_DISTANCE_CM),
  );
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const busy = useRef(false);
  const [originalFields, setOriginalFields] = useState(() =>
    JSON.stringify([name, notes, familyId, plant, row, border, scientificName, livingMulchEnabled, moonPreference]),
  );
  const formRef = useFormLeave({
    dirty:
      !readOnly &&
      JSON.stringify([
        name,
        notes,
        familyId,
        plant,
        row,
        border,
        scientificName,
        livingMulchEnabled,
        moonPreference,
      ]) !== originalFields,
    pending,
    submit,
    discard: onCancel,
  });
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current || readOnly) return;
    const details = { name, notes, plantSpacingCm: parseSpacingCm(plant), rowSpacingCm: parseSpacingCm(row) };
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
      setError(problem);
      return;
    }
    busy.current = true;
    setPending(true);
    setError('');
    try {
      await onSave(kind === 'plant' ? plantDetails : details);
      setOriginalFields(
        JSON.stringify([name, notes, familyId, plant, row, border, scientificName, livingMulchEnabled, moonPreference]),
      );
      setMessage(t('translation.catalogueSaved'));
      return true;
    } catch (problem) {
      setError(catalogueErrorMessage(problem, t));
    } finally {
      busy.current = false;
      setPending(false);
    }
  }
  return (
    <form ref={formRef} onSubmit={submit} className="space-y-4">
      <CatalogueBack onBack={onCancel} disabled={pending} label={cancelLabel} />
      <h3 className="font-semibold">
        {current
          ? display.name(kind === 'family' ? 'plant_families' : 'plant_types', current)
          : t(
              readOnly
                ? kind === 'plant'
                  ? 'translation.viewCrop'
                  : 'translation.viewFamily'
                : kind === 'plant'
                  ? 'translation.addCrop'
                  : 'translation.addPlantFamily',
            )}
      </h3>
      {navigation && <fieldset disabled={pending}>{navigation}</fieldset>}
      {!readOnly && <Hint size="sm">{t('translation.editHint')}</Hint>}
      <CatalogueLanguageField
        entity={kind === 'family' ? 'plant_families' : 'plant_types'}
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
          value={
            readOnly && current ? display.name(kind === 'family' ? 'plant_families' : 'plant_types', current) : name
          }
          disabled={pending || readOnly}
          onChange={(event) => setName(event.target.value)}
        />
      </CatalogueLanguageField>
      {kind === 'plant' && (
        <SelectField
          id="catalogue-family"
          label={t('catalogue.label.family')}
          required
          value={familyId}
          disabled={pending || readOnly}
          onChange={(event) => setFamilyId(event.target.value)}
        >
          <option value="">{t('translation.chooseFamily')}</option>
          {families.map((family) => (
            <option key={family.id} value={family.id}>
              {display.name('plant_families', family)}
            </option>
          ))}
        </SelectField>
      )}
      {kind === 'plant' && (
        <>
          <TextField
            id="crop-scientific-name"
            label={t('catalogue.scientificName')}
            maxLength={MAX_SCIENTIFIC_NAME_LENGTH}
            value={scientificName}
            disabled={pending || readOnly}
            onChange={(event) => setScientificName(event.target.value)}
          />
          <label className="flex min-h-11 items-center gap-2">
            <input
              type="checkbox"
              checked={livingMulchEnabled}
              disabled={pending || readOnly}
              onChange={(event) => setLivingMulchEnabled(event.target.checked)}
            />
            {t('catalogue.livingEligible')}
          </label>
          <SelectField
            id="crop-moon-preference"
            label={t('planning.moonPreference')}
            value={moonPreference}
            disabled={pending || readOnly}
            onChange={(event) => setMoonPreference(event.target.value as MoonPreference)}
          >
            {moonPreferences.map((value) => (
              <option key={value} value={value}>
                {t(moonPreferenceLabels[value])}
              </option>
            ))}
          </SelectField>
        </>
      )}
      <SpacingFields
        plant={plant}
        row={row}
        onPlant={setPlant}
        onRow={setRow}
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
          onChange={(event) => setBorder(event.target.value)}
        />
      )}
      <CatalogueLanguageField
        entity={kind === 'family' ? 'plant_families' : 'plant_types'}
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
          value={
            readOnly && current
              ? display.field(kind === 'family' ? 'plant_families' : 'plant_types', { id: current.id }, 'notes', notes)
              : notes
          }
          disabled={pending || readOnly}
          onChange={(event) => setNotes(event.target.value)}
        />
      </CatalogueLanguageField>
      <ErrorText role="alert">{error}</ErrorText>
      <p role="status" className="text-sm empty:hidden">
        {message}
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
