/*
 * What the catalogue advises for a mulch a plan lays: for each crop that grows in the areas of
 * the work, the mulch rules of the crop, the planting the mulch is timed from, and the days the
 * layers of this work can be laid for it (mulchAdvice.ts). The planting is the earliest one of
 * the crop in its area that the plan has a day for, else the one the recorded garden says.
 *
 * The work is advised for the days that suit all its crops: from the latest of their first days,
 * so that none gets its mulch too early, to the earliest of their last ones. The layers are
 * loose or a sheet by how their material is measured, and a crop whose rules all ask for the
 * other is said to want it. A rule that names neither is timed as the layers are laid, so a
 * sheet is not early before the planting. Work that only takes mulch away is advised nothing.
 *
 * A work that goes against the advice is warned of, crop by crop, and never stopped: its day is
 * before or after the days of a crop, its layers are not laid as the crop's rules ask, or a rule
 * says the crop is better without.
 * See docs/activities.md, "Advice on mulching".
 */

import type { ActivityTiming, DateRange } from '@/domain/advice/activityTiming';
import { cropsByArea, plantingWayOf } from '@/domain/calendar/careStanding';
import type { StandingCrop } from '@/domain/calendar/careStanding';
import { mulchDays, mulchRulesOf } from '@/domain/calendar/mulchAdvice';
import type { MulchPlanting } from '@/domain/calendar/mulchAdvice';
import type { MulchForm } from '@/domain/catalogue/referenceOptions';
import type { CareRule } from '@/domain/catalogue/referenceTables';
import type { GardenDocument } from '@/domain/gardens/gardenDocument';
import { cropSelectionKey } from '@/domain/layout/cropSnapshot';
import type { CropSnapshot } from '@/domain/layout/cropSnapshot';
import type { MulchLayer } from '@/domain/layout/mulchPlan';
import { addDaysOrLast } from '@/shared/units/days';

import type { ActivityChange, ActivityProposal } from './activityProposals';
import { windowTiming } from './draftActivityTiming';
import { cropsPutInGround } from './plantingHole';

/** What the advice of a mulch work is read from. */
export type MulchWorkContext = {
  /** The draft the plan is of. */
  readonly garden: GardenDocument;
  readonly rules: readonly CareRule[];
  /** The plantings and sowings of the plan, each with its day, empty when it has none. */
  readonly outdoor: readonly { readonly activity: ActivityProposal; readonly date: string }[];
  /** The crops that stand in the recorded garden, with the day each was planted. */
  readonly standing: readonly StandingCrop[];
};

/** The advice for one crop of a mulch work. */
export type MulchCropAdvice = {
  readonly crop: CropSnapshot;
  /** The numbers, in their bed, of the areas of the work the crop grows in. */
  readonly areas: readonly number[];
  /** The mulch rules the crop follows, as the catalogue lists them. */
  readonly rules: readonly CareRule[];
  /** The planting the days are counted from; none when neither the plan nor the garden says its day. */
  readonly planting?: MulchPlanting;
  /** The days these layers can be laid for the crop: none without a planting, or without a rule the layers fit. */
  readonly days?: DateRange;
  /** A rule of the crop says it is better without mulch. */
  readonly avoid: boolean;
  /** What the rules of the crop ask the mulch to be laid as, when these layers are laid as the other. */
  readonly wanted?: MulchForm;
};

/** The advice for a mulch work: each crop's, and the days that suit them all. */
export type MulchWorkAdvice = { readonly crops: readonly MulchCropAdvice[]; readonly days?: DateRange };

/** How a mulch work goes against the advice of one of its crops; `day` is the first or the last day advised. */
export type MulchWarning =
  | { readonly kind: 'early' | 'late'; readonly crop: CropSnapshot; readonly day: string }
  | { readonly kind: 'form'; readonly crop: CropSnapshot; readonly wanted: MulchForm }
  | { readonly kind: 'avoid'; readonly crop: CropSnapshot };

// One area a mulch work lays layers on.
type LaidArea = { readonly bedId: string; readonly areaId: string; readonly forms: ReadonlySet<MulchForm> };

// How long the calendar shows the days of a mulch that can be laid for as long as its crop stands.
const OPEN_WINDOW_DAYS = 30;

/** The advice for a mulch work of a plan; nothing for other work, for one that lays no layer, and when no crop of its areas has a mulch rule. */
export function mulchWorkAdvice(proposal: ActivityProposal, context: MulchWorkContext): MulchWorkAdvice | undefined {
  if (proposal.type !== 'mulch') return undefined;
  const merged = new Map<string, MulchCropAdvice>();
  for (const area of laidAreas(proposal)) {
    const bed = context.garden.beds.find(({ id }) => id === area.bedId);
    const grown = bed && cropsByArea(bed).find((entry) => entry.area.id === area.areaId);
    for (const crop of grown?.crops ?? []) {
      const advice = cropAdvice(crop, area, context);
      if (!advice.rules.length) continue;
      const key = JSON.stringify([cropSelectionKey(crop), advice.planting, advice.days, advice.wanted]);
      const areas = [...(merged.get(key)?.areas ?? []), grown?.number ?? 0];
      merged.set(key, { ...advice, areas });
    }
  }
  const crops = [...merged.values()];
  return crops.length ? { crops, days: sharedDays(crops) } : undefined;
}

