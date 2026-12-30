/*
 * The checklist of an activity: its limits, which the database refuses too, and the lines written
 * for it from a saved garden in one language. Once the activity is on the calendar they are plain
 * text, which stays as written when the language or the garden changes. Work written from a garden
 * has no recap. A care has one, what the catalogue says to do (domain/calendar/careWork.ts), and a
 * recap saved with other work stays readable.
 * See docs/activities.md, "Work instructions and completion".
 */

import type { CatalogueText } from '@/domain/catalogue/catalogueTranslation';
import type { MulchType } from '@/domain/catalogue/mulchCatalogue';
import { cutToLength, MAX_ID_LENGTH } from '@/domain/fieldLimits';
import type { SavedGarden } from '@/domain/gardens/gardenDocument';
import { areaNumbers } from '@/domain/layout/areaOrder';
import { mulchedAreas, rowAreas, seedLabel, sowingQuantity } from '@/domain/layout/areaPlan';
import type { BroadcastArea, PatternRowArea, PlanArea } from '@/domain/layout/areaPlan';
import { cropLabel, cropSelectionKey, nameWithFormat } from '@/domain/layout/cropSnapshot';
import type { CropSnapshot } from '@/domain/layout/cropSnapshot';
import { areaCm2 } from '@/domain/layout/geometry';
import { sharedMulch } from '@/domain/layout/mulchPlan';
import { previewPlan } from '@/domain/layout/planPreview';
import type { PlanPreview } from '@/domain/layout/planPreview';
import { patternComponents } from '@/domain/layout/rowPattern';
import { english } from '@/shared/i18n/i18n';
import type { Message, Translator } from '@/shared/i18n/i18n';
import { isObject } from '@/shared/types/isObject';
import { formatArea } from '@/shared/units/area';
import { formatGrams } from '@/shared/units/mass';

import type { ActivityType } from './activities';
import { AREA_MARK, markedText } from './areaMark';
import { plantingLayout } from './plantingText';
import { lineKey, writtenItems } from './workItems';
import type { WorkLine } from './workItems';

export type WorkItem = { readonly id: string; readonly text: string; readonly done: boolean };

export type ActivityWork = { readonly workRecap: string; readonly workItems: readonly WorkItem[] };

export const MAX_WORK_ITEMS = 100;

export const MAX_WORK_ITEM_LENGTH = 500;

export const MAX_WORK_RECAP_LENGTH = 4000;

/** The language work is written in, and the catalogue names to use. */
export type WorkLanguage = {
  readonly t: Translator;
  readonly locale: string;
  readonly display?: Pick<CatalogueText, 'planting' | 'seed' | 'material'>;
};

/** Which work to write: one bed, or every bed when `bedId` is empty; one area of it when `areaId` is set. */
export type WorkTarget = {
  readonly bedId: string;
  readonly activity: ActivityType;
  readonly areaId?: string;
  /** The areas a mulch is shared by; none for work of one area or of the whole bed. */
  readonly areaIds?: readonly string[];
  /** The only layer a mulch lays, counted from the ground; without it, all of them. */
  readonly layer?: number;
  /** The only crop of its area a planting sows; without it, all of them. */
  readonly cropKey?: string;
};

// How names and numbers are written in one language.
type WorkWriter = {
  readonly t: Translator;
  readonly locale: string;
  /** A crop as one area plants it, with its format. */
  readonly planting: (crop: CropSnapshot) => string;
  /** What an area is sown with, a crop with its format. */
  readonly sowing: (area: BroadcastArea) => string;
  readonly seedQuantity: (area: BroadcastArea) => string;
  readonly material: (material: MulchType) => string;
};

// One bed's planted rows and their preview, with the areas the work is limited to.
type BedWork = {
  readonly bed: SavedGarden['beds'][number];
  readonly rows: readonly PatternRowArea[];
  readonly preview: PlanPreview;
  readonly inScope: (area: { id: string }) => boolean;
  /** The only crop of the rows the work is about. */
  readonly cropKey?: string;
  /** The layers a mulch lays, of those its area has. */
  readonly laid: (mulch: PlanArea['mulch']) => PlanArea['mulch'];
  /**
   * How many areas the work itself names, as its activity keeps their numbers: one, several that share
   * it, or none for the work of a bed. Their numbers are written as the mark (`areaMark.ts`).
   */
  readonly named: NamedAreas;
};

const namedAreas = ['one', 'several', 'none'] as const;
type NamedAreas = (typeof namedAreas)[number];

// The activities whose lines say what each row of a bed and each area sown holds.
type RowActivity = Extract<ActivityType, 'planting' | 'care' | 'harvest'>;

/** The work written for an activity or a draft row, empty where none is. */
export function writtenWork(source: {
  readonly workRecap?: string;
  readonly workItems?: readonly WorkItem[];
}): ActivityWork {
  return { workRecap: source.workRecap ?? '', workItems: source.workItems ?? [] };
}

