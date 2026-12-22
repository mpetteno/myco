import { activityKey, orderSeedbedBeforeTransplants, scopeLabel } from '@/domain/activities/activityProposals';
import type { ActivityProposal } from '@/domain/activities/activityProposals';
import { activityCrops, draftActivityTiming, plantingActivity } from '@/domain/activities/draftActivityTiming';
import { draftProposals } from '@/domain/activities/draftProposals';
import type { DraftSource } from '@/domain/activities/drafts';
import { plantingActivityLabels } from '@/domain/advice/activityTiming';
import type { AreaScope } from '@/domain/layout/areaPlan';
import type { GardenAdviceSession } from '@/features/advice/types/gardenAdvice';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { ActivityReadiness } from '@/features/planning/components/timing/ActivityReadiness';
import { ActivityWindow } from '@/features/planning/components/timing/ActivityWindow';
import { usePlanningReferences } from '@/features/planning/hooks/usePlanningReferences';
import { useDraftReview } from '@/features/records/hooks/useDraftReview';
import { useToday } from '@/shared/hooks/useToday';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { Hint } from '@/shared/ui/Hint';
import { LAST_DAY } from '@/shared/units/days';

export function UpcomingWork({
  source,
  recordsRevision,
  saving,
  saveFailed,
  saveConflict,
  session,
  bedArea,
}: {
  source?: DraftSource;
  recordsRevision: string;
  saving: boolean;
  saveFailed?: boolean;
  saveConflict?: boolean;
  session: GardenAdviceSession;
  bedArea?: AreaScope;
}) {
  const { t } = useI18n();
  const display = useCatalogueText();
  const reference = usePlanningReferences();
  const today = useToday();
  const read = useDraftReview(source, today, `${recordsRevision}|${session.reviewRevision}`);

  if (saving || read.reading)
    return (
      <p role="status" className="text-sm">
        {t('workspace.readingVersion')}
      </p>
    );
  const review = read.review;
  if (!source && saveFailed)
    return <p className="text-sm">{t(saveConflict ? 'planning.reloadForUpcoming' : 'planning.saveForUpcoming')}</p>;
  if (!source || !review)
    return (
      <div className="space-y-2 text-sm">
        <p role="status">{t('planning.reviewFailed')}</p>
        {source && (
          <Button variant="secondary" onClick={read.retry}>
            {t('suggestions.retry')}
          </Button>
        )}
      </div>
    );

  const garden = source.garden;
  if (review.recorded) return <p className="text-sm">{t('timeline.draftVersionRecorded')}</p>;
  const chronological = draftProposals(garden, review)
    .flatMap((unscoped) => {
      const proposal = scopedActivity(unscoped, bedArea);
      if (!proposal) return [];
      const activity = plantingActivity(proposal);
      const timing = activity && draftActivityTiming(garden, proposal, reference.references, { from: today });
      return activity && timing ? [{ proposal, activity, timing, key: activityKey(unscoped) }] : [];
    })
    .sort((a, b) => (a.timing.regional?.start ?? LAST_DAY).localeCompare(b.timing.regional?.start ?? LAST_DAY));
  const activities = orderSeedbedBeforeTransplants(chronological, (item) => item.proposal);

  if (!activities.length) return <p className="text-sm">{t('planning.emptyWork')}</p>;
  return (
    <div className="space-y-3">
      {reference.loadFailed && (
        <div className="space-y-2 text-sm">
          <p role="status">{t('suggestions.referencesFailed')}</p>
          <Button variant="secondary" onClick={reference.retry}>
            {t('suggestions.retry')}
          </Button>
        </div>
      )}
      {activities.map(({ proposal, activity, timing, key }) => {
        const plants = [...new Set(activityCrops(garden, proposal).map(display.crop))];
        return (
          <article key={key} className="space-y-2 rounded-xl border border-stone-200 p-3 dark:border-stone-700">
            <h3 className="text-sm font-semibold">
              {t(plantingActivityLabels[activity])}
              {plants.length > 0 && ` · ${plants.join(', ')}`}
            </h3>
            <Hint>{scopeLabel(garden, review.base, proposal, t)}</Hint>
            {reference.loading ? (
              <p role="status" className="text-xs">
                {t('suggestions.loading')}
              </p>
            ) : (
              <ActivityWindow timing={timing} />
            )}
            <ActivityReadiness review={review} proposal={proposal} events={session.seedbedEvents} today={today} />
            <Button variant="secondary" onClick={() => session.onPlanActivity(key)}>
              {t('planning.planActivity')}
            </Button>
          </article>
        );
      })}
    </div>
  );
}

function scopedActivity(proposal: ActivityProposal, bedArea?: AreaScope): ActivityProposal | undefined {
  if (!bedArea?.bedId) return proposal;
  const matches = (item: AreaScope) =>
    item.bedId === bedArea.bedId && (!bedArea.areaId || item.areaId === bedArea.areaId);
  if (proposal.type === 'seedbed_sowing') {
    const seedbedLines = (proposal.seedbedLines ?? []).flatMap((line) => {
      const sources = line.sources.filter(matches);
      return sources.length
        ? [{ ...line, sources, buffer: 0, planned: sources.reduce((total, source) => total + source.count, 0) }]
        : [];
    });
    return seedbedLines.length ? { ...proposal, ...bedArea, seedbedLines } : undefined;
  }
  return matches(proposal) ? proposal : undefined;
}
