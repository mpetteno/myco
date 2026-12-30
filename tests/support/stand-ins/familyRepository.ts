/*
 * The stand-in for familyRepository in the UI tests: the family is saved as the stand-in for
 * catalogueRepository saves one, logged in `writes` and kept in the fixture's catalogue, and the
 * changes to its care rules go with that write, under `care`. Each rule written is answered at
 * the version after the one it was loaded at, a new one under an id made from its row's key.
 * As the database does, a family of another version than the one named is refused as changed,
 * and the same request sent again, as after `losing('saveCatalogueEntry')`, writes nothing and
 * gets the answer of the first.
 */

import { catalogueTexts } from '@/features/catalogue/api/catalogueErrors';
import type * as Real from '@/features/catalogue/plants/api/familyRepository';

import { saveFamily } from './catalogueRepository';
import { wordedBy } from './failures';
import { fixture, refusal, replayed, standsInFor, wroteRow } from './fixture';

// What the last save of each family answered, for the same request sent again.
const written = new Map<string, Real.WrittenFamily>();

export const saveFamilyEditor: typeof Real.saveFamilyEditor = async (details, current, changes, requestId) => {
  const mapError = wordedBy(catalogueTexts);
  const row = `family ${current.id}`;
  const content = { details, current, changes };
  const held = () => fixture().catalogue?.families.find(({ id }) => id === current.id);
  if (replayed(row, requestId, content, mapError)) return written.get(row) as Real.WrittenFamily;
  const loaded = held();
  if (loaded && loaded.version !== current.version) throw mapError(refusal('40001'));
  // A write whose answer is lost was still written: it is remembered before the loss is thrown on.
  let lost: unknown;
  const family = await saveFamily(details, current).catch((problem: unknown) => {
    const saved = held();
    if (!saved || saved.version === loaded?.version) throw problem;
    lost = problem;
    return saved;
  });
  const log = fixture().writes?.at(-1);
  if (log) log.care = changes.map(({ change }) => change);
  const answer: Real.WrittenFamily = {
    family,
    rows: new Map(
      changes.map(({ key, change }) => [
        key,
        change.remove ? null : { id: change.id ?? `saved-${key}`, version: (change.version ?? 0) + 1 },
      ]),
    ),
  };
  wroteRow(row, requestId, content);
  written.set(row, answer);
  if (lost) throw lost;
  return answer;
};

standsInFor<typeof Real>({ saveFamilyEditor });
