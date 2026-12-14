import { seedbedTiming } from '@/domain/activities/draftActivityTiming';
import { combineReadiness } from '@/domain/activities/transplantReadiness';
import type { ActivityTiming } from '@/domain/advice/activityTiming';
import { plantSelectionKey } from '@/domain/layout/plantingPlan';
import type { SowingWindowPreview } from '@/features/planning/components/timing/SowingWindowAdvice';
import { SowingWindowAdvice } from '@/features/planning/components/timing/SowingWindowAdvice';
import { usePlanner } from '@/features/planning/hooks/plannerContext';

import { TransplantSowingAdvice } from './TransplantSowingAdvice';

/** The sowings that supply a transplant, and when to sow for it. `scheduled` is for one already on the calendar. */
export function TransplantSowing({ id, scheduled = false }: { id: string; scheduled?: boolean }) {
  const {
    garden,
    today,
    reference,
    disabled,
    baseRows,
    visibleIds,
    timingFor,
    editableSowings,
    transplantPlans,
    manualTransplants,
    usesDraftSeedbed,
    setSowingSelections,
    revealActivity,
  } = usePlanner();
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
        { from: today, readiness: combineReadiness([estimate]) },
      );
      return [
        {
          ...estimate,
          suggestedDay: timing?.suggestedDay,
          noSuggestedDay: missingDayReason(timing),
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

// Why a sowing has no suggested day, or nothing when it has one.
function missingDayReason(timing: ActivityTiming | undefined): SowingWindowPreview['noSuggestedDay'] {
  if (timing?.suggestedDay) return undefined;
  return timing?.issue === 'noReadinessOverlap' ? 'noOverlap' : 'calendar';
}
