import { useDraftPlanReading } from '@/features/planning/hooks/useDraftPlanReading';
import type { PlanDraftProps } from '@/features/planning/types/planDraftTypes';
import { useToday } from '@/shared/hooks/useToday';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';

import { RecordedPlan } from './RecordedPlan';
import { ReviewSchedule } from './ReviewSchedule';

/** Plan draft: reads the review of a draft and its saved rows, then shows its plan, or what was planned once the draft is recorded. */
export function DraftActivityPlanner(props: PlanDraftProps) {
  const { t } = useI18n();
  const today = useToday();
  const { opened, error, readAgain, readAt } = useDraftPlanReading(props.source);
  const plan = opened && { ...opened, reload: readAt };

  if (opened?.review.recorded) {
    return (
      <RecordedPlan
        source={opened.source}
        review={opened.review}
        today={today}
        showHeading={props.showHeading !== false}
      />
    );
  }
  if (plan) return <ReviewSchedule draft={props} opened={plan} today={today} />;
  return (
    <section className="space-y-3">
      {props.showHeading !== false && <h3 className="font-semibold">{t('timeline.plan')}</h3>}
      {error ? <p role="alert">{error}</p> : <p role="status">{t('workspace.readingVersion')}</p>}
      <div className="flex flex-wrap gap-2">
        {error && <Button onClick={readAgain}>{t('timeline.refresh')}</Button>}
        <Button variant="danger" onClick={props.events.close}>
          {t('timeline.cancel')}
        </Button>
      </div>
    </section>
  );
}
