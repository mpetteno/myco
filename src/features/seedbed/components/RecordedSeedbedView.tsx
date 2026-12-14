import { useRef, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';

import { MAX_NOTES_LENGTH } from '@/domain/fieldLimits';
import { plantSelectionKey } from '@/domain/layout/plantingPlan';
import type { NoteTarget } from '@/domain/notes/noteModel';
import { dayKey, parseDay } from '@/domain/records/gardenHistory';
import { remainingInSeedbed, validActual } from '@/domain/seedbed/recordedSeedbed';
import type { SeedbedAdjustment, SeedbedEvent } from '@/domain/seedbed/recordedSeedbed';
import { MAX_MANUAL_SEEDS } from '@/domain/seedbed/seedbed';
import { timelineError } from '@/features/actual-state/api/timelineRepository';
import { useCatalogueText } from '@/features/catalogue/localization/components/CatalogueTranslationsProvider';
import { storageErrorText } from '@/shared/errors/gardenErrors';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { useFormLeave } from '@/shared/navigation/WorkspaceNavigation';
import { Button } from '@/shared/ui/Button';
import { ErrorText } from '@/shared/ui/ErrorText';
import { keyedByText } from '@/shared/ui/listKeys';
import { NumberField } from '@/shared/ui/NumberField';
import { SelectField } from '@/shared/ui/SelectField';
import { Sheet } from '@/shared/ui/Sheet';
import { TextAreaField } from '@/shared/ui/TextAreaField';
import { TextField } from '@/shared/ui/TextField';

import { SeedbedGrid } from './SeedbedGrid';

export type SeedbedAdjustmentDetails = {
  kind: SeedbedAdjustment;
  date: string;
  cropKey: string;
  count: number;
  title: string;
  notes: string;
};

export type SaveSeedbedAdjustment = (requestId: string, details: SeedbedAdjustmentDetails) => Promise<void>;

export function SeedbedEventDetails({ event, heading }: { event: SeedbedEvent; heading?: string }) {
  const { t } = useI18n();
  const display = useCatalogueText();
  return (
    <section className="space-y-2 text-sm" aria-label={t('seedbed.recordedQuantities')}>
      <h3 className="font-semibold">{heading ?? `${t('seedbed.recordedQuantities')} · ${event.date}`}</h3>
      <ul className="space-y-1">
        {keyedByText(event.changes, (change) =>
          JSON.stringify([plantSelectionKey(change.plant), change.area?.bedId, change.area?.areaId]),
        ).map(({ key, item: change }) => (
          <li key={key}>
            <strong>{display.plant(change.plant)}</strong>
            {change.area && <> · {t('seedbed.areaName', { bed: change.area.bedName, area: change.area.areaNumber })}</>}
            {event.kind === 'seedbed_sowing' && <> · {t('seedbed.sownCount', { count: change.sown })}</>}
            {event.kind === 'transplant' && <> · {t('seedbed.transplantedCount', { count: change.transplanted })}</>}
            {change.lost > 0 && <> · {t('seedbed.lostCount', { count: change.lost })}</>}
            {change.discarded > 0 && <> · {t('seedbed.discardedCount', { count: change.discarded })}</>}
          </li>
        ))}
      </ul>
      {event.notes && <p className="break-words whitespace-pre-wrap">{event.notes}</p>}
    </section>
  );
}

export function RecordedSeedbed({
  day,
  events,
  selectedTaskId,
  error,
  disabled,
  onRefresh,
  onAdjust,
  cropSelection,
  noteActions,
}: {
  day: string;
  events?: readonly SeedbedEvent[];
  selectedTaskId?: string;
  error?: string;
  disabled: boolean;
  onRefresh: () => void;
  onAdjust: SaveSeedbedAdjustment;
  cropSelection?: { selected?: string; onSelect: (key?: string) => void; onNotes: (target: NoteTarget) => void };
  noteActions?: ReactNode;
}) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const [adjusting, setAdjusting] = useState(false);
  const groups = remainingInSeedbed(events ?? [], day).sort((a, b) =>
    display.plant(a.plant).localeCompare(display.plant(b.plant), locale),
  );
  const selected = events?.find((event) => event.taskId === selectedTaskId);
  return (
    <section
      data-recorded-seedbed
      aria-label={t('seedbed.recorded')}
      className="min-h-0 flex-1 overflow-y-auto overscroll-contain"
    >
      <div className="mx-auto max-w-6xl space-y-4 p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-semibold">
            {t('seedbed.recorded')} · {day}
          </h2>
          {!!groups.length && (
            <div>
              <Button disabled={disabled || !!error} onClick={() => setAdjusting(true)}>
                {t('seedbed.recordAdjustment')}
              </Button>
            </div>
          )}
        </div>
        {noteActions}
        {error ? (
          <div className="space-y-2">
            <p role="alert" className="text-sm">
              {error}
            </p>
            <Button variant="secondary" onClick={onRefresh}>
              {t('translation.retry')}
            </Button>
          </div>
        ) : !events ? (
          <p role="status">{t('workspace.readingVersion')}</p>
        ) : (
          <>
            {selected && <SeedbedEventDetails event={selected} />}
            {!groups.length && <p className="text-sm">{t('seedbed.noRemaining')}</p>}
            <ul className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,19rem),1fr))] items-start gap-4">
              {groups.map((group) => (
                <li
                  key={group.key}
                  className="min-w-0 space-y-3 rounded-xl border border-stone-200 bg-white p-4 dark:border-stone-800 dark:bg-stone-900"
                >
                  <h3 className="font-semibold break-words">
                    {cropSelection ? (
                      <Button
                        type="button"
                        variant="secondary"
                        aria-pressed={cropSelection.selected === group.key}
                        onClick={() =>
                          cropSelection.onSelect(cropSelection.selected === group.key ? undefined : group.key)
                        }
                      >
                        {display.plant(group.plant)}
                      </Button>
                    ) : (
                      display.plant(group.plant)
                    )}
                  </h3>
                  <SeedbedGrid linked={group.count} manual={0} />
                  <p className="text-sm font-medium">{t('seedbed.remaining', { count: group.count })}</p>
                  {cropSelection && (
                    <Button
                      type="button"
                      variant="secondary"
                      disabled={disabled}
                      onClick={() =>
                        cropSelection.onNotes({
                          kind: 'seedbed_crop',
                          id: group.key,
                          label: display.plant(group.plant),
                        })
                      }
                    >
                      {t('notes.title')}
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
      {adjusting && events && (
        <AdjustmentForm events={events} initialDay={day} onClose={() => setAdjusting(false)} onSave={onAdjust} />
      )}
    </section>
  );
}

function AdjustmentForm({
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
    <Sheet phoneFull title={t('seedbed.recordAdjustment')} onClose={onClose} dismissible={!saving}>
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
