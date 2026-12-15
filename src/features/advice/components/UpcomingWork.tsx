import { useEffect, useEffectEvent, useState } from 'react';

import { activitySuggestions } from '@/domain/activities/activitySuggestions';
import { activityKey, orderSeedbedBeforeTransplants, scopeLabel } from '@/domain/activities/draftActivityPlan';
import type { ActivityReview, Scope, Suggestion } from '@/domain/activities/draftActivityPlan';
import { activityPlants, draftActivityTiming, plantingActivity } from '@/domain/activities/draftActivityTiming';
import type { DraftSource } from '@/domain/activities/gardenTimeline';
import { plantingActivityLabels } from '@/domain/advice/activityTiming';
import { LAST_DAY } from '@/domain/calendar/days';
import { dayKey } from '@/domain/records/gardenHistory';
import { reviewDraftActivities } from '@/features/actual-state/api/activityRepository';
import { usePlanningReferences } from '@/features/advice/hooks/usePlanningReferences';
import type { GardenAdviceSession } from '@/features/advice/types/gardenAdvice';
import { useCatalogueText } from '@/features/catalogue/localization/components/CatalogueTranslationsProvider';
import { ActivityReadiness } from '@/features/planning/components/timing/ActivityReadiness';
import { ActivityWindow } from '@/features/planning/components/timing/ActivityWindow';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { Hint } from '@/shared/ui/Hint';

export function UpcomingWork({
  source,
  userId,
  revision,
  saving,
  saveFailed,
  saveConflict,
  session,
  scope,
}: {
  source?: DraftSource;
  userId: string;
  revision: string;
  saving: boolean;
  saveFailed?: boolean;
  saveConflict?: boolean;
  session: GardenAdviceSession;
  scope?: Scope;
}) {
  const { t } = useI18n();
  const display = useCatalogueText();
  const reference = usePlanningReferences(userId);
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<{ key: string; review?: ActivityReview }>();
  const today = dayKey();
  const key =
    source &&
    JSON.stringify([
      source.garden.id,
      source.draftId,
      source.version,
      today,
      revision,
      session.reviewRevision,
      attempt,
    ]);
  // The key names the draft, so the effect runs again only when the key does.
  const readReview = useEffectEvent((day: string) => source && reviewDraftActivities(source, day));
  useEffect(() => {
    if (!key) return;
    let active = true;
    void readReview(today)?.then(
      (review) => {
        if (active) setState({ key, review });
      },
      () => {
        if (active) setState({ key });
      },
    );
    return () => {
      active = false;
    };
  }, [key, today]);

  if (saving || (source && state?.key !== key))
    return (
      <p role="status" className="text-sm">
        {t('workspace.readingVersion')}
      </p>
    );
  const review = state?.key === key ? state?.review : undefined;
  if (!source && saveFailed)
    return <p className="text-sm">{t(saveConflict ? 'planning.reloadForUpcoming' : 'planning.saveForUpcoming')}</p>;
  if (!source || !review)
    return (
      <div className="space-y-2 text-sm">
        <p role="status">{t('planning.reviewFailed')}</p>
        {source && (
          <Button variant="secondary" onClick={() => setAttempt((value) => value + 1)}>
            {t('suggestions.retry')}
          </Button>
        )}
      </div>
    );

  const garden = source.garden;
  if (review.recorded) return <p className="text-sm">{t('timeline.draftVersionRecorded')}</p>;
  const chronological = activitySuggestions(garden, review)
    .flatMap((proposal) => {
      const row = scopedActivity(proposal, scope);
      if (!row) return [];
      const activity = plantingActivity(row);
      const timing = activity && draftActivityTiming(garden, row, reference.references, { from: today });
      return activity && timing ? [{ row, activity, timing, key: activityKey(proposal) }] : [];
    })
    .sort((a, b) => (a.timing.regional?.start ?? LAST_DAY).localeCompare(b.timing.regional?.start ?? LAST_DAY));
  const items = orderSeedbedBeforeTransplants(chronological, (item) => item.row);

  if (!items.length) return <p className="text-sm">{t('planning.emptyWork')}</p>;
  return (
    <div className="space-y-3">
      {reference.error && (
        <div className="space-y-2 text-sm">
          <p role="status">{t('suggestions.referencesFailed')}</p>
          <Button variant="secondary" onClick={reference.retry}>
            {t('suggestions.retry')}
          </Button>
        </div>
      )}
      {items.map(({ row, activity, timing, key }) => {
        const plants = [...new Set(activityPlants(garden, row).map(display.plant))];
        return (
          <article key={key} className="space-y-2 rounded-xl border border-stone-200 p-3 dark:border-stone-700">
            <h3 className="text-sm font-semibold">
              {t(plantingActivityLabels[activity])}
              {plants.length > 0 && ` · ${plants.join(', ')}`}
            </h3>
            <Hint>{scopeLabel(garden, review.base, row, t)}</Hint>
            {reference.loaded ? (
              <ActivityWindow timing={timing} />
            ) : (
              <p role="status" className="text-xs">
                {t('suggestions.loading')}
              </p>
            )}
            <ActivityReadiness review={review} row={row} events={session.seedbedEvents} today={today} />
            <Button variant="secondary" onClick={() => session.onPlanActivity(key)}>
              {t('planning.planActivity')}
            </Button>
          </article>
        );
      })}
    </div>
  );
}

function scopedActivity(row: Suggestion, scope?: Scope): Suggestion | undefined {
  if (!scope?.bedId) return row;
  const matches = (item: Scope) => item.bedId === scope.bedId && (!scope.areaId || item.areaId === scope.areaId);
  if (row.type === 'seedbed_sowing') {
    const seedbedPlan = (row.seedbedPlan ?? []).flatMap((line) => {
      const sources = line.sources.filter(matches);
      return sources.length
        ? [{ ...line, sources, buffer: 0, planned: sources.reduce((total, source) => total + source.count, 0) }]
        : [];
    });
    return seedbedPlan.length ? { ...row, ...scope, seedbedPlan } : undefined;
  }
  return matches(row) ? row : undefined;
}