/** When a mulch work is best done, from today on: the days its advice gives, with the first of them suggested. */
export function mulchTiming(
  proposal: ActivityProposal,
  context: MulchWorkContext,
  today: string,
): ActivityTiming | undefined {
  const days = mulchWorkAdvice(proposal, context)?.days;
  if (!days || days.end < today) return undefined;
  const start = days.start < today ? today : days.start;
  const shown = addDaysOrLast(start, OPEN_WINDOW_DAYS);
  return windowTiming({ start, end: days.end < shown ? days.end : shown }, start);
}

/** Where a mulch work laid on `day` goes against its advice; a work without a day is warned of its layers alone. */
export function mulchWarnings(advice: MulchWorkAdvice | undefined, day: string): MulchWarning[] {
  return (advice?.crops ?? []).flatMap(({ crop, avoid, wanted, days }): MulchWarning[] => [
    ...(avoid ? [{ kind: 'avoid' as const, crop }] : []),
    ...(wanted ? [{ kind: 'form' as const, crop, wanted }] : []),
    ...(day && days && day < days.start ? [{ kind: 'early' as const, crop, day: days.start }] : []),
    ...(day && days && day > days.end ? [{ kind: 'late' as const, crop, day: days.end }] : []),
  ]);
}

// The areas the work lays layers on, each with what its new layers are laid as.
function laidAreas({ bedId, changes = [] }: ActivityProposal): LaidArea[] {
  return changes.flatMap((change) => {
    const bed = change.bed ?? bedId;
    const layers = laidLayers(change);
    if (change.facet !== 'mulch' || !bed || !change.area || !layers.length) return [];
    const forms = new Set(layers.flatMap(({ material }) => formOf(material.estimateMode)));
    return [{ bedId: bed, areaId: change.area, forms }];
  });
}

// The layers a change lays: its one layer, when it lays a layer at a time, else those the area did not have.
function laidLayers({ before, after, layer }: ActivityChange): MulchLayer[] {
  const layers = (value: unknown): MulchLayer[] => (Array.isArray(value) ? value : []);
  if (layer) return layers(after).slice(layer.number - 1, layer.number);
  const had = new Set(layers(before).map(({ id }) => id));
  return layers(after).filter(({ id }) => !had.has(id));
}

// A material measured by its surface is a sheet, one measured by its depth is loose; a living mulch is neither.
function formOf(mode: string | undefined): MulchForm[] {
  if (mode === 'sheet') return ['sheet'];
  return mode === 'bulk' ? ['loose'] : [];
}

function cropAdvice(crop: CropSnapshot, area: LaidArea, context: MulchWorkContext): Omit<MulchCropAdvice, 'areas'> {
  const rules = mulchRulesOf(context.rules, crop);
  const laid = rules.filter(({ mulch_advice: advice }) => advice !== 'avoid');
  const fits = ({ mulch_form: form }: CareRule) => !form || !area.forms.size || area.forms.has(form);
  const planting = plantingOf(crop, area, context);
  // Layers of one form time a rule that names none: a sheet goes down before the planting.
  const laidAs = area.forms.size === 1 ? [...area.forms][0] : undefined;
  const days = planting
    ? laid
        .filter(fits)
        .flatMap((rule) => mulchDays(rule, planting, laidAs) ?? [])
        .sort((a, b) => a.start.localeCompare(b.start))[0]
    : undefined;
  return {
    crop,
    rules,
    planting,
    days,
    avoid: laid.length < rules.length,
    wanted: laid.some(fits) ? undefined : (laid[0]?.mulch_form ?? undefined),
  };
}

// The planting of a crop in an area: the earliest the plan has a day for, else the one the recorded garden says.
function plantingOf(crop: CropSnapshot, { bedId, areaId }: LaidArea, context: MulchWorkContext) {
  const key = cropSelectionKey(crop);
  const planned = context.outdoor
    .filter(
      ({ activity, date }) =>
        !!date &&
        activity.bedId === bedId &&
        (activity.areaId ?? areaId) === areaId &&
        cropsPutInGround(activity, context.garden).some((put) => cropSelectionKey(put) === key),
    )
    .sort((a, b) => a.date.localeCompare(b.date))[0];
  if (planned) return { day: planned.date, method: plantingWayOf(planned.activity.type) };
  const stands = context.standing.find(
    (standing) => standing.bed.id === bedId && standing.area.id === areaId && cropSelectionKey(standing.crop) === key,
  );
  return stands?.planted ? { day: stands.planted, method: stands.method } : undefined;
}

// The days that suit every crop with days: from the latest first day; that day alone when a crop's days end before it.
function sharedDays(crops: readonly MulchCropAdvice[]): DateRange | undefined {
  const all = crops.flatMap(({ days }) => days ?? []);
  if (!all.length) return undefined;
  const start = all.map((days) => days.start).sort()[all.length - 1];
  const end = all.map((days) => days.end).sort()[0];
  return { start, end: end < start ? start : end };
}
