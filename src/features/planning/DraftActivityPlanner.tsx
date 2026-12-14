import { useEffect, useId, useMemo, useRef, useState } from 'react';

import { isPreparationActivity } from '@/domain/activities/activityTitle';
import {
  activityKey,
  activitySuggestions,
  draftActivityBed,
  matchesActivityScope,
  orderDraftActivities,
  orderSeedbedBeforeTransplants,
  scopeAreas,
  scopedSeedbed,
} from '@/domain/activities/draftActivityPlan';
import type { ActivityReview, RelatedActivity, Suggestion } from '@/domain/activities/draftActivityPlan';
import { plantingActivity } from '@/domain/activities/draftActivityTiming';
import { documentOf, sameDocument } from '@/domain/activities/gardenTimeline';
import type { DraftSource, GardenDraft, PlannedTask } from '@/domain/activities/gardenTimeline';
import { greenManureArea, greenManureCutWork } from '@/domain/activities/greenManurePlan';
import {
  calendarItems,
  groupedPlanItems,
  groupStatus,
  sowingCardsByItem,
  transplantCardsByItem,
  visibleGroups,
} from '@/domain/activities/planCards';
import { rowProblem, rowsEdited, scheduleRowOf, transplantEditsPending } from '@/domain/activities/planChecks';
import {
  companionCrop,
  draftRowKey,
  editableSavedRows,
  isPositionSuggestion,
  itemActivity,
  manualDraftRows,
  relatedActivity,
  reservationForTask,
  rowActivity,
  savedRow,
  scopedRowSeedbed,
  sowingCrop,
  sowingDestinations,
  storedProposal,
} from '@/domain/activities/plannerRows';
import type { PlannerRow, SavedPlanRow } from '@/domain/activities/plannerRows';
import { bufferedSowing, gardenWithSeedbedChanges, seedbedProjection } from '@/domain/activities/plannerSeedbed';
import type { SeedbedChange } from '@/domain/activities/plannerSeedbed';
import { rowsReadyToSchedule, transplantPositionPlans } from '@/domain/activities/planPositions';
import { listedPlan, reviewedWork, sowingDate } from '@/domain/activities/planReview';
import { newPlannerRow, pairedCut, rowWork, withDraftDetails } from '@/domain/activities/planRowFactory';
import type { PlanContext } from '@/domain/activities/planRowFactory';
import { planTimings } from '@/domain/activities/planTiming';
import {
  outdoorPlantings,
  seedbedSowings,
  sowingWindowsOf,
  timedTransplant,
  transplantOptionsIn,
  transplantSupplyPlans,
} from '@/domain/activities/planTransplants';
import { preparationAmendmentScope } from '@/domain/activities/preparationAmendments';
import { removeDraftPlanting } from '@/domain/activities/removeDraftPlanting';
import { homeGrownCount, transplantBatchLines } from '@/domain/activities/transplantPositions';
import type { TransplantSupply } from '@/domain/activities/transplantReadiness';
import { undoDraftActivityChanges } from '@/domain/activities/undoDraftActivityChanges';
import type { ActivityType } from '@/domain/activities/workModel';
import { MAX_TITLE_LENGTH } from '@/domain/fieldLimits';
import { validateGarden } from '@/domain/gardens/gardenDocument';
import { plantSelectionKey } from '@/domain/layout/plantingPlan';
import { dayKey } from '@/domain/records/gardenHistory';
import type { GardenEventDetails } from '@/domain/records/gardenHistory';
import { bufferedSowingPlan, isSeedbedPlanType, transplantCandidates } from '@/domain/seedbed/recordedSeedbed';
import type { SeedbedActual, SeedbedEvent, SeedbedPlanLine } from '@/domain/seedbed/recordedSeedbed';
import { emptySeedbed, seedbedLinkKey, setEstablishment, setManualSowing } from '@/domain/seedbed/seedbed';
import type { DraftSeedbed, SeedbedLink } from '@/domain/seedbed/seedbed';
import { TimelineDialog } from '@/features/actual-state/TimelineDialog';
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
} from '@/features/actual-state/timelineRepository';
import { usePlanningReferences } from '@/features/advice/usePlanningReferences';
import { useCatalogueText } from '@/features/catalogue/localization/CatalogueTranslationsProvider';
import { useGroundCatalogue } from '@/features/catalogue/products/groundRepository';
import { SeedbedPage } from '@/features/seedbed/SeedbedPage';
import { storageErrorText } from '@/shared/errors/gardenErrors';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { useFormLeave } from '@/shared/navigation/WorkspaceNavigation';
import { Button } from '@/shared/ui/Button';
import { ErrorText } from '@/shared/ui/ErrorText';

