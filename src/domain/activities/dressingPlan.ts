/*
 * The base dressing of an activity: for each group of areas that ask for the same, every material
 * with its amount and a suggested mix, the one chosen, and the lines to spread that follow. An
 * area with several crops takes the average of their doses, and none of a material that does not
 * suit one of them. What was spread in the last twelve months is taken off. The mix is half
 * compost and half manure for demanding crops, half pellets for the others: the proportions are
 * the app's own. See docs/activities.md, "Base dressing".
 */

import { cropDose } from '@/domain/catalogue/baseDressing';
import type { DressingKind, DressingMaterial } from '@/domain/catalogue/baseDressing';
import { effectiveGuidance } from '@/domain/catalogue/cropGuidance';
import type { ProductCatalogue } from '@/domain/catalogue/productCatalogue';
import type { ReferenceTablesWithCrops } from '@/domain/catalogue/referenceTables';
import type { CropSnapshot } from '@/domain/layout/cropSnapshot';
import { cropSelectionKey } from '@/domain/layout/cropSnapshot';
import { areaCm2, intersect } from '@/domain/layout/geometry';
import { absoluteFootprint } from '@/domain/layout/groundWork';
import { CM2_PER_M2 } from '@/shared/units/area';

import { roundedGrams } from './amendmentAmounts';
import { materialLine } from './amendments';
import type { AmendmentEdits, AmendmentToSpread, NumberedArea } from './amendments';
import { dressedShare, dressingsOn, fedCrops } from './preparationAmendments';
import type { AmendmentScope, DressingHistory, DressingOnGround } from './preparationAmendments';

/** The choice of the suggested mix, and that of spreading nothing; any other is the key of a material. */
export const MIX = 'mix';
export const NO_DRESSING = 'none';

/** What the advice reads: the catalogue, the history, and how the reader's language names a material. */
export type DressingSources = {
  readonly materials: readonly DressingMaterial[];
  readonly rates: ProductCatalogue['rates'];
  readonly references: ReferenceTablesWithCrops;
  readonly history: DressingHistory;
  /** The day the activity is planned for, or today. */
  readonly day: string;
  readonly nameOf: (material: DressingMaterial) => string;
};

type DressingPart = { readonly material: DressingMaterial; readonly grams: number };

/** One way to feed a group: the mix, or a material alone. Without parts it asks for nothing. */
export type DressingOption = {
  readonly key: string;
  readonly material?: DressingMaterial;
  readonly parts: readonly DressingPart[];
  /** Whether the material does not suit one of the crops. */
  readonly unsuitable: boolean;
};

// What the advice says of a group: amounts are advised, the ground was fed, a mulch feeds it, or the catalogue says nothing.
const dressingStatuses = ['advised', 'covered', 'mulched', 'unknown'] as const;

/** What the advice says of areas that ask for the same dressing. */
export type DressingStatus = (typeof dressingStatuses)[number];

/** Areas that ask for the same dressing. */
export type DressingGroup = {
  readonly areas: readonly NumberedArea[];
  readonly areaCm2: number;
  readonly crops: readonly CropSnapshot[];
  /** The crops the catalogue says nothing about. */
  readonly unknownCrops: readonly CropSnapshot[];
  /** Why nothing is chosen at first: the ground was fed, or lies under a mulch that feeds it; `unknown` has no amounts. */
  readonly status: DressingStatus;
  readonly options: readonly DressingOption[];
  readonly choice: string;
  readonly past: readonly DressingOnGround[];
};

/** The base dressing of an activity: the advice, and what is to be spread. */
export type DressingPlan = {
  readonly groups: readonly DressingGroup[];
  readonly lines: readonly AmendmentToSpread[];
  /** Whether the lines were changed by hand. */
  readonly edited: boolean;
};

// The grams per square metre a material still asks for: 0 when it does not suit the crops or the ground has enough.
type MaterialNeed = { readonly material: DressingMaterial; readonly rate: number; readonly unsuitable: boolean };

type AreaNeed = Pick<DressingGroup, 'crops' | 'unknownCrops' | 'status' | 'choice' | 'past'> & {
  readonly id: string;
  readonly number: number;
  readonly areaCm2: number;
  readonly needs: readonly MaterialNeed[];
  /** The materials of the mix, with the share of each. */
  readonly mix: readonly { readonly need: MaterialNeed; readonly share: number }[];
};

