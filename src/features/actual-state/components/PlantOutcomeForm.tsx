import { useState } from 'react';

import { MAX_NOTES_LENGTH } from '@/domain/fieldLimits';
import { isHarvest, MAX_HARVEST_GRAMS } from '@/domain/records/plantOutcomes';
import type { PlantOutcomeGroupInput, PlantOutcomeInput, PlantOutcomeKind } from '@/domain/records/plantOutcomes';
import { useActualStateShown } from '@/features/actual-state/hooks/actualStateContext';
import { plantCount } from '@/features/actual-state/utils/plantOutcome';
import type { OutcomeFields, PickedCrop } from '@/features/actual-state/utils/plantOutcome';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { RecordingPhotosField } from '@/features/records/components/RecordingPhotosField';
import { useRecordingPhotos } from '@/features/records/hooks/useRecordingPhotos';
import { errorText } from '@/shared/errors/dataError';
import { useSave } from '@/shared/hooks/useSave';
import { useToday } from '@/shared/hooks/useToday';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { useFormLeave } from '@/shared/navigation/workspaceNavigationContext';
import { Button } from '@/shared/ui/Button';
import { ErrorText } from '@/shared/ui/ErrorText';
import { focusFirstInvalid } from '@/shared/ui/focusFirstInvalid';
import { Hint } from '@/shared/ui/Hint';
import { keepValueOnWheel } from '@/shared/ui/numberInput';
import { Sheet } from '@/shared/ui/Sheet';
import { TextAreaField } from '@/shared/ui/TextAreaField';
import { TextField } from '@/shared/ui/TextField';
import { localDay, FIRST_DAY, parseDay } from '@/shared/units/days';

export const outcomeActionLabels = {
  picked: 'plants.recordPicking',
  harvested: 'plants.markHarvested',
  dead: 'plants.markDead',
  finished: 'plants.markFinished',
} as const;

// What becomes of the picked plants, said before the save.
const outcomeEffects = {
  picked: 'plants.keepPlants',
  harvested: 'plants.retirePlants',
  dead: 'plants.stayDead',
  finished: 'plants.stayFinished',
} as const;

type Props = {
  kind: PlantOutcomeKind;
  /** The crops of the picked plants, each with its picked plants. */
  crops: ReadonlyMap<string, PickedCrop>;
  /** The number of each area in the bed, to say where the plants stood. */
  areaNumbers: ReadonlyMap<string, number>;
  fields: OutcomeFields;
  onFields: (fields: OutcomeFields) => void;
  onClose: () => void;
  onSave: (outcome: PlantOutcomeInput) => Promise<void>;
  onReload: () => void;
};

// Why the checks before a save refused it.
type RefusalKey = 'plants.invalidDate' | 'plants.weightInvalid';

