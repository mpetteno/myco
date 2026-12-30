/*
 * The details of a change of the garden as the fields of its dialog hold them. A saved text names
 * the areas of its work by a mark (`areaMark.ts`): the fields show it with the numbers in place,
 * and a text a person left as it was shown is saved as it was written, with its mark.
 */

import { useState } from 'react';

import type { ActivityDetails, Activity } from '@/domain/activities/activities';
import { takesPlantsOut } from '@/domain/activities/activityOrder';
import { sharedAreas } from '@/domain/activities/activityProposals';
import { generateActivityWork } from '@/domain/activities/activityWork';
import type { ActivityWork, WorkLanguage } from '@/domain/activities/activityWork';
import { shownTexts, typedTexts } from '@/domain/activities/areaMark';
import { sownCrop } from '@/domain/activities/cropSowing';
import { greenManureCutWork } from '@/domain/activities/greenManurePlan';
import { mulchLayer } from '@/domain/activities/mulchLayers';
import type { SavedGarden } from '@/domain/gardens/gardenDocument';
import type { DialogAction } from '@/features/actual-state/types/gardenChange';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { sameData } from '@/shared/types/sameData';

/**
 * What the dialog opens with: the date, the title as it is saved, with the numbers it shows at
 * their mark, the notes, and the bed of new work.
 */
export type DialogStart = { date: string; title: string; areaNumbers?: string; notes?: string; bedId?: string };

/** What is changed: the kind of change, the garden it is made in, what the dialog opens with, and the planned work it is about. */
export type ChangedWork = {
  readonly action: DialogAction;
  readonly garden: SavedGarden;
  readonly start: DialogStart;
  readonly activity: Activity | undefined;
};

export type ChangeDetails = {
  /** The details as the fields show them. */
  readonly details: ActivityDetails;
  /** Takes what a person typed in a field. */
  readonly change: (details: ActivityDetails) => void;
  /** Whether a person changed any of them. */
  readonly changed: boolean;
  /** The details as they are saved. */
  readonly written: () => ActivityDetails;
  /** Writes the work of a planned activity again from its plan. Missing when it does not follow from one. */
  readonly generate: (() => void) | undefined;
};

/** The details in the fields of a change, shown with the numbers of the areas and saved with their mark. */
export function useChangeDetails({ action, garden, start, activity }: ChangedWork): ChangeDetails {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const numbers = start.areaNumbers;
  const [details, setDetails] = useState<ActivityDetails>(() =>
    shownTexts(startDetails(garden, start, activity, { t, locale, display }), numbers),
  );
  const [initial] = useState(details);
  const planned = action === 'revise' ? plannedWork(garden, activity, details, { t, locale, display }) : undefined;
  return {
    details,
    change: (typed) => setDetails(typed),
    changed: !sameData(details, initial),
    written: () => typedTexts(details, numbers, [{ ...activity, title: start.title }, planned ?? {}]),
    generate: planned && (() => setDetails({ ...details, ...shownTexts(planned, numbers) })),
  };
}

// The work as the dialog opens it: the planned activity's own, or new work written from the garden.
function startDetails(
  garden: SavedGarden,
  { date, title, notes = '', bedId = '' }: DialogStart,
  activity: Activity | undefined,
  language: WorkLanguage,
): ActivityDetails {
  return {
    gardenId: garden.id,
    bedId: activity?.bedId ?? bedId,
    activityType: activity?.activityType ?? 'planting',
    plannedDate: date,
    title,
    notes,
    ...(activity
      ? { workRecap: activity.workRecap ?? '', workItems: structuredClone(activity.workItems ?? []) }
      : generateActivityWork(garden, { bedId, activity: 'planting' }, language)),
  };
}

// The work of a planned activity written again. None when it does not follow from what its areas grow:
// the steps of a preparation, a dressing or a clearing are written from the draft, with its changes.
function plannedWork(
  garden: SavedGarden,
  activity: Activity | undefined,
  { bedId, activityType }: ActivityDetails,
  language: WorkLanguage,
): ActivityWork | undefined {
  if (!activity?.plannedSnapshot || activity.amendments) return undefined;
  if (activity.greenManureCut) return greenManureCutWork(activity.greenManureCut.profile, language.t);
  const { areaId, activityChanges: changes } = activity;
  if (takesPlantsOut({ type: activityType, changes })) return undefined;
  const areaIds = sharedAreas({ type: activityType, areaId, changes });
  const part = { layer: mulchLayer({ changes })?.number, cropKey: sownCrop({ changes }) };
  const target = { bedId, activity: activityType, areaId, areaIds, ...part };
  const work = generateActivityWork({ ...garden, ...activity.plannedSnapshot }, target, language);
  return work.workItems.length ? work : undefined;
}
