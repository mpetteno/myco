import { useState } from 'react';

import type { ListedActivity } from '@/domain/activities/activities';
import { feedsGround } from '@/domain/activities/amendments';
import { withAreaNumbers } from '@/domain/activities/areaMark';
import { useNewestActivity } from '@/features/calendar/hooks/useAmendmentsForm';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';

import { AmendmentList } from './AmendmentList';
import { AmendmentSheet } from './AmendmentSheet';

type Props = { activity: ListedActivity; disabled?: boolean };

/** What an activity spreads on the ground, or has spread; once the work is done it can be entered or corrected. */
export function WorkAmendments({ activity: shown, disabled }: Props) {
  const { t } = useI18n();
  const activity = useNewestActivity(shown);
  const [editing, setEditing] = useState(false);
  const done = activity.status === 'completed';
  const lines = (done ? activity.completedAmendments : activity.amendments) ?? [];
  const some = lines.length > 0;
  if (!feedsGround(activity) || (!done && !some)) return null;
  return (
    <div className="space-y-2 text-sm">
      <AmendmentList lines={lines} done={done} />
      {done && (
        <Button
          type="button"
          variant="secondary"
          width="auto"
          disabled={disabled}
          aria-label={t(some ? 'amendment.correctOf' : 'amendment.enterOf', {
            name: withAreaNumbers(activity.title, activity.areaNumbers),
          })}
          onClick={() => setEditing(true)}
        >
          {t(some ? 'amendment.correct' : 'amendment.enter')}
        </Button>
      )}
      {editing && <AmendmentSheet activity={activity} onClose={() => setEditing(false)} />}
    </div>
  );
}
