import { useEffect, useId, useMemo, useRef, useState } from 'react';

import { useI18n } from '../../shared/i18n/I18nProvider';
import { useFormLeave } from '../../shared/navigation/WorkspaceNavigation';
import { Button } from '../../shared/ui/Button';
import { Select } from '../../shared/ui/SelectField';
import { useCatalogueText } from '../catalogue-localization/CatalogueTranslationsProvider';
import { validateGarden } from '../gardens/gardenDocument';
import { storageErrorText } from '../gardens/gardenErrors';
import { useGroundCatalogue } from '../ground-work/groundRepository';
import { PreparationAmendments, useAmendmentHistory } from '../ground-work/PreparationAmendmentFields';
import { preparationAmendmentScope, retainAmendmentTodos } from '../ground-work/preparationAmendments';
import { dayKey, parseDay } from '../history/gardenHistory';
import type { GardenEventDetails } from '../history/gardenHistory';
import { plantSelectionKey } from '../planting/plantingPlan';
import { bufferedSowingPlan, isSeedbedPlanType, transplantCandidates, validActual } from '../seedbed/recordedSeedbed';
import type { SeedbedActual, SeedbedEvent, SeedbedPlanLine } from '../seedbed/recordedSeedbed';
import {
  emptySeedbed,
  MAX_DESTINATION_SEEDS,
  seedbedLinkKey,
  seedbedRecommendation,
  setEstablishment,
  setManualSowing,
} from '../seedbed/seedbed';
import type { DraftSeedbed, SeedbedLink } from '../seedbed/seedbed';
import { SeedbedPlanPreview } from '../seedbed/SeedbedActivityFields';
import { SeedbedPage } from '../seedbed/SeedbedPage';
import { formatPlanningRange, isRecommendedDay } from '../suggestions/activityTiming';
import { formatPlanningDay } from '../suggestions/activityTiming';
import { usePlanningReferences } from '../suggestions/usePlanningReferences';
import { activityTitles, isPreparationActivity, restoreActivityTitle } from '../work-calendar/activityTitle';
import { generateTaskWork } from '../work-calendar/taskWork';
import { TaskWorkFields } from '../work-calendar/TaskWorkFields';
import { plannedActivityTypes, validateTask } from '../work-calendar/workModel';
import type { ActivityType } from '../work-calendar/workModel';
import { ActivityDateAdvice, ActivityReadiness } from './ActivityTimingAdvice';
import { DraftActivityDisclosure, DraftActivityGroups, focusDraftActivity } from './DraftActivityGroups';
import {
  activityAreaLabel,
  activityKey,
  activitySuggestions,
  draftActivityBed,
  matchesActivityScope,
  orderDraftActivities,
  orderSeedbedBeforeTransplants,
  positionReservations,
  scopeAreas,
  scopeLabel,
  scopedSeedbed,
  suggestionInstructions,
} from './draftActivityPlan';
import type { ActivityReview, RelatedActivity, ScheduleRow, Suggestion } from './draftActivityPlan';
import {
  activityPlants,
  draftActivityTiming,
  plantingActivity,
  preparationTiming,
  seedbedTiming,
  windowTiming,
} from './draftActivityTiming';
import { DraftCalendar } from './DraftCalendar';
import type { DraftCalendarEntry } from './DraftCalendar';
import { readDraftPlan, writeDraftPlan } from './draftPlanStorage';
import type { SavedPlanRow } from './draftPlanStorage';
import { documentOf, sameDocument } from './gardenTimeline';
import type { DraftSource, GardenDraft, PlannedTask } from './gardenTimeline';
import { GreenManureCutAdvice, GreenManureSowing } from './GreenManureAdvice';
import { greenManureArea, greenManureCutWindow, greenManureCutWork, greenManureMonths } from './greenManurePlan';
import type { GreenManureDraft } from './greenManurePlan';
import { PlantingRemovalReview } from './PlantingRemovalReview';
import { removeDraftPlanting } from './removeDraftPlanting';
import { SowingDateCard } from './SowingDateCard';
import type { SowingDate } from './SowingDateCard';
import { SowingWindowAdvice } from './SowingWindowAdvice';
import type { SowingWindowPreview } from './SowingWindowAdvice';
import { TimelineDialog } from './TimelineDialog';
import {
  completePlan,
  loadPlannedTask,
  recordDraftActivity,
  reviewDraftActivities,
  reviseTransplantBatch,
  saveDraft,
  scheduleDraftActivities,
  timelineError,
  unplanDraftActivity,
} from './timelineRepository';
import { TransplantDateCard } from './TransplantDateCard';
import type { TransplantDay } from './TransplantDateCard';
import {
  defaultTransplantSource,
  homeGrownCount,
  plantedPositions,
  positionsForCrop,
  transplantArea,
  transplantBatchLines,
} from './transplantPositions';
import type { TransplantBatch } from './transplantPositions';
import {
  combineReadiness,
  sowingWindowsForTransplant,
  transplantBatches,
  transplantReadiness,
} from './transplantReadiness';
import type { SowingWindow } from './transplantReadiness';
import { TransplantSowingAdvice } from './TransplantSowingAdvice';
import { undoDraftActivityChanges } from './undoDraftActivityChanges';

type Props = {
  source: DraftSource;
  userId: string;
  activityFocus?: string;
  seedbedEvents?: SeedbedEvent[];
  bedId?: string;
  manualTitle?: string;
  manualDate?: string;
  showHeading?: boolean;
  onClose: () => void;
  onDraftChanged: (draft: GardenDraft) => void;
  onUnplanned: (id: string) => void;
  onSaved: (tasks: PlannedTask[], close: boolean) => void;
};

type Row = ScheduleRow & {
  id: string;
  suggestion?: Suggestion;
  greenManureDraft?: GreenManureDraft;
  cutParentId?: string;
};
type PlanItem =
  | { id: string; row: Row; kind: 'draft' }
  | { id: string; row: RelatedActivity; kind: 'scheduled' | 'completed' | 'cancelled' };
type TransplantCardGroup = { id: string; kind: 'transplant-card'; row: Suggestion; items: PlanItem[] };
type SowingCardGroup = { id: string; kind: 'sowing-card'; row: Suggestion; items: PlanItem[] };
type ScheduledTransplantEdit = { task: PlannedTask; batch: TransplantBatch };
type Removal = { row: Row; removeCrops: boolean; positionsOnly?: boolean };
type SeedbedChange = { link: SeedbedLink; sow: boolean; countOnly?: true; manualTransplantId?: string };
type ReviewContext = { source: DraftSource; review: ActivityReview; proposals: Suggestion[] };
type RefreshContext = {
  source: DraftSource;
  keepSowings: boolean;
  removedKeys: ReadonlySet<string>;
  editedRows: Row[];
};
const field =
  'block min-h-11 w-full rounded-lg border border-stone-300 bg-white p-2 text-sm dark:border-stone-700 dark:bg-stone-900';
const rowActivity = (row: Row): Suggestion =>
  row.suggestion ?? {
    type: row.activityType,
    bedId: row.bedId,
    areaId: row.areaId,
    seedbedPlan: row.seedbedPlan,
    transplantCropKey: row.transplantCropKey,
    transplantBatch: row.transplantBatch,
    sowingBatchId: row.sowingBatchId,
  };
const isPositionSuggestion = (row: Suggestion) =>
  row.changes?.some((change) => change.facet === 'transplant-positions');
const positionScopeKey = (row: Pick<Row, 'bedId' | 'areaId'>) => JSON.stringify([row.bedId, row.areaId]);
const positionCropKey = (row: Row) =>
  row.transplantCropKey ?? (row.seedbedPlan?.length === 1 ? plantSelectionKey(row.seedbedPlan[0].plant) : undefined);
const positionCropScopeKey = (row: Row) => JSON.stringify([positionScopeKey(row), positionCropKey(row)]);
const reservationForTask = (task: PlannedTask) => {
  const { id, bedId, areaId, activityChanges: changes } = task;
  return { id, bedId, areaId, changes };
};
function transplantSupplyLines(
  lines: SeedbedPlanLine[] | undefined,
  batch: TransplantBatch,
  count = homeGrownCount(batch),
) {
  return transplantBatchLines(lines, batch)?.map((line) => ({
    ...line,
    planned: count,
    sources: line.sources.map((source) => ({ ...source, count })),
  }));
}
const itemActivity = (item: PlanItem) => (item.kind === 'draft' ? rowActivity(item.row) : item.row);
const itemStatus = (item: PlanItem) => (item.kind === 'draft' ? 'remaining' : item.kind);
function committedGroupStatus(items: Pick<PlanItem, 'kind'>[]) {
  if (items.some((item) => item.kind === 'scheduled')) return 'scheduled';
  if (items.some((item) => item.kind === 'completed')) return 'completed';
  // Transplant drafts without available positions already count as planned.
  return items.some((item) => item.kind === 'draft') ? 'scheduled' : 'cancelled';
}
const plannerColumns = 'grid min-w-0 items-start gap-4 lg:grid-cols-[minmax(0,4fr)_minmax(0,5fr)]';

function relatedActivity(task: PlannedTask): RelatedActivity {
  return {
    id: task.id,
    title: task.title,
    type: task.activityType,
    bedId: task.bedId,
    areaId: task.areaId,
    status: task.status,
    date: task.plannedDate,
    completedDate: task.completedDate,
    sourceVersion: task.plannedSourceVersion ?? 0,
    changes: task.activityChanges,
    seedbedPlan: task.seedbedPlan,
    greenManureCut: task.greenManureCut,
    groundWork: task.groundWork,
    transplantCropKey:
      task.transplantBatch?.cropKey ??
      task.activityChanges?.find((change) => change.facet === 'transplant-crop')?.cropKey,
    transplantBatch: task.transplantBatch,
    completedTransplantPositions: task.completedTransplantPositions,
    completedTransplantSeedbedCount: task.completedTransplantSeedbedCount,
    sowingBatchId: task.sowingBatchId,
  };
}

function calendarEntry(
  item: PlanItem,
  garden: DraftSource['garden'],
  base: ActivityReview['base'],
  t: Parameters<typeof scopeLabel>[3],
  suggestedDate?: string,
): DraftCalendarEntry {
  const activity = itemActivity(item);
  const scoped = (bedId?: string, areaId?: string) => scopeLabel(garden, base, { bedId, areaId }, t);
  const sources =
    activity.type === 'seedbed_sowing' ? (activity.seedbedPlan?.flatMap((line) => line.sources) ?? []) : [];
  const beds = sources.length
    ? sources.map((source) => scoped(source.bedId))
    : [activity.type === 'seedbed_sowing' ? t('seedbed.title') : scoped(activity.bedId)];
  const scopes = sources.length
    ? sources.map((source) => scoped(source.bedId, source.areaId))
    : [activity.type === 'seedbed_sowing' ? t('seedbed.title') : scoped(activity.bedId, activity.areaId)];
  const common = {
    id: item.id,
    activityId: item.id,
    title: item.row.title,
    beds: [...new Set(beds)],
    scopes: [...new Set(scopes)],
    activity: plantingActivity(activity) === 'direct_sowing' ? ('direct_sowing' as const) : activity.type,
  };
  if (item.kind === 'draft') {
    return {
      ...common,
      date: item.row.plannedDate || suggestedDate,
      status: item.row.plannedDate ? 'draft' : suggestedDate ? 'suggested' : 'undated',
    };
  }
  return { ...common, date: item.row.completedDate ?? item.row.date, status: item.kind };
}
function sowingCrop(suggestion: Suggestion) {
  const line = suggestion.seedbedPlan?.[0];
  if (suggestion.type === 'seedbed_sowing' && line && suggestion.seedbedPlan?.length === 1)
    return plantSelectionKey(line.plant);
}
function companionCrop(activity: Suggestion) {
  if (activity.type === 'seedbed_sowing') return sowingCrop(activity);
  if (activity.type !== 'transplant') return;
  return (
    activity.transplantBatch?.cropKey ??
    activity.transplantCropKey ??
    (activity.seedbedPlan?.length === 1 ? plantSelectionKey(activity.seedbedPlan[0].plant) : undefined)
  );
}
function sowingDestinations(lines: SeedbedPlanLine[]) {
  return lines.flatMap(({ plant, sources }) =>
    sources.map((source) => ({
      plant,
      source,
      key: seedbedLinkKey({ ...source, cropKey: plantSelectionKey(plant) }),
    })),
  );
}
function savedRow({ suggestion, seedbedPlan: _seedbed, ...row }: Row): SavedPlanRow {
  return {
    ...row,
    ...(row.sowingBatchId ? { sowingPlan: _seedbed } : {}),
    ...(suggestion ? { activityKey: activityKey(suggestion) } : {}),
  };
}
const draftRowKey = (row: SavedPlanRow) => (row.activityKey ? `activity:${row.activityKey}` : `manual:${row.id}`);

function editableSavedRows(saved: SavedPlanRow[], review: ActivityReview) {
  const scheduled = new Set(review.related.filter((row) => row.status === 'planned').map((row) => row.id));
  const editable = saved.flatMap((row) => {
    if (scheduled.has(row.id)) return [];
    if (row.transplantBatch?.positions.length === 0)
      return row.activityKey ? [{ ...row, transplantBatch: undefined, plannedDate: '' }] : [];
    return [row];
  });
  const pairedSowings = new Set(editable.filter((row) => row.greenManureDraft?.cutDetails).map((row) => row.id));
  return editable.filter((row) => !row.greenManureCut?.sowingId || !pairedSowings.has(row.greenManureCut.sowingId));
}

function manualDraftRows(saved: SavedPlanRow[], nextSource: DraftSource): Row[] {
  return saved.flatMap((row) => {
    if (row.activityKey) return [];
    if (
      row.bedId &&
      !nextSource.garden.beds.some(
        (bed) => bed.id === row.bedId && (!row.areaId || scopeAreas(bed).includes(row.areaId)),
      )
    )
      return [];
    const { activityKey: _key, sowingPlan, ...details } = row;
    if (row.sowingBatchId && sowingPlan) return [{ ...details, seedbedPlan: sowingPlan }];
    if (row.activityType === 'transplant' && !row.transplantCropKey) {
      const lines = scopedSeedbed(nextSource.garden, 'transplant', row);
      if (lines.length)
        return lines.map((line, index) => {
          const [destination] = line.sources;
          const transplantCropKey = plantSelectionKey(line.plant);
          return {
            ...details,
            id: index === 0 ? row.id : `${row.id}-${index}`,
            bedId: destination.bedId,
            areaId: destination.areaId,
            transplantCropKey,
            seedbedPlan: [line],
          };
        });
    }
    return [
      {
        ...details,
        ...(isSeedbedPlanType(row.activityType)
          ? { seedbedPlan: scopedRowSeedbed(nextSource.garden, row.activityType, row) }
          : {}),
      },
    ];
  });
}

function scopedRowSeedbed(
  garden: DraftSource['garden'],
  type: 'seedbed_sowing' | 'transplant',
  row: Pick<Row, 'bedId' | 'areaId' | 'transplantCropKey'>,
) {
  const lines = scopedSeedbed(garden, type, row);
  return type === 'transplant' && row.transplantCropKey
    ? lines.filter((line) => plantSelectionKey(line.plant) === row.transplantCropKey)
    : lines;
}

function storedProposal(cached: SavedPlanRow[], proposal: Suggestion) {
  const exact = cached.find((row) => row.activityKey === activityKey(proposal));
  if (exact || !proposal.transplantCropKey) return exact;
  const grouped = cached.find((row) => {
    if (
      row.activityType !== 'transplant' ||
      row.bedId !== proposal.bedId ||
      row.areaId !== proposal.areaId ||
      !row.activityKey ||
      row.transplantCropKey
    )
      return false;
    try {
      const lines = JSON.parse(row.activityKey)[4] as SeedbedPlanLine[] | undefined;
      return Array.isArray(lines) && lines.some(({ plant }) => plantSelectionKey(plant) === proposal.transplantCropKey);
    } catch {
      return false;
    }
  });
  if (grouped) return { ...grouped, id: `${grouped.id}-${proposal.transplantCropKey}` };
}

