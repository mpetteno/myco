/*
 * The recap and checklist of an activity: their limits, which the database refuses too, and the
 * text generated for them from a saved garden in one language. The result is plain text: it
 * stays as written when the language or the garden changes.
 * See docs/activities.md, "Work instructions and completion".
 */

import type { CatalogueText } from '@/domain/catalogue/catalogueTranslation';
import type { MulchType } from '@/domain/catalogue/mulchCatalogue';
import { MAX_ID_LENGTH } from '@/domain/fieldLimits';
import type { SavedGarden } from '@/domain/gardens/gardenDocument';
import { mulchedAreas, rowAreas, seedLabel, sowingQuantity } from '@/domain/layout/areaPlan';
import type { BroadcastArea, PatternRowArea } from '@/domain/layout/areaPlan';
import { cropLetter } from '@/domain/layout/cropLetter';
import { cropLabel, nameWithFormat } from '@/domain/layout/cropSnapshot';
import type { CropSnapshot } from '@/domain/layout/cropSnapshot';
import { previewPlan } from '@/domain/layout/planPreview';
import type { PlanPreview } from '@/domain/layout/planPreview';
import type { InRowSequence } from '@/domain/layout/rowPattern';
import { patternComponents } from '@/domain/layout/rowPattern';
import { english } from '@/shared/i18n/i18n';
import type { Message, TranslationKey, Translator } from '@/shared/i18n/i18n';
import { isObject } from '@/shared/types/isObject';
import { formatArea } from '@/shared/units/area';
import { formatSize } from '@/shared/units/length';
import { formatGrams } from '@/shared/units/mass';

import type { ActivityType } from './activities';

// How a work recap words each way of repeating crops along a row.
const sequencePhrases = {
  repeat: 'work.sequence.repeat',
  shifted: 'work.sequence.shifted',
  mirrored: 'work.sequence.mirrored',
} as const satisfies Record<InRowSequence, TranslationKey>;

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
export type WorkTarget = { readonly bedId: string; readonly activity: ActivityType; readonly areaId?: string };

