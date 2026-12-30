/*
 * The stand-in for careMarkRepository in the UI tests: the care put aside is the fixture's
 * `careMarks`, which a mark adds to and an unmark takes from, as the database does: a mark it
 * already holds, by its id or as the same care not followed for the same crop, is not written
 * twice, and one already gone is taken back without an error. A mark of a care the catalogue
 * does not hold as first written (22023), or with the id of another garden's mark (42501), is
 * refused with all those sent with it, as mark_garden_care refuses it. Each change is logged in
 * `careMarkRequests`, and `careMarkGate` can hold or fail it, failing in the words of
 * careMarkErrors.ts.
 */

import type { CareMark } from '@/domain/calendar/careMarks';
import { careMarkTexts } from '@/features/calendar/api/careMarkErrors';
import type * as Real from '@/features/calendar/api/careMarkRepository';
import { errorCodes } from '@/shared/supabase/errorCodes';

import { wordedBy } from './failures';
import { clone, fixture, logTo, passGate, refusal, standsInFor } from './fixture';
import { catalogueCareRules } from './referenceRepository';

export const loadCareMarks: typeof Real.loadCareMarks = async (gardenIds) =>
  clone((fixture().careMarks ?? []).filter((mark) => gardenIds.includes(mark.gardenId)));

// The refusal of a database function, as the real repository throws it.
const refuse = (code: string) => wordedBy(careMarkTexts)(refusal(code));

export const markCare: typeof Real.markCare = async (gardenId, marks) => {
  const data = fixture();
  logTo('careMarkRequests', clone({ gardenId, marks }));
  await passGate(data.careMarkGate, wordedBy(careMarkTexts));
  const rules = new Set(catalogueCareRules().map(({ id }) => id));
  if (!marks.length || marks.length > 500 || marks.some(({ ruleId }) => !rules.has(ruleId)))
    throw refuse(errorCodes.invalidInput);
  const sent = new Set(marks.map(({ id }) => id));
  if (data.careMarks?.some((mark) => mark.gardenId !== gardenId && sent.has(mark.id)))
    throw refuse(errorCodes.notAllowed);
  // A mark the garden has, by its id or as the same care not followed for the same crop, stays as it is.
  const held = [...(data.careMarks ?? [])];
  for (const mark of marks) {
    const same = (other: CareMark) =>
      other.id === mark.id ||
      (mark.kind === 'not_followed' &&
        other.kind === 'not_followed' &&
        other.gardenId === gardenId &&
        other.ruleId === mark.ruleId &&
        other.cropId === mark.cropId);
    if (!held.some(same)) held.push({ ...clone(mark), gardenId });
  }
  data.careMarks = held;
};

export const unmarkCare: typeof Real.unmarkCare = async (gardenId, ids) => {
  const data = fixture();
  logTo('careMarkRequests', clone({ gardenId, removed: ids }));
  await passGate(data.careMarkGate, wordedBy(careMarkTexts));
  data.careMarks = (data.careMarks ?? []).filter((mark) => mark.gardenId !== gardenId || !ids.includes(mark.id));
};

standsInFor<typeof Real>({ loadCareMarks, markCare, unmarkCare });
