import type { ReactNode } from 'react';

import type { PlantCatalogue, PlantFamily } from '@/domain/catalogue/catalogue';
import { GRID_SIZE_CM } from '@/domain/layout/garden';
import { CatalogueBack } from '@/features/catalogue/components/CatalogueBack';
import { EntryTextField } from '@/features/catalogue/localization/components/EntryTextField';
import { TextEditsContext } from '@/features/catalogue/localization/hooks/textEditsContext';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { usePlantEntryForm } from '@/features/catalogue/plants/hooks/usePlantEntryForm';
import type { PlantEntry } from '@/features/catalogue/plants/hooks/usePlantEntryForm';
import type { PlantEntryKind } from '@/features/catalogue/plants/types/plantDetail';
import { newEntryHeading } from '@/features/catalogue/plants/utils/plantEntryFields';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { inTextOrder } from '@/shared/i18n/textOrder';
import { Button } from '@/shared/ui/Button';
import { CheckedForm } from '@/shared/ui/CheckedForm';
import { ErrorText } from '@/shared/ui/ErrorText';
import { Hint } from '@/shared/ui/Hint';
import { NumberField } from '@/shared/ui/NumberField';
import { SelectField } from '@/shared/ui/SelectField';
import { StatusText } from '@/shared/ui/StatusText';

import { CropTraitFields } from './CropTraitFields';
import { FamilyCareSection } from './FamilyCareSection';
import { GreenManureNoteField } from './GreenManureNoteField';
import { SpacingFields } from './SpacingFields';

type PlantEntryFormProps = {
  kind: PlantEntryKind;
  families: readonly PlantFamily[];
  /** The catalogue whose formats a crop's form offers; without it nothing is offered. */
  catalogue?: PlantCatalogue;
  current?: PlantEntry;
  onSaved?: (entry: PlantEntry, readAgain: boolean) => void;
  cancelLabel?: string;
  onCancel: () => void;
  navigation?: ReactNode;
};

export function PlantEntryForm({
  kind,
  families,
  catalogue = { families, crops: [], rules: [] },
  current: given,
  onSaved,
  onCancel,
  cancelLabel,
  navigation,
}: PlantEntryFormProps) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const save = usePlantEntryForm({ kind, current: given, onCancel, onSaved });
  // The entry as saved last, which the catalogue may not show yet.
  const current = save.entry;
  const { fields, change, pending, formRef } = save;
  const { name, notes, familyId, plantSpacingCm: plant, rowSpacingCm: row, borderDistanceCm: border } = fields;
  const table = kind === 'family' ? 'plant_families' : 'crops';
  return (
    <TextEditsContext value={save.textEdits}>
      <CheckedForm ref={formRef} check={save.check} onSubmit={save.submit} className="space-y-4">
        <CatalogueBack onBack={onCancel} disabled={pending} label={cancelLabel} />
        <h3 className="font-semibold">{current ? display.name(table, current) : t(newEntryHeading(kind))}</h3>
        {navigation && <fieldset disabled={pending}>{navigation}</fieldset>}
        <Hint size="sm">{t('translation.editHint')}</Hint>
        <EntryTextField
          id="catalogue-entry-name"
          name="name"
          entity={table}
          entry={current}
          value={name}
          disabled={pending}
          onChange={(value) => change({ name: value })}
        />
        {kind === 'crop' && (
          <SelectField
            id="catalogue-family"
            label={t('catalogue.label.family')}
            required
            value={familyId}
            disabled={pending}
            onChange={(event) => change({ familyId: event.target.value })}
          >
            <option value="">{t('catalogue.chooseFamily')}</option>
            {inTextOrder(families, (family) => display.name('plant_families', family), locale).map((family) => (
              <option key={family.id} value={family.id}>
                {display.name('plant_families', family)}
              </option>
            ))}
          </SelectField>
        )}
        {kind === 'crop' && (
          <CropTraitFields fields={fields} catalogue={catalogue} disabled={pending} onChange={change} />
        )}
        <SpacingFields
          plantSpacingCm={plant}
          rowSpacingCm={row}
          onPlantSpacing={(value) => change({ plantSpacingCm: value })}
          onRowSpacing={(value) => change({ rowSpacingCm: value })}
          disabled={pending}
          inherits={kind === 'crop'}
        />
        {kind === 'crop' && (
          <NumberField
            id="catalogue-border-distance"
            label={t('catalogue.borderDistance')}
            min={GRID_SIZE_CM}
            step={GRID_SIZE_CM}
            required
            value={border}
            disabled={pending}
            onChange={(event) => change({ borderDistanceCm: event.target.value })}
          />
        )}
        {kind === 'family' && (
          <GreenManureNoteField
            checked={fields.greenManureNote}
            disabled={pending}
            onChange={(greenManureNote) => change({ greenManureNote })}
          />
        )}
        <EntryTextField
          id="catalogue-entry-notes"
          name="notes"
          entity={table}
          entry={current}
          value={notes}
          disabled={pending}
          onChange={(value) => change({ notes: value })}
        />
        {kind === 'family' && current && (
          <TextEditsContext value={save.care.textEdits}>
            <FamilyCareSection care={save.care} disabled={pending} />
          </TextEditsContext>
        )}
        <ErrorText role="alert">{save.error}</ErrorText>
        <StatusText>{save.message}</StatusText>
        <div data-phone-form-actions>
          <Button type="submit" busy={pending} busyLabel={t('common.saving')}>
            {t('catalogue.saveEntry')}
          </Button>
        </div>
      </CheckedForm>
    </TextEditsContext>
  );
}
