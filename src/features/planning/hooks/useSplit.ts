/*
 * Divides a completed planting of a plan draft into turns: the draft plants its area in turns, the
 * activity keeps the plants of the first one on its day, and the review, read again, proposes the
 * others. The draft is saved first: when the division is refused after that, nothing was planted or lost.
 */

import { useState } from 'react';

import type { Activity } from '@/domain/activities/activities';
import type { RelatedActivity } from '@/domain/activities/activityProposals';
import { withAreaNumbers } from '@/domain/activities/areaMark';
import { savedDraftSource } from '@/domain/activities/drafts';
import type { DraftSource } from '@/domain/activities/drafts';
import { transplantWork } from '@/domain/activities/newDraftActivities';
import {
  dividedTurns,
  firstTurnProposal,
  firstTurnWork,
  wholePlanting,
  withAreaTurns,
} from '@/domain/activities/splitPlanting';
import type { TransplantArea } from '@/domain/activities/transplantPositions';
import { documentOf, sameDocument, validateGarden } from '@/domain/gardens/gardenDocument';
import type { Succession } from '@/domain/layout/succession';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { loadOwnCompletedActivity } from '@/features/planning/api/plannedActivityRepository';
import type { DraftPlanState } from '@/features/planning/types/draftPlan';
import { splitPlanting } from '@/features/records/api/completedActivityRepository';
import { saveDraft } from '@/features/records/api/draftRepository';
import { invalidError, toDataError } from '@/shared/errors/dataError';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { watchScreen } from '@/shared/ui/screenInFront';

import type { DraftRefresh } from './useDraftRefresh';

/** A completed planting being divided, with its area as the draft lays it out. */
export type SplitPlanting = { readonly activity: Activity; readonly target: TransplantArea };

export type Split = {
  /** The planting the person is asked about, while they are. */
  readonly splitting: SplitPlanting | undefined;
  /** Asks in how many turns to divide a completed planting. */
  readonly askSplit: (completed: RelatedActivity) => Promise<void>;
  readonly closeSplit: () => void;
  /** Divides the planting asked about. A failure is thrown for the dialog to show. */
  readonly split: (succession: Succession) => Promise<void>;
};

/** Divides completed plantings, and rebuilds the plan. */
export function useSplit(plan: DraftPlanState, { refreshSavedPlan }: DraftRefresh): Split {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const { source, garden, review } = plan;
  const [splitting, setSplitting] = useState<SplitPlanting>();

  async function askSplit(completed: RelatedActivity) {
    const target = wholePlanting(completed, garden, review.base);
    if (!target || plan.unplanDisabled || plan.needsDraftSave) return;
    plan.clearFailure();
    const inFront = watchScreen();
    await plan.read(async () => {
      const activity = await loadOwnCompletedActivity(completed.id, { gardenId: garden.id, draftId: source.draftId });
      if (inFront())
        setSplitting({ activity: { ...activity, title: completed.title, areaNumbers: completed.areaNumbers }, target });
    });
  }

  // The planting as the first of `turns`: its plants, its title and its work.
  function firstTurn({ activity }: SplitPlanting, turns: readonly (readonly string[])[]) {
    const [positions] = turns;
    const [line] = plan.scopedTransplantOptions({ type: 'transplant', bedId: activity.bedId, areaId: activity.areaId });
    const proposal = firstTurnProposal({ bedId: activity.bedId, areaId: activity.areaId }, line, turns.length);
    const row = plan.newRow(proposal, { automatic: true });
    const written = transplantWork(row, positions.length, { garden, t, locale, display });
    const workItems = written ? firstTurnWork(activity.workItems ?? [], written) : (activity.workItems ?? []);
    return { positions, title: row.title, workItems };
  }

  // The draft with the area planted in turns: the one there is when it is already.
  async function draftInTurns({ activity }: SplitPlanting, succession: Succession): Promise<DraftSource> {
    const current = documentOf(source.garden);
    const document = withAreaTurns(current, activity, succession);
    if (!source.draftId || sameDocument(document, current)) return source;
    const problem = invalidError(validateGarden(document));
    if (problem) throw problem;
    const key = JSON.stringify(['save-draft-turns', source.version, document]);
    const draft = { id: source.draftId, currentVersion: source.version, title: source.title, document };
    const saved = await plan.request(key, (id) => saveDraft(garden.id, draft, id));
    plan.onDraftChanged(saved);
    return savedDraftSource(saved, garden);
  }

  async function rebuild(next: DraftSource, divided?: Activity) {
    const refresh = {
      source: next,
      keepSowings: true,
      removedKeys: new Set<string>(),
      editedRows: plan.projectedRows,
      notice: divided
        ? {
            key: 'planning.activityDivided' as const,
            values: { activity: withAreaNumbers(divided.title, divided.areaNumbers) },
          }
        : undefined,
    };
    plan.edit({ type: 'refreshStarted', refresh });
    await refreshSavedPlan(refresh);
  }

  async function split(succession: Succession) {
    if (!splitting) return;
    const { activity, target } = splitting;
    const part = firstTurn(splitting, dividedTurns(target, succession));
    await plan
      .attempt(async () => {
        const next = await draftInTurns(splitting, succession);
        const key = JSON.stringify(['split', activity.id, activity.version, part]);
        try {
          await plan.request(key, (id) => splitPlanting(activity, part, id));
        } catch (problem) {
          if (next !== source) await rebuild(next);
          throw problem;
        }
        setSplitting(undefined);
        plan.onUndone();
        await rebuild(next, activity);
      })
      .catch((problem: unknown) => {
        // The dialog says why; the plan behind it offers to reload when it is out of date.
        if (toDataError(problem).kind === 'conflict') plan.fail(problem);
        throw problem;
      });
  }

  return { splitting, askSplit, closeSplit: () => setSplitting(undefined), split };
}
