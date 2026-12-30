/*
 * The crop ideas as they are offered, in five groups. Recommended have something in their
 * favour; to try are a few never grown; fine have no warning; better not have one. Seed
 * mixtures are a group of their own. What the draft has in the area already comes first in its
 * group. See docs/suggestions.md, "Groups of ideas".
 */

import type { GroundObservation } from './groundHistory';
import type { PlantingSuggestion } from './suggestionCandidates';

export type IdeaGroups = {
  readonly recommended: readonly PlantingSuggestion[];
  readonly toTry: readonly PlantingSuggestion[];
  readonly fine: readonly PlantingSuggestion[];
  readonly avoid: readonly PlantingSuggestion[];
  readonly manure: readonly PlantingSuggestion[];
};

// How a crop idea stands: something speaks for it, nothing against it, or something against it.
const ideaStandings = ['recommended', 'fine', 'avoid'] as const;

type Standing = (typeof ideaStandings)[number];

// How many crops never grown are put forward.
const TO_TRY = 3;

/**
 * Groups the candidates, given best first. In each group of crops what is in the draft comes first,
 * then the crops grown here before.
 */
export function groupIdeas(
  candidates: readonly PlantingSuggestion[],
  history: readonly GroundObservation[],
): IdeaGroups {
  const grown = new Set(history.map((observation) => observation.crop.id));
  const families = new Set(history.map((observation) => observation.crop.familyId));
  const ideas = candidates
    .filter(({ category }) => category === 'planting')
    .sort((a, b) => plannedFirst(a, b) || Number(!isGrown(a, grown)) - Number(!isGrown(b, grown)));
  const of = (standing: Standing) => ideas.filter((idea) => standingOf(idea) === standing);
  const toTry = neverGrown(of('fine'), grown, families);
  return {
    recommended: of('recommended'),
    toTry,
    fine: of('fine').filter((idea) => !toTry.includes(idea)),
    avoid: of('avoid'),
    manure: candidates.filter(({ category }) => category === 'green_manure').sort(plannedFirst),
  };
}

function plannedFirst(first: PlantingSuggestion, second: PlantingSuggestion): number {
  return Number(!first.planned) - Number(!second.planned);
}

function standingOf({ reasons, season }: PlantingSuggestion): Standing {
  if (reasons.some((reason) => reason.caution)) return 'avoid';
  const favoured = reasons.some(
    (reason) =>
      reason.code === 'suggestions.rotationGood' ||
      reason.code === 'suggestions.manureGood' ||
      reason.code === 'suggestions.companionGood',
  );
  return favoured && season === 'now' ? 'recommended' : 'fine';
}

function isGrown({ crops }: PlantingSuggestion, grown: ReadonlySet<string>): boolean {
  return crops.some((crop) => grown.has(crop.id));
}

// A few crops never grown that can go in now, each of another family, and of families never
// grown before the others. A crop without distances is only a green manure.
function neverGrown(
  ideas: readonly PlantingSuggestion[],
  grown: ReadonlySet<string>,
  families: ReadonlySet<string>,
): PlantingSuggestion[] {
  const open = ideas.filter(({ planned, season, crops: [crop] }) => {
    return !planned && season === 'now' && !grown.has(crop.id) && !!crop.rowSpacingCm;
  });
  const newFamily = ({ crops: [crop] }: PlantingSuggestion) => !families.has(crop.familyId);
  const picked = new Map<string, PlantingSuggestion>();
  for (const idea of [...open.filter(newFamily), ...open.filter((idea) => !newFamily(idea))]) {
    const family = idea.crops[0].familyId;
    if (picked.size < TO_TRY && !picked.has(family)) picked.set(family, idea);
  }
  return [...picked.values()];
}
