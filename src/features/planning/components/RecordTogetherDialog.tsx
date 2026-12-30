import { useState } from 'react';
import type { FormEvent } from 'react';

import { draftActivityBed, scopeLabel } from '@/domain/activities/activityProposals';
import { itemProposal } from '@/domain/activities/draftActivities';
import { planItemTitle } from '@/domain/activities/planReview';
import type { RecordTogetherPart } from '@/features/planning/types/draftPlanScreen';
import { errorText } from '@/shared/errors/dataError';
import { useSave } from '@/shared/hooks/useSave';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { useFormLeave } from '@/shared/navigation/workspaceNavigationContext';
import { Button } from '@/shared/ui/Button';
import { CheckboxField } from '@/shared/ui/CheckboxField';
import { DateField } from '@/shared/ui/DateField';
import { ErrorText } from '@/shared/ui/ErrorText';
import { focusFirstInvalid } from '@/shared/ui/focusFirstInvalid';
import { Hint } from '@/shared/ui/Hint';
import { keyedByText } from '@/shared/ui/listKeys';
import { Sheet } from '@/shared/ui/Sheet';
import { FIRST_DAY, parseDay } from '@/shared/units/days';

/** Asks the day the chosen activities were done, and records them all or none. */
export function RecordTogetherDialog({ items, documents, today, onClose, onSubmit }: RecordTogetherPart) {
  const { t } = useI18n();
  const [date, setDate] = useState(today);
  const [confirmed, setConfirmed] = useState(false);
  const [incomplete, setIncomplete] = useState(false);
  const save = useSave({ name: 'record-together-dialog', save: onSubmit });
  const form = useFormLeave({
    dirty: date !== today || confirmed || save.pending,
    pending: save.pending,
    submit,
    discard: onClose,
  });
  const places = new Map<string, string[]>();
  for (const item of items) {
    const { bedName } = itemProposal(item);
    const bedId = draftActivityBed(itemProposal(item)) ?? undefined;
    const place = scopeLabel(documents.garden, documents.base, { bedId, bedName }, t);
    places.set(place, [...(places.get(place) ?? []), planItemTitle(item, documents)]);
  }

  async function submit(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    const valid = !!parseDay(date) && date <= today && confirmed;
    setIncomplete(!valid);
    if (!valid) {
      save.clear();
      focusFirstInvalid(form.current);
      return false;
    }
    return (await save.run(date)).status === 'saved';
  }

  return (
    <Sheet title={t('planning.recordChosen')} dismissible={!save.pending} onClose={onClose} full>
      <form data-timeline-form ref={form} noValidate onSubmit={(event) => void submit(event)} className="space-y-4">
        <Hint size="sm">{t('planning.recordTogetherHelp')}</Hint>
        {incomplete && <ErrorText role="alert">{t('planning.recordTogetherCheck')}</ErrorText>}
        {!incomplete && save.failure && <ErrorText role="alert">{errorText(save.failure, t)}</ErrorText>}
        <fieldset disabled={save.pending} className="space-y-4">
          <DateField
            id="record-together-date"
            label={t('common.date')}
            required
            min={FIRST_DAY}
            max={today}
            value={date}
            onDay={setDate}
          />
          {[...places].map(([place, titles]) => (
            <section key={place} className="space-y-1 text-sm">
              <h3 className="font-semibold">{place}</h3>
              <ul className="list-disc space-y-0.5 ps-5 wrap-anywhere">
                {keyedByText(titles, (title) => title).map(({ key, item: title }) => (
                  <li key={key}>{title}</li>
                ))}
              </ul>
            </section>
          ))}
          <CheckboxField
            label={t('planning.confirmTogether')}
            required
            checked={confirmed}
            onChange={(event) => setConfirmed(event.target.checked)}
          />
        </fieldset>
        <div data-phone-form-actions className="grid gap-2 sm:grid-cols-2">
          <Button type="submit" busy={save.pending} busyLabel={t('common.saving')}>
            {t('planning.recordCount', { count: items.length })}
          </Button>
          <Button type="button" variant="secondary" disabled={save.pending} onClick={onClose}>
            {t('common.cancel')}
          </Button>
        </div>
      </form>
    </Sheet>
  );
}