// Areas whose doses round to the same amount are fed together.
const SAME_RATE_GRAMS = 10;

/** Whether some area in `scope` grows a crop to feed. Without one, the advice needs nothing from the catalogue or the history. */
export const feedsCrops = (scope: AmendmentScope): boolean => scope.areas.some(({ area }) => fedCrops(area).length > 0);

/**
 * Works out the dressing of the areas in `scope`, with what the gardener chose or changed in it. Without
 * `sources` there is no advice, and only what was added by hand is spread.
 */
export function dressingPlan(
  scope: AmendmentScope,
  sources: DressingSources | undefined,
  edits: AmendmentEdits = {},
): DressingPlan {
  const groups = sources ? dressingGroups(scope, sources, edits) : [];
  const known = new Set(scope.bed.areaPlan?.areas.map((area) => area.id));
  // Lines that name an area the draft no longer has give way to the advice.
  const own = edits.lines?.every((line) => line.areaIds.every((id) => known.has(id))) ? edits.lines : undefined;
  const advised = sources ? groups.flatMap((group) => groupLines(group, sources.nameOf)) : [];
  return { groups, lines: own ?? advised, edited: !!own };
}

/** What `plan` keeps once `choice` is made for `group`: lines changed by hand stay, save those of the group. */
export function chooseDressing(
  plan: DressingPlan,
  group: DressingGroup,
  choice: string,
  nameOf: DressingSources['nameOf'],
): AmendmentEdits {
  const choices = Object.fromEntries(
    plan.groups.flatMap((each) => each.areas.map((area) => [area.id, each === group ? choice : each.choice] as const)),
  );
  if (!plan.edited) return { choices };
  const ids = new Set(group.areas.map((area) => area.id));
  const others = plan.lines.filter((line) => !line.areaIds.length || !line.areaIds.every((id) => ids.has(id)));
  return { choices, lines: [...others, ...groupLines({ ...group, choice }, nameOf)] };
}

function dressingGroups(scope: AmendmentScope, sources: DressingSources, edits: AmendmentEdits): DressingGroup[] {
  const byNeed = new Map<string, AreaNeed[]>();
  for (const { area, number } of scope.areas) {
    const need = areaNeed(scope, { area, number }, sources, edits.choices?.[area.id]);
    if (!need) continue;
    const key = needKey(need);
    byNeed.set(key, [...(byNeed.get(key) ?? []), need]);
  }
  return [...byNeed.values()].map(groupOf);
}

// What an area asks for; nothing for one that grows no crop to feed.
function areaNeed(
  { bed }: AmendmentScope,
  { area, number }: AmendmentScope['areas'][number],
  { materials, rates, references, history, day }: DressingSources,
  chosen: string | undefined,
): AreaNeed | undefined {
  const crops = fedCrops(area);
  if (!crops.length) return undefined;
  const ground = absoluteFootprint(bed, area);
  const past = dressingsOn(ground, history, day);
  const share = dressedShare(ground, past);
  const dosesOf = (material: DressingMaterial) => crops.map((crop) => cropDose(material, crop, references, rates));
  const needs = materials.flatMap((material) => {
    const doses = dosesOf(material).filter((dose) => dose !== undefined);
    if (!doses.length) return [];
    const unsuitable = doses.includes(0);
    const average = doses.reduce((sum, dose) => sum + dose, 0) / doses.length;
    return [{ material, unsuitable, rate: unsuitable ? 0 : Math.max(0, average - share * material.fullDose) }];
  });
  const mix = mixOf(needs, crops, references);
  const mulched = history.organicCover.some((cover) => intersect(ground, cover));
  const status = needStatus(needs, mulched);
  const suited = needs.some((need) => need.material.key === chosen && !need.unsuitable);
  const kept = suited || chosen === NO_DRESSING || (chosen === MIX && mix.length > 0);
  const firstChoice = status === 'advised' && mix.length ? MIX : NO_DRESSING;
  return {
    id: area.id,
    number,
    areaCm2: areaCm2(ground),
    crops,
    unknownCrops: crops.filter((crop) =>
      materials.every((item) => cropDose(item, crop, references, rates) === undefined),
    ),
    status,
    choice: kept && chosen ? chosen : firstChoice,
    past,
    needs,
    mix,
  };
}

