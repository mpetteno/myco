import { useEffect, useId, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { useI18n } from '../../shared/i18n/I18nProvider';
import { useFormLeave } from '../../shared/navigation/WorkspaceNavigation';
import { Button } from '../../shared/ui/Button';
import { Select } from '../../shared/ui/SelectField';
import { useCatalogueText } from '../catalogue-localization/CatalogueTranslationsProvider';
import { validateGarden } from '../gardens/gardenDocument';
import { dayKey, parseDay } from '../history/gardenHistory';
import { plantLabel, plantSelectionKey } from '../planting/plantingPlan';
import { isSeedbedPlanType } from '../seedbed/recordedSeedbed';
import { SeedbedPlanPreview } from '../seedbed/SeedbedActivityFields';
import type { SeedbedEvent } from '../seedbed/recordedSeedbed';
import { recommendActivityTiming } from '../suggestions/activityTiming';
import { usePlanningReferences } from '../suggestions/usePlanningReferences';
import { ActivityDateAdvice, ActivityReadiness } from './ActivityTimingAdvice';
import { TransplantSowingAdvice } from './TransplantSowingAdvice';
import { SowingWindowAdvice } from './SowingWindowAdvice';
import { SowingTransplantAdvice } from './SowingTransplantAdvice';
import { PlantingRemovalReview } from './PlantingRemovalReview';
import { activityPlants, draftActivityTiming, plantingActivity } from './draftActivityTiming';
import { combineReadiness, seedbedDestinationKey, sowingWindowsForTransplant, transplantBatches, transplantReadiness } from './transplantReadiness';
import type { SowingWindow } from './transplantReadiness';
import { TaskWorkFields } from '../work-calendar/TaskWorkFields';
import { generateTaskWork } from '../work-calendar/taskWork';
import { plannedActivityTypes, validateTask } from '../work-calendar/workModel';
import type { ActivityType } from '../work-calendar/workModel';
import { activityKey, activitySuggestions, draftActivityBed, matchesActivityScope, orderDraftActivities, scopeAreas, scopeLabel, scopedSeedbed, suggestionInstructions } from './draftActivityPlan';
import type { ActivityReview, RelatedActivity, ScheduleRow, Suggestion } from './draftActivityPlan';
import { DraftActivityGroups } from './DraftActivityGroups';
import { documentOf, sameDocument } from './gardenTimeline';
import type { DraftSource, GardenDraft, PlannedTask } from './gardenTimeline';
import { loadPlannedTask, reviewDraftActivities, saveDraft, scheduleDraftActivities, timelineError, unplanDraftActivity } from './timelineRepository';
import { removeDraftPlanting } from './removeDraftPlanting';
import { undoDraftActivityChanges } from './undoDraftActivityChanges';
import { readDraftPlan, writeDraftPlan } from './draftPlanStorage';
import type { SavedPlanRow } from './draftPlanStorage';
import { GreenManureCutAdvice, GreenManureCutFields, GreenManureSowing } from './GreenManureAdvice';
import { greenManureArea, greenManureCutWork, greenManureMonths } from './greenManurePlan';
import type { GreenManureDraft } from './greenManurePlan';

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
  onSaved: (tasks: PlannedTask[]) => void;
};

type Row = ScheduleRow & { id: string; suggestion?: Suggestion; greenManureDraft?: GreenManureDraft };
type PlanItem = { id: string; row: Row; kind: 'draft' }
  | { id: string; row: RelatedActivity; kind: 'scheduled' | 'completed' | 'cancelled' };
type Removal = { row: Row; removeCrops: boolean };
type ReviewContext = { source: DraftSource; review: ActivityReview; proposals: Suggestion[] };
type RefreshContext = { source: DraftSource; keepSowings: boolean; removedKeys: ReadonlySet<string> };
const field = 'block min-h-11 w-full rounded-lg border border-stone-300 bg-white p-2 text-sm dark:border-stone-700 dark:bg-stone-900';
const rowActivity = (row: Row): Suggestion => row.suggestion ?? {
  type: row.activityType, bedId: row.bedId, areaId: row.areaId, seedbedPlan: row.seedbedPlan,
};
function sowingCrop(suggestion: Suggestion) {
  const line = suggestion.seedbedPlan?.[0];
  if (suggestion.type === 'seedbed_sowing' && line && suggestion.seedbedPlan?.length === 1) return plantSelectionKey(line.plant);
}
function savedRow({ suggestion, seedbedPlan: _seedbed, ...row }: Row): SavedPlanRow {
  return { ...row, ...(suggestion ? { activityKey: activityKey(suggestion) } : {}) };
}
function withDraftDetails(row: Row, saved: SavedPlanRow): Row {
  const { activityKey: _key, activityType: _type, bedId: _bed, areaId: _area, ...fields } = saved;
  return { ...row, ...fields };
}
const draftRowKey = (row: SavedPlanRow) => row.activityKey ? `activity:${row.activityKey}` : `manual:${row.id}`;

function focusPlanTarget(id: string) {
  const target = document.getElementById(id);
  const group = target?.closest<HTMLDetailsElement>('details[data-draft-activity-group]');
  if (group) group.open = true;
  target?.focus();
}

function editableSavedRows(saved: SavedPlanRow[], review: ActivityReview) {
  const scheduled = new Set(review.related.filter(row => row.status === 'planned').map(row => row.id));
  const editable = saved.filter(row => !scheduled.has(row.id));
  const pairedSowings = new Set(editable.filter(row => row.greenManureDraft?.cutDetails).map(row => row.id));
  return editable.filter(row => !row.greenManureCut?.sowingId || !pairedSowings.has(row.greenManureCut.sowingId));
}

