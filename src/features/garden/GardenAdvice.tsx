import { useEffect, useMemo, useState } from 'react';

import { useI18n } from '../../shared/i18n/I18nProvider';
import { Button } from '../../shared/ui/Button';
import { EditorSidebar } from '../../shared/ui/EditorSidebar';
import { SelectField } from '../../shared/ui/SelectField';
import { areaPlanFromBed } from '../area-editor/areaPlan';
import type { BedAreaPlan, PlanArea } from '../area-editor/areaPlan';
import { rowPattern } from '../area-editor/rowPatternEdits';
import type { Bed } from '../beds/bed';
import { useCatalogueText } from '../catalogue-localization/CatalogueTranslationsProvider';
import type { Catalogue } from '../catalogue/catalogue';
import { loadCatalogue } from '../catalogue/catalogueRepository';
import { ActivityReadiness, ActivityWindow } from '../garden-timeline/ActivityTimingAdvice';
import {
  activityKey,
  activitySuggestions,
  orderSeedbedBeforeTransplants,
  scopeLabel,
} from '../garden-timeline/draftActivityPlan';
import type { ActivityReview, Scope, Suggestion } from '../garden-timeline/draftActivityPlan';
import { activityPlants, draftActivityTiming, plantingActivity } from '../garden-timeline/draftActivityTiming';
import type { DraftSource } from '../garden-timeline/gardenTimeline';
import { reviewDraftActivities } from '../garden-timeline/timelineRepository';
import type { GardenDocument } from '../gardens/gardenDocument';
import { dayKey, parseDay } from '../history/gardenHistory';
import type { SeedMixture } from '../seed-mixtures/seedMixture';
import { loadSeedMixtures } from '../seed-mixtures/seedMixtureRepository';
import type { SeedbedEvent } from '../seedbed/recordedSeedbed';
import { AdviceDate, AdviceReasons, CropChoices } from '../suggestions/CropAdvice';
import { useBedSuggestions } from '../suggestions/useBedSuggestions';
import { usePlanningReferences } from '../suggestions/usePlanningReferences';

export const gardenAdviceButton = 'garden-advice-button';
export const gardenAdvicePanel = 'garden-advice';

export type GardenAdviceSession = {
  draftId: string;
  title: string;
  reviewRevision: string;
  seedbedEvents?: SeedbedEvent[];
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
  const [view, setView] = useState<'upcoming' | 'cropIdeas'>(selection ? 'cropIdeas' : 'upcoming');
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

export function AdviceTabs({
  view,
  onChange,
}: {
  view: 'upcoming' | 'cropIdeas';
  onChange: (view: 'upcoming' | 'cropIdeas') => void;
}) {
  const { t } = useI18n();
  return (
    <div className="grid grid-cols-2 gap-2">
      {(['upcoming', 'cropIdeas'] as const).map((value) => (
        <Button key={value} variant="secondary" aria-pressed={view === value} onClick={() => onChange(value)}>
          {t(`planning.${value}`)}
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
    .sort((a, b) => (a.timing.regional?.start ?? '9999-12-31').localeCompare(b.timing.regional?.start ?? '9999-12-31'));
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
              {t(`planning.${activity}`)}
              {plants.length > 0 && ` · ${plants.join(', ')}`}
            </h3>
            <p className="text-xs text-stone-600 dark:text-stone-400">{scopeLabel(garden, review.base, row, t)}</p>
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
  const plan = useMemo(() => {
    try {
      return areaPlanFromBed(bed);
    } catch {
      return undefined;
    }
  }, [bed]);
  if (!plan)
    return (
      <p role="status" className="text-sm">
        {t('planning.bedUnavailable')}
      </p>
    );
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

function AreaCropIdeas({
  bed,
  plan,
  area,
  date,
  location,
  userId,
  gardenId,
  revision,
}: {
  bed: Bed;
  plan: BedAreaPlan;
  area: PlanArea;
  date: string;
  location: GardenDocument['location'];
  userId: string;
  gardenId: string;
  revision: string;
}) {
  const { t } = useI18n();
  const display = useCatalogueText();
  const [componentId, setComponentId] = useState<string>();
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<{ catalogue: Catalogue | null; mixtures: SeedMixture[]; error: boolean }>({
    catalogue: null,
    mixtures: [],
    error: false,
  });
  const pattern = area.kind === 'rows' ? rowPattern(area) : undefined;
  const mixed = pattern && pattern.kind !== 'single' ? pattern : undefined;
  const component = mixed?.entries.find((entry) => entry.id === componentId) ?? mixed?.entries[0];
  const advice = useBedSuggestions(
    userId,
    { gardenId, enabled: !!gardenId, location, revision, initialDate: date },
    {
      bed,
      plan,
      selectedId: area.id,
      componentId: component?.id,
      catalogue: state.catalogue,
      mixtures: state.mixtures,
    },
    attempt,
  );
  useEffect(() => {
    let active = true;
    void Promise.allSettled([loadCatalogue(userId), loadSeedMixtures()]).then(([catalogue, mixtures]) => {
      if (active)
        setState({
          catalogue: catalogue.status === 'fulfilled' ? catalogue.value : null,
          mixtures: mixtures.status === 'fulfilled' ? mixtures.value : [],
          error: catalogue.status === 'rejected' || mixtures.status === 'rejected',
        });
    });
    return () => {
      active = false;
    };
  }, [userId, attempt]);
  return (
    <div className="space-y-3 text-sm">
      {mixed && (
        <SelectField
          id="advice-component"
          label={t('suggestions.component')}
          value={component?.id ?? ''}
          onChange={(event) => setComponentId(event.target.value)}
        >
          {mixed.entries.map((entry, index) => (
            <option key={entry.id} value={entry.id}>
              {t(mixed.kind === 'in-row' ? 'suggestions.sequenceEntry' : 'suggestions.rowEntry', {
                number: index + 1,
                plant: display.plant(entry.plant) || '—',
              })}
            </option>
          ))}
        </SelectField>
      )}
      {(advice.loading || (!state.catalogue && !state.error)) && <p role="status">{t('suggestions.loading')}</p>}
      {(state.error || advice.referenceError) && <p role="status">{t('suggestions.referencesFailed')}</p>}
      {advice.historyError && <p role="status">{t('suggestions.historyFailed')}</p>}
      {(state.error || advice.referenceError || advice.historyError) && (
        <Button variant="secondary" onClick={() => setAttempt((value) => value + 1)}>
          {t('suggestions.retry')}
        </Button>
      )}
      {advice.result && (
        <>
          <AdviceReasons
            items={advice.result.notices.filter(
              (reason) =>
                reason.code !== 'suggestions.historyEvidence' && reason.code !== 'suggestions.componentHistoryEvidence',
            )}
          />
          <CropChoices
            key={component?.id}
            candidates={advice.result.candidates}
            mixed={!!mixed}
            references={advice.references}
            location={location}
            date={date}
            broadcast={area.kind === 'broadcast'}
          />
        </>
      )}
    </div>
  );
}