/** Whether a stored value is a work list: items each with an id, a text and whether it is done. */
export function validWorkItems(value: unknown): value is readonly WorkItem[] {
  return (
    Array.isArray(value) &&
    value.every(
      (item) =>
        isObject(item) &&
        typeof item.id === 'string' &&
        typeof item.text === 'string' &&
        typeof item.done === 'boolean',
    )
  );
}

export function validateWork(recap: unknown, items: unknown): Message | null {
  if (typeof recap !== 'string' || recap.length > MAX_WORK_RECAP_LENGTH) return { key: 'work.recapLength' };
  if (!Array.isArray(items) || items.length > MAX_WORK_ITEMS) return { key: 'work.itemLimit' };
  const ids = new Set<string>();
  for (const item of items) {
    if (
      !item ||
      typeof item !== 'object' ||
      Object.keys(item).some((key) => !['id', 'text', 'done'].includes(key)) ||
      typeof item.id !== 'string' ||
      !item.id.trim() ||
      item.id.length > MAX_ID_LENGTH ||
      ids.has(item.id) ||
      typeof item.text !== 'string' ||
      !item.text.trim() ||
      item.text.length > MAX_WORK_ITEM_LENGTH ||
      typeof item.done !== 'boolean'
    )
      return { key: 'work.itemInvalid' };
    ids.add(item.id);
  }
  return null;
}

/** The work of an activity from what its beds and areas hold. A person's notes say the rest, so there is no recap. */
export function generateActivityWork(
  garden: SavedGarden,
  { bedId, activity, areaId, areaIds = [], layer, cropKey }: WorkTarget,
  language: WorkLanguage = { t: english, locale: 'en' },
): ActivityWork {
  const writer = workWriter(language);
  const lines: WorkLine[] = [];
  const scope = areaId ? [areaId] : areaIds;
  for (const bed of garden.beds) {
    if (lines.length > MAX_WORK_ITEMS) break;
    if (!bedId || bed.id === bedId)
      lines.push(
        ...bedInstructions(writer, { ...bedWork(bed, scope, { layer, single: !!areaId }), cropKey }, activity),
      );
  }
  if (lines.length > MAX_WORK_ITEMS)
    lines.splice(MAX_WORK_ITEMS - 1, lines.length, { key: 'remaining', text: writer.t('work.remaining') });
  const areas = garden.beds.find(({ id }) => id === bedId)?.areaPlan?.areas ?? [];
  return workOf(
    lines,
    areaNumbers(
      areas.map(({ id }) => id),
      scope,
    ),
  );
}

/**
 * How a crop of a row area is planted all at once, in the words of a planting; nothing when the area
 * cannot be laid out or `count` is not all its plants.
 */
export function wholeCropWork(
  garden: SavedGarden,
  { bedId, areaId, cropKey }: { readonly bedId: string; readonly areaId: string; readonly cropKey: string },
  count: number,
  language: WorkLanguage,
): string | undefined {
  const bed = garden.beds.find(({ id }) => id === bedId);
  const work = bed && bedWork(bed, [areaId], { single: true });
  const components = work?.preview.error ? [] : (work?.preview.areas.get(areaId)?.components ?? []);
  const planted = components.map(({ crop }) => cropSelectionKey(crop) === cropKey);
  const plants = components.reduce((sum, component, index) => (planted[index] ? sum + component.plants : sum), 0);
  if (!work || plants !== count) return undefined;
  const lines = rowInstructions(workWriter(language), work, 'planting').filter((_line, index) => planted[index]);
  const numbers = areaNumbers(work.bed.areaPlan?.areas.map(({ id }) => id) ?? [], [areaId]);
  return lineText(lines.map(({ text }) => text).join(' '), numbers);
}

/**
 * Lines written from the plan as the work of an activity. `numbers` are those of the areas the lines
 * name by their mark: a line too long with them is cut as it is shown, and written with them.
 */
export const workOf = (lines: readonly WorkLine[], numbers?: string): ActivityWork => ({
  workRecap: '',
  workItems: writtenItems(
    lines.slice(0, MAX_WORK_ITEMS).map(({ key, text }) => ({ key, text: lineText(text, numbers) })),
  ),
});

// A line no longer than one may be, as it is saved and as it is shown with the numbers of its areas.
const lineText = (text: string, numbers: string | undefined): string =>
  markedText(text, numbers, (line) => cutToLength(line, MAX_WORK_ITEM_LENGTH));

function workWriter({ t, locale, display }: WorkLanguage): WorkWriter {
  const planting = (crop: CropSnapshot) => display?.planting(crop) ?? nameWithFormat(cropLabel(crop), crop);
  const seed = (area: BroadcastArea) => display?.seed(area.sowing) || seedLabel(area.sowing, t);
  return {
    t,
    locale,
    planting,
    sowing: (area) => (area.sowing.kind === 'crop' ? planting(area.sowing.crop) : seed(area)),
    seedQuantity: (area) => formatGrams(sowingQuantity(area).total, locale),
    material: (material) => display?.material(material) ?? material.name,
  };
}

