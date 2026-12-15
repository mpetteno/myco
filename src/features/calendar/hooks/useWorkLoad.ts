/*
 * Loads the work of the gardens the calendar covers, again whenever the scope, the garden,
 * the timeline or the visibility changes, and on refresh. A stale load is ignored.
 */

import { useEffect, useEffectEvent, useRef, useState } from 'react';
import type { Dispatch, SetStateAction } from 'react';

import type { GardenSummary, SavedGarden } from '@/domain/gardens/gardenDocument';
import { taskError } from '@/features/calendar/api/taskErrors';
import type { TimelineWorkCalendar, WorkData } from '@/features/calendar/types/workCalendar';
import { scopeGardenIds } from '@/features/calendar/utils/workScope';
import { listGardens } from '@/features/gardens/api/gardenRepository';
import { storageErrorText } from '@/shared/errors/gardenErrors';
import type { Translator } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';

import { usePlanRequest } from './usePlanRequest';
import type { PlanRequestScope } from './usePlanRequest';

/** What to load and when, and the plan request that waits for it. */
export type WorkLoadScope = {
  readonly garden: SavedGarden;
  readonly visible: boolean;
  readonly scope: string;
  readonly selectedKey: string;
  readonly timeline: TimelineWorkCalendar;
  readonly plan: Pick<PlanRequestScope, 'request' | 'onPlan'>;
};

/** The gardens and work loaded, the load's state, and its error, which opening an entry also sets. */
export type WorkLoad = {
  readonly gardens: readonly GardenSummary[];
  readonly data: WorkData;
  readonly loading: boolean;
  readonly error: string;
  readonly setError: Dispatch<SetStateAction<string>>;
  readonly refresh: () => void;
};

type LoadResult = { readonly available: readonly GardenSummary[]; readonly data: WorkData };

export function useWorkLoad({ garden, visible, scope, selectedKey, timeline, plan }: WorkLoadScope): WorkLoad {
  const { t } = useI18n();
  const [gardens, setGardens] = useState<readonly GardenSummary[]>([garden]);
  const [refresh, setRefresh] = useState(0),
    [data, setData] = useState<WorkData>({ tasks: [], events: [] });
  const [loading, setLoading] = useState(false),
    [error, setError] = useState('');
  const generation = useRef(0);
  const dropPlan = usePlanRequest({
    visible,
    request: plan.request,
    loading,
    loaded: data.loaded,
    onPlan: plan.onPlan,
  });
  // The timeline and translator of the render that starts a load, without making them triggers.
  const loadContext = useEffectEvent(() => ({ current: timeline, translate: t, dropPlan }));
  useEffect(() => {
    if (!visible) return;
    const token = ++generation.current;
    let active = true;
    const { current, translate, dropPlan: drop } = loadContext();
    // Reset here, not in render: a plan request sent with the switch to this view must not wait
    // for a load that render would mark as started one update early. The lint no longer flags
    // this reset because it follows an effect-event call; it is kept on purpose.
    setLoading(true);
    setError('');
    setData({ tasks: [], events: [] });
    const settle = (apply: () => void) => {
      if (active && token === generation.current) apply();
    };
    void (async () => {
      try {
        const { available, data: result } = await loadWork(
          { gardenId: garden.id, scope, selectedKey },
          current,
          translate,
        );
        settle(() => {
          setGardens(available);
          setData({ ...result, loaded: true });
        });
      } catch (problem) {
        settle(() => {
          setError(storageErrorText(taskError(problem), translate));
          drop();
        });
      } finally {
        settle(() => setLoading(false));
      }
    })();
    return () => {
      active = false;
    };
  }, [garden.id, scope, selectedKey, refresh, visible, timeline.revision]);
  return { gardens, data, loading, error, setError, refresh: () => setRefresh((value) => value + 1) };
}

// Checks the chosen gardens still exist, then loads their work.
async function loadWork(
  { gardenId, scope, selectedKey }: { gardenId: string; scope: string; selectedKey: string },
  timeline: TimelineWorkCalendar,
  t: Translator,
): Promise<LoadResult> {
  const available = await listGardens();
  const chosen = scopeGardenIds(scope, {
    all: available.map((item) => item.id),
    selected: selectedKey.split(',').filter(Boolean),
    current: gardenId,
  });
  if (chosen.some((id) => !available.some((item) => item.id === id))) throw Error(t('calendar.selectionStale'));
  return { available, data: await timeline.load(chosen) };
}
