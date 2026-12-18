import { useEffect, useRef, useState } from 'react';

import type { ActivityReview } from '@/domain/activities/draftActivityPlan';
import type { PlanDraftProps } from '@/features/planning/types/planDraftTypes';
import { reviewDraftActivities } from '@/features/records/api/activityRepository';
import { useSignedInUser } from '@/shared/account/SessionProvider';
import { errorText, toDataError } from '@/shared/errors/dataError';
import { useToday } from '@/shared/hooks/useToday';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';

import { RecordedPlan } from './RecordedPlan';
import { ReviewSchedule } from './ReviewSchedule';

/** Plan draft: reads the review of a draft, then shows its plan, or what was planned once the draft is recorded. */
export function DraftActivityPlanner(props: PlanDraftProps) {
  const { t } = useI18n();
  const today = useToday();
  const userId = useSignedInUser().id;
  const [attempt, setAttempt] = useState(0);
  const [review, setReview] = useState<ActivityReview>();
  const [error, setError] = useState('');
  const source = useRef(props.source);
  useEffect(() => {
    if (review) return;
    let active = true;
    void reviewDraftActivities(source.current).then(
      (value) => {
        if (active) setReview(value);
      },
      (problem) => {
        const failure = toDataError(problem);
        if (active) setError(errorText(failure, t));
      },
    );
    return () => {
      active = false;
    };
  }, [attempt, t, review]);

  if (review?.recorded) {
    return (
      <RecordedPlan source={props.source} review={review} today={today} showHeading={props.showHeading !== false} />
    );
  }
  if (review) return <ReviewSchedule {...props} review={review} today={today} userId={userId} />;
  return (
    <section className="space-y-3">
      {props.showHeading !== false && <h3 className="font-semibold">{t('timeline.plan')}</h3>}
      {error ? <p role="alert">{error}</p> : <p role="status">{t('workspace.readingVersion')}</p>}
      <div className="flex flex-wrap gap-2">
        {error && (
          <Button
            onClick={() => {
              setError('');
              setAttempt((value) => value + 1);
            }}
          >
            {t('timeline.refresh')}
          </Button>
        )}
        <Button variant="danger" onClick={props.onClose}>
          {t('timeline.cancel')}
        </Button>
      </div>
    </section>
  );
}