import { DraftActivityDisclosure, DraftActivityGroups, focusDraftActivity } from './DraftActivityGroups';
import { DraftCalendar } from './DraftCalendar';
import { readDraftPlan, writeDraftPlan } from './draftPlanStorage';
import { planCalendarEntry } from './planCalendarEntry';
import { planColumns } from './planColumns';
import { PlanItemCard } from './PlanItemCard';
import { PlannerContext } from './plannerContext';
import type { Planner, ScheduledTransplantEdit } from './plannerContext';
import { PlantingRemovalReview } from './PlantingRemovalReview';
import { useAmendmentHistory } from './PreparationAmendmentFields';
import { RecordedPlan } from './RecordedPlan';
import { SowingCard } from './SowingCard';
import { TransplantCard } from './TransplantCard';
import type { TransplantDay } from './TransplantDateCard';

type Props = {
  source: DraftSource;
  userId: string;
  activityFocus?: string;
  seedbedEvents?: readonly SeedbedEvent[];
  bedId?: string;
  manualTitle?: string;
  manualDate?: string;
  showHeading?: boolean;
  onClose: () => void;
  onDraftChanged: (draft: GardenDraft) => void;
  onUnplanned: (id: string) => void;
  onSaved: (tasks: readonly PlannedTask[], close: boolean) => void;
};

