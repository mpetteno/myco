import { useRef, useState } from 'react';
import type { FormEvent } from 'react';

import { MAX_NOTES_LENGTH } from '@/domain/fieldLimits';
import { dayKey, parseDay } from '@/domain/records/gardenHistory';
import { remainingInSeedbed, validActual } from '@/domain/seedbed/recordedSeedbed';
import type { SeedbedAdjustment, SeedbedEvent } from '@/domain/seedbed/recordedSeedbed';
import { MAX_MANUAL_SEEDS } from '@/domain/seedbed/seedbed';
import { timelineError } from '@/features/actual-state/api/timelineRepository';
import { useCatalogueText } from '@/features/catalogue/localization/components/CatalogueTranslationsProvider';
import type { SaveSeedbedAdjustment } from '@/features/seedbed/types/seedbedAdjustment';
import { storageErrorText } from '@/shared/errors/gardenErrors';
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
  events,
  initialDay,
  onClose,
  onSave,
}: {
  events: readonly SeedbedEvent[];
  initialDay: string;
  onClose: () => void;
  onSave: SaveSeedbedAdjustment;
}) {
  const { t } = useI18n();
  const display = useCatalogueText();
  const [date, setDate] = useState(initialDay <= dayKey() ? initialDay : dayKey());
  const [kind, setKind] = useState<SeedbedAdjustment>('loss');
  const [cropKey, setCropKey] = useState('');
  const [count, setCount] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const request = useRef<{ payload: string; id: string }>(null);
  const inFlight = useRef(false);
  const plants = remainingInSeedbed(events, date);
  const selected = plants.find((plant) => plant.key === cropKey);
  const dirty = cropKey !== '' || count !== '' || notes !== '' || kind !== 'loss' || date !== initialDay;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current) return false;
    const quantity = Number(count);
    if (!selected || !parseDay(date) || !validActual(quantity) || quantity <= 0) {
      setError(t('seedbed.checkQuantities'));
      return false;
    }
    const title = t(kind === 'loss' ? 'timeline.seedbed_loss' : 'timeline.seedbed_discard');
    const details = { kind, date, cropKey, count: quantity, title, notes };
    const payload = JSON.stringify(details);
    if (request.current?.payload !== payload) request.current = { payload, id: crypto.randomUUID() };
    inFlight.current = true;
    setSaving(true);
    setError('');
    try {
      await onSave(request.current.id, details);
      onClose();
      return true;
    } catch (problem) {
      const failure = timelineError(problem);
      setError(storageErrorText(failure, t));
      return false;
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  }
  const form = useFormLeave({ dirty: dirty || saving, pending: saving, submit, discard: onClose });
  return (
    <Sheet title={t('seedbed.recordAdjustment')} onClose={onClose} dismissible={!saving} phone={{ full: true }}>
      <form ref={form} onSubmit={submit} className="space-y-3">
        <fieldset disabled={saving} className="space-y-3">
          <TextField
            id="seedbed-change-date"
            label={t('timeline.date')}
            type="date"
            required
            value={date}
            onChange={(event) => setDate(event.target.value)}
          />
          <SelectField
            id="seedbed-change-kind"
            label={t('timeline.type')}
            value={kind}
            onChange={(event) => setKind(event.target.value === 'discard' ? 'discard' : 'loss')}
          >
            <option value="loss">{t('timeline.seedbed_loss')}</option>
            <option value="discard">{t('timeline.seedbed_discard')}</option>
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
            {plants.map((plant) => (
              <option key={plant.key} value={plant.key}>
                {display.plant(plant.plant)}
              </option>
            ))}
          </SelectField>
          {selected && <p className="text-sm">{t('seedbed.remaining', { count: selected.count })}</p>}
          <NumberField
            id="seedbed-change-count"
            label={t(kind === 'loss' ? 'seedbed.lost' : 'seedbed.discarded')}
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
            label={t('timeline.notes')}
            maxLength={MAX_NOTES_LENGTH}
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
          />
        </fieldset>
        {error && <ErrorText role="alert">{error}</ErrorText>}
        <div data-phone-form-actions>
          <Button type="submit" disabled={saving || !plants.length}>
            {t('catalogue.save')}
          </Button>
        </div>
      </form>
    </Sheet>
  );
}