function needStatus(needs: readonly MaterialNeed[], mulched: boolean): DressingStatus {
  const suited = needs.filter((need) => !need.unsuitable);
  if (!suited.length) return 'unknown';
  if (mulched) return 'mulched';
  return suited.every((need) => need.rate < SAME_RATE_GRAMS / 2) ? 'covered' : 'advised';
}

// Half compost and half manure for demanding crops, half pellets for the others, by what suits them
// all; the one material their care names, when it is the same for all.
function mixOf(
  needs: readonly MaterialNeed[],
  crops: readonly CropSnapshot[],
  references: ReferenceTablesWithCrops,
): AreaNeed['mix'] {
  const plain = needs.filter((need) => !need.material.product && !need.unsuitable);
  const care = crops.map((crop) => effectiveGuidance(references, crop.id, crop.cultivarId));
  const named = plain.find((need) => care.every((item) => item.preparation_category_id === need.material.category.id));
  if (named) return [{ need: named, share: 1 }];
  const ofKind = (kind: DressingKind) => plain.find((need) => need.material.kind === kind);
  const compost = ofKind('compost');
  const manure = ofKind('manure');
  const pellets = ofKind('pelleted_manure');
  const demanding = care.every((item) => item.organic_feed_level === 'abundant');
  const partner = demanding ? (manure ?? pellets) : (pellets ?? manure);
  const mixed = [compost, partner].filter((need) => need !== undefined);
  return mixed.map((need) => ({ need, share: 1 / mixed.length }));
}

function needKey({ needs, mix, choice, status }: AreaNeed): string {
  return JSON.stringify([
    status,
    choice,
    needs.map(({ material, rate, unsuitable }) => [material.key, Math.round(rate / SAME_RATE_GRAMS), unsuitable]),
    mix.map(({ need, share }) => [need.material.key, share]),
  ]);
}

function groupOf(areas: readonly AreaNeed[]): DressingGroup {
  const [first] = areas;
  const part = (key: string, share = 1): DressingPart[] => {
    const needOf = (area: AreaNeed) => area.needs.find((need) => need.material.key === key);
    const material = needOf(first)?.material;
    const grams = roundedGrams(
      areas.reduce((sum, area) => sum + ((needOf(area)?.rate ?? 0) * share * area.areaCm2) / CM2_PER_M2, 0),
    );
    return material && grams ? [{ material, grams }] : [];
  };
  const mix: DressingOption = {
    key: MIX,
    parts: first.mix.flatMap(({ need, share }) => part(need.material.key, share)),
    unsuitable: false,
  };
  const alone = first.needs.map(({ material, unsuitable }): DressingOption => ({
    key: material.key,
    material,
    parts: part(material.key),
    unsuitable,
  }));
  return {
    areas: areas.map(({ id, number }) => ({ id, number })),
    areaCm2: areas.reduce((sum, area) => sum + area.areaCm2, 0),
    crops: uniqueCrops(areas.flatMap((area) => area.crops)),
    unknownCrops: uniqueCrops(areas.flatMap((area) => area.unknownCrops)),
    status: first.status,
    options: first.mix.length ? [mix, ...alone] : alone,
    choice: first.choice,
    past: mergedPast(areas),
  };
}

const uniqueCrops = (crops: readonly CropSnapshot[]) => [
  ...new Map(crops.map((crop) => [cropSelectionKey(crop), crop])).values(),
];

// What was spread on the areas together: a material spread on several of them is one entry.
function mergedPast(areas: readonly AreaNeed[]): DressingOnGround[] {
  const merged = new Map<PropertyKey | object, DressingOnGround>();
  for (const entry of areas.flatMap((area) => area.past)) {
    const before = merged.get(entry.line);
    merged.set(entry.line, before ? { ...before, grams: before.grams + entry.grams } : entry);
  }
  return [...merged.values()].sort((a, b) => b.date.localeCompare(a.date));
}

function groupLines(group: DressingGroup, nameOf: DressingSources['nameOf']): AmendmentToSpread[] {
  const areaIds = group.areas.map((area) => area.id);
  const parts = group.options.find((option) => option.key === group.choice)?.parts ?? [];
  return parts.map(({ material, grams }) => materialLine({ ...material, name: nameOf(material) }, grams, areaIds));
}