export function PlantOutcomeForm({
  kind,
  crops: groups,
  areaNumbers,
  fields,
  onFields,
  onClose,
  onSave,
  onReload,
}: Props) {
  const { t } = useI18n();
  const display = useCatalogueText();

  const { garden } = useActualStateShown().props.screen;
  const photos = useRecordingPhotos(garden.id);
  const outcome = useSave({
    name: 'plant-outcome',
    save: (input: PlantOutcomeInput) => photos.recordWith((photoPaths) => onSave({ ...input, photoPaths })),
    marks: photos.marks,
  });
  const saving = outcome.pending;
  // What the checks before a save found, which the failure of a save replaces.
  const [refused, setRefused] = useState<RefusalKey | null>(null);
  const failure = outcome.failure && errorText(outcome.failure, t);
  const error = refused ? t(refused) : (failure ?? '');
  // Positions another save changed: the form offers to read them again instead of saving.
  const conflict = outcome.failure?.kind === 'conflict';
  const today = useToday();
  // The fields outlive the sheet, so a value brought back by reopening it counts as a change too.
  const dirty = saving || photos.dirty || !blankFields(fields, today);
  const form = useFormLeave({ dirty, pending: saving, submit: save, discard: discarding(onFields, onClose) });
  const label = t(outcomeActionLabels[kind]);
  const severalAreas = new Set([...groups.values()].flatMap(({ areas }) => areas.map(({ areaId }) => areaId))).size > 1;
  // How many of a crop's plants stood in each area.
  const places = ({ areas }: PickedCrop) =>
    areas
      .map(({ areaId, positions }) => {
        const area = t('editor.areaNumber', { number: areaNumbers.get(areaId) ?? 0 });
        return `${area}: ${positions.length}`;
      })
      .join(' · ');

  function refuse(key: RefusalKey) {
    outcome.clear();
    setRefused(key);
    focusFirstInvalid(form.current);
    return false;
  }

  async function save() {
    if (conflict || photos.blocked || !groups.size) return false;
    if (!parseDay(fields.date) || fields.date > localDay()) return refuse('plants.invalidDate');
    const selected = outcomeGroups(groups, fields.weights, kind);
    if (!selected) return refuse('plants.weightInvalid');
    setRefused(null);
    const saved = await outcome.run({
      kind,
      occurredOn: fields.date,
      notes: fields.notes,
      groups: selected,
    });
    return saved.status === 'saved';
  }

  return (
    <Sheet title={label} dismissible={!saving} onClose={onClose} full>
      <form
        ref={form}
        noValidate
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <p className="text-sm">{t(outcomeEffects[kind])}</p>
        <ul className="space-y-2 text-sm">
          {[...groups.entries()].map(([key, group], index) => {
            const crop = display.crop(group.crop);
            const count = plantCount(group.areas);
            return (
              <li key={key} className="space-y-1">
                <p>
                  {crop} · {t('plants.recordedCount', { count })}
                </p>
                {severalAreas && <Hint>{places(group)}</Hint>}
                {isHarvest(kind) && (
                  <TextField
                    id={`harvest-weight-${index}`}
                    label={t('plants.cropWeight', { crop })}
                    type="number"
                    onWheel={keepValueOnWheel}
                    inputMode="numeric"
                    min={1}
                    max={MAX_HARVEST_GRAMS}
                    step={1}
                    value={fields.weights[key] ?? ''}
                    disabled={saving}
                    onChange={(event) =>
                      onFields({ ...fields, weights: { ...fields.weights, [key]: event.target.value } })
                    }
                  />
                )}
              </li>
            );
          })}
        </ul>
        <TextField
          id="plant-outcome-date"
          label={t('plants.occurrenceDate')}
          type="date"
          min={FIRST_DAY}
          max={today}
          value={fields.date}
          required
          disabled={saving}
          onChange={(event) => onFields({ ...fields, date: event.target.value })}
        />
        <TextAreaField
          id="plant-outcome-comment"
          label={t('plants.comment')}
          rows={3}
          maxLength={MAX_NOTES_LENGTH}
          value={fields.notes}
          disabled={saving}
          onChange={(event) => onFields({ ...fields, notes: event.target.value })}
        />
        <RecordingPhotosField photos={photos} name={label} disabled={saving} />
        {error && <ErrorText role="alert">{error}</ErrorText>}
        {conflict ? (
          <Button type="button" onClick={onReload}>
            {t('plants.reloadPositions')}
          </Button>
        ) : (
          <Button
            type="submit"
            variant={kind === 'dead' ? 'danger' : 'primary'}
            disabled={!groups.size || photos.blocked}
            busy={saving}
            busyLabel={t('common.saving')}
          >
            {label}
          </Button>
        )}
      </form>
    </Sheet>
  );
}

// The groups to save with their weights in grams, or null when a weight is not a whole number in range.
function outcomeGroups(
  groups: ReadonlyMap<string, PickedCrop>,
  weights: Readonly<Record<string, string>>,
  kind: PlantOutcomeKind,
): PlantOutcomeGroupInput[] | null {
  const selected: PlantOutcomeGroupInput[] = [];
  for (const [cropKey, group] of groups) {
    const field = weights[cropKey]?.trim();
    const weightGrams = isHarvest(kind) && field ? Number(field) : null;
    if (weightGrams !== null && (!Number.isInteger(weightGrams) || weightGrams < 1 || weightGrams > MAX_HARVEST_GRAMS))
      return null;
    selected.push({ cropKey, areas: group.areas, weightGrams });
  }
  return selected;
}

// Fields as a new form has them: today's date, no comment and no weight.
// Discards the form: empties the fields, which outlive the sheet and would come back at the next
// opening, then closes it.
function discarding(onFields: (fields: OutcomeFields) => void, onClose: () => void): () => void {
  return () => {
    onFields({ date: localDay(), notes: '', weights: {} });
    onClose();
  };
}

function blankFields({ date, notes, weights }: OutcomeFields, today: string): boolean {
  return date === today && !notes.trim() && Object.values(weights).every((weight) => !weight.trim());
}
