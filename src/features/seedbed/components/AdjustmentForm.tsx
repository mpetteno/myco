import { useState } from 'react';
import type { FormEvent } from 'react';

import { activityTypeLabels } from '@/domain/activities/activities';
import { MAX_NOTES_LENGTH } from '@/domain/fieldLimits';
import { remainingInSeedbed } from '@/domain/seedbed/recordedSeedbed';
import type { SeedbedAdjustment, SeedbedEvent } from '@/domain/seedbed/recordedSeedbed';
import { MAX_MANUAL_SEEDS } from '@/domain/seedbed/seedbed';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { RecordingPhotosField } from '@/features/records/components/RecordingPhotosField';
import { useAdjustmentSave } from '@/features/seedbed/hooks/useAdjustmentSave';
import type { SaveSeedbedAdjustment } from '@/features/seedbed/types/seedbedAdjustment';
import { useToday } from '@/shared/hooks/useToday';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { useFormLeave } from '@/shared/navigation/workspaceNavigationContext';
import { Button } from '@/shared/ui/Button';
import { ErrorText } from '@/shared/ui/ErrorText';
import { NumberField } from '@/shared/ui/NumberField';
import { SelectField } from '@/shared/ui/SelectField';
import { Sheet } from '@/shared/ui/Sheet';
import { TextAreaField } from '@/shared/ui/TextAreaField';
import { TextField } from '@/shared/ui/TextField';

export function AdjustmentForm({
  gardenId,
  events,
  initialDay,
  onClose,
  onSave,
}: {
  gardenId: string;
  events: readonly SeedbedEvent[];
  initialDay: string;
  onClose: () => void;
  onSave: SaveSeedbedAdjustment;
}) {
  const { t } = useI18n();
  const display = useCatalogueText();
  // The latest day a loss can be recorded on; it moves when the form is open through midnight.
  const today = useToday();
  // A later day starts the form on today; the form is changed only when the date moves from there.
  const [startDay] = useState(() => (initialDay <= today ? initialDay : today));
  const [date, setDate] = useState(startDay);
  const [kind, setKind] = useState<SeedbedAdjustment>('seedbed_loss');
  const [cropKey, setCropKey] = useState('');
  const [count, setCount] = useState('');
  const [notes, setNotes] = useState('');
  const { error, saving, photos, save } = useAdjustmentSave(gardenId, onSave, onClose);
  const crops = remainingInSeedbed(events, date);
  const selected = crops.find((crop) => crop.key === cropKey);
  const dirty =
    cropKey !== '' || count !== '' || notes !== '' || kind !== 'seedbed_loss' || date !== startDay || photos.dirty;

  async function submit(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    return save({ kind, date, cropKey, count, notes, hasCrop: !!selected });
  }
  const form = useFormLeave({ dirty: dirty || saving, pending: saving, submit, discard: onClose });
  return (
    <Sheet title={t('seedbed.recordAdjustment')} onClose={onClose} dismissible={!saving} full>
      <form ref={form} onSubmit={submit} className="space-y-3">
        <fieldset disabled={saving} className="space-y-3">
          <TextField
            id="seedbed-change-date"
            label={t('common.date')}
            type="date"
            required
            max={today}
            value={date}
            onChange={(event) => setDate(event.target.value)}
          />
          <SelectField
            id="seedbed-change-kind"
            label={t('activity.typeLabel')}
            value={kind}
            onChange={(event) => setKind(event.target.value === 'seedbed_discard' ? 'seedbed_discard' : 'seedbed_loss')}
          >
            <option value="seedbed_loss">{t('activity.type.seedbed_loss')}</option>
            <option value="seedbed_discard">{t('activity.type.seedbed_discard')}</option>
          </SelectField>
          <SelectField
            id="seedbed-change-crop"
            label={t('catalogue.label.crop')}
            required
            value={selected?.key ?? ''}
            onChange={(event) => setCropKey(event.target.value)}
          >
            <option value="" disabled>
              {t('catalogue.choosePlant')}
            </option>
            {crops.map((crop) => (
              <option key={crop.key} value={crop.key}>
                {display.crop(crop.crop)}
              </option>
            ))}
          </SelectField>
          {selected && <p className="text-sm">{t('seedbed.remaining', { count: selected.count })}</p>}
          <NumberField
            id="seedbed-change-count"
            label={t(kind === 'seedbed_loss' ? 'seedbed.lost' : 'seedbed.discarded')}
            unit=""
            inputMode="numeric"
            min={1}
            step={1}
            max={MAX_MANUAL_SEEDS}
            required
            value={count}
            onChange={(event) => setCount(event.target.value)}
          />
          <TextAreaField
            id="seedbed-change-notes"
            label={t('activity.notes')}
            maxLength={MAX_NOTES_LENGTH}
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
          />
          <RecordingPhotosField photos={photos} name={t(activityTypeLabels[kind])} disabled={saving} />
        </fieldset>
        {error && <ErrorText role="alert">{error}</ErrorText>}
        <div data-phone-form-actions>
          <Button type="submit" disabled={!crops.length || photos.blocked} busy={saving} busyLabel={t('common.saving')}>
            {t('seedbed.record')}
          </Button>
        </div>
      </form>
    </Sheet>
  );
}