type Removal = { row: PlannerRow; removeCrops: boolean; positionsOnly?: boolean };
type ReviewContext = { source: DraftSource; review: ActivityReview; proposals: readonly Suggestion[] };
type RefreshContext = {
  source: DraftSource;
  keepSowings: boolean;
  removedKeys: ReadonlySet<string>;
  editedRows: readonly PlannerRow[];
};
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
  const establishmentFocus = useRef<Pick<PlannerRow, 'bedId' | 'areaId'> | undefined>(undefined);
  const savedSeedbedLinks = useMemo(
    () => new Map(source.garden.seedbed?.links.map((link) => [seedbedLinkKey(link), link])),
    [source.garden.seedbed],
  );
  const garden = useMemo(
    () => gardenWithSeedbedChanges(source.garden, savedSeedbedLinks, seedbedChanges),
    [source.garden, savedSeedbedLinks, seedbedChanges],
  );
  const seedbedEdited = garden !== source.garden;
  const [activityFocus, setActivityFocus] = useState(initialFocus);
  const display = useCatalogueText();
  const reference = usePlanningReferences(userId);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [stagedRemovals, setStagedRemovals] = useState<readonly Removal[]>([]);
  const [refreshContext, setRefreshContext] = useState<RefreshContext>();
  const [saved, setSaved] = useState(false);
  const [unplannedTitle, setUnplannedTitle] = useState('');
  const [invalidRows, setInvalidRows] = useState<ReadonlySet<string>>(new Set());
  const [activityStatus, setActivityStatus] = useState('');
  const [recording, setRecording] = useState<{ row?: PlannerRow; task: PlannedTask }>();
  const [reviewRefreshNeeded, setReviewRefreshNeeded] = useState(false);
  const [sowingSelections, setSowingSelections] = useState<Record<string, Record<string, string>>>({});
  const request = useRef<{ key: string; id: string } | undefined>(undefined);
  const saving = useRef(false);
  const activityFocusAfterUpdate = useRef<string>(undefined);
  const removalReviewId = useId();

  function workFor(suggestion: Suggestion, current: PlanContext = context) {
    return rowWork(suggestion, current, { t, locale, display });
  }
  function newRow(suggestion: Suggestion, options: { automatic: boolean }, current: PlanContext = context) {
    return newPlannerRow(suggestion, options, current, { t, locale, display });
  }
  const focusedProposals = activityFocus ? proposals.filter((row) => activityKey(row) === activityFocus) : proposals;
  const [initialRows, setInitialRows] = useState(() => {
    const cached = editableSavedRows(readDraftPlan(userId, source), review);
    const manual = activityFocus ? [] : manualDraftRows(cached, source);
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
      const row = newRow(proposal, { automatic: true });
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
    const activity = newRow({ type: 'other', bedId }, { automatic: false });
    return [
      ...generated,
      { ...activity, title: manualTitle?.slice(0, MAX_TITLE_LENGTH) ?? activity.title, plannedDate: manualDate ?? '' },
    ];
  });
  const [rows, setRows] = useState(initialRows);
  useEffect(() => {
    if (initialFocus && initialRows[0]) openPlannerActivity(initialRows[0].id);
  }, []);
  const [overviewDefaults, setOverviewDefaults] = useState(
    () =>
      new Map(
        activityFocus
          ? proposals.map((proposal) => [activityKey(proposal), newRow(proposal, { automatic: true })])
          : [],
      ),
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
  const work = reviewedWork(review, source.version);
  const { relatedById, related, completed } = work;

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
        ...manualDraftRows(cached, source).filter((row) => !editedIds.has(row.id)),
      ]
    : [];
  const sowingProposals = useMemo(
    () =>
      (seedbedChanges.size ? activitySuggestions(garden, review) : proposals).filter(
        (proposal) => proposal.type === 'seedbed_sowing',
      ),
    [garden, review, proposals, seedbedChanges.size],
  );
  const projectSeedbed = seedbedProjection(garden, seedbedChanges, sowingProposals, [...rows, ...overviewRows]);
  const seedbedLinks = new Map(garden.seedbed?.links.map((link) => [seedbedLinkKey(link), link]));
  const applySowingBuffer = (row: PlannerRow) => bufferedSowing(row, seedbedLinks, reference.references);
  const editableRows = rows.flatMap(projectSeedbed).map(applySowingBuffer);
  const hiddenRows = overviewRows.flatMap(projectSeedbed).map(applySowingBuffer);
  const baseRows = [...editableRows, ...hiddenRows];
  const positionPlans = transplantPositionPlans(baseRows, garden, review);
  const withCut = (row: PlannerRow) => [row, ...pairedCut(row, context, { t, locale, display })];
  const visibleRows = editableRows.flatMap(withCut);
  const allRows = [...visibleRows, ...hiddenRows.flatMap(withCut)];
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
  const { cancelledCuts, planItems } = listedPlan(review, source.version, work, allRows);

  const sowingCardForItem = sowingCardsByItem(planItems);
  const cardForItem = transplantCardsByItem(planItems, positionPlans);
  const scheduleRows = rowsReadyToSchedule(visibleRows, positionPlans);
  const transplantOptions = useMemo(() => transplantCandidates(garden.beds), [garden.beds]);
  const transplantOptionsByLink = new Map(
    transplantOptions.map((line) => [
      seedbedLinkKey({ ...line.sources[0], cropKey: plantSelectionKey(line.plant) }),
      line,
    ]),
  );
  const scopedTransplantOptions = (scope: Suggestion) => transplantOptionsIn(transplantOptions, scope);
  const manualTransplants = new Set(
    baseRows.filter((row) => row.activityType === 'transplant' && !row.suggestion).map((row) => row.id),
  );
  const transplantTimingActivity = (row: PlannerRow) =>
    timedTransplant(row, positionPlans.get(row.id)?.batch, manualTransplants.has(row.id), transplantOptions);
  const outdoor = outdoorPlantings(baseRows, [...related, ...completed], transplantTimingActivity);
  const amendmentTransplants = outdoor.flatMap(({ activity }) =>
    activity.type === 'transplant' && !('status' in activity && activity.status === 'completed') ? [activity] : [],
  );

  const sowings = seedbedSowings(baseRows, [...related, ...completed]);
  const editableSowings = new Map(
    baseRows.filter((row) => row.activityType === 'seedbed_sowing').map((row) => [row.id, row]),
  );
  const hiddenSowingIds = new Set(
    hiddenRows.filter((row) => row.activityType === 'seedbed_sowing').map((row) => row.id),
  );
  const visibleSowings = sowings.filter((sowing) => !hiddenSowingIds.has(sowing.id));
  const hiddenSowings = sowings.filter((sowing) => hiddenSowingIds.has(sowing.id));
  function usesDraftSeedbed(batch: TransplantSupply) {
    const { destination, plant } = batch;
    const link = destination && seedbedLinks.get(seedbedLinkKey({ ...destination, cropKey: plantSelectionKey(plant) }));
    return !!link && !link.transplantOnly;
  }

  const transplantPlans = transplantSupplyPlans(outdoor, {
    options: transplantOptions,
    selections: sowingSelections,
    visibleSowings,
    hiddenSowings,
    references: reference.references,
    loaded: reference.loaded,
  });
  const sowingWindows = sowingWindowsOf(transplantPlans);
  const { windowsBySowing } = sowingWindows;

  function sowingDateForCut(id?: string) {
    return sowingDate(id, relatedById, baseRows);
  }
  const timingFor = planTimings({
    garden,
    today,
    references: reference.references,
    loaded: reference.loaded,
    rows: baseRows,
    outdoor,
    windows: sowingWindows,
    timedActivity: transplantTimingActivity,
    sowingDate: sowingDateForCut,
  });

  function overrideSowingCount(link: SeedbedLink, sowCount?: number) {
    const key = seedbedLinkKey(link);
    setSeedbedChanges((current) => {
      const change = current.get(key);
      return new Map(current).set(key, {
        ...(change ?? { countOnly: true }),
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

  // A suggested row stays, without its date and positions; a row added for this day goes.
  function clearTransplantDay(row: PlannerRow) {
    if (row.suggestion) {
      changeRow(row.id, { plannedDate: '', transplantBatch: undefined });
      return;
    }
    setRows((current) => current.filter((value) => value.id !== row.id));
    if (initialRows.some((value) => value.id === row.id) || hiddenRows.some((value) => value.id === row.id))
      setRemovedLocalBatches((current) => new Set([...current, draftRowKey(savedRow(row))]));
    setSaved(false);
  }
  const addRow = (row: PlannerRow) => setRows((current) => [...current, row]);
  function changeRow(id: string, change: Partial<PlannerRow>) {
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
    const fillDate = (row: PlannerRow) =>
      row.id === id && date && !row.plannedDate ? { ...row, plannedDate: date } : row;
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

  function changeScope(row: PlannerRow, type: ActivityType, nextBedId: string, areaId?: string) {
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
      { automatic: false },
    );
    if (draftActivityBed(rowActivity(row)) !== draftActivityBed(rowActivity(next)))
      activityFocusAfterUpdate.current = row.id;
    changeRow(row.id, { ...next, id: row.id, plannedDate: row.plannedDate, notes: row.notes });
  }

  function releaseManualTransplant(id: string) {
    setSeedbedChanges((current) => new Map([...current].filter(([, change]) => change.manualTransplantId !== id)));
  }

  function chooseManualTransplant(
    row: PlannerRow,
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
        else if (!next.has(key) && !savedSeedbedLinks.has(key)) next.set(key, { link, manualTransplantId: row.id });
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
      { automatic: false },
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

  function stageRemoval(
    row: PlannerRow,
    { removeCrops = false, positionsOnly = false }: { removeCrops?: boolean; positionsOnly?: boolean } = {},
  ) {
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

  function persistPlan(
    nextSource: DraftSource,
    nextRows: readonly PlannerRow[],
    focus?: string,
    removedKeys?: ReadonlySet<string>,
  ) {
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
    const bySuggestion = (items: readonly PlannerRow[]) =>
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
    function updatedRow(row: PlannerRow, proposal: Suggestion): PlannerRow {
      return row.suggestion && activityKey(row.suggestion) === activityKey(proposal)
        ? row
        : { ...row, suggestion: proposal, seedbedPlan: proposal.seedbedPlan };
    }
    const newTransplantScopes = new Set(
      [...seedbedChanges].flatMap(([key, { link, countOnly, manualTransplantId }]) =>
        (countOnly || manualTransplantId) && !savedSeedbedLinks.has(key)
          ? [JSON.stringify([link.bedId, link.areaId])]
          : [],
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
      const baseline = previousDefault
        ? updatedRow(previousDefault, proposal)
        : newRow(proposal, { automatic: true }, nextContext);
      return {
        baseline,
        previous,
        crop: sowingCrop(proposal),
        row: previous ? updatedRow(previous, proposal) : stored ? withDraftDetails(baseline, stored) : baseline,
      };
    });
    const manualInputs = new Map(
      (activityFocus ? manualDraftRows(cached, nextContext.source) : []).map((row) => [row.id, row]),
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
      setError(storageErrorText(failure, t));
      return false;
    } finally {
      saving.current = false;
      setPending(false);
    }
  }

  function rowPayload(row: PlannerRow, batchIds?: ReadonlySet<string>) {
    return scheduleRowOf(row, positionPlans.get(row.id), batchIds);
  }

  function invalidActivity(
    row: PlannerRow,
    batchIds: ReadonlySet<string>,
    { record = false }: { record?: boolean } = {},
  ) {
    return rowProblem(row, {
      gardenId: garden.id,
      referencesLoaded: reference.loaded,
      positionPlan: positionPlans.get(row.id),
      batchIds,
      relatedById,
      sowingDate: sowingDateForCut,
      record,
    });
  }

  function reportRowProblem(row: PlannerRow, message: string) {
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

  function adoptTasks(selected: readonly PlannerRow[], tasks: readonly PlannedTask[], { close }: { close: boolean }) {
    const committed = new Map(selected.map((row, index) => [row.id, tasks[index]]));
    const updated = tasks.map(relatedActivity);
    const updatedIds = new Set(updated.map((task) => task.id));
    const nextReview = {
      ...review,
      related: [...review.related.filter((row) => !updatedIds.has(row.id)), ...updated],
      transplantReservations: [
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

  function missingPositionRows(current: readonly PlannerRow[], next: ReviewContext) {
    const active = new Set(current.flatMap((row) => (row.suggestion ? [activityKey(row.suggestion)] : [])));
    return next.proposals
      .filter(
        (proposal) =>
          isPositionSuggestion(proposal) &&
          !active.has(activityKey(proposal)) &&
          (!activityFocus || activityFocus === activityKey(proposal)),
      )
      .map((proposal) => newRow(proposal, { automatic: true }, next));
  }

  async function schedule(selected: readonly PlannerRow[], { close = false }: { close?: boolean } = {}) {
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
      adoptTasks(ordered, scheduled, { close });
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
      const reviewedRows = (current: readonly PlannerRow[]) =>
        current.flatMap((row) => {
          if (!row.suggestion) return [row];
          const suggestion = reviewedProposals.get(activityKey(row.suggestion));
          return suggestion ? [{ ...row, suggestion, seedbedPlan: suggestion.seedbedPlan }] : [];
        });
      const matched = new Set(reviewedProposals.values());
      const added = next.proposals
        .filter((proposal) => !matched.has(proposal))
        .map((proposal) => newRow(proposal, { automatic: true }, next));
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
      const merge = (current: readonly PlannerRow[]) => {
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

  function recordRow(row: PlannerRow) {
    if (saving.current || disabled || needsDraftSave) return;
    const problem = invalidActivity({ ...row, plannedDate: today }, new Set(), { record: true });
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

  async function completeActivity(
    details: GardenEventDetails,
    actual?: readonly SeedbedActual[],
    actualProductAmount?: number,
  ) {
    if (!recording || saving.current || needsDraftSave) return;
    const { row, task } = recording;
    if (row) {
      const problem = invalidActivity({ ...row, plannedDate: details.date }, new Set(), { record: true });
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
      adoptTasks(row ? [row] : [], [completedTask], { close: false });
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
        transplantReservations: review.transplantReservations.filter((row) => row.id !== task.id),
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
              if (proposal)
                return [newRow({ ...proposal, transplantCropKey: cropKey }, { automatic: true }, nextContext)];
              const seedbedPlan = scopedSeedbed(savedGarden, 'transplant', activity).filter(
                (line) => plantSelectionKey(line.plant) === cropKey,
              );
              return seedbedPlan.length
                ? [newRow({ ...activity, seedbedPlan }, { automatic: false }, nextContext)]
                : [];
            })
          : [];
      const restoredCut =
        suggestion && greenManureArea(garden, suggestion)
          ? [...rows, ...savedRows].find((row) => row.greenManureCut?.sowingId === task.id)
          : undefined;
      const restored: PlannerRow = {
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
      setError(storageErrorText(failure, t));
    } finally {
      saving.current = false;
      setPending(false);
    }
  }

  const edited = rowsEdited(editableRows, initialRows) || removedLocalBatches.size > 0;
  const unsavedCalendarEdit = transplantEditsPending(Object.values(scheduledEdits));
  const saveUnavailable = refreshContext
    ? t('timeline.sowingRemovalRefreshFailed')
    : reviewRefreshNeeded
      ? t('timeline.activityReviewRefreshFailed')
      : unsavedCalendarEdit
        ? t('timeline.transplantEditLeaveHelp')
        : undefined;
  const form = useFormLeave({
    dirty: edited || needsDraftSave || pending || unsavedCalendarEdit,
    pending,
    submit: () => savePlan(),
    discard: onClose,
    saveUnavailable,
    validateForm: false,
    help: t(hasRemovals ? 'timeline.draftPlanRemovalLeaveHelp' : 'timeline.draftPlanLeaveHelp'),
  });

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
      adoptTasks([], [saved], { close: false });
    } catch (problem) {
      setError(storageErrorText(timelineError(problem), t));
    } finally {
      saving.current = false;
      setPending(false);
    }
  }

  function newDatedSowing(line: SeedbedPlanLine, date = ''): PlannerRow {
    const row = newRow({ type: 'seedbed_sowing', seedbedPlan: [line] }, { automatic: false });
    return { ...row, sowingBatchId: row.id, plannedDate: date };
  }

  function showNewSowing(row: PlannerRow) {
    activityFocusAfterUpdate.current = row.id;
    setSaved(false);
    setRows((current) => [...current, row]);
  }

  async function linkSowing(entry: TransplantDay, sowingId?: string, newSowing?: PlannerRow) {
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
      adoptTasks([], [updated], { close: false });
      if (newSowing) showNewSowing(newSowing);
    } catch (problem) {
      setError(storageErrorText(timelineError(problem), t));
    } finally {
      saving.current = false;
      setPending(false);
    }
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

  const calendarEntries = calendarItems(planItems, cardForItem, positionPlans).map((item) =>
    planCalendarEntry(
      item,
      garden,
      review.base,
      t,
      item.kind === 'draft' && !cardForItem.has(item.id) && !isPreparationActivity(item.row.activityType)
        ? timingFor(item.row)?.suggestedDay
        : undefined,
    ),
  );
  const groupedItems = groupedPlanItems(planItems, { transplants: cardForItem, sowings: sowingCardForItem });
  const visibleItems = visibleGroups(groupedItems, visibleIds);
  const planner: Planner = {
    source,
    review,
    garden,
    today,
    seedbedEvents,
    reference,
    amendmentCatalogue,
    amendmentHistory,
    disabled,
    pending,
    hasRemovals,
    needsDraftSave,
    baseRows,
    visibleIds,
    invalidRows,
    related,
    relatedById,
    completed,
    cancelledCuts,
    amendmentScopes,
    amendmentTransplants,
    timingFor,
    workFor,
    newRow,
    sowingDateForCut,
    sowings,
    editableSowings,
    seedbedLinks,
    transplantOptionsByLink,
    positionPlans,
    transplantPlans,
    manualTransplants,
    windowsBySowing,
    usesDraftSeedbed,
    scopedTransplantOptions,
    transplantTimingActivity,
    newDatedSowing,
    activeSowings,
    setActiveSowings,
    transplantDays,
    setTransplantDays,
    scheduledEdits,
    setScheduledEdits,
    setSowingSelections,
    setError,
    changeRow,
    addRow,
    clearTransplantDay,
    changeScope,
    chooseEstablishment,
    chooseManualTransplant,
    stageRemoval,
    overrideSowingCount,
    planCutAgain,
    revealActivity,
    showNewSowing,
    linkSowing,
    schedule,
    recordRow,
    recordScheduled,
    unplan,
    beginScheduledEdit,
    clearScheduledEdit,
    saveScheduledEdit,
  };
  return (
    <PlannerContext value={planner}>
      <form
        data-timeline-form
        noValidate
        ref={form}
        onSubmit={(event) => {
          event.preventDefault();
          void schedule(scheduleRows, { close: true });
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
        {error && (hasRemovals || refreshContext) && <ErrorText role="alert">{error}</ErrorText>}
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
        <div className={planColumns}>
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
              statusFor={(item) => groupStatus(item, positionPlans)}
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
                  <TransplantCard card={item} />
                ) : item.kind === 'sowing-card' ? (
                  <SowingCard card={item} />
                ) : (
                  <DraftActivityDisclosure
                    title={item.row.title}
                    summary={
                      item.kind === 'draft'
                        ? item.row.plannedDate || t('timeline.calendarUndated')
                        : `${item.row.completedDate ?? item.row.date} · ${t(item.kind === 'scheduled' ? 'timeline.activityScheduled' : item.kind === 'completed' ? 'timeline.completed' : 'timeline.cancelled')}`
                    }
                  >
                    <PlanItemCard item={item} />
                  </DraftActivityDisclosure>
                )
              }
            />
            {error && !hasRemovals && !refreshContext && <ErrorText role="alert">{error}</ErrorText>}
            <div data-phone-form-actions className="flex flex-wrap gap-2">
              {!activityFocus && (
                <Button
                  type="button"
                  variant="secondary"
                  disabled={disabled}
                  onClick={() => {
                    setSaved(false);
                    const row = newRow({ type: 'other', bedId }, { automatic: false });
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
    </PlannerContext>
  );
}
