/*
 * The dialog of a row of care: it plans the care for a day, records it as done, or records as
 * done the care its activities already plan. A care done in two plans its second step with the
 * first. One care activity is saved for each bed, one after the other; when one fails the dialog
 * stays, says how many were saved and sends the rest again.
 * See docs/activities.md, "Care after planting".
 */

import { useState } from 'react';
import type { FormEvent } from 'react';
import { createPortal } from 'react-dom';

import { MAX_NOTES_LENGTH } from '@/domain/fieldLimits';
import { useCareWork } from '@/features/calendar/hooks/useCareWork';
import { useCareWorkForm } from '@/features/calendar/hooks/useCareWorkForm';
import type { CareWorkProblem, CareWorkSubject } from '@/features/calendar/hooks/useCareWorkForm';
import type { CareStep } from '@/features/calendar/types/careDue';
import { careCropsText, careName, carePlaceText } from '@/features/calendar/utils/careText';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { errorText } from '@/shared/errors/dataError';
import { messageText } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { useFormLeave } from '@/shared/navigation/workspaceNavigationContext';
import { Button } from '@/shared/ui/Button';
import { CheckboxField } from '@/shared/ui/CheckboxField';
import { subduedText } from '@/shared/ui/classNames';
import { DateField } from '@/shared/ui/DateField';
import { ErrorText } from '@/shared/ui/ErrorText';
import { useInvalidFocus } from '@/shared/ui/focusFirstInvalid';
import { Sheet } from '@/shared/ui/Sheet';
import { StatusText } from '@/shared/ui/StatusText';
import { TextAreaField } from '@/shared/ui/TextAreaField';
import { FIRST_DAY, LAST_DAY, formatDay } from '@/shared/units/days';

import { CareBedsField } from './CareBedsField';
import { CareMaterialField } from './CareMaterialField';

type Props = CareWorkSubject & { onClose: () => void };

// The steps still to send once some were saved and one failed, out of how many.
type Left = { readonly steps: readonly CareStep[]; readonly total: number };

/** The dialog that plans a row of care, or records it as done. */
export function CareWorkDialog({ garden, row, mode, onClose }: Props) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const form = useCareWorkForm({ garden, row, mode });
  const work = useCareWork(garden.id);
  const [problem, setProblem] = useState<CareWorkProblem>();
  const [left, setLeft] = useState<Left>();
  const dirty = form.dirty || !!left || work.pending;
  const leave = useFormLeave({ dirty, pending: work.pending, submit, discard: onClose });
  const { refuse } = useInvalidFocus(leave);
  const words = { t, locale, display };
  const recap = display.field('care_rules', { id: row.rule.id }, 'notes', row.rule.notes);
  const failure = work.failure && errorText(work.failure, t);
  // What one field explains is said under that field; anything else above the fields.
  const wrong = (field: CareWorkProblem['field']) =>
    problem && problem.field === field ? messageText(t, problem.message) : undefined;
  const error = problem ? wrong(undefined) : failure;

  async function submit(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    const asked = left?.steps ?? form.steps();
    if (!isSteps(asked)) {
      setProblem(asked);
      refuse();
      return false;
    }
    setProblem(undefined);
    const saved = await work.send(asked);
    if (saved === asked.length) {
      onClose();
      return true;
    }
    // From the first step saved the fields are held: what is left is sent as it was asked.
    if (saved || left) setLeft({ steps: asked.slice(saved), total: left?.total ?? asked.length });
    return false;
  }

  // On the page itself: a draft's plan lists its care inside its own form, and a form may not stand in another.
  return createPortal(
    <Sheet
      title={t(mode === 'plan' ? 'care.planTitle' : 'care.doneTitle')}
      dismissible={!work.pending}
      onClose={onClose}
      full
    >
      <form ref={leave} noValidate onSubmit={(event) => void submit(event)} className="space-y-4">
        <div className="space-y-1">
          <strong className="block leading-snug break-words">{careName(row, words)}</strong>
          <p className="text-sm break-words">{careCropsText(row, words)}</p>
          {recap && <p className={`text-sm break-words ${subduedText}`}>{recap}</p>}
        </div>
        {error && <ErrorText role="alert">{error}</ErrorText>}
        {left && (
          <StatusText>{t('care.partlySaved', { done: left.total - left.steps.length, total: left.total })}</StatusText>
        )}
        <fieldset disabled={work.pending || !!left} className="space-y-4">
          <DateField
            id="care-work-date"
            label={t('common.date')}
            required
            min={FIRST_DAY}
            max={mode === 'plan' ? LAST_DAY : garden.today}
            value={form.date}
            error={wrong('date')}
            onDay={(date) => form.change({ date })}
          />
          {mode === 'record' ? (
            <ul className="text-sm">
              {row.beds.map((bed) => (
                <li key={bed.id}>{carePlaceText(bed, words)}</li>
              ))}
            </ul>
          ) : (
            <CareBedsField beds={row.beds} form={form} />
          )}
          {form.materials.length > 0 && <CareMaterialField form={form} />}
          <TextAreaField
            id="care-work-notes"
            label={t('activity.notes')}
            maxLength={MAX_NOTES_LENGTH}
            rows={3}
            value={form.notes}
            onChange={(event) => form.change({ notes: event.target.value })}
          />
          {form.second && (
            <>
              <CheckboxField
                label={t('care.alsoThen', { name: form.second.title })}
                checked={form.next}
                onChange={(event) => form.change({ next: event.target.checked })}
              />
              <DateField
                id="care-work-then-date"
                label={t('care.thenDate')}
                required={form.next}
                disabled={!form.next}
                min={form.date}
                max={LAST_DAY}
                value={form.second.date}
                error={wrong('thenDate')}
                onDay={(thenDate) => form.change({ thenDate })}
              />
            </>
          )}
          {form.nextDate && (
            <CheckboxField
              label={t('care.scheduleNext', { date: formatDay(form.nextDate, locale) })}
              checked={form.next}
              onChange={(event) => form.change({ next: event.target.checked })}
            />
          )}
        </fieldset>
        <div data-phone-form-actions className="grid gap-2 sm:grid-cols-2">
          <Button type="submit" busy={work.pending} busyLabel={t('common.saving')}>
            {t(submitLabel(mode, !!left))}
          </Button>
          <Button type="button" variant="secondary" disabled={work.pending} onClick={onClose}>
            {t(left ? 'common.close' : 'common.cancel')}
          </Button>
        </div>
      </form>
    </Sheet>,
    document.body,
  );
}

const isSteps = (asked: readonly CareStep[] | CareWorkProblem): asked is readonly CareStep[] => Array.isArray(asked);

function submitLabel(mode: CareWorkSubject['mode'], again: boolean) {
  if (again) return 'common.retry';
  return mode === 'plan' ? 'activity.addToCalendar' : 'activity.recordDone';
}
