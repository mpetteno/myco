import { useEffect, useMemo, useState } from 'react';

import {
  activityKey,
  activitySuggestions,
  orderSeedbedBeforeTransplants,
  scopeLabel,
} from '@/domain/activities/draftActivityPlan';
import type { ActivityReview, Scope, Suggestion } from '@/domain/activities/draftActivityPlan';
import { activityPlants, draftActivityTiming, plantingActivity } from '@/domain/activities/draftActivityTiming';
import type { DraftSource } from '@/domain/activities/gardenTimeline';
import { plantingActivityLabels } from '@/domain/advice/activityTiming';
import { LAST_DAY } from '@/domain/calendar/days';
import type { GardenDocument } from '@/domain/gardens/gardenDocument';
import { areaPlanFromBed } from '@/domain/layout/areaPlan';
import type { Bed } from '@/domain/layout/bed';
import { dayKey, parseDay } from '@/domain/records/gardenHistory';
import type { SeedbedEvent } from '@/domain/seedbed/recordedSeedbed';
import { reviewDraftActivities } from '@/features/actual-state/api/timelineRepository';
import { usePlanningReferences } from '@/features/advice/hooks/usePlanningReferences';
import type { AdviceView } from '@/features/advice/utils/adviceViews';
import { adviceViews, adviceViewLabels } from '@/features/advice/utils/adviceViews';
import { useCatalogueText } from '@/features/catalogue/localization/components/CatalogueTranslationsProvider';
import { ActivityReadiness } from '@/features/planning/components/timing/ActivityReadiness';
import { ActivityWindow } from '@/features/planning/components/timing/ActivityWindow';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { EditorSidebar } from '@/shared/ui/EditorSidebar';
import { Hint } from '@/shared/ui/Hint';
import { SelectField } from '@/shared/ui/SelectField';

import { AreaCropIdeas } from './AreaCropIdeas';
import { AdviceDate } from './CropAdvice';

export const gardenAdviceButton = 'garden-advice-button';
export const gardenAdvicePanel = 'garden-advice';

export type GardenAdviceSession = {
  draftId: string;
  title: string;
  reviewRevision: string;
  seedbedEvents?: readonly SeedbedEvent[];
  onPlanActivity: (key: string) => void;
};

export type CropIdeasSelection = { bedId: string; areaId?: string; date: string };

type Props = {
  garden: GardenDocument;
  gardenId: string;
  userId: string;
  selectedBedId: string | null;
  revision: string;
  session: GardenAdviceSession;
  selection?: CropIdeasSelection;
  source?: DraftSource;
  saving: boolean;
  onClose: () => void;
  onOpenBed: (bedId: string, areaId: string | undefined, date: string) => void;
};

export function GardenAdvice({
  garden,
  gardenId,
  userId,
  selectedBedId,
  revision,
  session,
  selection,
  source,
  saving,
  onClose,
  onOpenBed,
}: Props) {
  const { t } = useI18n();
  const [view, setView] = useState<AdviceView>(selection ? 'cropIdeas' : 'upcoming');
  const [date, setDate] = useState(() => selection?.date ?? dayKey());
  const [bedChoice, setBedChoice] = useState(selection?.bedId);
  const bed = garden.beds.find((bed) => bed.id === (bedChoice ?? selectedBedId));
  return (
    <EditorSidebar
      open
      phoneFull
      id={gardenAdvicePanel}
      title={t('editor.advice')}
      focusTarget={gardenAdviceButton}
      onClose={onClose}
    >
      <AdviceTabs view={view} onChange={setView} />
      {view === 'upcoming' ? (
        <UpcomingWork source={source} userId={userId} revision={revision} saving={saving} session={session} />
      ) : (
        <>
          <AdviceDate
            date={date}
            onChange={(value) => {
              if (parseDay(value)) setDate(value);
            }}
            onToday={() => setDate(dayKey())}
          />
          {garden.beds.length ? (
            <>
              <SelectField
                id="advice-bed"
                label={t('editor.bed')}
                value={bed?.id ?? ''}
                onChange={(event) => setBedChoice(event.target.value)}
              >
                <option value="">{t('planning.chooseBed')}</option>
                {garden.beds.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </SelectField>
              {bed && (
                <BedCropIdeas
                  key={bed.id}
                  bed={bed}
                  areaChoice={selection?.bedId === bed.id ? selection.areaId : undefined}
                  date={date}
                  location={garden.location}
                  userId={userId}
                  gardenId={gardenId}
                  revision={revision}
                  onOpenBed={onOpenBed}
                />
              )}
            </>
          ) : (
            <p className="text-sm">{t('planning.emptyBeds')}</p>
          )}
        </>
      )}
    </EditorSidebar>
  );
}

export function AdviceTabs({ view, onChange }: { view: AdviceView; onChange: (view: AdviceView) => void }) {
  const { t } = useI18n();
  return (
    <div className="grid grid-cols-2 gap-2">
      {adviceViews.map((value) => (
        <Button key={value} variant="secondary" aria-pressed={view === value} onClick={() => onChange(value)}>
          {t(adviceViewLabels[value])}
        </Button>
      ))}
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

export function UpcomingWork({
  source,
  userId,
  revision,
  saving,
  session,
  scope,
}: {
  source?: DraftSource;
  userId: string;
  revision: string;
  saving: boolean;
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
  useEffect(() => {
    if (!source || !key) return;
    let active = true;
    void reviewDraftActivities(source, today).then(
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
      const timing = activity && draftActivityTiming(garden, row, reference.references, today);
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

function BedCropIdeas({
  bed,
  areaChoice,
  date,
  location,
  userId,
  gardenId,
  revision,
  onOpenBed,
}: {
  bed: Bed;
  areaChoice?: string;
  date: string;
  location: GardenDocument['location'];
  userId: string;
  gardenId: string;
  revision: string;
  onOpenBed: Props['onOpenBed'];
}) {
  const { t } = useI18n();
  const display = useCatalogueText();
  const [areaId, setAreaId] = useState(areaChoice ?? '');
  const plan = useMemo(() => areaPlanFromBed(bed), [bed]);
  const area = plan.areas.find((area) => area.id === areaId);
  return (
    <div className="space-y-3">
      {!!plan.areas.length && (
        <SelectField
          id="advice-area"
          label={t('workspace.area')}
          value={area?.id ?? ''}
          onChange={(event) => setAreaId(event.target.value)}
        >
          <option value="">{t('planning.chooseArea')}</option>
          {plan.areas.map((item, index) => (
            <option key={item.id} value={item.id}>
              {t('editor.areaNumber', { number: index + 1 })} · {display.area(item, t)}
            </option>
          ))}
        </SelectField>
      )}
      {(area || !plan.areas.length) && (
        <Button variant="secondary" onClick={() => onOpenBed(bed.id, area?.id, date)}>
          {t(area ? 'planning.openBedAdvice' : 'planning.openBedToAdd')}
        </Button>
      )}
      {area && (
        <AreaCropIdeas
          key={area.id}
          bed={bed}
          plan={plan}
          area={area}
          date={date}
          location={location}
          userId={userId}
          gardenId={gardenId}
          revision={revision}
        />
      )}
    </div>
  );
}
