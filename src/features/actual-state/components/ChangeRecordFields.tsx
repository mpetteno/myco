import { useId } from 'react';

import type { ActivityDetails } from '@/domain/activities/activities';
import { MAX_NOTES_LENGTH, MAX_TITLE_LENGTH } from '@/domain/fieldLimits';
import type { SavedGarden } from '@/domain/gardens/gardenDocument';
import type { DialogAction } from '@/features/actual-state/types/gardenChange';
import { fieldError } from '@/features/actual-state/utils/changeProblems';
import type { ChangeProblem } from '@/features/actual-state/utils/changeProblems';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { DateField } from '@/shared/ui/DateField';
import { TextAreaField } from '@/shared/ui/TextAreaField';
import { TextField } from '@/shared/ui/TextField';
import { FIRST_DAY } from '@/shared/units/days';

import { WorkScopeField } from './WorkScopeField';

type Props = {
  action: DialogAction;
  details: ActivityDetails;
  beds: SavedGarden['beds'];
  /** Whether the title is fixed, as for a planned activity recorded as done. */
  titleReadOnly: boolean;
  /** The last day the date may be. */
  latestDay: string;
  /** Whether the work is recorded for a bed or the whole garden chosen here. */
  chooseScope: boolean;
  /** What kept the last submit from being saved: the field it is about says it. */
  problem: ChangeProblem | null;
  onDetails: (details: ActivityDetails) => void;
};

/** The title, date, notes and bed of the work, as far as the action changes them. */
export function ChangeRecordFields({
  action,
  details,
  beds,
  titleReadOnly,
  latestDay,
  chooseScope: scopeChoosable,
  problem,
  onDetails,
}: Props) {
  const { t } = useI18n();
  // The dialog can stand in a panel of a screen that is kept while another shows one too.
  const id = useId();
  return (
    <>
      {!['cancel', 'remove', 'deleteRecord'].includes(action) && (
        <TextField
          id={`${id}-title`}
          label={t(action === 'copy' || action === 'rename' ? 'draft.name' : 'activity.title')}
          readOnly={titleReadOnly}
          required
          maxLength={MAX_TITLE_LENGTH}
          value={details.title}
          error={fieldError(problem, 'title', t)}
          onChange={(e) => onDetails({ ...details, title: e.target.value })}
        />
      )}
      {!['copy', 'rename', 'cancel', 'remove', 'deleteRecord'].includes(action) && (
        <>
          <DateField
            id={`${id}-date`}
            label={t('common.date')}
            required
            min={FIRST_DAY}
            max={latestDay}
            value={details.plannedDate}
            error={fieldError(problem, 'date', t)}
            onDay={(plannedDate) => onDetails({ ...details, plannedDate })}
          />
          <TextAreaField
            id={`${id}-notes`}
            label={t('activity.notes')}
            maxLength={MAX_NOTES_LENGTH}
            rows={3}
            value={details.notes}
            error={fieldError(problem, 'notes', t)}
            onChange={(e) => onDetails({ ...details, notes: e.target.value })}
          />
        </>
      )}
      {scopeChoosable && (
        <WorkScopeField bedId={details.bedId} beds={beds} onChoose={(bedId) => onDetails({ ...details, bedId })} />
      )}
    </>
  );
}
