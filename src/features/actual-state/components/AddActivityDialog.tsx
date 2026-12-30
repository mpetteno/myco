/*
 * Adds care or other work that no draft holds, such as laying irrigation: planned for a day, or
 * recorded at once when it is already done. A day before today is taken as work done until the
 * person says otherwise. See docs/activities.md, "Add work without a draft".
 */

import { useState } from 'react';
import type { FormEvent } from 'react';

import type { ActivityDetails } from '@/domain/activities/activities';
import { writtenWork } from '@/domain/activities/activityWork';
import { feedsGround } from '@/domain/activities/amendments';
import type { AmendmentToSpread } from '@/domain/activities/amendments';
import { bedAreas } from '@/domain/activities/preparationAmendments';
import { MAX_NOTES_LENGTH } from '@/domain/fieldLimits';
import type { SavedGarden } from '@/domain/gardens/gardenDocument';
import type { ChangeSubmission, SubmitChange } from '@/features/actual-state/types/gardenChange';
import { addedWorkProblem, fieldError, unplacedError } from '@/features/actual-state/utils/changeProblems';
import type { ChangeProblem } from '@/features/actual-state/utils/changeProblems';
import { SpreadMaterialsField } from '@/features/calendar/components/SpreadMaterialsField';
import { ActivityWorkFields } from '@/features/planning/components/work/ActivityWorkFields';
import { RecordingPhotosField } from '@/features/records/components/RecordingPhotosField';
import { useRecordingPhotos } from '@/features/records/hooks/useRecordingPhotos';
import { errorText } from '@/shared/errors/dataError';
import { useSave } from '@/shared/hooks/useSave';
import { useToday } from '@/shared/hooks/useToday';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { useFormLeave } from '@/shared/navigation/workspaceNavigationContext';
import { sameData } from '@/shared/types/sameData';
import { Button } from '@/shared/ui/Button';
import { CheckboxField } from '@/shared/ui/CheckboxField';
import { DateField } from '@/shared/ui/DateField';
import { ErrorText } from '@/shared/ui/ErrorText';
import { useInvalidFocus } from '@/shared/ui/focusFirstInvalid';
import { Hint } from '@/shared/ui/Hint';
import { Sheet } from '@/shared/ui/Sheet';
import { TextAreaField } from '@/shared/ui/TextAreaField';
import { FIRST_DAY, LAST_DAY } from '@/shared/units/days';

import { AddedWorkFields } from './AddedWorkFields';

type Props = {
  /** The garden as last recorded, whose beds the work can be on. */
  garden: SavedGarden;
  /** The day and the bed it opens on; the whole garden without one. */
  date: string;
  bedId?: string;
  onClose: () => void;
  onSubmit: SubmitChange;
};

/** The dialog that adds work without a draft. */
export function AddActivityDialog({ garden, date, bedId = '', onClose, onSubmit }: Props) {
  const { t } = useI18n();
  const today = useToday();
  const photos = useRecordingPhotos(garden.id);
  const [initial] = useState<ActivityDetails>(() => ({
    gardenId: garden.id,
    bedId,
    activityType: 'other',
    plannedDate: date,
    title: '',
    notes: '',
    workRecap: '',
    workItems: [],
  }));
  const [details, setDetails] = useState(initial);
  const [amendments, setAmendments] = useState<readonly AmendmentToSpread[]>([]);
  const feeds = feedsGround(details);
  const [doneChosen, setDoneChosen] = useState<boolean>();
  const done = doneChosen ?? details.plannedDate < today;
  // What the check before a save found, which the failure of a save replaces. The field it is about says it.
  const [problem, setProblem] = useState<ChangeProblem | null>(null);
  const save = useSave({
    name: 'add-activity',
    save: ({ recordDetails, ...submission }: ChangeSubmission) => {
      const send = (photoPaths: readonly string[] = []) =>
        onSubmit({ ...submission, recordDetails: { ...recordDetails, photoPaths } });
      return submission.done ? photos.recordWith(send) : send();
    },
    marks: photos.marks,
  });
  const failure = save.failure && errorText(save.failure, t);
  const error = problem ? unplacedError(problem, t) : failure;
  const blocked = done && photos.blocked;
  const dirty =
    !sameData(details, initial) || doneChosen !== undefined || amendments.length > 0 || photos.dirty || save.pending;
  const leave = useFormLeave({ dirty, pending: save.pending, submit, discard: onClose });
  const { form, refuse } = useInvalidFocus(leave);
  const change = (part: Partial<ActivityDetails>) => {
    setDetails((current) => ({ ...current, ...part }));
    // The materials name the areas of the bed they were chosen for.
    if (part.bedId !== undefined && part.bedId !== details.bedId) setAmendments([]);
  };

  async function submit(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    if (blocked) return false;
    const found = addedWorkProblem(details, done, today);
    setProblem(found);
    if (found) {
      save.clear();
      refuse();
      return false;
    }
    const { plannedDate, title, notes } = details;
    const spread = feeds && amendments.length ? amendments : undefined;
    const recordDetails = { date: plannedDate, title, notes };
    const outcome = await save.run({ details, recordDetails, done, amendments: spread });
    return outcome.status === 'saved';
  }

  return (
    <Sheet title={t('planning.addActivity')} dismissible={!save.pending} onClose={onClose} full>
      <form ref={form} noValidate onSubmit={(event) => void submit(event)} className="space-y-4">
        <Hint size="sm">{t('activity.addHelp')}</Hint>
        {error && <ErrorText role="alert">{error}</ErrorText>}
        <fieldset disabled={save.pending} className="space-y-4">
          <AddedWorkFields
            details={details}
            beds={garden.beds}
            titleError={fieldError(problem, 'title', t)}
            onChange={change}
          />
          <DateField
            id="added-work-date"
            label={t('common.date')}
            required
            min={FIRST_DAY}
            max={doneChosen ? today : LAST_DAY}
            value={details.plannedDate}
            error={fieldError(problem, 'date', t)}
            onDay={(plannedDate) => change({ plannedDate })}
          />
          <CheckboxField
            label={t('activity.alreadyDone')}
            checked={done}
            onChange={(event) => setDoneChosen(event.target.checked)}
          />
          <TextAreaField
            id="added-work-notes"
            label={t('activity.notes')}
            maxLength={MAX_NOTES_LENGTH}
            rows={3}
            value={details.notes}
            error={fieldError(problem, 'notes', t)}
            onChange={(event) => change({ notes: event.target.value })}
          />
          <ActivityWorkFields work={writtenWork(details)} busy={save.pending} onChange={change} />
          {feeds && (
            <SpreadMaterialsField
              done={done}
              lines={amendments}
              areas={bedAreas(garden, details.bedId)}
              onChange={setAmendments}
            />
          )}
          {done && <RecordingPhotosField photos={photos} name={details.title} disabled={save.pending} />}
        </fieldset>
        <div data-phone-form-actions className="grid gap-2 sm:grid-cols-2">
          <Button type="submit" disabled={blocked} busy={save.pending} busyLabel={t('common.saving')}>
            {t(done ? 'activity.recordDone' : 'activity.addToCalendar')}
          </Button>
          <Button type="button" variant="secondary" disabled={save.pending} onClick={onClose}>
            {t('common.cancel')}
          </Button>
        </div>
      </form>
    </Sheet>
  );
}
