// What the plan screen changes in the seedbed before the draft is saved: another number
// of seeds for a link that is already saved, or a link that the plan takes over, as for a
// transplant added by hand. Such a link is marked as managed by the plan and for
// transplanting only.

import type { GardenDocument } from '@/domain/gardens/gardenDocument';
import { emptySeedbed } from '@/domain/seedbed/seedbed';
import type { SeedbedLink } from '@/domain/seedbed/seedbed';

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