const emptyMessages: Partial<Record<ActivityType, TranslationKey>> = {
  mulch: 'work.emptyMulch',
  harvest: 'work.emptyHarvest',
  planting: 'work.emptyPlanting',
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

// One bed's planted rows and their preview, with the area the work is limited to.
type BedWork = {
  readonly bed: SavedGarden['beds'][number];
  readonly rows: readonly PatternRowArea[];
  readonly preview: PlanPreview;
  readonly areaId: string | undefined;
  readonly inScope: (area: { id: string }) => boolean;
};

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

export function generateActivityWork(
  garden: SavedGarden,
  { bedId, activity, areaId }: WorkTarget,
  language: WorkLanguage = { t: english, locale: 'en' },
): ActivityWork {
  const writer = workWriter(language);
  const { t } = writer;
  const beds = bedId ? garden.beds.filter((bed) => bed.id === bedId) : garden.beds;
  if (bedId && !beds.length) return { workRecap: t('work.missingBed'), workItems: [] };
  const lines: string[] = [],
    instructions: string[] = [];
  for (const bed of beds) {
    if (instructions.length > MAX_WORK_ITEMS) break;
    const work = bedWork(bed, areaId);
    lines.push(...summaryLines(writer, work));
    for (const text of bedInstructions(writer, work, activity)) {
      if (instructions.length <= MAX_WORK_ITEMS) instructions.push(bounded(text, MAX_WORK_ITEM_LENGTH));
    }
  }
  if (instructions.length > MAX_WORK_ITEMS) {
    instructions.length = MAX_WORK_ITEMS - 1;
    instructions.push(t('work.remaining'));
  }
  if (!instructions.length)
    instructions.push(bounded(t(emptyMessages[activity] ?? 'work.emptyOther'), MAX_WORK_ITEM_LENGTH));
  const scope = bedId ? beds[0].name : t('work.gardenBeds', { garden: garden.name, count: garden.beds.length });
  return {
    workRecap: bounded([scope, ...lines].join('\n'), MAX_WORK_RECAP_LENGTH),
    workItems: instructions.map((text) => ({ id: crypto.randomUUID(), text, done: false })),
  };
}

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

function bedWork(bed: SavedGarden['beds'][number], areaId: string | undefined): BedWork {
  const rows = rowAreas(bed.areaPlan);
  return {
    bed,
    rows,
    preview: previewPlan(bed.areaPlan, bed),
    areaId,
    inScope: (area) => !areaId || area.id === areaId,
  };
}

// The recap lines of one bed: its size and plant count, its crops, its sowings and its mulch.
function summaryLines(writer: WorkWriter, { bed, rows, preview, areaId, inScope }: BedWork): string[] {
  const { t, locale } = writer;
  // A bed without rows has no row plants to count.
  const valid = rows.length && !preview.error ? preview : null;
  const rowPlants = areaId ? (preview.areas.get(areaId)?.plants ?? 0) : preview.points.length;
  // Only the whole bed or a row area has row plants to count.
  const plantCount =
    valid && (!areaId || valid.areas.has(areaId)) ? ` · ${t('work.rowPlants', { count: rowPlants })}` : '';
  const lines = [`${t('work.bedSize', { bed: bed.name, size: formatSize(bed, locale) })}${plantCount}`];
  const rowLabels = rows.flatMap((area) => {
    if (!inScope(area)) return [];
    if (!valid) return patternComponents(area.pattern).map((entry) => writer.planting(entry.crop));
    return (valid.areas.get(area.id)?.components ?? []).map((component) =>
      t('work.cropCount', {
        crop: writer.planting(component.crop),
        count: t('work.plantsCount', { count: component.plants }),
      }),
    );
  });
  if (rowLabels.length) lines.push(rowLabels.join(', '));
  for (const area of bed.areaPlan?.areas ?? []) {
    if (area.kind === 'broadcast' && inScope(area)) lines.push(`${writer.sowing(area)} · ${writer.seedQuantity(area)}`);
  }
  const mulched = mulchedAreas(bed.areaPlan).filter(inScope);
  const materials = [...new Set(mulched.flatMap((area) => area.mulch.map((layer) => writer.material(layer.material))))];
  if (materials.length) lines.push(t('work.mulchSummary', { materials: materials.join(', ') }));
  return lines;
}

// The checklist items of one bed for one activity, in the order they are done.
function bedInstructions(writer: WorkWriter, work: BedWork, activity: ActivityType): string[] {
  if (activity === 'planting' || activity === 'care' || activity === 'harvest')
    return [...rowInstructions(writer, work, activity), ...sowingInstructions(writer, work, activity)];
  if (activity === 'mulch') return mulchInstructions(writer, work);
  if (activity === 'other' && !work.areaId) {
    const { bed } = work;
    return [writer.t('work.other', { bed: bed.name, size: formatSize(bed, writer.locale) })];
  }
  return [];
}

function rowInstructions(
  writer: WorkWriter,
  { bed, rows, preview, inScope }: BedWork,
  activity: 'planting' | 'care' | 'harvest',
): string[] {
  const { t } = writer;
  return rows.flatMap((area, index) => {
    if (!inScope(area)) return [];
    const areaIndex = bed.areaPlan ? bed.areaPlan.areas.findIndex((item) => item.id === area.id) : index;
    const location = t('work.area', { bed: bed.name, number: areaIndex + 1 });
    const components = !preview.error
      ? (preview.areas.get(area.id)?.components ?? [])
      : patternComponents(area.pattern).map((entry) => ({ ...entry, plants: undefined }));
    return components.map((component, componentIndex) => {
      const crop = writer.planting(component.crop);
      if (activity === 'care') return t('work.care', { crop, location });
      if (activity === 'harvest') return t('work.harvest', { crop, location });
      const quantity = component.plants === undefined ? crop : t('work.cropPlants', { crop, count: component.plants });
      const arrangement = arrangementText(writer, area.pattern, componentIndex);
      return t('work.plant', { quantity, location, arrangement });
    });
  });
}

// Where a crop goes in its row pattern: the letter it has in the editor, and how a row's sequence goes on.
function arrangementText({ t }: WorkWriter, pattern: PatternRowArea['pattern'], index: number): string {
  switch (pattern.kind) {
    case 'alternating':
      return t('work.rowEntry', { letter: cropLetter(index) });
    case 'in-row':
      return t('work.inRowEntry', { letter: cropLetter(index), sequence: t(sequencePhrases[pattern.sequence]) });
    case 'single':
      return t('work.savedRows');
  }
}

function sowingInstructions(
  writer: WorkWriter,
  { bed, inScope }: BedWork,
  activity: 'planting' | 'care' | 'harvest',
): string[] {
  const { t } = writer;
  return (bed.areaPlan?.areas ?? []).flatMap((area, index) => {
    if (area.kind !== 'broadcast' || !inScope(area)) return [];
    const location = t('work.area', { bed: bed.name, number: index + 1 }),
      name = writer.sowing(area);
    if (activity === 'care') return [t('work.sowingCare', { name, location })];
    if (activity === 'harvest')
      return area.purpose === 'green_manure' ? [] : [t('work.sowingHarvest', { name, location })];
    const surface = formatArea(area.widthCm * area.lengthCm, writer.locale);
    return [t('work.sow', { quantity: writer.seedQuantity(area), name, location, surface })];
  });
}

function mulchInstructions(writer: WorkWriter, { bed, inScope }: BedWork): string[] {
  const { t } = writer;
  const areas = bed.areaPlan?.areas ?? [];
  return mulchedAreas(bed.areaPlan).flatMap((area) => {
    if (!inScope(area)) return [];
    const location = t('work.area', { bed: bed.name, number: areas.indexOf(area) + 1 });
    const materials = area.mulch.map((layer) => writer.material(layer.material)).join(' → ');
    return [
      t('work.applyMulch', { location, materials, surface: formatArea(area.widthCm * area.lengthCm, writer.locale) }),
    ];
  });
}

const bounded = (value: string, length: number) => (value.length > length ? value.slice(0, length - 1) + '…' : value);
