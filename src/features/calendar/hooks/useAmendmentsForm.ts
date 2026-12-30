/*
 * The materials of work already recorded: the newest copy of the activity that holds them, and the
 * form that corrects them. A screen may show an activity it read before the last correction, so
 * the copy among the garden's work is taken when it is newer. The form saves through the save of
 * the screen it is drawn in (workSaveScope.ts), which shows what the save answered among that work.
 */

import { useQuery } from '@tanstack/react-query';

import type { ListedActivity } from '@/domain/activities/activities';
import type { AmendmentToSpread } from '@/domain/activities/amendments';
import { saveAmendments } from '@/features/records/api/activityRepository';
import { workQuery } from '@/features/records/api/queries';
import { useSaveWork } from '@/features/records/hooks/workSaveScope';
import type { DataError } from '@/shared/errors/dataError';
import { useSave } from '@/shared/hooks/useSave';

/** The form of the materials of recorded work. */
export type AmendmentsForm = {
  readonly pending: boolean;
  readonly failure: DataError | undefined;
  /** Saves the materials; answers whether they were saved. */
  readonly save: (amendments: readonly AmendmentToSpread[]) => Promise<boolean>;
};

/** `activity` as it was last read or saved. */
export function useNewestActivity(activity: ListedActivity): ListedActivity {
  const { data } = useQuery({ ...workQuery(activity.gardenId), enabled: false });
  const listed = data?.activities.find(({ id }) => id === activity.id);
  return listed && listed.version > activity.version ? listed : activity;
}

/** The form that corrects the materials spread by `activity`. */
export function useAmendmentsForm(activity: ListedActivity): AmendmentsForm {
  const saveWork = useSaveWork();
  // The form's own pending and failure; the screen's save sends the change, under a key that names it.
  const saving = useSave<readonly AmendmentToSpread[], void>({
    name: 'amendments',
    save: (amendments) =>
      saveWork({
        gardenId: activity.gardenId,
        key: JSON.stringify(['amendments', activity.id, activity.version, amendments]),
        send: ([requestId]) => saveAmendments(activity, amendments, requestId),
      }),
  });
  return {
    pending: saving.pending,
    failure: saving.failure,
    save: async (amendments) => (await saving.run(amendments)).status === 'saved',
  };
}
