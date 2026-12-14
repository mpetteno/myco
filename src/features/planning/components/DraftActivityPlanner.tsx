import { useEffect, useRef, useState } from 'react';

import type { ActivityReview } from '@/domain/activities/draftActivityPlan';
import { dayKey } from '@/domain/records/gardenHistory';
import { reviewDraftActivities } from '@/features/actual-state/api/activityRepository';
import { timelineError } from '@/features/actual-state/api/timelineRepository';
import type { PlanDraftProps } from '@/features/planning/types/planDraftTypes';
import { storageErrorText } from '@/shared/errors/gardenErrors';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';

import { RecordedPlan } from './RecordedPlan';
import { ReviewSchedule } from './ReviewSchedule';

/** Plan draft: reads the review of a draft, then shows its plan, or what was planned once the draft is recorded. */
export function DraftActivityPlanner(props: PlanDraftProps) {
  const { t } = useI18n();
  const [today] = useState(dayKey);
  const [attempt, setAttempt] = useState(0);
  const [review, setReview] = useState<ActivityReview>();
  const [error, setError] = useState('');
  const source = useRef(props.source);
  useEffect(() => {
    if (review) return;
    let active = true;
    void reviewDraftActivities(source.current, today).then(
      (value) => {
        if (active) setReview(value);
      },
      (problem) => {
        const failure = timelineError(problem);
        if (active) setError(storageErrorText(failure, t));
      },
    );
    return () => {
      active = false;
    };
  }, [today, attempt, t, review]);

  if (review?.recorded) {
    return (
      <RecordedPlan source={props.source} review={review} today={today} showHeading={props.showHeading !== false} />
    );
  }
  if (review) return <ReviewSchedule {...props} review={review} today={today} />;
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
