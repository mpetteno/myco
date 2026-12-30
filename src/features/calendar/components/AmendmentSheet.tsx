import { useState } from 'react';
import type { FormEvent } from 'react';
import { createPortal } from 'react-dom';

import type { ListedActivity } from '@/domain/activities/activities';
import { amendmentsToSpread } from '@/domain/activities/amendments';
import type { AmendmentToSpread } from '@/domain/activities/amendments';
import { withAreaNumbers } from '@/domain/activities/areaMark';
import { useAmendmentsForm } from '@/features/calendar/hooks/useAmendmentsForm';
import { useWorkAreas } from '@/features/calendar/hooks/useWorkAreas';
import { errorText } from '@/shared/errors/dataError';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { useFormLeave } from '@/shared/navigation/workspaceNavigationContext';
import { Button } from '@/shared/ui/Button';
import { ErrorText } from '@/shared/ui/ErrorText';
import { Sheet } from '@/shared/ui/Sheet';
import { StatusText } from '@/shared/ui/StatusText';

import { AmendmentLinesField } from './AmendmentLinesField';

type Props = {
  activity: ListedActivity;
  onClose: () => void;
  /** They were saved: a screen that shows its own copy of the activity reads it again. */
  onSaved?: () => void;
};

/** Enters or corrects the materials spread by work already recorded. */
export function AmendmentSheet({ activity: opened, onClose, onSaved }: Props) {
  const { t } = useI18n();
  // The activity as the sheet opened on it, which the save names.
  const [activity] = useState(opened);
  const { areas, failed, retry } = useWorkAreas(activity);
  const { pending, failure, save } = useAmendmentsForm(activity);
  const [initial] = useState<readonly AmendmentToSpread[]>(() => amendmentsToSpread(activity.completedAmendments));
  const [lines, setLines] = useState(initial);
  const dirty = lines !== initial;
  const form = useFormLeave({ dirty: dirty || pending, pending, submit, discard: onClose });

  async function submit(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    if (!(await save(lines))) return false;
    onClose();
    onSaved?.();
    return true;
  }

  // On the page itself: a draft's plan shows its work inside its own form, and a form may not stand in another.
  return createPortal(
    <Sheet
      title={t('amendment.materialsOf', { name: withAreaNumbers(activity.title, activity.areaNumbers) })}
      dismissible={!pending}
      onClose={onClose}
      full
    >
      <form ref={form} onSubmit={(event) => void submit(event)} className="@container/dressing space-y-4">
        {areas && (
          <fieldset disabled={pending}>
            <AmendmentLinesField lines={lines} areas={areas} onChange={setLines} />
          </fieldset>
        )}
        {!areas && !failed && <StatusText>{t('suggestions.loading')}</StatusText>}
        {failed && (
          <Button type="button" variant="secondary" onClick={retry}>
            {t('common.retry')}
          </Button>
        )}
        {failure && <ErrorText role="alert">{errorText(failure, t)}</ErrorText>}
        <div data-phone-form-actions className="grid gap-2 sm:grid-cols-2">
          <Button type="submit" disabled={!dirty} busy={pending} busyLabel={t('common.saving')}>
            {t('amendment.save')}
          </Button>
          <Button type="button" variant="secondary" disabled={pending} onClick={onClose}>
            {t('common.cancel')}
          </Button>
        </div>
      </form>
    </Sheet>,
    document.body,
  );
}
