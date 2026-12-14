/*
 * What the plan screen changes in the seedbed before the draft is saved: another number
 * of seeds for a link that is already saved, or a link that the plan takes over, as for a
 * transplant added by hand. Such a link is marked as managed by the plan and for
 * transplanting only.
 */

import type { ReferenceData } from '@/domain/catalogue/referenceModel';
import type { GardenDocument } from '@/domain/gardens/gardenDocument';
import { plantSelectionKey } from '@/domain/layout/plantingPlan';
import { bufferedSowingPlan } from '@/domain/seedbed/recordedSeedbed';
import { emptySeedbed } from '@/domain/seedbed/seedbed';
import type { SeedbedLink } from '@/domain/seedbed/seedbed';

import { scopedSeedbed } from './draftActivityPlan';
import type { Suggestion } from './draftActivityPlan';
import type { DraftSource } from './gardenTimeline';
import { scopedRowSeedbed, sowingCrop } from './plannerRows';
import type { PlannerRow } from './plannerRows';

/** Either a sowing count override (`countOnly`) or the seedbed link of a transplant added by hand. */
export type SeedbedChange = {
  readonly link: SeedbedLink;
  readonly countOnly?: true;
  readonly manualTransplantId?: string;
};

/** The garden with the seedbed changes applied. The same garden when they change nothing. */
export function gardenWithSeedbedChanges<Garden extends GardenDocument>(
  garden: Garden,
  savedLinks: ReadonlyMap<string, SeedbedLink>,
  changes: ReadonlyMap<string, SeedbedChange>,
): Garden {
  if (!changes.size) return garden;
  const seedbed = garden.seedbed ?? emptySeedbed;
  const links = new Map(savedLinks);
  let changed = false;
  for (const [key, { link, countOnly, manualTransplantId }] of changes) {
    const previous = links.get(key);
    if (countOnly) {
      if (!previous || previous.sowCount === link.sowCount) continue;
      const { sowCount: _sowCount, ...destination } = previous;
      links.set(key, link.sowCount === undefined ? destination : { ...destination, sowCount: link.sowCount });
      changed = true;
      continue;
    }
    if ((!previous && !manualTransplantId) || previous?.transplantOnly) continue;
    changed = true;
    const {
      transplantOnly: _transplantOnly,
      sowCount: _sowCount,
      sowTarget: _sowTarget,
      ...destination
    } = previous ?? link;
    links.set(key, { ...destination, sowingManagedInPlanner: true, transplantOnly: true });
  }
  return changed ? { ...garden, seedbed: { ...seedbed, links: [...links.values()] } } : garden;
}

/**
 * How rows read while seedbed links are changed and not saved. Only the crops of the changed links are touched:
 * a proposed sowing takes the new proposal for its crop, or goes when a sowing added by hand covers that crop;
 * a sowing or transplant added by hand takes the lines the garden now gives it. A row that is a batch stays as it is.
 */
export function seedbedProjection(
  garden: DraftSource['garden'],
  changes: ReadonlyMap<string, SeedbedChange>,
  sowingProposals: readonly Suggestion[],
  rows: readonly PlannerRow[],
): (row: PlannerRow) => PlannerRow[] {
  const changedCrops = new Set([...changes.values()].map(({ link }) => link.cropKey));
  const scopedSowings = changedCrops.size ? scopedSeedbed(garden, 'seedbed_sowing', {}) : [];
  const plannedSowings = new Map(sowingProposals.map((proposal) => [sowingCrop(proposal), proposal]));
  const manualSowingCrops = new Set(
    rows
      .filter((row) => row.activityType === 'seedbed_sowing' && !row.suggestion)
      .flatMap((row) => (row.seedbedPlan ?? []).map((line) => plantSelectionKey(line.plant))),
  );
  return (row) => {
    if (!changedCrops.size || row.sowingBatchId) return [row];
    if (row.activityType === 'transplant' && !row.suggestion) {
      return [{ ...row, seedbedPlan: scopedRowSeedbed(garden, 'transplant', row) }];
    }
    if (row.activityType !== 'seedbed_sowing') return [row];
    if (row.suggestion) {
      const crop = sowingCrop(row.suggestion);
      if (!crop || !changedCrops.has(crop)) return [row];
      const suggestion = plannedSowings.get(crop);
      return suggestion && !manualSowingCrops.has(crop)
        ? [{ ...row, suggestion, seedbedPlan: suggestion.seedbedPlan }]
        : [];
    }
    const seedbedPlan = row.seedbedPlan?.flatMap((line) => {
      const crop = plantSelectionKey(line.plant);
      if (!changedCrops.has(crop)) return [line];
      return scopedSowings.filter((value) => plantSelectionKey(value.plant) === crop);
    });
    return seedbedPlan?.length ? [{ ...row, seedbedPlan }] : [];
  };
}

/** A sowing that is not a batch yet, with the spare seeds its links ask for. Any other row as it is. */
export function bufferedSowing(
  row: PlannerRow,
  links: ReadonlyMap<string, SeedbedLink>,
  references: ReferenceData | null,
): PlannerRow {
  return row.activityType === 'seedbed_sowing' && !row.sowingBatchId && row.seedbedPlan
    ? { ...row, seedbedPlan: bufferedSowingPlan(row.seedbedPlan, links, references) }
    : row;
}
