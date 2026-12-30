import { useDraftPlanReading } from '@/features/planning/hooks/useDraftPlanReading';
import type { DraftPlanProps } from '@/features/planning/types/draftPlan';
import { useToday } from '@/shared/hooks/useToday';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { StatusText } from '@/shared/ui/StatusText';

import { DraftPlanEditor } from './DraftPlanEditor';
import { RecordedPlan } from './RecordedPlan';

/** Plan draft: reads the review of a draft and its saved rows, then shows its plan, or what was planned once the draft is recorded. */
export function DraftPlanPage(props: DraftPlanProps) {
  const { t } = useI18n();
  const today = useToday();
  const { opened, error, readAgain, reload } = useDraftPlanReading(props.source, props.events.draftChanged);

  if (opened?.review.recorded) {
    return (
      <RecordedPlan
        source={opened.source}
        review={opened.review}
        today={today}
        showHeading={props.showHeading !== false}
        onCloseDraft={props.onCloseDraft}
        renderDay={props.renderDay}
      />
    );
  }
  if (opened) {
    return <DraftPlanEditor key={opened.reloads} draft={props} opened={opened} reload={reload} today={today} />;
  }
  return (
    <section className="space-y-3">
      {props.showHeading !== false && <h2 className="font-semibold">{t('planning.title')}</h2>}
      {error ? <StatusText alert>{error}</StatusText> : <StatusText>{t('workspace.readingVersion')}</StatusText>}
      {error && (
        <Button width="auto" onClick={readAgain}>
          {t('planning.refresh')}
        </Button>
      )}
    </section>
  );
}
