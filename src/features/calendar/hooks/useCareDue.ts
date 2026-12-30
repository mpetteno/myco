/*
 * The care to do in one garden: worked out, on every draw, from the garden as last recorded, its
 * activities, the care rules of the catalogue and the care the garden put aside. Nothing of it is
 * stored but those choices. Skipping a row, or not following it, is saved at once and can be
 * taken back from the Undo message, which goes when its screen is left. The list is drawn in the
 * garden's pages and in the plan of a draft, so it keeps no save beside them: each choice is sent
 * through the save of the screen it is drawn in (workSaveScope.ts), which reads the choices
 * again before it answers. See docs/activities.md, "Care after planting".
 */

import { useQuery } from '@tanstack/react-query';
import { useContext, useId } from 'react';

import { notFollowedMarks, skippedMarks } from '@/domain/calendar/careChoices';
import { careAdvice, careNotFollowed, careRows } from '@/domain/calendar/careDue';
import type { CareRow } from '@/domain/calendar/careDue';
import type { NewCareMark } from '@/domain/calendar/careMarks';
import { markCare, unmarkCare } from '@/features/calendar/api/careMarkRepository';
import { careMarksKey, careMarksQuery } from '@/features/calendar/api/queries';
import type { CareDue, CareGarden, CareListed } from '@/features/calendar/types/careDue';
import { referenceRead } from '@/features/catalogue/api/queries';
import { useWithPlantCatalogue } from '@/features/catalogue/hooks/useWithPlantCatalogue';
import { useSaveWork } from '@/features/records/hooks/workSaveScope';
import { useSave } from '@/shared/hooks/useSave';
import type { Message } from '@/shared/i18n/i18n';
import { ScreenShownScope } from '@/shared/navigation/ScreenShownScope';
import { watchScreen } from '@/shared/ui/screenInFront';
import { useUndoMessage } from '@/shared/ui/undoMessages';
import { addDays } from '@/shared/units/days';

// Choices to set, or the ids of choices to take back.
type Change = { readonly set: readonly NewCareMark[] } | { readonly removed: readonly string[] };

// How many days ahead care still to come is listed.
const CARE_AHEAD_DAYS = 7;

/** The last day a list of the care to do now and in the next days looks at. */
export const careListedUntil = (today: string): string => addDays(today, CARE_AHEAD_DAYS) ?? today;

/** The care to do in `garden`, as much of it as `listed` says, and the ways to put it aside. */
export function useCareDue(garden: CareGarden, listed: CareListed = 'next'): CareDue {
  const saveWork = useSaveWork();
  const headingId = useId();
  const undo = useUndoMessage(useContext(ScreenShownScope));
  const marksRead = useQuery(careMarksQuery(garden.id));
  const catalogue = useWithPlantCatalogue(referenceRead);
  const marks = marksRead.data;
  const references = catalogue.data;
  const until = careListedUntil(garden.today);
  const all = marks && references ? careRows({ ...garden, rules: references.care_rules, marks }) : [];
  // What an activity plans is in a calendar as that activity.
  const toDo = all.filter(({ state }) => state !== 'planned');
  const dayOf = (row: CareRow) => (row.state === 'due' ? garden.today : row.date);
  const rows = listedRows();
  // What a list of the next days leaves for later.
  const later = listed === 'next' ? all.filter((row) => row.date > until) : [];
  const counts = new Map<string, number>();
  for (const row of toDo) counts.set(dayOf(row), (counts.get(dayOf(row)) ?? 0) + 1);
  // The care not followed is listed with the care of the whole garden in the next days.
  const notFollowed =
    marks && references && !garden.place && listed === 'next'
      ? careNotFollowed(references.care_rules, marks).map((row) => ({
          ...row,
          crops: references.plantCatalogue.crops.filter(({ id }) => row.cropIds.includes(id)),
        }))
      : [];

  function listedRows() {
    if (listed === 'all') return all;
    if (listed === 'next') return all.filter((row) => row.date <= until);
    return toDo.filter((row) => dayOf(row) >= listed.from && dayOf(row) <= listed.to);
  }

  // The list's own pending and failure, and the ids of the choices it sets, the same when they are sent
  // again; the screen's save sends the change and reads the choices again.
  const saving = useSave<Change, readonly string[]>({
    name: 'careMarks',
    requestIds: (change) => ('set' in change ? change.set.length : 0),
    save: async (change, ids) => {
      await saveWork({
        gardenId: garden.id,
        marks: [careMarksKey(garden.id)],
        send: () => sendChoices(garden.id, change, ids),
      });
      return 'set' in change ? ids : [];
    },
  });

  async function putAside(set: readonly NewCareMark[], message: Message) {
    undo.dismiss();
    if (!set.length) return;
    const inFront = watchScreen();
    const outcome = await saving.run({ set });
    // Saved once the person went elsewhere, the choice stands and no message follows them there.
    if (outcome.status !== 'saved' || !inFront()) return;
    const ids = outcome.result;
    undo.show({
      message,
      onUndo: () => void saving.run({ removed: ids }),
      focus: () => document.getElementById(headingId),
    });
  }

  const unread =
    (marks === undefined && marksRead.isError && !marksRead.isFetching) ||
    (references === undefined && catalogue.isError && !catalogue.isFetching);
  return {
    garden,
    rows,
    later,
    advice: references ? careAdvice({ ...garden, rules: references.care_rules }) : [],
    counts,
    notFollowed,
    empty: !rows.length && !notFollowed.length && !unread && !saving.failure,
    unread,
    retry: () => {
      void marksRead.refetch();
      void catalogue.refetch();
    },
    pending: saving.pending,
    failure: saving.failure,
    headingId,
    skip: (row) => void putAside(skippedMarks(row, garden.today), { key: 'care.skippedNotice' }),
    skipAll: (skipped) =>
      void putAside(
        skipped.flatMap((row) => skippedMarks(row, garden.today)),
        { key: 'care.skippedAllNotice', values: { count: skipped.length } },
      ),
    stopFollowing: (row) => void putAside(notFollowedMarks(row), { key: 'care.notFollowedNotice' }),
    followAgain: (row) => {
      undo.dismiss();
      void saving.run({ removed: row.markIds });
    },
  };
}

// Each choice set takes its id from `ids`, in order; one taken back is named by its own.
function sendChoices(gardenId: string, change: Change, ids: readonly string[]): Promise<void> {
  if ('removed' in change) return unmarkCare(gardenId, change.removed);
  return markCare(
    gardenId,
    change.set.map((mark, index) => ({ ...mark, id: ids[index] })),
  );
}
