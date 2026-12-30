/*
 * The steps a proposal asks for, as the lines of its work: a dressing, the ground of each bed to
 * prepare, a composter's changes, or clearing plants or a mulch, which says where and, of a mulch,
 * what; taking some plants out of an area says how many, and which when they stand spent. A bed takes one line for each kind of change, whatever the number of its areas.
 */

import type { CatalogueText } from '@/domain/catalogue/catalogueTranslation';
import type { GardenDocument } from '@/domain/gardens/gardenDocument';
import { areaNumberList } from '@/domain/layout/areaOrder';
import { areaPlanFromBed, spentPlantStates } from '@/domain/layout/areaPlan';
import type { MulchLayer } from '@/domain/layout/mulchPlan';
import { spentCount, spentText } from '@/domain/layout/spentPlants';
import type { SpentMarks } from '@/domain/layout/spentPlants';
import type { I18n, TranslationKey } from '@/shared/i18n/i18n';
import { formatList } from '@/shared/i18n/lists';
import { isObject } from '@/shared/types/isObject';
import { isOneOf } from '@/shared/types/isOneOf';
import { formatSize } from '@/shared/units/length';

import { scopeAreas, scopeLabel, writtenScopeLabel } from './activityProposals';
import type { ActivityChange, ActivityProposal } from './activityProposals';
import { composterInstructions } from './composterWork';
import { lineKey, numberedLineKey } from './workItems';
import type { WorkLine } from './workItems';

type Documents = { readonly garden: GardenDocument; readonly base: GardenDocument };

// The language of the lines; without catalogue names a material goes by the name saved with it, and an area by its number alone.
type WorkI18n = I18n & { readonly display?: Pick<CatalogueText, 'material' | 'area'> };

// In the order they are done.
const areaSteps = ['remove', 'clear', 'adjust', 'add'] as const;

type AreaStep = (typeof areaSteps)[number];

const areaStepTexts = {
  remove: 'work.areasRemove',
  clear: 'work.areasClear',
  adjust: 'work.areasAdjust',
  add: 'work.areasAdd',
} as const satisfies Record<AreaStep, TranslationKey>;

/** The lines of a proposal's work; none for work that follows from what its areas grow. */
export function proposalWork(proposal: ActivityProposal, documents: Documents, i18n: WorkI18n): WorkLine[] {
  const { t } = i18n;
  const { type, changes = [], dressedAreas } = proposal;
  if (dressedAreas) return [{ key: 'dressing', text: t('work.dressing') }];
  if (type === 'composter')
    return changes
      .flatMap((change) => composterInstructions(change, i18n))
      .map((text, index) => ({ key: numberedLineKey('composter', index), text }));
  if (type === 'layout') {
    if (!changes.length) return [{ key: 'layout', text: t('work.layoutInstructions') }];
    return [...new Set(changes.map(({ bed }) => bed))].flatMap((bedId) =>
      groundWork(
        bedId,
        changes.filter(({ bed }) => bed === bedId),
        documents,
        i18n,
      ),
    );
  }
  return clearingWork(proposal, documents, i18n);
}

// Taking the plants or the mulch away. The areas of the work are written as the mark of their numbers; one that
// goes with them shows the number it had.
function clearingWork(proposal: ActivityProposal, documents: Documents, i18n: WorkI18n): WorkLine[] {
  const { t, locale, display } = i18n;
  const { changes = [] } = proposal;
  const plants = changes.flatMap((change) => plantsOutWork(change, proposal, documents, i18n));
  if (plants.length) return plants;
  const location = writtenScopeLabel(documents.garden, documents.base, proposal, t);
  const gone = changes.some(({ leaves }) => leaves);
  const cleared = changes.filter(({ facet, after }) => facet === 'mulch' && Array.isArray(after) && !after.length);
  if (!cleared.length) return [];
  const layers = cleared.flatMap(({ before }): MulchLayer[] => (Array.isArray(before) ? before : []));
  const names = new Map(layers.map(({ material }) => [material.id, display?.material(material) ?? material.name]));
  const materials = formatList(names.values(), locale, 'unit');
  return [{ key: 'clear-mulch', text: t(gone ? 'work.clearMulchGone' : 'work.clearMulch', { location, materials }) }];
}