function manualDraftRows(saved: SavedPlanRow[], nextSource: DraftSource): Row[] {
  return saved.flatMap(row => {
    if (row.activityKey) return [];
    if (row.bedId && !nextSource.garden.beds.some(bed => bed.id === row.bedId && (!row.areaId || scopeAreas(bed).includes(row.areaId)))) return [];
    const { activityKey: _key, ...details } = row;
    return [{ ...details, ...(isSeedbedPlanType(row.activityType)
      ? { seedbedPlan: scopedSeedbed(nextSource.garden, row.activityType, row) } : {}) }];
  });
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
    void reviewDraftActivities(source.current, today).then(value => {
      if (active) setReview(value);
    }, problem => {
      const failure = timelineError(problem);
      if (active) setError(failure.translationKey ? t(failure.translationKey) : failure.message);
    });
    return () => { active = false; };
  }, [today, attempt, t, review]);

  if (review?.recorded) return <section className="space-y-3">
    {props.showHeading !== false && <h3 className="font-semibold">{t('timeline.plan')}</h3>}
    <p role="status">{t('timeline.draftVersionRecorded')}</p>
    <DraftActivityGroups items={review.related.filter(row => row.status === 'planned')} activityFor={row => row}
      garden={props.source.garden} base={review.base} render={row => <p className="px-2 text-sm">{row.date} · {row.title}</p>} />
  </section>;
  if (review) return <ReviewSchedule {...props} review={review} today={today} />;
  return <section className="space-y-3">
    {props.showHeading !== false && <h3 className="font-semibold">{t('timeline.plan')}</h3>}
    {error ? <p role="alert">{error}</p> : <p role="status">{t('workspace.readingVersion')}</p>}
    <div className="flex flex-wrap gap-2">
      {error && <Button onClick={() => { setError(''); setAttempt(value => value + 1); }}>{t('timeline.refresh')}</Button>}
      <Button variant="danger" onClick={props.onClose}>{t('timeline.cancel')}</Button>
    </div>
  </section>;
}