// The work of one bed, on `areaIds` or on all its areas: on the one area of its activity when it is `single`.
function bedWork(
  bed: SavedGarden['beds'][number],
  areaIds: readonly string[],
  { layer, single }: { readonly layer?: number | undefined; readonly single: boolean },
): BedWork {
  const rows = rowAreas(bed.areaPlan);
  const several = areaIds.length ? 'several' : 'none';
  return {
    bed,
    rows,
    preview: previewPlan(bed.areaPlan, bed),
    inScope: (area) => !areaIds.length || areaIds.includes(area.id),
    laid: (mulch) => (layer === undefined ? mulch : mulch.slice(layer - 1, layer)),
    named: single ? 'one' : several,
  };
}

// The lines of one bed for one activity, in the order they are done.
function bedInstructions(writer: WorkWriter, work: BedWork, activity: ActivityType): WorkLine[] {
  if (activity === 'planting' || activity === 'care' || activity === 'harvest')
    return [...rowInstructions(writer, work, activity), ...sowingInstructions(writer, work, activity)];
  return activity === 'mulch' ? mulchInstructions(writer, work) : [];
}

function rowInstructions(writer: WorkWriter, work: BedWork, activity: RowActivity): WorkLine[] {
  const { t } = writer;
  const { rows, preview, inScope, cropKey } = work;
  return rows.flatMap((area) => {
    if (!inScope(area)) return [];
    const location = areaPlace(writer, work, area);
    const components = !preview.error
      ? (preview.areas.get(area.id)?.components ?? [])
      : patternComponents(area.pattern).map((entry) => ({ ...entry, plants: undefined }));
    return components.flatMap(({ crop: planted, plants }, index) => {
      if (cropKey && cropSelectionKey(planted) !== cropKey) return [];
      const crop = writer.planting(planted);
      const line = (text: string) => ({ key: lineKey(activity, area.id, index), text });
      if (activity === 'care') return line(t('work.care', { crop, location }));
      if (activity === 'harvest') return line(t('work.harvest', { crop, location }));
      const quantity = plants === undefined ? crop : t('work.cropPlants', { crop, count: plants });
      const layout = plantingLayout(area, index, preview, writer);
      return line([t('work.plant', { quantity, location }), layout && `${layout}.`].filter(Boolean).join(' '));
    });
  });
}

function sowingInstructions(writer: WorkWriter, work: BedWork, activity: RowActivity): WorkLine[] {
  const { t } = writer;
  const { bed, inScope } = work;
  return (bed.areaPlan?.areas ?? []).flatMap((area) => {
    if (area.kind !== 'broadcast' || !inScope(area)) return [];
    const place = { name: writer.sowing(area), location: areaPlace(writer, work, area) };
    const line = (text: string) => [{ key: lineKey(activity, area.id), text }];
    if (activity === 'care') return line(t('work.sowingCare', place));
    if (activity === 'harvest') return area.purpose === 'green_manure' ? [] : line(t('work.sowingHarvest', place));
    const surface = formatArea(area.widthCm * area.lengthCm, writer.locale);
    return line(t('work.sow', { ...place, quantity: writer.seedQuantity(area), surface }));
  });
}

// One line for areas mulched alike, by the bed's name when they are all of it, else one for each area.
function mulchInstructions(writer: WorkWriter, work: BedWork): WorkLine[] {
  const { t, locale } = writer;
  const { bed, inScope, laid } = work;
  const all = bed.areaPlan?.areas ?? [];
  const areas = all.filter(inScope);
  const apply = (id: string, location: string, covered: readonly PlanArea[]) => ({
    key: lineKey('mulch', id),
    text: t(mulchText(laid(covered[0].mulch)), {
      location,
      materials: laid(covered[0].mulch)
        .map((layer) => writer.material(layer.material))
        .join(' → '),
      surface: formatArea(
        covered.reduce((total, area) => total + areaCm2(area), 0),
        locale,
      ),
    }),
  });
  if (sharedMulch(areas)) {
    const ids = [all, areas].map((list) => list.map(({ id }) => id));
    // The areas the activity names are the ones mulched alike here: their numbers are its own.
    const numbers = work.named === 'none' ? (areaNumbers(ids[0], ids[1]) ?? '') : AREA_MARK;
    return [apply(bed.id, areas.length < all.length ? t('work.areas', { bed: bed.name, numbers }) : bed.name, areas)];
  }
  return mulchedAreas(bed.areaPlan)
    .filter(inScope)
    .map((area) => apply(area.id, areaPlace(writer, work, area), [area]));
}

// A living mulch is grown, not laid; the order counts when there are several layers.
function mulchText(layers: PlanArea['mulch']): 'work.growMulch' | 'work.applyMulch' | 'work.applyMulchLayers' {
  if (layers.every(({ material }) => material.categoryCode === 'living')) return 'work.growMulch';
  return layers.length > 1 ? 'work.applyMulchLayers' : 'work.applyMulch';
}

// An area by the name of its bed and its number: the mark for the one area of the work, whose number its activity keeps.
function areaPlace({ t }: WorkWriter, { bed, named }: BedWork, { id }: { readonly id: string }): string {
  const number = (bed.areaPlan?.areas ?? []).findIndex((area) => area.id === id) + 1;
  return t('work.area', { bed: bed.name, number: named === 'one' ? AREA_MARK : number });
}