// The line for the plants one change takes out of its area: some of them, or all. Work on several areas
// names each with what grows there, as its title names none, and by the number it has when the line is written.
function plantsOutWork(
  change: ActivityChange,
  proposal: ActivityProposal,
  { garden, base }: Documents,
  { t, display }: WorkI18n,
): WorkLine[] {
  const { facet, area: areaId, positions = [], leaves } = change;
  const removal = facet === 'plant-removal';
  if (!removal && !(facet === 'crop' && change.after === null)) return [];
  const shared = !proposal.areaId && !!areaId;
  const bed = shared ? base.beds.find(({ id }) => id === change.bed) : undefined;
  const area = bed && areaPlanFromBed(bed).areas.find(({ id }) => id === areaId);
  const crop = area && area.kind !== 'unplanted' ? display?.area(area, t) : undefined;
  const place = shared
    ? scopeLabel(garden, base, { bedId: proposal.bedId, areaId }, t)
    : writtenScopeLabel(garden, base, proposal, t);
  const location = crop ? t('work.placeWithCrop', { place, crop }) : place;
  const key = (step: string) => (shared ? lineKey(step, areaId) : step);
  if (!removal)
    return [
      { key: key('clear-planting'), text: t(leaves ? 'work.clearPlantingGone' : 'work.clearPlanting', { location }) },
    ];
  const kinds = spentText(t, spentCount(removedMarks(change)));
  const text = t(kinds ? 'work.removeSpent' : 'work.removePlants', { location, count: positions.length, kinds });
  return [{ key: key('remove-plants'), text }];
}

// The marks the plants a change takes out had when it was planned.
function removedMarks({ before, positions = [] }: ActivityChange): SpentMarks {
  const marks = isObject(before) && isObject(before.spentPlantPositions) ? before.spentPlantPositions : {};
  return Object.fromEntries(
    positions.flatMap((position) => {
      const state = marks[position];
      return isOneOf(spentPlantStates, state) ? [[position, state] as const] : [];
    }),
  );
}

function groundWork(
  bedId: string | null,
  changes: readonly ActivityChange[],
  { garden, base }: Documents,
  { t, locale }: I18n,
): WorkLine[] {
  const scope = scopeLabel(garden, base, { bedId: bedId ?? undefined }, t);
  const whole = changes.find((change) => change.facet === 'bed' || change.facet === 'garden');
  const bed = garden.beds.find(({ id }) => id === bedId);
  const line = (step: string, text: string): WorkLine => ({ key: lineKey(step, bedId), text });
  if (whole && whole.after == null) return [line('remove-bed', t('work.layoutRemove', { scope }))];
  if (bed && whole && whole.before == null) {
    const names = { bed: bed.name, size: formatSize(bed, locale), count: scopeAreas(bed).length };
    return [line('prepare-bed', t(names.count > 1 ? 'work.prepareBedAreas' : 'work.prepareBed', names))];
  }
  const areas = areaChanges(changes);
  const steps = areaSteps.flatMap((step) => {
    const place = step === 'remove' ? base : garden;
    const order = place.beds.filter(({ id }) => id === bedId).flatMap(scopeAreas);
    const numbers = order.flatMap((area, index) => (areas.get(area) === step ? [index + 1] : []));
    if (!numbers.length) return [];
    const list = areaNumberList(numbers, locale);
    return [line(step, t(areaStepTexts[step], { bed: scope, count: numbers.length, numbers: list }))];
  });
  return [...(whole ? [line('adjust-bed', t('work.layoutAdjust', { scope }))] : []), ...steps];
}

// What is done to each area: clearing one that is planted prepares its new size too.
function areaChanges(changes: readonly ActivityChange[]): Map<string, AreaStep> {
  const steps = new Map<string, AreaStep>();
  for (const change of changes)
    if (change.area && steps.get(change.area) !== 'clear') steps.set(change.area, stepOf(change));
  return steps;
}

function stepOf({ facet, before, after }: ActivityChange): AreaStep {
  if (facet === 'prepare-area') return 'clear';
  if (after === null) return 'remove';
  return before === null ? 'add' : 'adjust';
}