function ReviewSchedule({ source: initialSource, review: initialReview, today, userId, activityFocus: initialFocus, seedbedEvents, bedId, manualTitle, manualDate, showHeading = true, onClose, onDraftChanged, onUnplanned, onSaved }: Props & { review: ActivityReview; today: string }) {
  const { t } = useI18n();
  const [context, setContext] = useState<ReviewContext>(() => ({
    source: initialSource, review: initialReview, proposals: activitySuggestions(initialSource.garden, initialReview),
  }));
  const { source, review, proposals } = context;
  const garden = source.garden;
  const [activityFocus, setActivityFocus] = useState(initialFocus);
  const display = useCatalogueText();
  const reference = usePlanningReferences(userId);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [stagedRemovals, setStagedRemovals] = useState<Removal[]>([]);
  const [refreshContext, setRefreshContext] = useState<RefreshContext>();
  const [saved, setSaved] = useState(false);
  const [unplannedTitle, setUnplannedTitle] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [sowingSelections, setSowingSelections] = useState<Record<string, Record<string, string>>>({});
  const request = useRef<{ key: string; id: string } | undefined>(undefined);
  const saving = useRef(false);
  const activityFocusAfterUpdate = useRef<string>(undefined);
  const removalReviewId = useId();

  function workFor(suggestion: Suggestion, current = context) {
    const instruction = suggestionInstructions(suggestion, current.source.garden, current.review.base, t);
    if (instruction) return { workRecap: instruction.slice(0, 4000), workItems: instruction.split('\n').slice(0, 100)
      .map(text => ({ id: crypto.randomUUID(), text: text.slice(0, 500), done: false })) };
    return isSeedbedPlanType(suggestion.type) ? { workRecap: '', workItems: [] }
      : generateTaskWork(current.source.garden, suggestion.bedId ?? '', suggestion.type, suggestion.areaId);
  }
  function newRow(suggestion: Suggestion, automatic: boolean, current = context): Row {
    const scope = scopeLabel(current.source.garden, current.review.base, suggestion, t);
    const crop = suggestion.type === 'seedbed_sowing' && suggestion.seedbedPlan?.length === 1
      ? plantLabel(suggestion.seedbedPlan[0].plant) : undefined;
    const title = current.review.greenManurePlanning && greenManureArea(current.source.garden, suggestion)
      ? t('greenManure.sow') : t(`timeline.${suggestion.type}`);
    return {
      id: crypto.randomUUID(), suggestion: automatic ? suggestion : undefined, activityType: suggestion.type,
      bedId: suggestion.bedId ?? '', areaId: suggestion.areaId, seedbedPlan: suggestion.seedbedPlan,
      title: `${title} · ${crop ?? scope}`.slice(0, 120), notes: '', plannedDate: '',
      ...workFor(suggestion, current),
    };
  }
  const focusedProposals = activityFocus ? proposals.filter(row => activityKey(row) === activityFocus) : proposals;
  const [initialRows, setInitialRows] = useState(() => {
    const cached = editableSavedRows(readDraftPlan(userId, source), review);
    const cachedByKey = new Map(cached.map(row => [row.activityKey, row]));
    const generated = focusedProposals.map(proposal => {
      const row = newRow(proposal, true);
      const previous = cachedByKey.get(activityKey(proposal));
      return previous ? withDraftDetails(row, previous) : row;
    });
    if (!activityFocus) generated.push(...manualDraftRows(cached, source));
    if (!manualTitle && !manualDate) return generated;
    const manual = newRow({ type: 'other', bedId }, false);
    return [...generated, { ...manual, title: manualTitle?.slice(0, 120) ?? manual.title, plannedDate: manualDate ?? '' }];
  });
  const [rows, setRows] = useState(initialRows);
  const [initiallyOpenBed] = useState(() => {
    const target = manualTitle || manualDate ? initialRows.at(-1) : initialFocus ? initialRows[0] : undefined;
    return target ? draftActivityBed(rowActivity(target)) : undefined;
  });
  const hasRemovals = stagedRemovals.length > 0;
  const disabled = pending || !!refreshContext;
  const staleFocus = !!activityFocus && !focusedProposals.length;
  useEffect(() => {
    if (!activityFocusAfterUpdate.current) return;
    focusPlanTarget(activityFocusAfterUpdate.current);
    activityFocusAfterUpdate.current = undefined;
  }, [rows]);
  const orderedRows = orderDraftActivities(rows, rowActivity);
  const relatedById = new Map(review.related.map(row => [row.id, row]));
  const sowingDateForCut = (id?: string) => {
    const sowing = id ? relatedById.get(id) : undefined;
    return sowing?.completedDate ?? sowing?.date ?? '';
  };
  const related = review.related.filter(row => row.status === 'planned');
  const completedCuts = review.related.filter(row => row.status === 'completed' && row.greenManureCut);
  const activeCutSowings = new Set([
    ...[...related, ...completedCuts].map(row => row.greenManureCut?.sowingId),
    ...rows.map(row => row.greenManureCut?.sowingId),
  ]);
  const cancelledCuts = new Map(review.related.flatMap(row => {
    const sowingId = row.greenManureCut?.sowingId;
    return row.status === 'cancelled' && sowingId && relatedById.has(sowingId) && !activeCutSowings.has(sowingId)
      ? [[sowingId, row] as const] : [];
  }));
  const completedWork = new Set(completedCuts.flatMap(cut => {
    const sowing = relatedById.get(cut.greenManureCut!.sowingId);
    return sowing?.status === 'completed' ? [sowing, cut] : [cut];
  }));
  const planItems: PlanItem[] = [
    ...related.map(row => ({ id: row.id, row, kind: 'scheduled' as const })),
    ...[...completedWork].map(row => ({ id: row.id, row, kind: 'completed' as const })),
    ...[...cancelledCuts.values()].map(row => ({ id: row.id, row, kind: 'cancelled' as const })),
    ...rows.map(row => ({ id: row.id, row, kind: 'draft' as const })),
  ];
  const seedbedActivities = [
    ...rows.flatMap(row => isSeedbedPlanType(row.activityType) && row.seedbedPlan?.length
      ? [{ id: row.id, type: row.activityType, date: row.plannedDate, title: row.title, lines: row.seedbedPlan }] : []),
    ...related.flatMap(row => isSeedbedPlanType(row.type) && row.seedbedPlan?.length
      ? [{ id: row.id, type: row.type, date: row.date, title: row.title, lines: row.seedbedPlan }] : []),
  ];
  const sowings = seedbedActivities.filter(activity => activity.type === 'seedbed_sowing');
  const editableSowings = new Map(rows.filter(row => row.activityType === 'seedbed_sowing').map(row => [row.id, row]));
  const proposedSowings = (hasRemovals ? [] : proposals).flatMap(proposal => {
    const lines = proposal.seedbedPlan;
    if (proposal.type !== 'seedbed_sowing' || !lines?.length) return [];
    // Keep an offered batch from duplicating seed quantities already assigned to its destinations.
    const assigned = transplantBatches(lines, sowings, null, {}, false).some(batch => batch.selected || batch.requiresSelection);
    return assigned ? [] : [{ id: activityKey(proposal), date: '', title: '', lines, proposal }];
  });
  const transplantPlans = new Map(seedbedActivities.filter(activity => activity.type === 'transplant').map(({ id, date, lines }) => {
    const batches = transplantBatches(lines, sowings, reference.references, sowingSelections[id] ?? {}, reference.loaded);
    const windows = reference.loaded ? sowingWindowsForTransplant(date, lines, reference.references) : [];
    const proposedBatches = windows.length ? transplantBatches(lines, proposedSowings, null, {}, false)
      .filter(proposed => !batches.some(batch => batch.key === proposed.key && (batch.selected || batch.requiresSelection))) : [];
    return [id, { batches, windows, proposedBatches }] as const;
  }));
  const transplantDestinations = new Set(seedbedActivities.filter(activity => activity.type === 'transplant')
    .flatMap(({ lines }) => lines.flatMap(({ plant, sources }) => sources.map(source => seedbedDestinationKey(plant, source)))));
  const transplantTargets = [
    ...rows.flatMap(row => {
      const plan = transplantPlans.get(row.id);
      return plan && !row.plannedDate ? [{ id: row.id, target: row, activity: rowActivity(row), batches: plan.batches }] : [];
    }),
    ...(hasRemovals ? [] : proposals).flatMap(proposal => {
      const lines = proposal.seedbedPlan;
      if (proposal.type !== 'transplant' || !lines?.length || lines.some(({ plant, sources }) =>
        sources.some(source => transplantDestinations.has(seedbedDestinationKey(plant, source))))) return [];
      return [{ id: activityKey(proposal), target: proposal, activity: proposal,
        batches: transplantBatches(lines, sowings, reference.references, {}, reference.loaded) }];
    }),
  ];
  const windowsBySowing = new Map<string, Map<string, SowingWindow>>();
  for (const { batches, windows, proposedBatches } of transplantPlans.values()) {
    for (const batch of [...batches, ...proposedBatches]) {
      if (!batch.selected) continue;
      const crop = plantSelectionKey(batch.plant);
      const window = windows.find(value => plantSelectionKey(value.plant) === crop);
      if (!window) continue;
      const sowingWindows = windowsBySowing.get(batch.selected.id) ?? new Map<string, SowingWindow>();
      sowingWindows.set(JSON.stringify([crop, window.transplantDate]), window);
      windowsBySowing.set(batch.selected.id, sowingWindows);
    }
  }

  function changeRow(id: string, change: Partial<Row>) {
    setSaved(false);
    setUnplannedTitle('');
    setRows(current => current.map(row => row.id === id ? { ...row, ...change } : row));
  }
  function useActivityDate(date: string, target: Row | Suggestion, selections?: Record<string, string>) {
    setSaved(false);
    const row = 'id' in target ? target : newRow(target, true);
    activityFocusAfterUpdate.current = row.id;
    setRows(current => 'id' in target
      ? current.map(value => value.id === row.id ? { ...value, plannedDate: date } : value)
      : current.some(value => value.suggestion === target) ? current : [...current, { ...row, plannedDate: date }]);
    if (selections) setSowingSelections(current => ({ ...current, [row.id]: { ...current[row.id], ...selections } }));
  }
  function transplantsForSowing(sowing: Row) {
    if (!reference.loaded || !parseDay(sowing.plannedDate)) return [];
    return transplantTargets.flatMap(({ id, activity, target, batches }) => {
      const matching = batches.filter(batch => (!batch.selected || batch.selected.id === sowing.id) &&
        batch.options.some(option => option.id === sowing.id && option.destinations.length));
      if (!matching.length || !activity.seedbedPlan) return [];
      // Starting from a sowing row supplies the batch choice for its matching destinations.
      const selections = Object.fromEntries(matching.map(batch => [batch.key, sowing.id]));
      const linkedBatches = transplantBatches(activity.seedbedPlan, sowings, reference.references,
        { ...sowingSelections[id], ...selections }, true);
      const timing = draftActivityTiming(garden, activity, reference.references, today, transplantReadiness(linkedBatches));
      if (!timing) return [];
      return [{
        id, scope: scopeLabel(garden, review.base, activity, t), existing: 'id' in target, batches: linkedBatches, timing,
        onUse: (date: string) => useActivityDate(date, target, selections),
      }];
    });
  }
  function changeScope(row: Row, type: ActivityType, nextBedId: string, areaId?: string) {
    const scope = { bedId: type === 'seedbed_sowing' ? undefined : nextBedId || undefined,
      areaId: type === 'seedbed_sowing' ? undefined : areaId };
    const next = newRow({ ...scope, type, seedbedPlan: isSeedbedPlanType(type) ? scopedSeedbed(garden, type, scope) : undefined }, false);
    if (draftActivityBed(rowActivity(row)) !== draftActivityBed(rowActivity(next))) activityFocusAfterUpdate.current = row.id;
    changeRow(row.id, { ...next, id: row.id, plannedDate: row.plannedDate, notes: row.notes });
  }

  function stageRemoval(row: Row, removeCrops = false) {
    setSaved(false);
    activityFocusAfterUpdate.current = removalReviewId;
    setStagedRemovals(current => [...current, { row, removeCrops }]);
    setRows(current => current.filter(value => value.id !== row.id));
    setError('');
  }

  function undoRemoval(id: string) {
    const removal = stagedRemovals.find(value => value.row.id === id);
    if (!removal) return;
    const { row } = removal;
    activityFocusAfterUpdate.current = row.id;
    setStagedRemovals(current => current.filter(value => value.row.id !== id));
    setRows(current => [...current, row]);
    setError('');
  }

  function persistPlan(nextSource: DraftSource, nextRows: Row[], focus?: string, removedKeys?: ReadonlySet<string>) {
    const entries = nextRows.map(savedRow);
    const replaced = new Set(entries.map(draftRowKey));
    const otherRows = focus ? readDraftPlan(userId, nextSource).filter(row => row.activityKey !== focus &&
      !replaced.has(draftRowKey(row)) && !removedKeys?.has(draftRowKey(row))) : [];
    try { writeDraftPlan(userId, nextSource, [...otherRows, ...entries]); }
    catch { throw new Error(t('timeline.draftPlanStorageFailed')); }
  }

  async function refreshPlan({ source: nextSource, keepSowings, removedKeys }: RefreshContext) {
    const nextReview = await reviewDraftActivities(nextSource, today);
    const nextContext = { source: nextSource, review: nextReview, proposals: activitySuggestions(nextSource.garden, nextReview) };
    const reviewKey = (proposal: Suggestion) => {
      const crop = keepSowings && sowingCrop(proposal);
      return crop ? JSON.stringify(['seedbed_sowing', crop]) : activityKey(proposal);
    };
    const bySuggestion = (items: Row[]) => new Map(items.flatMap(row =>
      row.suggestion ? [[reviewKey(row.suggestion), row] as const] : []));
    const previousRows = bySuggestion(rows);
    const previousDefaults = bySuggestion(initialRows);
    const cached = editableSavedRows(readDraftPlan(userId, nextSource), nextReview).filter(row => !removedKeys.has(draftRowKey(row)));
    const cachedByKey = new Map(cached.map(row => [row.activityKey, row]));
    const cachedProposals = new Map(proposals.flatMap(proposal => {
      const entry = cachedByKey.get(activityKey(proposal));
      return entry ? [[reviewKey(proposal), entry] as const] : [];
    }));
    function updatedRow(row: Row, proposal: Suggestion): Row {
      return row.suggestion && activityKey(row.suggestion) === activityKey(proposal) ? row
        : { ...row, suggestion: proposal, seedbedPlan: proposal.seedbedPlan };
    }
    const suggestions = nextContext.proposals.map(proposal => {
      const previousDefault = previousDefaults.get(reviewKey(proposal));
      const previous = previousRows.get(reviewKey(proposal));
      const stored = cachedProposals.get(reviewKey(proposal));
      const baseline = previousDefault ? updatedRow(previousDefault, proposal) : newRow(proposal, true, nextContext);
      return {
        baseline, previous, crop: sowingCrop(proposal),
        row: previous ? updatedRow(previous, proposal) : stored ? withDraftDetails(baseline, stored) : baseline,
      };
    });
    const manualInputs = new Map((activityFocus ? manualDraftRows(cached, source) : []).map(row => [row.id, row]));
    for (const row of rows) if (!row.suggestion) manualInputs.set(row.id, row);
    const manualRows = [...manualInputs.values()].flatMap(row => {
      if (row.suggestion || (row.areaId && !nextSource.garden.beds.some(bed => bed.id === row.bedId && scopeAreas(bed).includes(row.areaId!)))) return [];
      if (!isSeedbedPlanType(row.activityType)) return [row];
      const seedbedPlan = scopedSeedbed(nextSource.garden, row.activityType, row);
      if (JSON.stringify(row.seedbedPlan) === JSON.stringify(seedbedPlan)) return [row];
      if (keepSowings && row.activityType === 'seedbed_sowing') {
        const crops = new Set(row.seedbedPlan?.map(line => plantSelectionKey(line.plant)));
        const lines = seedbedPlan.filter(line => crops.has(plantSelectionKey(line.plant)));
        if (lines.length) return [{ ...row, seedbedPlan: lines }];
      }
      return [];
    });
    const manualSowingCrops = new Set(manualRows.filter(row => row.activityType === 'seedbed_sowing')
      .flatMap(row => (row.seedbedPlan ?? []).map(line => plantSelectionKey(line.plant))));

    const nextRows = [...suggestions.flatMap(item =>
      keepSowings && !item.previous && item.crop && manualSowingCrops.has(item.crop) ? [] : [item.row]), ...manualRows];
    setRows(nextRows);
    setContext(nextContext);
    setActivityFocus(undefined);
    setSubmitted(false);
    setRefreshContext(undefined);
    try {
      persistPlan(nextSource, nextRows);
      setInitialRows(nextRows);
      setSaved(true);
      setError('');
      return true;
    } catch (problem) {
      setInitialRows(suggestions.map(item => item.baseline));
      setError(timelineError(problem).message);
      return false;
    }
  }

  async function refreshSavedPlan(next: RefreshContext) {
    try { return await refreshPlan(next); }
    catch { setError(t('timeline.sowingRemovalRefreshFailed')); return false; }
  }

  async function savePlan() {
    if (saving.current || refreshContext || !source.draftId) return false;
    saving.current = true;
    setPending(true);
    setError('');
    try {
      const removals = stagedRemovals.flatMap(({ row, removeCrops }) => isSeedbedPlanType(row.activityType) && row.seedbedPlan?.length
        ? [{ activityType: row.activityType, seedbedPlan: row.seedbedPlan, removeCrops }] : []);
      const keepSowings = removals.some(row => row.activityType === 'transplant');
      const savedSowings = keepSowings ? review.related.flatMap(row => row.type === 'seedbed_sowing' &&
        (row.status === 'planned' || (row.status === 'completed' && row.sourceVersion === source.version)) ? row.seedbedPlan ?? [] : []) : [];
      const current = documentOf(garden);
      const planting = removals.length ? removeDraftPlanting(current, removals, savedSowings, t) : current;
      const edits = stagedRemovals.flatMap(({ row }) => isSeedbedPlanType(row.activityType) ? [] : row.suggestion?.changes ?? []);
      const document = undoDraftActivityChanges(planting, review.base, edits);
      const removedKeys = new Set(stagedRemovals.map(({ row }) => draftRowKey(savedRow(row))));
      if (sameDocument(document, current)) {
        persistPlan(source, rows, activityFocus, removedKeys);
        setInitialRows(rows);
        setStagedRemovals([]);
        setSaved(true);
        return true;
      }
      const problem = validateGarden(document);
      if (problem) throw new Error(problem);
      const key = JSON.stringify(['remove-activities', source.version, document]);
      if (request.current?.key !== key) request.current = { key, id: crypto.randomUUID() };
      const saved = await saveDraft(garden.id, source.draftId, source.version, source.title, document, request.current.id);
      const nextSource = {
        draftId: saved.id, title: saved.title, version: saved.version,
        garden: { ...garden, ...saved.document, version: saved.version },
      };
      onDraftChanged(saved);
      setStagedRemovals([]);
      const next = { source: nextSource, keepSowings, removedKeys };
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

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving.current || hasRemovals || refreshContext || !rows.length) return false;
    const invalidRow = orderedRows.find(row => validateTask({ ...row, gardenId: garden.id }) ||
      (isSeedbedPlanType(row.activityType) && !row.seedbedPlan?.length) ||
      (row.greenManureDraft && (!parseDay(row.greenManureDraft.cutDate) ||
        (row.greenManureDraft.nextCropDate && !parseDay(row.greenManureDraft.nextCropDate)))));
    const invalidCut = orderedRows.find(row => {
      if (row.greenManureDraft) return row.greenManureDraft.cutDate && row.greenManureDraft.cutDate < row.plannedDate;
      const sowingDate = sowingDateForCut(row.greenManureCut?.sowingId);
      return sowingDate && row.plannedDate < sowingDate;
    });
    const problemRow = invalidCut ?? invalidRow;
    if (problemRow) {
      setSubmitted(true);
      setError(t(invalidCut ? 'greenManure.cutDateOrder' : 'timeline.activityReviewInvalid'));
      for (const invalidField of event.currentTarget?.querySelectorAll(':invalid') ?? []) {
        const details = invalidField.closest('details');
        if (details) details.open = true;
      }
      focusPlanTarget(problemRow.id);
      return false;
    }
    const payload = orderedRows.flatMap(({ id: _id, suggestion: _suggestion, greenManureDraft, ...row }): ScheduleRow[] => {
      if (!greenManureDraft) return [row];
      const { profile, cutDate, nextCropDate, cutDetails } = greenManureDraft;
      return [{ ...row, greenManureSowing: true }, {
        bedId: row.bedId, areaId: row.areaId, activityType: 'mulch', plannedDate: cutDate, notes: '',
        title: `${t('greenManure.cut')} · ${scopeLabel(garden, review.base, row, t)}`.slice(0, 120),
        greenManureCut: { profile, nextCropDate }, ...greenManureCutWork(profile, t), ...cutDetails,
      }];
    });
    const key = JSON.stringify(['schedule', source.version, payload]);
    if (request.current?.key !== key) request.current = { key, id: crypto.randomUUID() };
    saving.current = true;
    setPending(true);
    setError('');
    try {
      const scheduled = await scheduleDraftActivities(source, today, review, payload, request.current.id);
      try { persistPlan(source, [], activityFocus, new Set(rows.map(row => draftRowKey(savedRow(row))))); }
      catch { /* The calendar has already accepted the activities. */ }
      onSaved(scheduled);
      return true;
    } catch (problem) {
      const failure = timelineError(problem);
      setError(failure.translationKey ? t(failure.translationKey) : failure.message);
      return false;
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
    saving.current = true;
    try {
      const task = await loadPlannedTask(scheduled.id);
      if (task?.status !== 'planned' || task.gardenId !== garden.id || task.sourceDraftId !== source.draftId) {
        throw new Error(t('timeline.plannedActivityChanged'));
      }
      const nextReview = { ...review, related: review.related.filter(row => row.id !== task.id) };
      const nextContext = { ...context, review: nextReview, proposals: activitySuggestions(garden, nextReview) };
      const suggestion = task.greenManureCut ? undefined : nextContext.proposals.find(proposal => matchesActivityScope(proposal, {
        type: task.activityType, bedId: task.bedId, areaId: task.areaId, seedbedPlan: task.seedbedPlan,
      }));
      const bed = garden.beds.find(bed => bed.id === task.bedId);
      const scope = suggestion ?? (task.greenManureCut ? task
        : { bedId: bed?.id, areaId: bed && scopeAreas(bed).includes(task.areaId ?? '') ? task.areaId : undefined });
      const savedRows = readDraftPlan(userId, source);
      const restoredCut = suggestion && greenManureArea(garden, suggestion)
        ? [...rows, ...savedRows].find(row => row.greenManureCut?.sowingId === task.id) : undefined;
      const restored: Row = {
        id: task.id, suggestion, activityType: task.activityType, bedId: scope.bedId ?? '', areaId: scope.areaId,
        seedbedPlan: isSeedbedPlanType(task.activityType) ? suggestion?.seedbedPlan ?? scopedSeedbed(garden, task.activityType, scope) : undefined,
        plannedDate: task.plannedDate, title: task.title, notes: task.notes, workRecap: task.workRecap, workItems: task.workItems,
        greenManureCut: task.greenManureCut && { profile: task.greenManureCut.profile, sowingId: task.greenManureCut.sowingId,
          nextCropDate: task.greenManureCut.nextCropDate },
        greenManureDraft: restoredCut?.greenManureCut ? { profile: restoredCut.greenManureCut.profile,
          cutDate: restoredCut.plannedDate, nextCropDate: restoredCut.greenManureCut.nextCropDate,
          cutDetails: { title: restoredCut.title, notes: restoredCut.notes, workRecap: restoredCut.workRecap,
            workItems: restoredCut.workItems } } : undefined,
      };
      const entry = savedRow(restored);
      const keep = (row: SavedPlanRow) => row.id !== restored.id && draftRowKey(row) !== draftRowKey(entry);
      const cached = savedRows.filter(keep);
      // Keep the editable details before releasing the calendar slot. While the task is still planned,
      // its cached row stays hidden, so a failed request or a reload cannot duplicate it.
      try { writeDraftPlan(userId, source, [...cached, entry]); }
      catch { throw new Error(t('timeline.draftPlanStorageFailed')); }
      await unplanDraftActivity(source, task);
      setContext(nextContext);
      setRows(current => [...current.filter(row => row.id !== restoredCut?.id && keep(savedRow(row))), restored]);
      setInitialRows(current => [...current.filter(row => row.id !== restoredCut?.id && keep(savedRow(row))), restored]);
      setUnplannedTitle(task.title);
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

  const baseline = new Map(initialRows.map(row => [row.id, row]));
  const edited = rows.some(row => {
    const previous = baseline.get(row.id);
    return !previous || (row !== previous && JSON.stringify(savedRow(row)) !== JSON.stringify(savedRow(previous)));
  });
  const saveUnavailable = refreshContext ? t('timeline.sowingRemovalRefreshFailed') : undefined;
  const form = useFormLeave(edited || hasRemovals || pending, pending, savePlan, onClose,
    { saveUnavailable, validateForm: false, help: t(hasRemovals ? 'timeline.draftPlanRemovalLeaveHelp' : 'timeline.draftPlanLeaveHelp') });
  function renderPlanItem(item: PlanItem) {
    if (item.kind === 'draft') return renderDraftRow(item.row);
    const { row, kind } = item;
    const cut = row.greenManureCut;
    return <div className="space-y-2 rounded-lg border border-stone-200 bg-white p-3 text-sm dark:border-stone-700 dark:bg-stone-950">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <h4 className="break-words font-medium">{row.title}</h4>
            <span className="rounded-full bg-stone-100 px-2 py-0.5 text-xs text-stone-700 dark:bg-stone-800 dark:text-stone-200">
              {t(kind === 'scheduled' ? 'timeline.activityScheduled' : kind === 'completed' ? 'timeline.completed' : 'timeline.cancelled')}
            </span>
          </div>
          {kind !== 'cancelled' && <time dateTime={row.completedDate ?? row.date}>{row.completedDate ?? row.date}</time>}
        </div>
        {kind === 'scheduled' && <div className="inline-block">
          <Button type="button" variant="secondary" disabled={disabled || hasRemovals}
            aria-label={t('timeline.unplanActivityFor', { activity: row.title })}
            onClick={() => void unplan(row)}>{t('timeline.unplanActivity')}</Button>
        </div>}
        {kind === 'cancelled' && cut && <div className="inline-block">
          <Button type="button" variant="secondary" disabled={disabled || hasRemovals}
            onClick={() => planCutAgain(row, cut)}>{t('greenManure.planAgain')}</Button>
        </div>}
      </div>
      {kind === 'scheduled' && cut && <GreenManureCutAdvice profile={cut.profile} cutDate={row.date}
        sowingDate={sowingDateForCut(cut.sowingId)} nextCropDate={cut.nextCropDate} />}
    </div>;
  }

  function planCutAgain(row: RelatedActivity, cut: NonNullable<RelatedActivity['greenManureCut']>) {
    const id = crypto.randomUUID();
    setSaved(false);
    activityFocusAfterUpdate.current = id;
    setRows(current => [...current, {
      id, bedId: row.bedId ?? '', areaId: row.areaId, activityType: 'mulch', title: row.title, notes: '', plannedDate: '',
      greenManureCut: cut, ...greenManureCutWork(cut.profile, t),
    }]);
  }

  function renderDraftRow(row: Row) {
    const bed = garden.beds.find(bed => bed.id === row.bedId);
    const areas = bed ? scopeAreas(bed) : [];
    const seedbed = isSeedbedPlanType(row.activityType) ? row.activityType : undefined;
    const canRemoveCrops = seedbed === 'seedbed_sowing' && !!source.draftId && !!row.seedbedPlan?.length;
    const activity = rowActivity(row);
    const greenArea = review.greenManurePlanning ? greenManureArea(garden, activity) : undefined;
    const profile = row.greenManureDraft?.profile;
    const isPlanting = !!plantingActivity(activity);
    const transplant = transplantPlans.get(row.id);
    const batches = transplant?.batches ?? [];
    const sowingWindows = [...(windowsBySowing.get(row.id)?.values() ?? [])];
    const readiness = seedbed === 'seedbed_sowing' ? combineReadiness(sowingWindows) : transplantReadiness(batches);
    const standaloneTiming = reference.loaded ? draftActivityTiming(garden, activity, reference.references, today,
      undefined, greenArea && profile ? greenManureMonths[profile] : undefined) : undefined;
    const timing = reference.loaded && readiness ? draftActivityTiming(garden, activity, reference.references, today, readiness) : standaloneTiming;
    const transplantPreviews = seedbed === 'seedbed_sowing' ? transplantsForSowing(row) : [];
    const sowingPreviews = transplant?.windows.map(window => {
      const crop = plantSelectionKey(window.plant);
      const cropBatches = batches.filter(batch => plantSelectionKey(batch.plant) === crop);
      if (!window.window || cropBatches.some(batch => batch.requiresSelection && !batch.selected)) return window;
      const selected = new Set(cropBatches.flatMap(batch => batch.selected?.id ?? []));
      if (selected.size > 1) return window;

      const [batchId] = selected;
      const proposed = transplant.proposedBatches.find(batch => plantSelectionKey(batch.plant) === crop)?.selected;
      const existing = editableSowings.get(batchId);
      const proposal = selected.size ? undefined : proposedSowings.find(sowing => sowing.id === proposed?.id)?.proposal;
      if (existing?.plannedDate) return window;
      const sowing = existing ? rowActivity(existing) : proposal;
      const targetId = existing?.id ?? proposed?.id;
      const constraints = targetId ? windowsBySowing.get(targetId) : undefined;
      const preview = sowing && constraints ? draftActivityTiming(garden, sowing, reference.references, today, combineReadiness([...constraints.values()]))
        : recommendActivityTiming(reference.references, garden.location, [window.plant], 'seedbed_sowing', today, combineReadiness([window]));
      const suggestedDay = preview?.suggestedDay;
      const target = existing ?? proposal;
      const action = suggestedDay && target
        ? { kind: existing ? 'fill' as const : 'add' as const, onUse: () => useActivityDate(suggestedDay, target) }
        : undefined;
      const noSuggestedDay = suggestedDay ? undefined : preview?.issue === 'noReadinessOverlap' ? 'noOverlap' as const : 'calendar' as const;
      return { ...window, suggestedDay, noSuggestedDay, action };
    }) ?? [];
    const crops = row.suggestion && isPlanting ? [...new Set(activityPlants(garden, activity).map(display.plant))] : [];
    const overview = row.activityType === 'layout' ? row.workRecap?.split('\n').slice(0, 2).join(' · ')
      : row.activityType === 'seedbed_sowing' && crops.length === 1 ? undefined : crops.join(', ');
    return <fieldset key={row.id} id={row.id} tabIndex={-1}
      disabled={disabled} className="min-w-0 space-y-3 rounded-xl border border-stone-200 bg-white p-3 dark:border-stone-700 dark:bg-stone-950">
      <legend className="px-1 text-sm font-semibold">{row.suggestion || row.title ? row.title : t('timeline.type')}</legend>
      {row.greenManureCut ? <GreenManureCutAdvice profile={row.greenManureCut.profile} cutDate={row.plannedDate}
        sowingDate={sowingDateForCut(row.greenManureCut.sowingId)} nextCropDate={row.greenManureCut.nextCropDate}
        onUseDate={plannedDate => changeRow(row.id, { plannedDate })} />
        : row.suggestion ? overview && <p className="text-sm">{overview}</p> : <>
        <label className="block text-sm">{t('timeline.type')}
          <Select className="mt-1 w-full" value={row.activityType} onChange={event => changeScope(row, event.target.value as ActivityType, row.bedId, row.areaId)}>
            {(['layout', ...plannedActivityTypes] as const).map(type => <option key={type} value={type}>{t(`timeline.${type}`)}</option>)}
          </Select>
        </label>
        {seedbed !== 'seedbed_sowing' && <label className="block text-sm">{t('timeline.scope')}
          <Select className="mt-1 w-full" value={row.bedId} onChange={event => changeScope(row, row.activityType, event.target.value)}>
            <option value="">{t('timeline.whole')}</option>
            {garden.beds.map(bed => <option key={bed.id} value={bed.id}>{bed.name}</option>)}
          </Select>
        </label>}
        {seedbed !== 'seedbed_sowing' && areas.length > 0 && <label className="block text-sm">{t('workspace.area')}
          <Select className="mt-1 w-full" value={row.areaId ?? ''} onChange={event => changeScope(row, row.activityType, row.bedId, event.target.value || undefined)}>
            <option value="">{bed?.name}</option>
            {areas.map((id, index) => <option key={id} value={id}>{t('editor.areaNumber', { number: index + 1 })}</option>)}
          </Select>
        </label>}
      </>}
      {!!batches.length && <TransplantSowingAdvice batches={batches} onSelect={(key, batchId) => {
        setSowingSelections(current => ({ ...current, [row.id]: { ...current[row.id], [key]: batchId } }));
      }} />}
      {!!sowingPreviews.length && <SowingWindowAdvice windows={sowingPreviews} />}
      {!!sowingWindows.length && <SowingWindowAdvice windows={sowingWindows} showTransplantDate />}
      {!!transplantPreviews.length && <SowingTransplantAdvice transplants={transplantPreviews} />}
      {greenArea && <GreenManureSowing area={greenArea} plan={row.greenManureDraft} hasRegionalWindow={!!timing?.regional} onProfile={profile => {
        changeRow(row.id, { greenManureDraft: profile ? { cutDate: '', ...row.greenManureDraft, profile } : undefined });
      }} />}
      <ActivityDateAdvice key={activityKey(activity)} timing={timing} possibleTiming={seedbed ? standaloneTiming : undefined}
        date={row.plannedDate} today={today} constraint={readiness ? seedbed : undefined}
        minDay={sowingDateForCut(row.greenManureCut?.sowingId)}
        missingDate={submitted && !parseDay(row.plannedDate)} onDate={plannedDate => changeRow(row.id, { plannedDate })} />
      {isPlanting && <ActivityReadiness review={review} row={activity} events={seedbedEvents} today={today} outdoor />}
      {greenArea && row.greenManureDraft && <GreenManureCutFields plan={row.greenManureDraft} sowingDate={row.plannedDate} today={today}
        missingDate={submitted && !parseDay(row.greenManureDraft.cutDate)}
        onChange={greenManureDraft => changeRow(row.id, { greenManureDraft })} />}
      <details className="text-sm">
        <summary className="min-h-11 cursor-pointer content-center">{t('timeline.activityDetails')}</summary>
        <div className="space-y-3">
          <label className="block">{t('timeline.title')}
            <input required maxLength={120} className={field} value={row.title} onChange={event => changeRow(row.id, { title: event.target.value })} />
          </label>
          <label className="block">{t('timeline.notes')}
            <textarea rows={2} maxLength={2000} className={field} value={row.notes} onChange={event => changeRow(row.id, { notes: event.target.value })} />
          </label>
          {seedbed ? <SeedbedPlanPreview type={seedbed} lines={row.seedbedPlan ?? []} /> : <TaskWorkFields
            work={{ workRecap: row.workRecap ?? '', workItems: row.workItems ?? [] }} pending={pending}
            recapId={`activity-recap-${row.id}`} onChange={work => changeRow(row.id, work)}
            onGenerate={() => changeRow(row.id, row.greenManureCut ? greenManureCutWork(row.greenManureCut.profile, t)
              : workFor(row.suggestion ?? { type: row.activityType, bedId: row.bedId, areaId: row.areaId }))} />}
          {canRemoveCrops && <div className="inline-block">
            <Button type="button" variant="danger" onClick={() => stageRemoval(row, true)}>{t('timeline.removeSowingCropsFromDraft')}</Button>
          </div>}
        </div>
      </details>
      <div className="flex justify-end [&>button]:min-h-11 [&>button]:w-auto">
        <Button type="button" variant="danger" onClick={() => stageRemoval(row)}>{t('timeline.activityRemove')}</Button>
      </div>
    </fieldset>;
  }

  return <form data-timeline-form noValidate ref={form} onSubmit={event => void submit(event)} className="space-y-4">
    {showHeading && <h3 className="font-semibold">{t('timeline.plan')}</h3>}
    {hasRemovals && <PlantingRemovalReview id={removalReviewId} removals={stagedRemovals.map(({ row, removeCrops }) => ({ ...row, removeCrops }))}
      pending={pending} onUndo={undoRemoval} onSave={() => void savePlan()} />}
    {error && (hasRemovals || refreshContext) && <p role="alert" className="text-sm text-red-700 dark:text-red-400">{error}</p>}
    {saved && !refreshContext && !hasRemovals && <p role="status" className="text-sm">{t('timeline.sowingRemovalSaved')}</p>}
    {unplannedTitle && <p role="status" className="text-sm">{t('timeline.activityUnplanned', { activity: unplannedTitle })}</p>}
    {refreshContext && <div className="inline-block">
      <Button type="button" variant="secondary" disabled={pending} onClick={() => {
        setPending(true);
        void refreshSavedPlan(refreshContext).finally(() => setPending(false));
      }}>{t('timeline.refresh')}</Button>
    </div>}
    {!rows.length && <p className="text-sm">{t(staleFocus ? 'planning.staleActivity' : 'timeline.activityNoneSelected')}</p>}
    {reference.error && rows.some(row => plantingActivity(rowActivity(row))) && <div className="space-y-2">
      <p role="status" className="text-sm">{t('suggestions.referencesFailed')}</p>
      <Button type="button" variant="secondary" onClick={reference.retry}>{t('suggestions.retry')}</Button>
    </div>}
    <DraftActivityGroups items={planItems} activityFor={item => item.kind === 'draft' ? rowActivity(item.row) : item.row}
      garden={garden} base={review.base} initiallyOpenBed={initiallyOpenBed} render={renderPlanItem} />
    {error && !hasRemovals && !refreshContext && <p role="alert" className="text-sm text-red-700 dark:text-red-400">{error}</p>}
    <div className="flex flex-wrap gap-2">
      {!activityFocus && <Button type="button" variant="secondary" disabled={disabled} onClick={() => {
        setSaved(false);
        const row = newRow({ type: 'other', bedId }, false);
        activityFocusAfterUpdate.current = row.id;
        setRows(current => [...current, row]);
      }}>{t('timeline.activityAdd')}</Button>}
      {edited && !hasRemovals && <Button type="button" variant="secondary" disabled={disabled} onClick={() => void savePlan()}>{t('timeline.saveDraftChanges')}</Button>}
      <Button type="submit" disabled={!rows.length || disabled || hasRemovals}>{t('timeline.activitySchedule')}</Button>
      <Button type="button" variant="danger" disabled={pending} onClick={onClose}>{t('timeline.cancel')}</Button>
    </div>
  </form>;
}