export function DraftActivityPlanner(props: Props) {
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
        if (active) setError(failure.translationKey ? t(failure.translationKey) : failure.message);
      },
    );
    return () => {
      active = false;
    };
  }, [today, attempt, t, review]);

  if (review?.recorded) {
    const items = review.related
      .filter(
        (row) =>
          row.status === 'planned' ||
          row.sourceVersion === props.source.version ||
          (row.type === 'seedbed_sowing' && row.status === 'completed'),
      )
      .map((row) => ({
        id: row.id,
        row,
        kind:
          row.status === 'planned'
            ? ('scheduled' as const)
            : row.status === 'completed'
              ? ('completed' as const)
              : ('cancelled' as const),
      }));
    const groups = new Map<string, { id: string; row: RelatedActivity; items: typeof items }>();
    for (const item of items) {
      const batch = item.row.transplantBatch;
      const sowing = sowingCrop(item.row);
      const key = batch
        ? JSON.stringify([item.row.bedId, item.row.areaId, batch.cropKey])
        : sowing
          ? `sowing:${sowing}`
          : item.id;
      const group = groups.get(key) ?? { id: key, row: item.row, items: [] };
      group.items.push(item);
      groups.set(key, group);
    }
    return (
      <section className="space-y-3">
        {props.showHeading !== false && <h3 className="font-semibold">{t('timeline.plan')}</h3>}
        <p role="status">{t('timeline.draftVersionRecorded')}</p>
        <div className={plannerColumns}>
          <DraftCalendar
            today={today}
            entries={items.map((item) => calendarEntry(item, props.source.garden, review.base, t))}
          />
          <div className="space-y-3">
            <DraftActivityGroups
              items={[...groups.values()]}
              activityFor={(item) => item.row}
              cropFor={(item) => companionCrop(item.row)}
              statusFor={(item) => committedGroupStatus(item.items)}
              garden={props.source.garden}
              base={review.base}
              render={({ row, items }) => (
                <DraftActivityDisclosure title={row.title}>
                  {items.map(({ row, kind }) => (
                    <p key={row.id} id={row.id} tabIndex={-1} className="text-sm">
                      {row.completedDate ?? row.date} ·{' '}
                      {t(
                        kind === 'completed'
                          ? 'timeline.completed'
                          : kind === 'scheduled'
                            ? 'timeline.activityScheduled'
                            : 'timeline.cancelled',
                      )}
                    </p>
                  ))}
                </DraftActivityDisclosure>
              )}
            />
          </div>
        </div>
      </section>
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

function ReviewSchedule({
  source: initialSource,
  review: initialReview,
  today,
  userId,
  activityFocus: initialFocus,
  seedbedEvents,
  bedId,
  manualTitle,
  manualDate,
  showHeading = true,
  onClose,
  onDraftChanged,
  onUnplanned,
  onSaved,
}: Props & { review: ActivityReview; today: string }) {
  const { t, locale } = useI18n();
  const [context, setContext] = useState<ReviewContext>(() => ({
    source: initialSource,
    review: initialReview,
    proposals: activitySuggestions(initialSource.garden, initialReview),
  }));
  const { source, review, proposals } = context;
  const [seedbedChanges, setSeedbedChanges] = useState<ReadonlyMap<string, SeedbedChange>>(new Map());
  const [transplantDays, setTransplantDays] = useState<Record<string, string>>({});
  const [activeSowings, setActiveSowings] = useState<Record<string, string>>({});
  const [scheduledEdits, setScheduledEdits] = useState<Record<string, ScheduledTransplantEdit>>({});
  const [removedLocalBatches, setRemovedLocalBatches] = useState<ReadonlySet<string>>(new Set());
  const seedbedSection = useRef<HTMLDetailsElement>(null);
  const establishmentFocus = useRef<Pick<Row, 'bedId' | 'areaId'> | undefined>(undefined);
  const savedSeedbedLinks = useMemo(
    () => new Map(source.garden.seedbed?.links.map((link) => [seedbedLinkKey(link), link])),
    [source.garden.seedbed],
  );
  const garden = useMemo(() => {
    if (!seedbedChanges.size) return source.garden;
    const seedbed = source.garden.seedbed ?? emptySeedbed;
    const links = new Map(savedSeedbedLinks);
    let changed = false;
    for (const [key, { link, sow, countOnly, manualTransplantId }] of seedbedChanges) {
      const previous = links.get(key);
      if (countOnly) {
        if (!previous || previous.sowCount === link.sowCount) continue;
        const { sowCount: _sowCount, ...destination } = previous;
        links.set(key, link.sowCount === undefined ? destination : { ...destination, sowCount: link.sowCount });
        changed = true;
        continue;
      }
      if (
        (!sow && ((!previous && !manualTransplantId) || previous?.transplantOnly)) ||
        (sow &&
          previous?.sowingManagedInPlanner &&
          !previous.transplantOnly &&
          previous.sowCount === link.sowCount &&
          previous.sowTarget === link.sowTarget)
      )
        continue;
      changed = true;
      const {
        transplantOnly: _transplantOnly,
        sowCount: _sowCount,
        sowTarget: _sowTarget,
        ...destination
      } = previous ?? link;
      links.set(key, {
        ...destination,
        sowingManagedInPlanner: true,
        ...(sow
          ? {
              ...(link.sowCount === undefined ? {} : { sowCount: link.sowCount }),
              ...(link.sowTarget === undefined ? {} : { sowTarget: link.sowTarget }),
            }
          : { transplantOnly: true }),
      });
    }
    return changed ? { ...source.garden, seedbed: { ...seedbed, links: [...links.values()] } } : source.garden;
  }, [source.garden, savedSeedbedLinks, seedbedChanges]);
  const seedbedEdited = garden !== source.garden;
  const [activityFocus, setActivityFocus] = useState(initialFocus);
  const display = useCatalogueText();
  const reference = usePlanningReferences(userId);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [stagedRemovals, setStagedRemovals] = useState<Removal[]>([]);
  const [refreshContext, setRefreshContext] = useState<RefreshContext>();
  const [saved, setSaved] = useState(false);
  const [unplannedTitle, setUnplannedTitle] = useState('');
  const [invalidRows, setInvalidRows] = useState<ReadonlySet<string>>(new Set());
  const [activityStatus, setActivityStatus] = useState('');
  const [recording, setRecording] = useState<{ row?: Row; task: PlannedTask }>();
  const [reviewRefreshNeeded, setReviewRefreshNeeded] = useState(false);
  const [sowingSelections, setSowingSelections] = useState<Record<string, Record<string, string>>>({});
  const request = useRef<{ key: string; id: string } | undefined>(undefined);
  const saving = useRef(false);
  const activityFocusAfterUpdate = useRef<string>(undefined);
  const removalReviewId = useId();

  function workFor(suggestion: Suggestion, current = context) {
    const instruction = suggestionInstructions(suggestion, current.source.garden, current.review.base, t);
    if (instruction)
      return {
        workRecap: instruction.slice(0, 4000),
        workItems: instruction
          .split('\n')
          .slice(0, 100)
          .map((text) => ({ id: crypto.randomUUID(), text: text.slice(0, 500), done: false })),
      };
    return isSeedbedPlanType(suggestion.type)
      ? { workRecap: '', workItems: [] }
      : generateTaskWork(current.source.garden, suggestion.bedId ?? '', suggestion.type, suggestion.areaId, {
          t,
          locale,
          display,
        });
  }
  function titlesFor(activity: Suggestion & { greenManureCut?: ScheduleRow['greenManureCut'] }, current = context) {
    const {
      source: { garden },
      review,
    } = current;
    const crop =
      (activity.type === 'seedbed_sowing' || activity.transplantCropKey || activity.transplantBatch) &&
      activity.seedbedPlan?.length === 1
        ? display.plant(activity.seedbedPlan[0].plant)
        : undefined;
    const name = activity.greenManureCut
      ? t('greenManure.cut')
      : greenManureArea(garden, activity)
        ? t('greenManure.sow')
        : t(`timeline.${activity.type}`);
    const scoped = activity.type !== 'seedbed_sowing' || !crop;
    const area = activity.bedId ? activityAreaLabel(garden, review.base, activity, t) : t('timeline.whole');
    const omitArea = !!activity.bedId && isPreparationActivity(activity.type);
    return activityTitles(
      name,
      crop,
      scoped ? area : undefined,
      scoped && activity.bedId ? scopeLabel(garden, review.base, activity, t) : undefined,
      omitArea,
    );
  }
  function restoreTitle<T extends { title: string }>(
    row: T,
    activity: Suggestion & { greenManureCut?: ScheduleRow['greenManureCut'] },
    current = context,
  ): T {
    if (!activity.bedId || !row.title.includes(' · ')) return row;
    const title = restoreActivityTitle(row.title, titlesFor(activity, current));
    return title === row.title ? row : { ...row, title };
  }
  function withDraftDetails(row: Row, saved: SavedPlanRow, current = context): Row {
    const {
      activityKey: _key,
      activityType: _type,
      bedId: _bed,
      areaId: _area,
      transplantCropKey: _crop,
      ...fields
    } = saved;
    return restoreTitle({ ...row, ...fields }, rowActivity(row), current);
  }
  function restoredManualRows(saved: SavedPlanRow[], current = context) {
    return manualDraftRows(saved, current.source).map((row) =>
      restoreTitle(row, { ...rowActivity(row), greenManureCut: row.greenManureCut }, current),
    );
  }
  function newRow(suggestion: Suggestion, automatic: boolean, current = context): Row {
    return {
      id: crypto.randomUUID(),
      suggestion: automatic ? suggestion : undefined,
      activityType: suggestion.type,
      bedId: suggestion.bedId ?? '',
      areaId: suggestion.areaId,
      seedbedPlan: suggestion.seedbedPlan,
      transplantCropKey: suggestion.transplantCropKey,
      title: titlesFor(suggestion, current).title,
      notes: '',
      plannedDate: '',
      ...workFor(suggestion, current),
    };
  }
  const focusedProposals = activityFocus ? proposals.filter((row) => activityKey(row) === activityFocus) : proposals;
  const [initialRows, setInitialRows] = useState(() => {
    const cached = editableSavedRows(readDraftPlan(userId, source), review);
    const manual = activityFocus ? [] : restoredManualRows(cached);
    const manualCrops = new Set(
      manual
        .filter((row) => row.activityType === 'seedbed_sowing')
        .flatMap((row) => (row.seedbedPlan ?? []).map((line) => plantSelectionKey(line.plant))),
    );
    const plannedCrops = new Set(
      garden.seedbed?.links.filter((link) => link.sowingManagedInPlanner).map((link) => link.cropKey),
    );
    const generated = focusedProposals.flatMap((proposal) => {
      const crop = sowingCrop(proposal);
      if (crop && manualCrops.has(crop) && plannedCrops.has(crop)) return [];
      const row = newRow(proposal, true);
      const previous = storedProposal(cached, proposal);
      return [
        previous
          ? withDraftDetails(
              row,
              previous.activityKey === activityKey(proposal) ? previous : { ...previous, title: row.title },
            )
          : row,
      ];
    });
    generated.push(...manual);
    if (!manualTitle && !manualDate) return generated;
    const activity = newRow({ type: 'other', bedId }, false);
    return [
      ...generated,
      { ...activity, title: manualTitle?.slice(0, 120) ?? activity.title, plannedDate: manualDate ?? '' },
    ];
  });
  const [rows, setRows] = useState(initialRows);
  useEffect(() => {
    if (initialFocus && initialRows[0]) openPlannerActivity(initialRows[0].id);
  }, []);
  const [overviewDefaults, setOverviewDefaults] = useState(
    () => new Map(activityFocus ? proposals.map((proposal) => [activityKey(proposal), newRow(proposal, true)]) : []),
  );
  const [initiallyOpenBed] = useState(() => {
    const target = manualTitle || manualDate ? initialRows.at(-1) : initialFocus ? initialRows[0] : undefined;
    return target ? draftActivityBed(rowActivity(target)) : undefined;
  });
  const hasRemovals = stagedRemovals.length > 0;
  const needsDraftSave = hasRemovals || seedbedEdited;
  const disabled = pending || !!refreshContext || reviewRefreshNeeded;
  const staleFocus = !!activityFocus && !focusedProposals.length;
  useEffect(() => {
    if (!activityFocusAfterUpdate.current) return;
    openPlannerActivity(activityFocusAfterUpdate.current);
    activityFocusAfterUpdate.current = undefined;
  }, [rows, review.related, recording]);
  const titledRelated = review.related.map((row) => restoreTitle(row, row));
  const relatedById = new Map(titledRelated.map((row) => [row.id, row]));
  const related = titledRelated.filter((row) => row.status === 'planned');
  const completed = titledRelated.filter(
    (row) => row.status === 'completed' && (row.sourceVersion === source.version || row.type === 'seedbed_sowing'),
  );
  const completedCuts = titledRelated.filter((row) => row.status === 'completed' && row.greenManureCut);
  const completedWork = new Set([
    ...completed,
    ...completedCuts.flatMap((cut) => {
      const sowing = relatedById.get(cut.greenManureCut!.sowingId);
      return sowing?.status === 'completed' ? [sowing, cut] : [cut];
    }),
  ]);

  const editedKeys = new Set(
    [...rows, ...stagedRemovals.map(({ row }) => row)].flatMap((row) =>
      row.suggestion ? [activityKey(row.suggestion)] : [],
    ),
  );
  const editedIds = new Set([...rows.map((row) => row.id), ...stagedRemovals.map(({ row }) => row.id)]);
  const cached = activityFocus ? editableSavedRows(readDraftPlan(userId, source), review) : [];
  const overviewRows = activityFocus
    ? [
        ...proposals.flatMap((proposal) => {
          const key = activityKey(proposal);
          if (editedKeys.has(key)) return [];
          const previous = storedProposal(cached, proposal);
          const row = overviewDefaults.get(key);
          if (!row) return [];
          const candidate = previous ? withDraftDetails(row, previous) : row;
          return editedIds.has(candidate.id) ? [] : [candidate];
        }),
        ...restoredManualRows(cached).filter((row) => !editedIds.has(row.id)),
      ]
    : [];
  const sowingProposals = useMemo(
    () =>
      (seedbedChanges.size ? activitySuggestions(garden, review) : proposals).filter(
        (proposal) => proposal.type === 'seedbed_sowing',
      ),
    [garden, review, proposals, seedbedChanges.size],
  );
  const changedCrops = new Set([...seedbedChanges.values()].map(({ link }) => link.cropKey));
  const scopedSowings = changedCrops.size ? scopedSeedbed(garden, 'seedbed_sowing', {}) : [];
  const plannedSowings = new Map(sowingProposals.map((proposal) => [sowingCrop(proposal), proposal]));
  const manualSowingCrops = new Set(
    [...rows, ...overviewRows]
      .filter((row) => row.activityType === 'seedbed_sowing' && !row.suggestion)
      .flatMap((row) => (row.seedbedPlan ?? []).map((line) => plantSelectionKey(line.plant))),
  );
  function projectSeedbed(row: Row): Row[] {
    if (!changedCrops.size || row.sowingBatchId) return [row];
    if (row.activityType === 'transplant' && !row.suggestion) {
      return [{ ...row, seedbedPlan: scopedRowSeedbed(garden, 'transplant', row) }];
    }
    if (row.activityType !== 'seedbed_sowing') return [row];
    if (row.suggestion) {
      const crop = sowingCrop(row.suggestion);
      if (!crop || !changedCrops.has(crop)) return [row];
      const suggestion = plannedSowings.get(crop);
      return suggestion && !manualSowingCrops.has(crop)
        ? [{ ...row, suggestion, seedbedPlan: suggestion.seedbedPlan }]
        : [];
    }
    const seedbedPlan = row.seedbedPlan?.flatMap((line) => {
      const crop = plantSelectionKey(line.plant);
      if (!changedCrops.has(crop)) return [line];
      return scopedSowings.filter((value) => plantSelectionKey(value.plant) === crop);
    });
    return seedbedPlan?.length ? [{ ...row, seedbedPlan }] : [];
  }
  const seedbedLinks = new Map(garden.seedbed?.links.map((link) => [seedbedLinkKey(link), link]));
  function applySowingBuffer(row: Row): Row {
    return row.activityType === 'seedbed_sowing' && !row.sowingBatchId && row.seedbedPlan
      ? { ...row, seedbedPlan: bufferedSowingPlan(row.seedbedPlan, seedbedLinks, reference.references) }
      : row;
  }
  const editableRows = rows.flatMap(projectSeedbed).map(applySowingBuffer);
  const hiddenRows = overviewRows.flatMap(projectSeedbed).map(applySowingBuffer);
  const baseRows = [...editableRows, ...hiddenRows];
  const positionPlans = (() => {
    const positionRows = baseRows.filter(
      (row) => row.activityType === 'transplant' && row.areaId && positionCropKey(row),
    );
    const areas = new Map(positionRows.map((row) => [positionScopeKey(row), row]));
    const models = new Map(
      [...areas].flatMap(([key, row]) => {
        const layout = transplantArea(garden, row);
        if (!layout) return [];
        const reserved = positionReservations(review, row);
        return [
          [
            key,
            {
              layout,
              reserved,
              unavailable: new Set([
                ...plantedPositions(layout, transplantArea(review.base, row)),
                ...reserved.positions,
              ]),
            },
          ] as const,
        ];
      }),
    );
    const choicesByCrop = new Map<string, Row[]>();
    for (const row of positionRows) {
      const key = positionCropScopeKey(row);
      const list = choicesByCrop.get(key) ?? [];
      list.push(row);
      choicesByCrop.set(key, list);
    }
    return new Map(
      positionRows.flatMap((row) => {
        const model = models.get(positionScopeKey(row));
        if (!model) return [];
        const cropKey = positionCropKey(row)!;
        const choices = choicesByCrop.get(positionCropScopeKey(row)) ?? [];
        const occupiedByOtherRows = new Set(
          choices.filter((other) => other.id !== row.id).flatMap((other) => other.transplantBatch?.positions ?? []),
        );
        const available = model.reserved.legacy
          ? []
          : positionsForCrop(model.layout.points, cropKey).filter(
              (position) => !model.unavailable.has(position) && !occupiedByOtherRows.has(position),
            );
        const preferred = choices.find((other) => !other.transplantBatch);
        const batch = row.transplantBatch ?? {
          cropKey,
          source: defaultTransplantSource(garden, row, cropKey),
          positions: preferred?.id === row.id && row.plannedDate ? available : [],
        };
        return [[row.id, { batch, available }] as const];
      }),
    );
  })();
  function pairedCut(sowing: Row): Row[] {
    const plan = sowing.greenManureDraft;
    if (!plan) return [];
    const greenManureCut = { profile: plan.profile, sowingId: sowing.id, nextCropDate: plan.nextCropDate };
    const activity = { type: 'mulch' as const, bedId: sowing.bedId, areaId: sowing.areaId, greenManureCut };
    return [
      restoreTitle(
        {
          id: `${sowing.id}-cut`,
          cutParentId: sowing.id,
          activityType: 'mulch',
          bedId: sowing.bedId,
          areaId: sowing.areaId,
          title: titlesFor(activity).title,
          plannedDate: plan.cutDate,
          notes: '',
          ...greenManureCutWork(plan.profile, t),
          ...plan.cutDetails,
          greenManureCut,
        },
        activity,
      ),
    ];
  }
  const visibleRows = editableRows.flatMap((row) => [row, ...pairedCut(row)]);
  const allRows = [...visibleRows, ...hiddenRows.flatMap((row) => [row, ...pairedCut(row)])];
  const amendmentScopes = new Map(
    allRows.flatMap((row) => {
      const scope = preparationAmendmentScope(garden, rowActivity(row));
      return scope ? [[row.id, scope] as const] : [];
    }),
  );
  const amendmentCatalogue = useGroundCatalogue(userId, amendmentScopes.size > 0);
  const amendmentHistory = useAmendmentHistory(
    garden.id,
    `${review.baseId}:${review.baseVersion}`,
    amendmentScopes.size > 0,
  );
  const visibleIds = new Set(visibleRows.map((row) => row.id));
  const activeCutSowings = new Set([
    ...[...related, ...completedCuts].map((row) => row.greenManureCut?.sowingId),
    ...allRows.map((row) => row.greenManureCut?.sowingId),
  ]);
  const cancelledCuts = new Set(
    review.related.filter((row) => {
      const sowingId = row.greenManureCut?.sowingId;
      return row.status === 'cancelled' && sowingId && relatedById.has(sowingId) && !activeCutSowings.has(sowingId);
    }),
  );
  const planItems: PlanItem[] = [
    ...related.map((row) => ({ id: row.id, row, kind: 'scheduled' as const })),
    ...[...completedWork].map((row) => ({ id: row.id, row, kind: 'completed' as const })),
    ...titledRelated
      .filter((row) => row.status === 'cancelled' && (row.sourceVersion === source.version || cancelledCuts.has(row)))
      .map((row) => ({ id: row.id, row, kind: 'cancelled' as const })),
    ...allRows.map((row) => ({ id: row.id, row, kind: 'draft' as const })),
  ];

  const transplantCards = new Map<string, TransplantCardGroup>();
  const cardForItem = new Map<string, TransplantCardGroup>();
  const sowingCards = new Map<string, SowingCardGroup>();
  const sowingCardForItem = new Map<string, SowingCardGroup>();
  for (const item of planItems) {
    const activity = itemActivity(item);
    const cropKey = sowingCrop(activity);
    if (!cropKey) continue;
    const card = sowingCards.get(cropKey) ?? {
      id: `sowings-${encodeURIComponent(cropKey)}`,
      kind: 'sowing-card',
      row: { ...activity, bedId: undefined, areaId: undefined, seedbedPlan: undefined },
      items: [],
    };
    card.items.push(item);
    sowingCards.set(cropKey, card);
    sowingCardForItem.set(item.id, card);
  }
  for (const item of planItems) {
    const activity = itemActivity(item);
    const batch = item.kind === 'draft' ? positionPlans.get(item.id)?.batch : activity.transplantBatch;
    if (!batch || !activity.areaId || !activity.bedId) continue;
    const key = JSON.stringify([activity.bedId, activity.areaId, batch.cropKey]);
    const card = transplantCards.get(key) ?? {
      id: `transplants-${encodeURIComponent(key)}`,
      kind: 'transplant-card',
      row: activity,
      items: [],
    };
    card.items.push(item);
    transplantCards.set(key, card);
    cardForItem.set(item.id, card);
  }
  const scheduleRows = visibleRows.filter((row) => {
    const positionPlan = positionPlans.get(row.id);
    return !positionPlan || (!!row.plannedDate && positionPlan.batch.positions.length > 0);
  });
  const transplantOptions = useMemo(() => transplantCandidates(garden.beds), [garden.beds]);
  const transplantOptionsByLink = new Map(
    transplantOptions.map((line) => [
      seedbedLinkKey({ ...line.sources[0], cropKey: plantSelectionKey(line.plant) }),
      line,
    ]),
  );
  function scopedTransplantOptions({ bedId, areaId }: Suggestion) {
    return transplantOptions.filter(
      ({ sources: [source] }) => (!bedId || source.bedId === bedId) && (!areaId || source.areaId === areaId),
    );
  }
  const manualTransplants = new Set(
    baseRows.filter((row) => row.activityType === 'transplant' && !row.suggestion).map((row) => row.id),
  );
  function transplantTimingActivity(row: Row): Suggestion {
    const activity = rowActivity(row);
    const batch = positionPlans.get(row.id)?.batch;
    if (batch)
      return { ...activity, transplantBatch: batch, seedbedPlan: transplantSupplyLines(row.seedbedPlan, batch) };
    return manualTransplants.has(row.id) && !activity.seedbedPlan?.length
      ? {
          ...activity,
          seedbedPlan: scopedTransplantOptions(activity).filter(
            (line) => !row.transplantCropKey || plantSelectionKey(line.plant) === row.transplantCropKey,
          ),
        }
      : activity;
  }
  const standaloneById = new Map(
    baseRows.map((row) => [
      row.id,
      reference.loaded
        ? draftActivityTiming(
            garden,
            transplantTimingActivity(row),
            reference.references,
            today,
            undefined,
            row.greenManureDraft && greenManureMonths[row.greenManureDraft.profile],
          )
        : undefined,
    ]),
  );
  const outdoor = [
    ...baseRows.map((row) => {
      const activity = transplantTimingActivity(row);
      return { id: row.id, activity, date: activity.transplantBatch?.positions.length === 0 ? '' : row.plannedDate };
    }),
    ...[...related, ...completed].map((row) => ({
      id: row.id,
      activity: row.transplantBatch
        ? {
            ...row,
            seedbedPlan: transplantSupplyLines(
              row.seedbedPlan,
              row.transplantBatch,
              row.completedTransplantSeedbedCount,
            ),
          }
        : row,
      date: row.completedDate ?? row.date,
    })),
  ].filter(({ activity }) => ['transplant', 'direct_sowing'].includes(plantingActivity(activity) ?? ''));
  const amendmentTransplants = outdoor.flatMap(({ activity }) =>
    activity.type === 'transplant' && !('status' in activity && activity.status === 'completed') ? [activity] : [],
  );
  const transplantDestinations = new Set(
    outdoor.flatMap(({ activity }) =>
      activity.type === 'transplant' ? sowingDestinations(activity.seedbedPlan ?? []).map(({ key }) => key) : [],
    ),
  );

  const sowings = [
    ...baseRows.flatMap((row) =>
      row.activityType === 'seedbed_sowing' && row.seedbedPlan?.length
        ? [{ id: row.id, date: row.plannedDate, title: row.title, lines: row.seedbedPlan, batchId: row.sowingBatchId }]
        : [],
    ),
    ...[...related, ...completed].flatMap((row) =>
      row.type === 'seedbed_sowing' && row.seedbedPlan?.length
        ? [
            {
              id: row.id,
              date: row.completedDate ?? row.date,
              title: row.title,
              lines: row.seedbedPlan,
              batchId: row.sowingBatchId,
            },
          ]
        : [],
    ),
  ];
  const editableSowings = new Map(
    baseRows.filter((row) => row.activityType === 'seedbed_sowing').map((row) => [row.id, row]),
  );
  const hiddenSowingIds = new Set(
    hiddenRows.filter((row) => row.activityType === 'seedbed_sowing').map((row) => row.id),
  );
  const visibleSowings = sowings.filter((sowing) => !hiddenSowingIds.has(sowing.id));
  const hiddenSowings = sowings.filter((sowing) => hiddenSowingIds.has(sowing.id));
  function usesDraftSeedbed(batch: ReturnType<typeof transplantBatches>[number]) {
    const { destination, plant } = batch;
    const link = destination && seedbedLinks.get(seedbedLinkKey({ ...destination, cropKey: plantSelectionKey(plant) }));
    return !!link && !link.transplantOnly;
  }

  const transplantPlans = new Map(
    outdoor.flatMap(({ id, activity, date }) => {
      if (
        activity.type !== 'transplant' ||
        (activity.transplantBatch && homeGrownCount(activity.transplantBatch) === 0)
      )
        return [];
      const lines = activity.seedbedPlan?.length ? activity.seedbedPlan : scopedTransplantOptions(activity);
      if (
        !lines.some(
          (line) => !activity.transplantCropKey || plantSelectionKey(line.plant) === activity.transplantCropKey,
        )
      )
        return [];
      const selections = sowingSelections[id] ?? {};
      const explicit = activity.transplantBatch;
      const linked = explicit ? explicit.sowingBatchId : undefined;
      const currentBatches =
        explicit && !linked
          ? []
          : transplantBatches(lines, visibleSowings, reference.references, selections, reference.loaded, linked);
      const draftBatches = (
        explicit && !linked
          ? []
          : transplantBatches(lines, hiddenSowings, reference.references, selections, reference.loaded, linked)
      ).filter(
        (batch) =>
          !currentBatches.some(
            (current) => current.key === batch.key && (current.selected || current.requiresSelection),
          ),
      );
      const batches = [
        ...currentBatches.filter((batch) => !draftBatches.some((draft) => draft.key === batch.key)),
        ...draftBatches,
      ];
      const windows = reference.loaded ? sowingWindowsForTransplant(date, lines, reference.references) : [];
      const plants = new Map(lines.map(({ plant }) => [plantSelectionKey(plant), plant]));
      return [[id, { date, batches, windows, plants }] as const];
    }),
  );
  const windowsBySowing = new Map<string, Map<string, SowingWindow>>();
  const linkedUndatedSowings = new Set<string>();
  for (const { batches, windows } of transplantPlans.values()) {
    for (const batch of batches) {
      if (!batch.selected) continue;
      const crop = plantSelectionKey(batch.plant);
      const window = windows.find((value) => plantSelectionKey(value.plant) === crop);
      if (!window) {
        linkedUndatedSowings.add(batch.selected.id);
        continue;
      }
      const sowingWindows = windowsBySowing.get(batch.selected.id) ?? new Map<string, SowingWindow>();
      sowingWindows.set(JSON.stringify([crop, window.transplantDate]), window);
      windowsBySowing.set(batch.selected.id, sowingWindows);
    }
  }

  function sowingDateForCut(id?: string) {
    const sowing = id ? relatedById.get(id) : undefined;
    return sowing?.completedDate ?? sowing?.date ?? baseRows.find((row) => row.id === id)?.plannedDate ?? '';
  }
  function timingFor(row: Row) {
    if (row.greenManureCut) {
      const anchor =
        sowingDateForCut(row.greenManureCut.sowingId) || standaloneById.get(row.cutParentId ?? '')?.suggestedDay || '';
      const window = greenManureCutWindow(row.greenManureCut.profile, anchor);
      return window && windowTiming(window, window.start);
    }
    const activity = rowActivity(row);
    if (row.activityType === 'seedbed_sowing' && reference.loaded) {
      const windows = [...(windowsBySowing.get(row.id)?.values() ?? [])];
      const waitsForTransplant =
        linkedUndatedSowings.has(row.id) ||
        (!!row.suggestion &&
          sowingDestinations(row.seedbedPlan ?? []).some(({ key }) => transplantDestinations.has(key)));
      const readiness = combineReadiness(windows) ?? (waitsForTransplant ? { windows: [], pending: true } : undefined);
      return seedbedTiming(garden, activity, reference.references, today, readiness);
    }
    return standaloneById.get(row.id) ?? (row.suggestion ? preparationTiming(activity, outdoor, today) : undefined);
  }

  function overrideSowingCount(link: SeedbedLink, sowCount?: number) {
    const key = seedbedLinkKey(link);
    setSeedbedChanges((current) => {
      const change = current.get(key);
      return new Map(current).set(key, {
        ...(change ?? { sow: true, countOnly: true }),
        link: { ...(change?.link ?? link), sowCount },
      });
    });
    setSaved(false);
    setError('');
  }

  function openPlannerActivity(id: string) {
    const sowing = sowingCardForItem.get(id);
    if (sowing) {
      setActiveSowings((current) => ({ ...current, [sowing.id]: id }));
      focusDraftActivity(sowing.id);
      return;
    }
    const card = cardForItem.get(id);
    if (!card) {
      focusDraftActivity(id);
      return;
    }
    const item = card.items.find((item) => item.id === id);
    const date = item?.kind === 'draft' ? item.row.plannedDate : item?.row.date;
    if (date) setTransplantDays((current) => ({ ...current, [card.id]: date }));
    focusDraftActivity(card.id);
  }

  function changeRow(id: string, change: Partial<Row>) {
    setSaved(false);
    setActivityStatus('');
    setUnplannedTitle('');
    const cut = visibleRows.find((row) => row.id === id && row.cutParentId);
    const hidden =
      cardForItem.has(id) || sowingCardForItem.has(id) ? hiddenRows.find((row) => row.id === id) : undefined;
    if (hidden) setInitialRows((current) => (current.some((row) => row.id === id) ? current : [...current, hidden]));
    setRows((current) =>
      hidden && !current.some((row) => row.id === id)
        ? [...current, { ...hidden, ...change }]
        : current.map((row) => {
            if (row.id === id) return { ...row, ...change };
            if (!cut || cut.cutParentId !== row.id || !row.greenManureDraft) return row;
            const updated = { ...cut, ...change };
            return {
              ...row,
              greenManureDraft: {
                profile: row.greenManureDraft.profile,
                cutDate: updated.plannedDate,
                nextCropDate: updated.greenManureCut?.nextCropDate,
                cutDetails: {
                  title: updated.title,
                  notes: updated.notes,
                  workRecap: updated.workRecap,
                  workItems: updated.workItems,
                },
              },
            };
          }),
    );
  }
  function revealActivity(id: string, date?: string) {
    if (cardForItem.has(id) && (visibleIds.has(id) || relatedById.has(id))) {
      openPlannerActivity(id);
      return;
    }
    const hidden = allRows.find((row) => row.id === id && !visibleIds.has(id));
    const parent = hidden?.cutParentId ? hiddenRows.find((row) => row.id === hidden.cutParentId) : hidden;
    const fillDate = (row: Row) => (row.id === id && date && !row.plannedDate ? { ...row, plannedDate: date } : row);
    if (date) {
      setSaved(false);
      setActivityStatus('');
      setUnplannedTitle('');
    }
    if (parent) {
      activityFocusAfterUpdate.current = id;
      setRows((current) =>
        current.some((row) => row.id === parent.id) ? current.map(fillDate) : [...current, fillDate(parent)],
      );
      setInitialRows((current) => (current.some((row) => row.id === parent.id) ? current : [...current, parent]));
    } else {
      if (date) setRows((current) => current.map(fillDate));
      openPlannerActivity(id);
    }
  }

  function renderTransplantSowing(id: string, scheduled = false) {
    const plan = transplantPlans.get(id);
    if (!plan) return null;
    if (manualTransplants.has(id) && !baseRows.find((row) => row.id === id)?.transplantCropKey) return null;
    const eligibleBatches = plan.batches.filter(usesDraftSeedbed);
    const batches = scheduled ? eligibleBatches : plan.batches;
    const seenTargets = new Set<string>();
    const windows = (scheduled && !eligibleBatches.length ? [] : [...plan.plants]).flatMap(
      ([crop, plant]): SowingWindowPreview[] => {
        const estimate = plan.windows.find((window) => plantSelectionKey(window.plant) === crop);
        const cropBatches = batches.filter((batch) => plantSelectionKey(batch.plant) === crop);
        const options = eligibleBatches.flatMap(({ plant, selected }) =>
          selected && plantSelectionKey(plant) === crop ? [selected] : [],
        );
        const waiting = cropBatches.some((batch) => batch.requiresSelection && !batch.selected);
        let noSuggestedDay: SowingWindowPreview['noSuggestedDay'];
        const actions = options.flatMap(({ id, date }) => {
          if (seenTargets.has(id)) return [];
          seenTargets.add(id);
          const row = editableSowings.get(id);
          const timing = row && !date && estimate?.window ? timingFor(row) : undefined;
          if (timing && !timing.suggestedDay)
            noSuggestedDay = timing.issue === 'noReadinessOverlap' ? 'noOverlap' : 'calendar';
          return [
            {
              id,
              kind: row && !visibleIds.has(id) ? ('add' as const) : ('open' as const),
              suggestedDay: timing?.suggestedDay,
              onUse: () => revealActivity(id, timing?.suggestedDay),
            },
          ];
        });
        if (actions.length) return [{ ...estimate, plant, actions, noSuggestedDay }];
        if (!estimate) return [];
        if (!estimate.window || waiting || cropBatches.some((batch) => batch.selected)) return [estimate];
        const timing = seedbedTiming(
          garden,
          { type: 'seedbed_sowing', seedbedPlan: [{ plant, planned: 1, buffer: 0, sources: [] }] },
          reference.references,
          today,
          combineReadiness([estimate]),
        );
        return [
          {
            ...estimate,
            suggestedDay: timing?.suggestedDay,
            noSuggestedDay: timing?.suggestedDay
              ? undefined
              : timing?.issue === 'noReadinessOverlap'
                ? 'noOverlap'
                : 'calendar',
          },
        ];
      },
    );
    const linkedSowing = !!batches.length && (
      <TransplantSowingAdvice
        batches={batches}
        disabled={disabled}
        onSelect={(key, batchId) => {
          setSowingSelections((current) => ({ ...current, [id]: { ...current[id], [key]: batchId } }));
        }}
      />
    );
    const sowingWindow = windows.length ? <SowingWindowAdvice windows={windows} disabled={disabled} /> : null;
    if (scheduled || !sowingWindow || !batches.length)
      return (
        <>
          {linkedSowing}
          {sowingWindow}
        </>
      );
    return (
      <div className="grid items-start gap-3 wrap-anywhere lg:@[30rem]/activity-card:grid-cols-2">
        <div className="min-w-0 space-y-3">{linkedSowing}</div>
        {sowingWindow}
      </div>
    );
  }
  function changeScope(row: Row, type: ActivityType, nextBedId: string, areaId?: string) {
    const scope = {
      bedId: type === 'seedbed_sowing' ? undefined : nextBedId || undefined,
      areaId: type === 'seedbed_sowing' ? undefined : areaId,
    };
    if (type === 'transplant') {
      const options = nextBedId
        ? transplantCandidates(garden.beds.filter((bed) => bed.id === nextBedId)).filter(
            ({ sources: [source] }) => !areaId || source.areaId === areaId,
          )
        : [];
      const [only] = options;
      chooseManualTransplant(row, scope, options.length === 1 ? only : undefined);
      return;
    }
    releaseManualTransplant(row.id);
    const next = newRow(
      { ...scope, type, seedbedPlan: isSeedbedPlanType(type) ? scopedSeedbed(garden, type, scope) : undefined },
      false,
    );
    if (draftActivityBed(rowActivity(row)) !== draftActivityBed(rowActivity(next)))
      activityFocusAfterUpdate.current = row.id;
    changeRow(row.id, { ...next, id: row.id, plannedDate: row.plannedDate, notes: row.notes });
  }

  function releaseManualTransplant(id: string) {
    setSeedbedChanges((current) => new Map([...current].filter(([, change]) => change.manualTransplantId !== id)));
  }

  function chooseManualTransplant(
    row: Row,
    scope: Suggestion | Pick<Suggestion, 'bedId' | 'areaId'>,
    line?: SeedbedPlanLine,
  ) {
    const cropKey = line && plantSelectionKey(line.plant);
    const destination = line?.sources[0];
    setSeedbedChanges((current) => {
      const next = new Map([...current].filter(([, change]) => change.manualTransplantId !== row.id));
      if (destination && cropKey) {
        const link = { bedId: destination.bedId, areaId: destination.areaId, cropKey };
        const key = seedbedLinkKey(link);
        const previous = current.get(key);
        if (previous?.manualTransplantId === row.id) next.set(key, previous);
        else if (!next.has(key) && !savedSeedbedLinks.has(key))
          next.set(key, { link, sow: false, manualTransplantId: row.id });
      }
      return next;
    });
    const next = newRow(
      {
        ...scope,
        type: 'transplant',
        areaId: destination?.areaId ?? scope.areaId,
        transplantCropKey: cropKey,
        seedbedPlan: line ? [line] : [],
      },
      false,
    );
    if (row.bedId !== next.bedId) activityFocusAfterUpdate.current = row.id;
    changeRow(row.id, {
      ...next,
      id: row.id,
      plannedDate: row.plannedDate,
      notes: row.notes,
      workRecap: row.activityType === 'transplant' ? row.workRecap : next.workRecap,
      workItems: row.activityType === 'transplant' ? row.workItems : next.workItems,
    });
  }

  function stageRemoval(row: Row, removeCrops = false, positionsOnly = false) {
    setSaved(false);
    setActivityStatus('');
    activityFocusAfterUpdate.current = removalReviewId;
    setStagedRemovals((current) => [...current, { row, removeCrops, positionsOnly }]);
    setRows((current) => current.filter((value) => value.id !== row.id));
    setError('');
  }

  function undoRemoval(id: string) {
    const removal = stagedRemovals.find((value) => value.row.id === id);
    if (!removal) return;
    const { row } = removal;
    activityFocusAfterUpdate.current = row.id;
    setStagedRemovals((current) => current.filter((value) => value.row.id !== id));
    setRows((current) => [...current, row]);
    setError('');
  }

  function persistPlan(nextSource: DraftSource, nextRows: Row[], focus?: string, removedKeys?: ReadonlySet<string>) {
    const entries = nextRows.map(savedRow);
    const replaced = new Set(entries.map(draftRowKey));
    const otherRows = focus
      ? readDraftPlan(userId, nextSource).filter(
          (row) => row.activityKey !== focus && !replaced.has(draftRowKey(row)) && !removedKeys?.has(draftRowKey(row)),
        )
      : [];
    try {
      writeDraftPlan(userId, nextSource, [...otherRows, ...entries]);
    } catch {
      throw new Error(t('timeline.draftPlanStorageFailed'));
    }
  }

  async function refreshPlan({ source: nextSource, keepSowings, removedKeys, editedRows }: RefreshContext) {
    const nextReview = await reviewDraftActivities(nextSource, today);
    const nextContext = {
      source: nextSource,
      review: nextReview,
      proposals: activitySuggestions(nextSource.garden, nextReview),
    };
    const reviewKey = (proposal: Suggestion) => {
      const crop = keepSowings && sowingCrop(proposal);
      return crop ? JSON.stringify(['seedbed_sowing', crop]) : activityKey(proposal);
    };
    const bySuggestion = (items: Row[]) =>
      new Map(items.flatMap((row) => (row.suggestion ? [[reviewKey(row.suggestion), row] as const] : [])));
    const previousRows = bySuggestion(editedRows);
    const previousDefaults = bySuggestion(initialRows);
    const cached = editableSavedRows(readDraftPlan(userId, nextSource), nextReview).filter(
      (row) => !removedKeys.has(draftRowKey(row)),
    );
    const cachedByKey = new Map(cached.map((row) => [row.activityKey, row]));
    const cachedProposals = new Map(
      proposals.flatMap((proposal) => {
        const entry = cachedByKey.get(activityKey(proposal));
        return entry ? [[reviewKey(proposal), entry] as const] : [];
      }),
    );
    function updatedRow(row: Row, proposal: Suggestion): Row {
      return row.suggestion && activityKey(row.suggestion) === activityKey(proposal)
        ? row
        : { ...row, suggestion: proposal, seedbedPlan: proposal.seedbedPlan };
    }
    const newTransplantScopes = new Set(
      [...seedbedChanges].flatMap(([key, { link, sow, manualTransplantId }]) =>
        (sow || manualTransplantId) && !savedSeedbedLinks.has(key) ? [JSON.stringify([link.bedId, link.areaId])] : [],
      ),
    );
    const mergedTransplants = new Set<string>();
    const suggestions = nextContext.proposals.map((proposal) => {
      const previousDefault = previousDefaults.get(reviewKey(proposal));
      const manualTransplant =
        proposal.type === 'transplant' && newTransplantScopes.has(JSON.stringify([proposal.bedId, proposal.areaId]))
          ? editedRows.find(
              (row) =>
                !row.suggestion &&
                row.activityType === 'transplant' &&
                (matchesActivityScope(proposal, rowActivity(row)) ||
                  JSON.stringify(row.seedbedPlan) === JSON.stringify(proposal.seedbedPlan)),
            )
          : undefined;
      if (manualTransplant) mergedTransplants.add(manualTransplant.id);
      const previous = previousRows.get(reviewKey(proposal)) ?? manualTransplant;
      const stored = cachedProposals.get(reviewKey(proposal));
      const baseline = previousDefault ? updatedRow(previousDefault, proposal) : newRow(proposal, true, nextContext);
      return {
        baseline,
        previous,
        crop: sowingCrop(proposal),
        row: previous
          ? updatedRow(previous, proposal)
          : stored
            ? withDraftDetails(baseline, stored, nextContext)
            : baseline,
      };
    });
    const manualInputs = new Map(
      (activityFocus ? restoredManualRows(cached, nextContext) : []).map((row) => [row.id, row]),
    );
    for (const row of editedRows) if (!row.suggestion) manualInputs.set(row.id, row);
    const nextLinks = new Map(nextSource.garden.seedbed?.links.map((link) => [seedbedLinkKey(link), link]));
    const manualRows = [...manualInputs.values()].flatMap((row) => {
      if (
        row.suggestion ||
        mergedTransplants.has(row.id) ||
        (row.areaId &&
          !nextSource.garden.beds.some((bed) => bed.id === row.bedId && scopeAreas(bed).includes(row.areaId!)))
      )
        return [];
      if (!isSeedbedPlanType(row.activityType) || row.sowingBatchId) return [row];
      const seedbedPlan = scopedRowSeedbed(nextSource.garden, row.activityType, row);
      const currentPlan =
        row.activityType === 'seedbed_sowing'
          ? bufferedSowingPlan(seedbedPlan, nextLinks, reference.references)
          : seedbedPlan;
      if (
        JSON.stringify(row.seedbedPlan) === JSON.stringify(seedbedPlan) ||
        JSON.stringify(row.seedbedPlan) === JSON.stringify(currentPlan)
      )
        return [row];
      if (keepSowings && row.activityType === 'seedbed_sowing') {
        const crops = new Set(row.seedbedPlan?.map((line) => plantSelectionKey(line.plant)));
        const lines = seedbedPlan.filter((line) => crops.has(plantSelectionKey(line.plant)));
        if (lines.length) return [{ ...row, seedbedPlan: lines }];
      }
      return [];
    });
    const manualSowingCrops = new Set(
      manualRows
        .filter((row) => row.activityType === 'seedbed_sowing')
        .flatMap((row) => (row.seedbedPlan ?? []).map((line) => plantSelectionKey(line.plant))),
    );

    const nextRows = [
      ...suggestions.flatMap((item) =>
        keepSowings && !item.previous && item.crop && manualSowingCrops.has(item.crop) ? [] : [item.row],
      ),
      ...manualRows,
    ];
    if (establishmentFocus.current) {
      const { bedId, areaId } = establishmentFocus.current;
      activityFocusAfterUpdate.current = nextRows.find(
        (row) =>
          row.bedId === bedId &&
          row.areaId === areaId &&
          (row.activityType === 'transplant' || row.activityType === 'planting'),
      )?.id;
      establishmentFocus.current = undefined;
    }
    setRows(nextRows);
    setContext(nextContext);
    setSeedbedChanges(new Map());
    setActivityFocus(undefined);
    setInvalidRows(new Set());
    setRefreshContext(undefined);
    try {
      persistPlan(nextSource, nextRows);
      setRemovedLocalBatches(new Set());
      setInitialRows(nextRows);
      setSaved(true);
      setError('');
      return true;
    } catch (problem) {
      setInitialRows(suggestions.map((item) => item.baseline));
      setError(storageErrorText(timelineError(problem), t));
      return false;
    }
  }

  async function refreshSavedPlan(next: RefreshContext) {
    try {
      return await refreshPlan(next);
    } catch {
      setError(t('timeline.sowingRemovalRefreshFailed'));
      return false;
    }
  }

  async function savePlan(seedbedOverride?: DraftSeedbed) {
    if (!reference.loaded && stagedRemovals.some(({ row }) => row.activityType === 'transplant')) {
      setError(t('seedbed.loadingSurvival'));
      return false;
    }
    if (saving.current || refreshContext || reviewRefreshNeeded || !source.draftId) return false;
    saving.current = true;
    setPending(true);
    setError('');
    try {
      const removals = stagedRemovals.flatMap(({ row, removeCrops, positionsOnly }) =>
        !positionsOnly && isSeedbedPlanType(row.activityType) && row.seedbedPlan?.length
          ? [{ activityType: row.activityType, seedbedPlan: row.seedbedPlan, removeCrops }]
          : [],
      );
      const keepSowings =
        !!seedbedOverride || seedbedEdited || removals.some((row) => row.activityType === 'transplant');
      const savedSowings = keepSowings
        ? review.related.flatMap((row) =>
            row.type === 'seedbed_sowing' &&
            (row.status === 'planned' || (row.status === 'completed' && row.sourceVersion === source.version))
              ? (row.seedbedPlan ?? [])
              : [],
          )
        : [];
      const current = documentOf(source.garden);
      const preview = seedbedOverride
        ? documentOf({ ...garden, seedbed: seedbedOverride })
        : seedbedEdited
          ? documentOf(garden)
          : current;
      const planting = removals.length
        ? removeDraftPlanting(preview, removals, savedSowings, t, reference.references)
        : preview;
      const edits = stagedRemovals.flatMap(({ row }) =>
        isSeedbedPlanType(row.activityType) ? [] : (row.suggestion?.changes ?? []),
      );
      const document = undoDraftActivityChanges(planting, review.base, edits);
      const removedKeys = new Set([
        ...removedLocalBatches,
        ...stagedRemovals.map(({ row }) => draftRowKey(savedRow(row))),
      ]);
      if (sameDocument(document, current)) {
        const nextRows = stagedRemovals.some((removal) => removal.positionsOnly)
          ? [...editableRows, ...missingPositionRows(editableRows, context)]
          : editableRows;
        persistPlan(source, nextRows, activityFocus, removedKeys);
        setRows(nextRows);
        setInitialRows(nextRows);
        setSeedbedChanges(new Map());
        setRemovedLocalBatches(new Set());
        setStagedRemovals([]);
        setSaved(true);
        return true;
      }
      const problem = validateGarden(document, t);
      if (problem) throw new Error(problem);
      const key = JSON.stringify(['save-draft-plan', source.version, document]);
      if (request.current?.key !== key) request.current = { key, id: crypto.randomUUID() };
      const saved = await saveDraft(
        garden.id,
        source.draftId,
        source.version,
        source.title,
        document,
        request.current.id,
      );
      const nextSource = {
        draftId: saved.id,
        title: saved.title,
        version: saved.version,
        garden: { ...garden, ...saved.document, version: saved.version },
      };
      onDraftChanged(saved);
      setStagedRemovals([]);
      const next = {
        source: nextSource,
        keepSowings,
        removedKeys,
        editedRows: seedbedEdited ? baseRows : editableRows,
      };
      setRefreshContext(next);
      return await refreshSavedPlan(next);
    } catch (problem) {
      const failure = timelineError(problem);
      setError(failure.translationKey ? t(failure.translationKey) : failure.message);
      return false;
    } finally {
      saving.current = false;
      setPending(false);
    }
  }

  function rowPayload(row: Row, batchIds: ReadonlySet<string> = new Set()): ScheduleRow {
    const { id: _id, suggestion: _suggestion, greenManureDraft, cutParentId, ...details } = row;
    const positionPlan = positionPlans.get(row.id);
    if (positionPlan) {
      const batch = positionPlan.batch;
      return {
        ...details,
        transplantCropKey: batch.cropKey,
        transplantBatch: { ...batch, seedbedCount: homeGrownCount(batch) },
      };
    }
    if (greenManureDraft) return { ...details, greenManureSowing: true };
    if (cutParentId && batchIds.has(cutParentId) && details.greenManureCut) {
      return { ...details, greenManureCut: { ...details.greenManureCut, sowingId: undefined } };
    }
    return details;
  }

  function invalidActivity(row: Row, batchIds: ReadonlySet<string>, record = false) {
    if (row.activityType === 'seedbed_sowing') {
      if (!reference.loaded && !row.sowingBatchId && row.seedbedPlan?.some((line) => line.sources.length))
        return 'seedbed.loadingSurvival';
      if (row.seedbedPlan?.some((line) => !validActual(line.planned))) return 'seedbed.checkQuantities';
    }
    const positionPlan = positionPlans.get(row.id);
    if (positionPlan) {
      const available = new Set(positionPlan.available);
      if (
        !positionPlan.batch.positions.length ||
        positionPlan.batch.cropKey !== positionCropKey(row) ||
        positionPlan.batch.positions.some((position) => !available.has(position))
      )
        return 'timeline.invalidTransplantPositions';
    }
    if (
      validateTask({ ...row, gardenId: garden.id }) ||
      (isSeedbedPlanType(row.activityType) && !row.seedbedPlan?.length) ||
      (row.activityType === 'transplant' && !row.suggestion && !row.transplantCropKey) ||
      (row.greenManureCut?.nextCropDate && !parseDay(row.greenManureCut.nextCropDate))
    ) {
      return 'timeline.activityReviewInvalid';
    }
    const cut = row.greenManureCut;
    if (!cut) return;
    if (row.cutParentId && !batchIds.has(row.cutParentId)) {
      return record ? 'greenManure.waitForSowing' : 'greenManure.scheduleSowingFirst';
    }
    if (record && relatedById.get(cut.sowingId ?? '')?.status !== 'completed') return 'greenManure.waitForSowing';
    if (sowingDateForCut(cut.sowingId) > row.plannedDate) return 'greenManure.cutDateOrder';
  }

  function reportRowProblem(row: Row, message: string) {
    setInvalidRows(new Set([row.id]));
    setError(message);
    const invalid = document.getElementById(row.id)?.querySelector(':invalid');
    const details = invalid?.closest('details');
    if (details) details.open = true;
    openPlannerActivity(row.id);
  }

  function requestId(key: string) {
    if (request.current?.key !== key) request.current = { key, id: crypto.randomUUID() };
    return request.current.id;
  }

  function adoptTasks(selected: Row[], tasks: PlannedTask[], close: boolean) {
    const committed = new Map(selected.map((row, index) => [row.id, tasks[index]]));
    const updated = tasks.map(relatedActivity);
    const updatedIds = new Set(updated.map((task) => task.id));
    const nextReview = {
      ...review,
      related: [...review.related.filter((row) => !updatedIds.has(row.id)), ...updated],
      transplantReservations: review.transplantReservations && [
        ...review.transplantReservations.filter((row) => !updatedIds.has(row.id)),
        ...tasks
          .filter((task) => task.activityType === 'transplant' && task.status === 'planned')
          .map(reservationForTask),
      ],
    };
    const promotedCuts = visibleRows.flatMap((row) => {
      const parent = row.cutParentId ? committed.get(row.cutParentId) : undefined;
      if (!parent || !row.greenManureCut || committed.has(row.id)) return [];
      return [{ ...row, cutParentId: undefined, greenManureCut: { ...row.greenManureCut, sowingId: parent.id } }];
    });
    const replaced = new Set(selected.map((row) => draftRowKey(savedRow(row))));
    const next = {
      ...context,
      review: nextReview,
      proposals: activitySuggestions(garden, nextReview).filter(
        (proposal) => isPositionSuggestion(proposal) || !replaced.has(`activity:${activityKey(proposal)}`),
      ),
    };
    const remaining = [...editableRows.filter((row) => !committed.has(row.id)), ...promotedCuts];
    const extraPositions = missingPositionRows(remaining, next);
    const remainingBaseline = [
      ...initialRows.filter((row) => !committed.has(row.id)),
      ...promotedCuts,
      ...extraPositions,
    ];
    setRows([...remaining, ...extraPositions]);
    setSeedbedChanges(new Map());
    setInitialRows(remainingBaseline);
    setContext(next);
    setSowingSelections((current) =>
      Object.fromEntries(
        Object.entries(current).map(([id, selections]) => [
          committed.get(id)?.id ?? id,
          Object.fromEntries(
            Object.entries(selections).map(([key, sowing]) => [key, committed.get(sowing)?.id ?? sowing]),
          ),
        ]),
      ),
    );
    setInvalidRows(new Set());
    setSaved(false);
    setUnplannedTitle('');
    if (!close && tasks.length === 1) {
      activityFocusAfterUpdate.current = tasks[0].id;
      setActivityStatus(
        t(tasks[0].status === 'completed' ? 'timeline.activityRecorded' : 'timeline.activityScheduleSaved', {
          activity: tasks[0].title,
        }),
      );
    }
    let stored = true;
    try {
      const cached = readDraftPlan(userId, source).filter((row) => !replaced.has(draftRowKey(row)));
      writeDraftPlan(userId, source, [...cached, ...promotedCuts.map(savedRow)]);
    } catch {
      stored = false;
      setError(t('timeline.draftPlanStorageFailed'));
      if (promotedCuts.length)
        setInitialRows(remainingBaseline.filter((row) => !promotedCuts.some((cut) => cut.id === row.id)));
    }
    onSaved(tasks, close && stored);
  }

  function missingPositionRows(current: Row[], next: ReviewContext) {
    const active = new Set(current.flatMap((row) => (row.suggestion ? [activityKey(row.suggestion)] : [])));
    return next.proposals
      .filter(
        (proposal) =>
          isPositionSuggestion(proposal) &&
          !active.has(activityKey(proposal)) &&
          (!activityFocus || activityFocus === activityKey(proposal)),
      )
      .map((proposal) => newRow(proposal, true, next));
  }

  async function schedule(selected: Row[], close = false) {
    if (saving.current || disabled || needsDraftSave || !selected.length) return;
    const batchIds = new Set(selected.map((row) => row.id));
    for (const row of orderDraftActivities(selected, rowActivity)) {
      const problem = invalidActivity(row, batchIds);
      if (problem) {
        reportRowProblem(row, t(problem));
        return;
      }
    }
    const ordered = orderSeedbedBeforeTransplants(orderDraftActivities(selected, rowActivity), rowActivity);
    const payload = ordered.map((row) => rowPayload(row, batchIds));
    const key = JSON.stringify([
      'schedule',
      source.version,
      review.baseId,
      review.baseVersion,
      ordered.map((row) => row.id),
      payload,
    ]);
    saving.current = true;
    setPending(true);
    setError('');
    try {
      const scheduled = await scheduleDraftActivities(source, today, review, payload, requestId(key));
      adoptTasks(ordered, scheduled, close);
    } catch (problem) {
      setError(storageErrorText(timelineError(problem), t));
    } finally {
      saving.current = false;
      setPending(false);
    }
  }

  async function refreshAfterRecording() {
    try {
      const nextReview = await reviewDraftActivities(source, today);
      const next = { ...context, review: nextReview, proposals: activitySuggestions(garden, nextReview) };
      const nextByKey = new Map(next.proposals.map((proposal) => [activityKey(proposal), proposal]));
      const reviewedProposals = new Map(
        proposals.flatMap((previous) => {
          const key = activityKey(previous);
          const exact = nextByKey.get(key);
          if (exact) return [[key, exact] as const];
          const sameScope = next.proposals.filter((proposal) => matchesActivityScope(proposal, previous));
          return sameScope.length === 1 ? [[key, sameScope[0]] as const] : [];
        }),
      );
      const reviewedRows = (current: Row[]) =>
        current.flatMap((row) => {
          if (!row.suggestion) return [row];
          const suggestion = reviewedProposals.get(activityKey(row.suggestion));
          return suggestion ? [{ ...row, suggestion, seedbedPlan: suggestion.seedbedPlan }] : [];
        });
      const matched = new Set(reviewedProposals.values());
      const added = next.proposals
        .filter((proposal) => !matched.has(proposal))
        .map((proposal) => newRow(proposal, true, next));
      // Use the same generated rows in the baseline and in the editable list.
      setContext(next);
      if (activityFocus)
        setOverviewDefaults(
          (current) =>
            new Map(
              [...reviewedRows([...current.values()]), ...added].map(
                (row) => [activityKey(row.suggestion!), row] as const,
              ),
            ),
        );
      const merge = (current: Row[]) => {
        const rows = activityFocus ? reviewedRows(current) : [...reviewedRows(current), ...added];
        return [...rows, ...missingPositionRows(rows, next)];
      };
      setRows(merge);
      setInitialRows(merge);
      setReviewRefreshNeeded(false);
    } catch {
      setReviewRefreshNeeded(true);
      setError(t('timeline.activityReviewRefreshFailed'));
    }
  }

  function recordRow(row: Row) {
    if (saving.current || disabled || needsDraftSave) return;
    const problem = invalidActivity({ ...row, plannedDate: today }, new Set(), true);
    if (problem) {
      reportRowProblem(row, t(problem));
      return;
    }
    setError('');
    const payload = rowPayload(row);
    setRecording({
      row,
      task: {
        ...payload,
        seedbedPlan: payload.transplantBatch
          ? transplantBatchLines(payload.seedbedPlan, payload.transplantBatch)
          : payload.seedbedPlan,
        plannedSnapshot: payload.transplantBatch ? garden : undefined,
        gardenId: garden.id,
        id: row.id,
        version: 0,
        order: 0,
        status: 'planned',
        draftActivity: true,
        greenManureCut: row.greenManureCut?.sowingId
          ? { ...row.greenManureCut, sowingId: row.greenManureCut.sowingId }
          : undefined,
        greenManureSownOn: sowingDateForCut(row.greenManureCut?.sowingId),
      },
    });
  }

  async function recordScheduled(scheduled: RelatedActivity) {
    if (saving.current || disabled || needsDraftSave) return;
    saving.current = true;
    setPending(true);
    setError('');
    try {
      const task = await loadPlannedTask(scheduled.id);
      if (task.status !== 'planned' || task.gardenId !== garden.id || task.sourceDraftId !== source.draftId) {
        throw new Error(t('timeline.plannedActivityChanged'));
      }
      setRecording({ task: { ...task, title: scheduled.title, groundWork: scheduled.groundWork } });
    } catch (problem) {
      setError(storageErrorText(timelineError(problem), t));
    } finally {
      saving.current = false;
      setPending(false);
    }
  }

  async function completeActivity(details: GardenEventDetails, actual?: SeedbedActual[], actualProductAmount?: number) {
    if (!recording || saving.current || needsDraftSave) return;
    const { row, task } = recording;
    if (row) {
      const problem = invalidActivity({ ...row, plannedDate: details.date }, new Set(), true);
      if (problem) throw new Error(t(problem));
    }
    const payload = row && rowPayload(row);
    const key = JSON.stringify([
      'record-activity',
      source.version,
      review.baseId,
      review.baseVersion,
      task.id,
      task.version,
      payload,
      details,
      actual,
      actualProductAmount,
    ]);
    saving.current = true;
    setPending(true);
    setError('');
    try {
      const completedTask = payload
        ? await recordDraftActivity(source, today, review, payload, details, requestId(key), actual)
        : await completePlan(task, details, requestId(key), actual, actualProductAmount);
      adoptTasks(row ? [row] : [], [completedTask], false);
      setRecording(undefined);
      await refreshAfterRecording();
    } finally {
      saving.current = false;
      setPending(false);
    }
  }

  async function unplan(scheduled: ActivityReview['related'][number]) {
    if (saving.current || disabled || hasRemovals || !source.draftId) return;
    setPending(true);
    setError('');
    setUnplannedTitle('');
    setActivityStatus('');
    saving.current = true;
    try {
      const task = await loadPlannedTask(scheduled.id);
      if (task?.status !== 'planned' || task.gardenId !== garden.id || task.sourceDraftId !== source.draftId) {
        throw new Error(t('timeline.plannedActivityChanged'));
      }
      const nextReview = {
        ...review,
        related: review.related.filter((row) => row.id !== task.id),
        transplantReservations: review.transplantReservations?.filter((row) => row.id !== task.id),
      };
      const savedGarden = source.garden;
      const nextContext = { ...context, review: nextReview, proposals: activitySuggestions(savedGarden, nextReview) };
      const suggestion =
        task.greenManureCut || task.transplantBatch || task.sowingBatchId
          ? undefined
          : nextContext.proposals.find((proposal) =>
              matchesActivityScope(proposal, {
                type: task.activityType,
                bedId: task.bedId,
                areaId: task.areaId,
                seedbedPlan: task.seedbedPlan,
              }),
            );
      const bed = garden.beds.find((bed) => bed.id === task.bedId);
      const scope =
        suggestion ??
        (task.greenManureCut
          ? task
          : { bedId: bed?.id, areaId: bed && scopeAreas(bed).includes(task.areaId ?? '') ? task.areaId : undefined });
      const savedRows = readDraftPlan(userId, source);
      const split =
        task.activityType === 'transplant' && (task.seedbedPlan?.length ?? 0) > 1
          ? sowingDestinations(task.seedbedPlan ?? []).flatMap(({ plant, source: destination }) => {
              const cropKey = plantSelectionKey(plant);
              const activity = {
                type: 'transplant' as const,
                bedId: destination.bedId,
                areaId: destination.areaId,
                transplantCropKey: cropKey,
              };
              const proposal = nextContext.proposals.find((candidate) => matchesActivityScope(candidate, activity));
              if (proposal) return [newRow({ ...proposal, transplantCropKey: cropKey }, true, nextContext)];
              const seedbedPlan = scopedSeedbed(savedGarden, 'transplant', activity).filter(
                (line) => plantSelectionKey(line.plant) === cropKey,
              );
              return seedbedPlan.length ? [newRow({ ...activity, seedbedPlan }, false, nextContext)] : [];
            })
          : [];
      const restoredCut =
        suggestion && greenManureArea(garden, suggestion)
          ? [...rows, ...savedRows].find((row) => row.greenManureCut?.sowingId === task.id)
          : undefined;
      const restored: Row = {
        id: task.id,
        suggestion,
        activityType: task.activityType,
        bedId: scope.bedId ?? '',
        areaId: scope.areaId,
        transplantCropKey:
          suggestion?.transplantCropKey ??
          scheduled.transplantCropKey ??
          (task.activityType === 'transplant' && task.seedbedPlan?.length === 1 && task.areaId
            ? plantSelectionKey(task.seedbedPlan[0].plant)
            : undefined),
        transplantBatch: task.transplantBatch,
        sowingBatchId:
          task.sowingBatchId ??
          (isSeedbedPlanType(task.activityType) &&
          task.activityType === 'seedbed_sowing' &&
          task.seedbedPlan?.length === 1
            ? task.id
            : undefined),
        seedbedPlan: isSeedbedPlanType(task.activityType)
          ? (suggestion?.seedbedPlan ?? task.seedbedPlan ?? scopedSeedbed(savedGarden, task.activityType, scope))
          : undefined,
        plannedDate: task.plannedDate,
        title: scheduled.title,
        notes: task.notes,
        workRecap: task.workRecap,
        workItems: task.workItems,
        greenManureCut: task.greenManureCut && {
          profile: task.greenManureCut.profile,
          sowingId: task.greenManureCut.sowingId,
          nextCropDate: task.greenManureCut.nextCropDate,
        },
        greenManureDraft: restoredCut?.greenManureCut
          ? {
              profile: restoredCut.greenManureCut.profile,
              cutDate: restoredCut.plannedDate,
              nextCropDate: restoredCut.greenManureCut.nextCropDate,
              cutDetails: {
                title: restoredCut.title,
                notes: restoredCut.notes,
                workRecap: restoredCut.workRecap,
                workItems: restoredCut.workItems,
              },
            }
          : undefined,
      };
      const restoredRows = split.length
        ? split.map((row, index) => ({
            ...restored,
            ...row,
            id: index === 0 ? task.id : row.id,
            plannedDate: restored.plannedDate,
            notes: restored.notes,
            workRecap: restored.workRecap,
            workItems: restored.workItems,
          }))
        : [restored];
      const entries = restoredRows.map(savedRow);
      const crop = suggestion && sowingCrop(suggestion);
      const replaced = new Set(entries.map(draftRowKey));
      if (crop && savedGarden.seedbed?.links.some((link) => link.cropKey === crop && link.sowingManagedInPlanner)) {
        for (const proposal of proposals)
          if (sowingCrop(proposal) === crop) replaced.add(`activity:${activityKey(proposal)}`);
        for (const row of rows)
          if (row.suggestion && sowingCrop(row.suggestion) === crop) replaced.add(draftRowKey(savedRow(row)));
      }
      const keep = (row: SavedPlanRow) => row.id !== restored.id && !replaced.has(draftRowKey(row));
      const cached = savedRows.filter(keep);
      // Keep the editable details before releasing the calendar slot. While the task is still planned,
      // its cached row stays hidden, so a failed request or a reload cannot duplicate it.
      try {
        writeDraftPlan(userId, source, [...cached, ...entries]);
      } catch {
        throw new Error(t('timeline.draftPlanStorageFailed'));
      }
      await unplanDraftActivity(source, task);
      setContext(nextContext);
      const restoredPlan = [
        ...rows.filter((row) => row.id !== restoredCut?.id && keep(savedRow(row))),
        ...restoredRows,
      ];
      const newPositions = missingPositionRows(restoredPlan, nextContext);
      setRows([...restoredPlan, ...newPositions]);
      setInitialRows((current) => [
        ...current.filter((row) => row.id !== restoredCut?.id && keep(savedRow(row))),
        ...restoredRows,
        ...newPositions,
      ]);
      setUnplannedTitle(scheduled.title);
      setSaved(false);
      activityFocusAfterUpdate.current = restored.id;
      onUnplanned(task.id);
    } catch (problem) {
      const failure = timelineError(problem);
      setError(failure.translationKey ? t(failure.translationKey) : failure.message);
    } finally {
      saving.current = false;
      setPending(false);
    }
  }

  const baseline = new Map(initialRows.map((row) => [row.id, row]));
  const edited =
    editableRows.some((row) => {
      const previous = baseline.get(row.id);
      return !previous || (row !== previous && JSON.stringify(savedRow(row)) !== JSON.stringify(savedRow(previous)));
    }) || removedLocalBatches.size > 0;
  const unsavedCalendarEdit = Object.values(scheduledEdits).some(
    ({ task, batch }) =>
      JSON.stringify(task.transplantBatch?.positions) !== JSON.stringify(batch.positions) ||
      (task.transplantBatch && homeGrownCount(task.transplantBatch) !== homeGrownCount(batch)),
  );
  const saveUnavailable = refreshContext
    ? t('timeline.sowingRemovalRefreshFailed')
    : reviewRefreshNeeded
      ? t('timeline.activityReviewRefreshFailed')
      : unsavedCalendarEdit
        ? t('timeline.transplantEditLeaveHelp')
        : undefined;
  const form = useFormLeave(
    edited || needsDraftSave || pending || unsavedCalendarEdit,
    pending,
    () => savePlan(),
    onClose,
    {
      saveUnavailable,
      validateForm: false,
      help: t(hasRemovals ? 'timeline.draftPlanRemovalLeaveHelp' : 'timeline.draftPlanLeaveHelp'),
    },
  );

  function chooseEstablishment(scope: Suggestion, method: 'direct' | 'transplant') {
    if (!scope.bedId || !scope.areaId) return;
    const cropKeys = scopedTransplantOptions(scope).map((line) => plantSelectionKey(line.plant));
    if (!cropKeys.length) return;
    establishmentFocus.current = { bedId: scope.bedId, areaId: scope.areaId };
    void savePlan(
      setEstablishment(garden.seedbed ?? emptySeedbed, {
        bedId: scope.bedId,
        areaId: scope.areaId,
        cropKeys,
        method,
      }),
    );
  }

  function clearScheduledEdit(id: string) {
    setScheduledEdits((current) => {
      const next = { ...current };
      delete next[id];
      return next;
    });
  }

  async function beginScheduledEdit(id: string) {
    if (saving.current || disabled || needsDraftSave) return;
    saving.current = true;
    setPending(true);
    setError('');
    try {
      const task = await loadPlannedTask(id);
      if (
        task.status !== 'planned' ||
        task.gardenId !== garden.id ||
        task.sourceDraftId !== source.draftId ||
        !task.transplantBatch
      ) {
        throw new Error(t('timeline.plannedActivityChanged'));
      }
      const batch = { ...task.transplantBatch, seedbedCount: homeGrownCount(task.transplantBatch) };
      setScheduledEdits((current) => ({ ...current, [id]: { task, batch } }));
    } catch (problem) {
      setError(storageErrorText(timelineError(problem), t));
    } finally {
      saving.current = false;
      setPending(false);
    }
  }

  async function saveScheduledEdit(id: string) {
    const edit = scheduledEdits[id];
    if (!edit || saving.current || disabled || needsDraftSave) return;
    saving.current = true;
    setPending(true);
    setError('');
    try {
      const key = JSON.stringify(['revise-transplant-batch', id, edit.task.version, edit.batch]);
      const saved = await reviseTransplantBatch(edit.task, edit.batch, edit.task.plannedDate, requestId(key));
      clearScheduledEdit(id);
      adoptTasks([], [saved], false);
    } catch (problem) {
      setError(storageErrorText(timelineError(problem), t));
    } finally {
      saving.current = false;
      setPending(false);
    }
  }

  function newDatedSowing(line: SeedbedPlanLine, date = ''): Row {
    const row = newRow({ type: 'seedbed_sowing', seedbedPlan: [line] }, false);
    return { ...row, sowingBatchId: row.id, plannedDate: date };
  }

  function showNewSowing(row: Row) {
    activityFocusAfterUpdate.current = row.id;
    setSaved(false);
    setRows((current) => [...current, row]);
  }

  async function linkSowing(entry: TransplantDay, sowingId?: string, newSowing?: Row) {
    if (entry.status === 'draft') {
      changeRow(entry.id, { transplantBatch: { ...entry.batch, sowingBatchId: sowingId } });
      if (newSowing) showNewSowing(newSowing);
      return;
    }
    if (saving.current || disabled || needsDraftSave) return;
    saving.current = true;
    setPending(true);
    setError('');
    try {
      const task = await loadPlannedTask(entry.id);
      if (
        task.status !== 'planned' ||
        task.gardenId !== garden.id ||
        task.sourceDraftId !== source.draftId ||
        !task.transplantBatch
      ) {
        throw new Error(t('timeline.plannedActivityChanged'));
      }
      const batch = {
        ...task.transplantBatch,
        seedbedCount: homeGrownCount(task.transplantBatch),
        sowingBatchId: sowingId,
      };
      const key = JSON.stringify(['link-sowing', task.id, task.version, batch]);
      const updated = await reviseTransplantBatch(task, batch, task.plannedDate, requestId(key));
      adoptTasks([], [updated], false);
      if (newSowing) showNewSowing(newSowing);
    } catch (problem) {
      setError(storageErrorText(timelineError(problem), t));
    } finally {
      saving.current = false;
      setPending(false);
    }
  }

  function renderSowingControls(entry: TransplantDay, line: SeedbedPlanLine, count: number) {
    const [window] = sowingWindowsForTransplant(entry.date, [line], reference.references);
    const estimate =
      reference.loaded && window?.window
        ? seedbedTiming(
            garden,
            { type: 'seedbed_sowing', seedbedPlan: [line] },
            reference.references,
            today,
            combineReadiness([window]),
          )
        : undefined;
    const suggested = estimate?.suggestedDay;
    const noSuggestion = window?.issue
      ? t(`planning.sowingWindow.${window.issue}`)
      : estimate?.issue === 'noReadinessOverlap'
        ? t('planning.sowingNoOverlap')
        : reference.loaded
          ? t('planning.sowingNoSuggestedDay')
          : undefined;
    const cropKey = plantSelectionKey(line.plant);
    const options = sowings.filter(
      (sowing) => sowing.lines.length === 1 && plantSelectionKey(sowing.lines[0].plant) === cropKey,
    );
    const linked = options.find((sowing) => (sowing.batchId ?? sowing.id) === entry.batch.sowingBatchId);
    const outside =
      linked?.date && window?.window && (linked.date < window.window.start || linked.date > window.window.end);
    const source = line.sources[0];
    const recommendation = seedbedRecommendation(count, line.plant, reference.references);
    const canLink = !disabled && (entry.status === 'draft' || !needsDraftSave);
    return (
      <section
        className="space-y-2 rounded-lg border border-stone-200 p-3 text-sm dark:border-stone-700"
        aria-label={t('timeline.sowingForTransplant')}
      >
        <p>
          {suggested
            ? t('timeline.suggestedSowingForTransplant', { date: formatPlanningDay(locale, suggested) })
            : t('timeline.sowingDateManual')}
        </p>
        {!suggested && noSuggestion && <p className="text-stone-600 dark:text-stone-300">{noSuggestion}</p>}
        {outside && (
          <p role="status" className="text-amber-800 dark:text-amber-300">
            {t('timeline.linkedSowingOutsideWindow')}
          </p>
        )}
        {linked && (
          <Button
            type="button"
            width="auto"
            variant="secondary"
            disabled={disabled}
            onClick={() => revealActivity(linked.id)}
          >
            {linked.date
              ? t('timeline.openLinkedSowingDate', { date: formatPlanningDay(locale, linked.date) })
              : t('timeline.openLinkedSowing')}
          </Button>
        )}
        {entry.batch.sowingBatchId && !linked && <p role="status">{t('timeline.linkedSowingUnavailable')}</p>}
        {options.length > 0 && (
          <label className="block">
            {t('timeline.useExistingSowing')}
            <Select
              className="mt-1 w-full"
              disabled={!canLink}
              value={linked ? (linked.batchId ?? linked.id) : ''}
              onChange={(event) => {
                const id = event.target.value;
                const draft = baseRows.find((row) => row.activityType === 'seedbed_sowing' && row.id === id);
                if (draft && !draft.sowingBatchId)
                  changeRow(draft.id, { sowingBatchId: draft.id, seedbedPlan: draft.seedbedPlan });
                void linkSowing(entry, id || undefined);
              }}
            >
              <option value="">{t('timeline.noLinkedSowing')}</option>
              {options.map((sowing) => (
                <option key={sowing.id} value={sowing.batchId ?? sowing.id}>
                  {sowing.date ? formatPlanningDay(locale, sowing.date) : t('timeline.calendarUndated')} ·{' '}
                  {sowing.title} · {sowing.lines[0].planned}
                </option>
              ))}
            </Select>
          </label>
        )}
        {(!linked || options.length > 1) && source && (
          <>
            {reference.loaded && <p>{t('seedbed.survivalSuggestion', recommendation)}</p>}
            <Button
              type="button"
              width="auto"
              variant="secondary"
              disabled={!canLink || !reference.loaded}
              onClick={() => {
                const row = newDatedSowing({
                  ...line,
                  planned: recommendation.count,
                  buffer: 0,
                  sources: [{ ...source, count: recommendation.count, transplantTarget: count }],
                });
                void linkSowing(entry, row.sowingBatchId, row);
              }}
            >
              {t('timeline.planTransplantSowing')}
            </Button>
          </>
        )}
      </section>
    );
  }

  function renderSowingCard(card: SowingCardGroup) {
    const dates = card.items.map<SowingDate>((item) => {
      const event = item.kind === 'completed' ? seedbedEvents?.find((event) => event.taskId === item.id) : undefined;
      return {
        id: item.id,
        date: item.kind === 'draft' ? item.row.plannedDate : (item.row.completedDate ?? item.row.date),
        count: item.row.seedbedPlan?.[0]?.planned ?? 0,
        status: item.kind,
        actual: event?.changes.reduce((total, change) => total + change.sown, 0),
      };
    });
    const active =
      dates.find((entry) => entry.id === activeSowings[card.id]) ??
      dates.find((entry) => entry.status === 'draft') ??
      dates[0];
    const item = card.items.find((item) => item.id === active?.id);
    const line = item?.row.seedbedPlan?.[0];
    const title = line
      ? `${t('timeline.seedbed_sowing')} · ${display.plant(line.plant)}`
      : t('timeline.seedbed_sowing');
    const assignDate = (id: string, date: string) => {
      changeRow(id, { plannedDate: date });
      setActiveSowings((current) => ({ ...current, [card.id]: id }));
    };
    const addDate = (date: string) => {
      if (!line) return;
      if (!reference.loaded && line.sources.length) {
        setError(t('seedbed.loadingSurvival'));
        return;
      }
      const cropKey = plantSelectionKey(line.plant);
      const sources = line.sources.map((source) => {
        const key = seedbedLinkKey({ ...source, cropKey });
        const target =
          source.transplantTarget ??
          (!item?.row.sowingBatchId
            ? (seedbedLinks.get(key)?.sowTarget ?? transplantOptionsByLink.get(key)?.planned)
            : undefined);
        return target
          ? {
              ...source,
              transplantTarget: target,
              count: seedbedRecommendation(target, line.plant, reference.references).count,
            }
          : source;
      });
      showNewSowing(
        newDatedSowing(
          { ...line, sources, planned: line.buffer + sources.reduce((total, source) => total + source.count, 0) },
          date,
        ),
      );
    };
    return (
      <DraftActivityDisclosure
        id={card.id}
        title={title}
        summary={t('timeline.sowingBatchCount', { count: dates.length })}
      >
        <SowingDateCard
          dates={dates}
          today={today}
          active={active}
          disabled={disabled}
          timing={item?.kind === 'draft' ? timingFor(item.row) : undefined}
          onSelect={(id) => setActiveSowings((current) => ({ ...current, [card.id]: id }))}
          onDate={assignDate}
          onAdd={addDate}
        >
          {item && (item.kind === 'draft' ? renderDraftRow(item.row, true) : renderPlanItem(item))}
        </SowingDateCard>
      </DraftActivityDisclosure>
    );
  }

  function renderTransplantCard(card: TransplantCardGroup) {
    const scope = card.row;
    const draftItems = card.items.flatMap((item) => (item.kind === 'draft' ? [item.row] : []));
    const relatedItems = card.items.flatMap((item) => (item.kind === 'draft' ? [] : [item.row]));
    const cropKey =
      draftItems.map(positionCropKey).find(Boolean) ??
      relatedItems.find((row) => row.transplantBatch)?.transplantBatch?.cropKey;
    const title = draftItems[0]?.title ?? relatedItems[0]?.title ?? t('timeline.transplant');
    const dates = card.items.flatMap<TransplantDay>((item) => {
      if (item.kind === 'draft') {
        const batch = positionPlans.get(item.id)?.batch;
        return batch?.positions.length
          ? [
              {
                id: item.id,
                date: item.row.plannedDate,
                status: 'draft',
                batch,
              },
            ]
          : [];
      }
      const batch = item.row.transplantBatch;
      return batch
        ? [
            {
              id: item.id,
              date: item.row.date,
              status: item.kind === 'scheduled' ? 'planned' : item.kind,
              batch,
              completedCount: item.row.completedTransplantPositions?.length,
              completedSeedbedCount: item.row.completedTransplantSeedbedCount,
            },
          ]
        : [];
    });
    const chosen =
      transplantDays[card.id] ??
      dates
        .filter((entry) => entry.date)
        .map((entry) => entry.date)
        .sort()
        .find((date) => date >= today) ??
      dates
        .filter((entry) => entry.date)
        .map((entry) => entry.date)
        .sort()
        .at(-1) ??
      '';
    const activeDraft = dates.find((entry) => entry.status === 'draft' && entry.date === chosen);
    const currentDraft = draftItems.find((row) => row.id === activeDraft?.id);
    const currentScheduled = dates.find(
      (entry) => entry.date === chosen && entry.status === 'planned' && scheduledEdits[entry.id],
    );
    const edit = currentScheduled && scheduledEdits[currentScheduled.id];
    const layout = transplantArea(edit?.task.plannedSnapshot ?? garden, scope) ?? transplantArea(review.base, scope);
    if (!cropKey || !layout)
      return card.items
        .filter((item) => item.kind !== 'draft')
        .map((item) => (
          <DraftActivityDisclosure key={item.id} title={item.row.title}>
            {renderPlanItem(item)}
          </DraftActivityDisclosure>
        ));
    const targetPositions = positionsForCrop(layout.points, cropKey);
    const planted = plantedPositions(layout, transplantArea(review.base, scope));
    const reserved = positionReservations(review, scope, edit?.task.id);
    const assigned = dates.flatMap((entry) =>
      entry.status === 'draft' && entry.id !== activeDraft?.id ? entry.batch.positions : [],
    );
    const otherEdits = relatedItems.flatMap((item) =>
      item.id !== edit?.task.id ? (scheduledEdits[item.id]?.batch.positions ?? []) : [],
    );
    const unavailable = new Set([...planted, ...reserved.positions, ...assigned, ...otherEdits]);
    const available = reserved.legacy ? [] : targetPositions.filter((position) => !unavailable.has(position));
    const targetSet = new Set(targetPositions);
    const allReserved = positionReservations(review, scope).positions;
    const occupied = new Set([
      ...planted,
      ...allReserved,
      ...dates.flatMap((entry) => (entry.status === 'draft' ? entry.batch.positions : [])),
    ]);
    const summary = t('timeline.transplantCardSummary', {
      scheduled: allReserved.filter((position) => targetSet.has(position)).length,
      planted: planted.filter((position) => targetSet.has(position)).length,
      remaining: targetPositions.filter((position) => !occupied.has(position)).length,
    });
    const line =
      draftItems.find((row) => row.seedbedPlan?.length)?.seedbedPlan?.[0] ??
      relatedItems.find((row) => row.seedbedPlan?.length)?.seedbedPlan?.[0];
    function selectDay(day: string) {
      if (!dates.some((entry) => entry.date === day && (entry.status === 'planned' || entry.status === 'draft'))) {
        const undated = dates.find((entry) => entry.status === 'draft' && !entry.date);
        if (undated) changeRow(undated.id, { plannedDate: day });
      }
      setTransplantDays((current) => ({ ...current, [card.id]: day }));
    }
    function clearDraftDate(row: Row) {
      if (row.suggestion) {
        changeRow(row.id, { plannedDate: '', transplantBatch: undefined });
        return;
      }
      setRows((current) => current.filter((value) => value.id !== row.id));
      if (initialRows.some((value) => value.id === row.id) || hiddenRows.some((value) => value.id === row.id))
        setRemovedLocalBatches((current) => new Set([...current, draftRowKey(savedRow(row))]));
      setSaved(false);
    }
    function updateDraft(batch: TransplantBatch) {
      if (currentDraft && !batch.positions.length) clearDraftDate(currentDraft);
      else if (activeDraft) changeRow(activeDraft.id, { transplantBatch: batch });
      else if (batch.positions.length && line) {
        const row = newRow(
          { ...scope, type: 'transplant', transplantCropKey: batch.cropKey, seedbedPlan: [line] },
          false,
        );
        setRows((current) => [...current, { ...row, title, plannedDate: chosen, transplantBatch: batch }]);
      }
    }
    const areaHasWork =
      [...related, ...completed].some(
        (row) => row.type === 'transplant' && row.bedId === scope.bedId && row.areaId === scope.areaId,
      ) ||
      baseRows.some(
        (row) => row.bedId === scope.bedId && row.areaId === scope.areaId && !!row.transplantBatch?.positions.length,
      );
    return (
      <DraftActivityDisclosure id={card.id} title={title} summary={summary}>
        {!areaHasWork && (
          <label className="block text-sm">
            {t('timeline.plantingMethod')}
            <Select
              className="mt-1 w-full"
              value="transplant"
              disabled={disabled || hasRemovals}
              onChange={() => chooseEstablishment(scope, 'direct')}
            >
              <option value="direct">{t('timeline.establishmentDirect')}</option>
              <option value="transplant">{t('timeline.establishmentTransplant')}</option>
            </Select>
          </label>
        )}
        <TransplantDateCard
          today={today}
          day={chosen}
          onDay={selectDay}
          dates={dates}
          timing={draftItems[0] ? timingFor(draftItems[0]) : undefined}
          layout={layout}
          available={available}
          assigned={assigned}
          scheduled={reserved.positions}
          planted={planted}
          activeDraft={activeDraft}
          editing={currentScheduled && edit ? { id: currentScheduled.id, batch: edit.batch } : undefined}
          defaultHomeGrown={defaultTransplantSource(garden, scope, cropKey) === 'seedbed'}
          disabled={disabled}
          commitDisabled={disabled || needsDraftSave}
          cropKey={cropKey}
          onDraft={updateDraft}
          draftNotes={currentDraft?.notes}
          onDraftNotes={(notes) => currentDraft && changeRow(currentDraft.id, { notes })}
          onEdit={(id) => void beginScheduledEdit(id)}
          onCancelEdit={clearScheduledEdit}
          onChangeEdit={(id, batch) =>
            setScheduledEdits((current) => ({ ...current, [id]: { ...current[id], batch } }))
          }
          onSave={(id) => void saveScheduledEdit(id)}
          onSchedule={() => currentDraft && void schedule([currentDraft])}
          onRecord={(entry) => {
            if (entry.status === 'draft' && currentDraft) recordRow(currentDraft);
            const task = relatedById.get(entry.id);
            if (entry.status === 'planned' && task) void recordScheduled(task);
          }}
          onUnplan={(id) => {
            const task = relatedById.get(id);
            if (task) void unplan(task);
          }}
          onClear={(id) => {
            const row = draftItems.find((row) => row.id === id);
            if (row) clearDraftDate(row);
          }}
          sowingControls={line ? (entry, count) => renderSowingControls(entry, line, count) : undefined}
        />
        {currentDraft && (
          <ActivityReadiness
            review={review}
            row={transplantTimingActivity(currentDraft)}
            events={seedbedEvents}
            today={today}
            outdoor
          />
        )}
      </DraftActivityDisclosure>
    );
  }

  function renderPlanItem(item: PlanItem) {
    if (item.kind === 'draft') return renderDraftRow(item.row);
    const { row, kind } = item;
    const cut = row.greenManureCut;
    const waitingForSowing = cut && relatedById.get(cut.sowingId)?.status !== 'completed';
    return (
      <div
        id={row.id}
        tabIndex={-1}
        className="space-y-2 rounded-lg border border-stone-200 bg-white p-3 text-sm dark:border-stone-700 dark:bg-stone-950"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <h4 className="font-medium break-words">{row.title}</h4>
              <span className="rounded-full bg-stone-100 px-2 py-0.5 text-xs text-stone-700 dark:bg-stone-800 dark:text-stone-200">
                {t(
                  kind === 'scheduled'
                    ? 'timeline.activityScheduled'
                    : kind === 'completed'
                      ? 'timeline.completed'
                      : 'timeline.cancelled',
                )}
              </span>
            </div>
            {kind !== 'cancelled' && (
              <time dateTime={row.completedDate ?? row.date}>{row.completedDate ?? row.date}</time>
            )}
          </div>
          {kind === 'scheduled' && (
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                width="auto"
                disabled={disabled || needsDraftSave || waitingForSowing}
                onClick={() => void recordScheduled(row)}
              >
                {t('timeline.done')}
              </Button>
              <Button
                type="button"
                width="auto"
                variant="secondary"
                disabled={disabled || hasRemovals}
                aria-label={t('timeline.unplanActivityFor', { activity: row.title })}
                onClick={() => void unplan(row)}
              >
                {t('timeline.unplanActivity')}
              </Button>
            </div>
          )}
          {kind === 'cancelled' && cut && cancelledCuts.has(row) && (
            <div className="inline-block">
              <Button
                type="button"
                variant="secondary"
                disabled={disabled || hasRemovals}
                onClick={() => planCutAgain(row, cut)}
              >
                {t('greenManure.planAgain')}
              </Button>
            </div>
          )}
        </div>
        {kind === 'scheduled' && cut && (
          <GreenManureCutAdvice
            profile={cut.profile}
            cutDate={row.date}
            sowingDate={sowingDateForCut(cut.sowingId)}
            nextCropDate={cut.nextCropDate}
          />
        )}
        {row.transplantBatch && (
          <p>
            {kind === 'completed' && row.completedTransplantPositions
              ? t('timeline.actualPositionCount', { count: row.completedTransplantPositions.length })
              : t('timeline.selectedPositionCount', { count: row.transplantBatch.positions.length })}
          </p>
        )}
        {kind === 'scheduled' && waitingForSowing && <p>{t('greenManure.waitForSowing')}</p>}
        {kind === 'scheduled' && renderTransplantSowing(row.id, true)}
      </div>
    );
  }

  function planCutAgain(row: RelatedActivity, cut: NonNullable<RelatedActivity['greenManureCut']>) {
    const id = crypto.randomUUID();
    setSaved(false);
    activityFocusAfterUpdate.current = id;
    setRows((current) => [
      ...current,
      {
        id,
        bedId: row.bedId ?? '',
        areaId: row.areaId,
        activityType: 'mulch',
        title: row.title,
        notes: '',
        plannedDate: '',
        greenManureCut: cut,
        ...greenManureCutWork(cut.profile, t),
      },
    ]);
  }

  function renderDraftRow(row: Row, sharedSowingCalendar = false) {
    const bed = garden.beds.find((bed) => bed.id === row.bedId);
    const areas = bed ? scopeAreas(bed) : [];
    const seedbed = isSeedbedPlanType(row.activityType) ? row.activityType : undefined;
    const canRemoveCrops =
      seedbed === 'seedbed_sowing' && !row.sowingBatchId && !!source.draftId && !!row.seedbedPlan?.length;
    const activity = rowActivity(row);
    const amendmentScope = amendmentScopes.get(row.id);
    const greenArea = greenManureArea(garden, activity);
    const isPlanting = !!plantingActivity(activity);
    const transplant = transplantPlans.get(row.id);
    const batches = transplant?.batches ?? [];
    const sowingWindows = [...(windowsBySowing.get(row.id)?.values() ?? [])];
    const timing = timingFor(row);
    const cut = row.greenManureCut;
    const waitingForSowing = cut && relatedById.get(cut.sowingId ?? '')?.status !== 'completed';
    const readiness = transplantReadiness(batches);
    const outdoorsOn = transplant?.date;
    const outsideReadiness =
      !!outdoorsOn && !!readiness?.windows.some((window) => outdoorsOn < window.start || outdoorsOn > window.end);
    const outsideTiming =
      !!row.plannedDate && !!timing?.recommended.length && !isRecommendedDay(timing, row.plannedDate);
    const crops = row.suggestion && isPlanting ? [...new Set(activityPlants(garden, activity).map(display.plant))] : [];
    const overview =
      row.activityType === 'layout'
        ? row.workRecap?.split('\n').slice(0, 2).join(' · ')
        : row.activityType === 'seedbed_sowing' && crops.length === 1
          ? undefined
          : crops.join(', ');
    const cropOptions =
      row.activityType === 'transplant' && !row.suggestion && row.bedId ? scopedTransplantOptions(activity) : [];
    return (
      <fieldset
        key={row.id}
        id={row.id}
        tabIndex={-1}
        disabled={disabled}
        className="@container/activity-card min-w-0 space-y-3 rounded-xl border border-stone-200 bg-white p-3 dark:border-stone-700 dark:bg-stone-950"
      >
        <legend className="px-1 text-sm font-semibold">
          {row.suggestion || row.title ? row.title : t('timeline.type')}
        </legend>
        {activity.type === 'planting' &&
          row.areaId &&
          activity.changes?.some((change) => change.facet === 'crop' && change.after) &&
          scopedTransplantOptions(activity).length > 0 && (
            <label className="block text-sm">
              {t('timeline.plantingMethod')}
              <Select
                className="mt-1 w-full"
                value="direct"
                disabled={hasRemovals}
                onChange={() => chooseEstablishment(activity, 'transplant')}
              >
                <option value="direct">{t('timeline.establishmentDirect')}</option>
                <option value="transplant">{t('timeline.establishmentTransplant')}</option>
              </Select>
            </label>
          )}
        {row.greenManureCut ? (
          <GreenManureCutAdvice
            profile={row.greenManureCut.profile}
            cutDate={row.plannedDate}
            sowingDate={sowingDateForCut(row.greenManureCut.sowingId)}
            nextCropDate={row.greenManureCut.nextCropDate}
          />
        ) : row.suggestion ? (
          overview && <p className="text-sm">{overview}</p>
        ) : row.sowingBatchId ? null : (
          <>
            <label className="block text-sm">
              {t('timeline.type')}
              <Select
                className="mt-1 w-full"
                value={row.activityType}
                onChange={(event) => changeScope(row, event.target.value as ActivityType, row.bedId, row.areaId)}
              >
                {(['layout', ...plannedActivityTypes] as const).map((type) => (
                  <option key={type} value={type}>
                    {t(`timeline.${type}`)}
                  </option>
                ))}
              </Select>
            </label>
            {seedbed !== 'seedbed_sowing' && (
              <label className="block text-sm">
                {t('timeline.scope')}
                <Select
                  className="mt-1 w-full"
                  value={row.bedId}
                  onChange={(event) => changeScope(row, row.activityType, event.target.value)}
                >
                  <option value="">{t('timeline.whole')}</option>
                  {garden.beds.map((bed) => (
                    <option key={bed.id} value={bed.id}>
                      {bed.name}
                    </option>
                  ))}
                </Select>
              </label>
            )}
            {seedbed !== 'seedbed_sowing' && areas.length > 0 && (
              <label className="block text-sm">
                {t('workspace.area')}
                <Select
                  className="mt-1 w-full"
                  value={row.areaId ?? ''}
                  onChange={(event) => changeScope(row, row.activityType, row.bedId, event.target.value || undefined)}
                >
                  <option value="">{bed?.name}</option>
                  {areas.map((id, index) => (
                    <option key={id} value={id}>
                      {t('editor.areaNumber', { number: index + 1 })}
                    </option>
                  ))}
                </Select>
              </label>
            )}
            {!!cropOptions.length && (
              <label className="block text-sm">
                {t('timeline.transplantCrop')}
                <Select
                  className="mt-1 w-full"
                  value={
                    row.transplantCropKey && row.areaId
                      ? seedbedLinkKey({ bedId: row.bedId, areaId: row.areaId, cropKey: row.transplantCropKey })
                      : ''
                  }
                  onChange={(event) =>
                    chooseManualTransplant(row, row, transplantOptionsByLink.get(event.target.value))
                  }
                >
                  <option value="">{t('timeline.chooseTransplantCrop')}</option>
                  {cropOptions.map((line) => {
                    const [destination] = line.sources;
                    return (
                      <option
                        key={seedbedLinkKey({ ...destination, cropKey: plantSelectionKey(line.plant) })}
                        value={seedbedLinkKey({ ...destination, cropKey: plantSelectionKey(line.plant) })}
                      >
                        {display.plant(line.plant)}
                        {!row.areaId && ` · ${scopeLabel(garden, review.base, destination, t)}`}
                      </option>
                    );
                  })}
                </Select>
              </label>
            )}
          </>
        )}
        {renderTransplantSowing(row.id)}
        {!!sowingWindows.length && <SowingWindowAdvice windows={sowingWindows} showTransplantDate />}
        {greenArea && (
          <GreenManureSowing
            area={greenArea}
            plan={row.greenManureDraft}
            hasRegionalWindow={!!timing?.regional}
            onProfile={(profile) => {
              changeRow(row.id, {
                greenManureDraft: profile ? { cutDate: '', ...row.greenManureDraft, profile } : undefined,
              });
            }}
          />
        )}
        {timing?.recommended[0] && isPreparationActivity(row.activityType) && (
          <p className="text-sm">
            {t('timeline.preparationDateWindow', { range: formatPlanningRange(locale, timing.recommended[0]) })}
          </p>
        )}
        {!sharedSowingCalendar && (
          <ActivityDateAdvice
            key={activityKey(activity)}
            timing={timing}
            date={row.plannedDate}
            today={today}
            constraint={sowingWindows.length ? 'seedbed_sowing' : undefined}
            outside={outsideReadiness || outsideTiming}
            label={row.greenManureCut ? t('greenManure.cutDate') : undefined}
            minDay={sowingDateForCut(row.greenManureCut?.sowingId)}
            missingDate={invalidRows.has(row.id) && !parseDay(row.plannedDate)}
            onDate={(plannedDate) => changeRow(row.id, { plannedDate })}
          />
        )}
        {sharedSowingCalendar && invalidRows.has(row.id) && !parseDay(row.plannedDate) && (
          <p role="alert" className="text-sm text-red-700 dark:text-red-400">
            {t('planning.calendarDateRequired')}
          </p>
        )}
        {isPlanting && (
          <ActivityReadiness
            review={review}
            row={transplantTimingActivity(row)}
            events={seedbedEvents}
            today={today}
            outdoor
          />
        )}
        {row.greenManureCut && (
          <label className="block text-sm">
            {t('greenManure.nextCrop')}
            <input
              type="date"
              min="0001-01-01"
              max="9999-12-31"
              className={field}
              value={row.greenManureCut.nextCropDate ?? ''}
              onChange={(event) =>
                changeRow(row.id, {
                  greenManureCut: { ...row.greenManureCut!, nextCropDate: event.target.value || undefined },
                })
              }
            />
          </label>
        )}
        {seedbed === 'seedbed_sowing' &&
          row.seedbedPlan?.flatMap((line) =>
            line.sources.map((destination) => {
              const link = {
                bedId: destination.bedId,
                areaId: destination.areaId,
                cropKey: plantSelectionKey(line.plant),
              };
              const key = seedbedLinkKey(link);
              const currentLink = seedbedLinks.get(key);
              const target =
                destination.transplantTarget ??
                (!row.sowingBatchId
                  ? (currentLink?.sowTarget ?? transplantOptionsByLink.get(key)?.planned)
                  : undefined);
              const recommendation = target && seedbedRecommendation(target, line.plant, reference.references);
              const editable = reference.loaded && (!!row.sowingBatchId || !!currentLink);
              return (
                <div key={key} className="space-y-1 text-sm">
                  <label className="block">
                    {t('timeline.seedbedSeedsFor', { area: scopeLabel(garden, review.base, destination, t) })}
                    <input
                      type="number"
                      min={1}
                      max={MAX_DESTINATION_SEEDS}
                      step={1}
                      inputMode="numeric"
                      className={field}
                      disabled={!editable}
                      value={destination.count}
                      onChange={(event) => {
                        const count = Number(event.target.value);
                        if (!Number.isSafeInteger(count) || count < 1 || count > MAX_DESTINATION_SEEDS) return;
                        if (row.sowingBatchId)
                          changeRow(row.id, {
                            seedbedPlan: row.seedbedPlan?.map((value) =>
                              value === line
                                ? {
                                    ...line,
                                    planned: line.planned - destination.count + count,
                                    sources: line.sources.map((value) =>
                                      value === destination ? { ...value, count } : value,
                                    ),
                                  }
                                : value,
                            ),
                          });
                        else overrideSowingCount(link, count);
                      }}
                    />
                  </label>
                  {reference.loaded && recommendation && <p>{t('seedbed.survivalSuggestion', recommendation)}</p>}
                  {editable && !row.sowingBatchId && currentLink?.sowCount !== undefined && (
                    <Button type="button" width="auto" variant="secondary" onClick={() => overrideSowingCount(link)}>
                      {t('seedbed.useSuggestedQuantity')}
                    </Button>
                  )}
                </div>
              );
            }),
          )}
        {row.sowingBatchId &&
          row.seedbedPlan
            ?.filter((line) => !line.sources.length)
            .map((line) => (
              <label key={line.plant.id} className="block text-sm">
                {t('timeline.sowingSeedQuantity')}
                <input
                  type="number"
                  min={1}
                  max={2147483647}
                  step={1}
                  inputMode="numeric"
                  className={field}
                  value={line.buffer}
                  onChange={(event) => {
                    const count = Number(event.target.value);
                    if (Number.isSafeInteger(count) && count >= 1 && count <= 2147483647)
                      changeRow(row.id, { seedbedPlan: [{ ...line, planned: count, buffer: count }] });
                  }}
                />
              </label>
            ))}
        {amendmentScope && (
          <PreparationAmendments
            key={`${row.bedId}:${row.areaId ?? ''}`}
            scope={amendmentScope}
            transplants={amendmentTransplants}
            through={row.plannedDate && row.plannedDate < today ? row.plannedDate : today}
            catalogue={amendmentCatalogue}
            reference={reference}
            history={amendmentHistory}
            items={row.workItems ?? []}
            onChange={(workItems) => changeRow(row.id, { workItems })}
          />
        )}
        <details className="text-sm">
          <summary className="min-h-11 cursor-pointer content-center">{t('timeline.activityDetails')}</summary>
          <div className="space-y-3">
            <label className="block">
              {t('timeline.title')}
              <input
                required
                maxLength={120}
                className={field}
                value={row.title}
                onChange={(event) => changeRow(row.id, { title: event.target.value })}
              />
            </label>
            <label className="block">
              {t('timeline.notes')}
              <textarea
                rows={2}
                maxLength={2000}
                className={field}
                value={row.notes}
                onChange={(event) => changeRow(row.id, { notes: event.target.value })}
              />
            </label>
            {seedbed ? (
              <SeedbedPlanPreview type={seedbed} lines={row.seedbedPlan ?? []} />
            ) : (
              <TaskWorkFields
                work={{ workRecap: row.workRecap ?? '', workItems: row.workItems ?? [] }}
                pending={pending}
                recapId={`activity-recap-${row.id}`}
                onChange={(work) => changeRow(row.id, work)}
                onGenerate={() => {
                  const work = row.greenManureCut
                    ? greenManureCutWork(row.greenManureCut.profile, t)
                    : workFor(activity);
                  changeRow(row.id, retainAmendmentTodos(work, row.workItems ?? []));
                }}
              />
            )}
            {canRemoveCrops && (
              <div className="inline-block">
                <Button type="button" variant="danger" onClick={() => stageRemoval(row, true)}>
                  {t('timeline.removeSowingCropsFromDraft')}
                </Button>
              </div>
            )}
          </div>
        </details>
        {row.cutParentId && <p className="text-sm">{t('greenManure.scheduleSowingFirst')}</p>}
        {!row.cutParentId && waitingForSowing && <p className="text-sm">{t('greenManure.waitForSowing')}</p>}
        <div className="flex flex-wrap justify-end gap-2">
          <Button
            type="button"
            width="auto"
            disabled={needsDraftSave || !!row.cutParentId}
            onClick={() => void schedule([row])}
          >
            {t('timeline.scheduleOne')}
          </Button>
          <Button
            type="button"
            width="auto"
            variant="secondary"
            disabled={needsDraftSave || waitingForSowing}
            onClick={() => recordRow(row)}
          >
            {t('timeline.done')}
          </Button>
          <Button
            type="button"
            width="auto"
            variant="danger"
            onClick={() => {
              if (row.cutParentId) changeRow(row.cutParentId, { greenManureDraft: undefined });
              else stageRemoval(row, false, !!row.sowingBatchId);
            }}
          >
            {t('timeline.activityRemove')}
          </Button>
        </div>
      </fieldset>
    );
  }

  const calendarEntries = planItems
    .filter((item) => {
      const card = cardForItem.get(item.id);
      if (card && item.kind === 'draft' && item.row.plannedDate && !positionPlans.get(item.id)?.batch.positions.length)
        return false;
      if (!card || item.kind !== 'draft' || item.row.plannedDate || item.row.transplantBatch?.positions.length)
        return true;
      return (
        !!positionPlans.get(item.id)?.available.length &&
        card.items.find(
          (member) => member.kind === 'draft' && !member.row.plannedDate && !member.row.transplantBatch,
        ) === item
      );
    })
    .map((item) =>
      calendarEntry(
        item,
        garden,
        review.base,
        t,
        item.kind === 'draft' && !cardForItem.has(item.id) && !isPreparationActivity(item.row.activityType)
          ? timingFor(item.row)?.suggestedDay
          : undefined,
      ),
    );
  const groupedItems = [
    ...new Map(
      planItems.map((item) => {
        const card = cardForItem.get(item.id) ?? sowingCardForItem.get(item.id);
        return [card?.id ?? item.id, card ?? item] as const;
      }),
    ).values(),
  ];
  const visibleItems = groupedItems.filter((item) =>
    item.kind === 'transplant-card' || item.kind === 'sowing-card'
      ? item.items.some((member) => member.kind !== 'draft' || visibleIds.has(member.id))
      : item.kind !== 'draft' || visibleIds.has(item.id),
  );
  function groupedStatus(item: (typeof groupedItems)[number]) {
    if (item.kind === 'sowing-card')
      return item.items.some((row) => row.kind === 'draft') ? 'remaining' : committedGroupStatus(item.items);
    if (item.kind !== 'transplant-card') return itemStatus(item);
    if (
      item.items.some(
        (member) =>
          member.kind === 'draft' &&
          (member.row.transplantBatch?.positions.length || positionPlans.get(member.id)?.available.length),
      )
    )
      return 'remaining';
    return committedGroupStatus(item.items);
  }
  return (
    <>
      <form
        data-timeline-form
        noValidate
        ref={form}
        onSubmit={(event) => {
          event.preventDefault();
          void schedule(scheduleRows, true);
        }}
        className="space-y-4"
      >
        {showHeading && <h3 className="font-semibold">{t('timeline.plan')}</h3>}
        {hasRemovals && (
          <PlantingRemovalReview
            id={removalReviewId}
            removals={stagedRemovals.map(({ row, removeCrops, positionsOnly }) => ({
              ...row,
              removeCrops,
              seedbedPlan: positionsOnly ? undefined : row.seedbedPlan,
            }))}
            pending={pending}
            onUndo={undoRemoval}
            onSave={() => void savePlan()}
          />
        )}
        {error && (hasRemovals || refreshContext) && (
          <p role="alert" className="text-sm text-red-700 dark:text-red-400">
            {error}
          </p>
        )}
        {saved && !refreshContext && !hasRemovals && (
          <p role="status" className="text-sm">
            {t('timeline.sowingRemovalSaved')}
          </p>
        )}
        {activityStatus && (
          <p role="status" className="text-sm">
            {activityStatus}
          </p>
        )}
        {unplannedTitle && (
          <p role="status" className="text-sm">
            {t('timeline.activityUnplanned', { activity: unplannedTitle })}
          </p>
        )}
        {refreshContext && (
          <div className="inline-block">
            <Button
              type="button"
              variant="secondary"
              disabled={pending}
              onClick={() => {
                setPending(true);
                void refreshSavedPlan(refreshContext).finally(() => setPending(false));
              }}
            >
              {t('timeline.refresh')}
            </Button>
          </div>
        )}
        {reviewRefreshNeeded && (
          <Button
            type="button"
            width="auto"
            variant="secondary"
            disabled={pending}
            onClick={() => {
              setError('');
              setPending(true);
              void refreshAfterRecording().finally(() => setPending(false));
            }}
          >
            {t('timeline.refresh')}
          </Button>
        )}
        <div className={plannerColumns}>
          <DraftCalendar today={today} entries={calendarEntries} onActivity={(id) => revealActivity(id)} />
          <div className="min-w-0 space-y-4" data-draft-activity-list>
            {!visibleRows.length && (
              <p className="text-sm">{t(staleFocus ? 'planning.staleActivity' : 'timeline.activityNoneSelected')}</p>
            )}
            {reference.error &&
              editableRows.some(
                (row) => row.activityType === 'seedbed_sowing' || plantingActivity(rowActivity(row)),
              ) && (
                <div className="space-y-2">
                  <p role="status" className="text-sm">
                    {t('suggestions.referencesFailed')}
                  </p>
                  <Button type="button" variant="secondary" onClick={reference.retry}>
                    {t('suggestions.retry')}
                  </Button>
                </div>
              )}
            <DraftActivityGroups
              items={visibleItems}
              countItems={groupedItems}
              activityFor={(item) =>
                item.kind === 'transplant-card' || item.kind === 'sowing-card' ? item.row : itemActivity(item)
              }
              statusFor={groupedStatus}
              cropFor={(item) =>
                item.kind === 'transplant-card' || item.kind === 'sowing-card'
                  ? item.items.map((member) => companionCrop(itemActivity(member))).find(Boolean)
                  : companionCrop(itemActivity(item))
              }
              garden={garden}
              base={review.base}
              initiallyOpenBed={initiallyOpenBed}
              render={(item) =>
                item.kind === 'transplant-card' ? (
                  renderTransplantCard(item)
                ) : item.kind === 'sowing-card' ? (
                  renderSowingCard(item)
                ) : (
                  <DraftActivityDisclosure
                    title={item.row.title}
                    summary={
                      item.kind === 'draft'
                        ? item.row.plannedDate || t('timeline.calendarUndated')
                        : `${item.row.completedDate ?? item.row.date} · ${t(item.kind === 'scheduled' ? 'timeline.activityScheduled' : item.kind === 'completed' ? 'timeline.completed' : 'timeline.cancelled')}`
                    }
                  >
                    {renderPlanItem(item)}
                  </DraftActivityDisclosure>
                )
              }
            />
            {error && !hasRemovals && !refreshContext && (
              <p role="alert" className="text-sm text-red-700 dark:text-red-400">
                {error}
              </p>
            )}
            <div data-phone-form-actions className="flex flex-wrap gap-2">
              {!activityFocus && (
                <Button
                  type="button"
                  variant="secondary"
                  disabled={disabled}
                  onClick={() => {
                    setSaved(false);
                    const row = newRow({ type: 'other', bedId }, false);
                    activityFocusAfterUpdate.current = row.id;
                    setRows((current) => [...current, row]);
                  }}
                >
                  {t('timeline.activityAdd')}
                </Button>
              )}
              {(edited || seedbedEdited) && !hasRemovals && (
                <Button type="button" variant="secondary" disabled={disabled} onClick={() => void savePlan()}>
                  {t('timeline.saveDraftChanges')}
                </Button>
              )}
              <Button
                type="submit"
                disabled={!scheduleRows.length || disabled || needsDraftSave || unsavedCalendarEdit}
              >
                {t('timeline.activitySchedule')}
              </Button>
              <Button
                type="button"
                variant="secondary"
                disabled={disabled}
                onClick={() => {
                  const section = seedbedSection.current;
                  if (!section) return;
                  section.open = true;
                  section.querySelector<HTMLElement>('summary')?.focus();
                }}
              >
                {t('timeline.seedbedPlanning')}
              </Button>
              <Button type="button" variant="danger" disabled={pending} onClick={onClose}>
                {t('timeline.cancel')}
              </Button>
            </div>
          </div>
        </div>
      </form>
      <details ref={seedbedSection} className="mt-4 rounded-xl border border-stone-200 dark:border-stone-700">
        <summary className="min-h-11 cursor-pointer content-center px-3 text-sm font-semibold">
          {t('timeline.seedbedPlanning')}
        </summary>
        <SeedbedPage
          draft={garden}
          references={reference.references}
          location={garden.location}
          userId={userId}
          disabled={disabled}
          onSave={(plant, count) => savePlan(setManualSowing(garden.seedbed ?? emptySeedbed, plant, count))}
        />
      </details>
      {recording && (
        <TimelineDialog
          action="done"
          garden={garden}
          task={recording.task}
          pastCompletion
          date={today}
          title={recording.task.title}
          notes={recording.task.notes}
          onClose={() => setRecording(undefined)}
          onSubmit={(_taskDetails, details, _task, actual, actualProductAmount) =>
            completeActivity(details, actual, actualProductAmount)
          }
        />
      )}
    </>
  );
}
