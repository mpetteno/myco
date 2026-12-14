/*
 * The recap and checklist of an activity: their limits, which the database refuses too, and the
 * text generated for them from a saved garden in one language. The result is plain text: it
 * stays as written when the language or the garden changes.
 * See docs/activities.md, "Work instructions and completion".
 */

import type { CatalogueText } from '@/domain/catalogue/catalogueTranslation';
import { MAX_ID_LENGTH } from '@/domain/fieldLimits';
import type { SavedGarden } from '@/domain/gardens/gardenDocument';
import { rowAreas, savedMulchPlan, seedLabel, sowingQuantity } from '@/domain/layout/areaPlan';
import type { BroadcastArea } from '@/domain/layout/areaPlan';
import { previewPlanting, areaPlantCounts } from '@/domain/layout/plantingGeometry';
import { plantLabel } from '@/domain/layout/plantingPlan';
import type { InRowSequence } from '@/domain/layout/rowPattern';
import { patternComponents } from '@/domain/layout/rowPattern';
import { english } from '@/shared/i18n/i18n';
import type { TranslationKey, Translator } from '@/shared/i18n/i18n';
import { formatArea } from '@/shared/units/area';
import { formatGrams } from '@/shared/units/mass';

import type { ActivityType } from './workModel';

// How a work recap words each way of repeating crops along a row.
const sequencePhrases = {
  repeat: 'work.sequence.repeat',
  shifted: 'work.sequence.shifted',
  mirrored: 'work.sequence.mirrored',
} as const satisfies Record<InRowSequence, TranslationKey>;

export type WorkItem = { readonly id: string; readonly text: string; readonly done: boolean };

export type TaskWork = { readonly workRecap: string; readonly workItems: readonly WorkItem[] };

export const MAX_WORK_ITEMS = 100;

export const MAX_WORK_ITEM_LENGTH = 500;

export const MAX_WORK_RECAP_LENGTH = 4000;

type WorkLanguage = {
  readonly t: Translator;
  readonly locale: string;
  readonly display?: Pick<CatalogueText, 'plant' | 'seed' | 'material'>;
};

export function validateWork(recap: unknown, items: unknown, t: Translator = english): string | null {
  if (typeof recap !== 'string' || recap.length > MAX_WORK_RECAP_LENGTH) return t('work.recapLength');
  if (!Array.isArray(items) || items.length > MAX_WORK_ITEMS) return t('work.itemLimit');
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
      return t('work.itemInvalid');
    ids.add(item.id);
  }
  return null;
}

export function generateTaskWork(
  garden: SavedGarden,
  bedId: string,
  activity: ActivityType,
  areaId?: string,
  { t, locale, display }: WorkLanguage = { t: english, locale: 'en' },
): TaskWork {
  const number = (value: number) => value.toLocaleString(locale, { maximumFractionDigits: 20 });
  const plant = display?.plant ?? plantLabel;
  const seed = (area: BroadcastArea) => display?.seed(area.sowing) || seedLabel(area.sowing, t);
  const seedQuantity = (area: BroadcastArea) => formatGrams(sowingQuantity(area).total, locale);
  const beds = bedId ? garden.beds.filter((bed) => bed.id === bedId) : garden.beds;
  if (bedId && !beds.length) return { workRecap: t('work.missingBed'), workItems: [] };
  const lines: string[] = [],
    instructions: string[] = [];
  const add = (text: string) => {
    if (instructions.length <= MAX_WORK_ITEMS) instructions.push(bounded(text, MAX_WORK_ITEM_LENGTH));
  };
  for (const bed of beds) {
    if (instructions.length > MAX_WORK_ITEMS) break;
    const rows = rowAreas(bed.areaPlan);
    const preview = bed.areaPlan && rows.length ? previewPlanting(bed.areaPlan, bed) : null;
    const inScope = (area: { id: string }) => !areaId || area.id === areaId;
    const rowIndex = rows.findIndex((area) => area.id === areaId);
    const rowPlants = areaId ? (preview?.counts[rowIndex]?.plants ?? 0) : (preview?.points.length ?? 0);
    const dimensions = { bed: bed.name, width: number(bed.widthCm), length: number(bed.lengthCm) };
    lines.push(
      `${t('work.bedSize', dimensions)}${preview && !preview.error ? ` · ${t(rowPlants === 1 ? 'work.rowPlant' : 'work.rowPlants', { count: number(rowPlants) })}` : ''}`,
    );
    const rowLabels = rows.flatMap((area, index) => {
      if (!inScope(area)) return [];
      if (preview && !preview.error)
        return areaPlantCounts(area, preview, index).map((component) =>
          t('work.cropCount', {
            crop: plant(component.plant),
            count: t(component.plants === 1 ? 'work.plantCount' : 'work.plantsCount', {
              count: number(component.plants),
            }),
          }),
        );
      return patternComponents(area.pattern).map((entry) => plant(entry.plant));
    });
    if (rowLabels.length) lines.push(rowLabels.join(', '));
    for (const area of bed.areaPlan?.areas ?? []) {
      if (area.kind === 'broadcast' && inScope(area)) lines.push(`${seed(area)} · ${seedQuantity(area)}`);
    }
    const materials = [
      ...new Set(
        (savedMulchPlan(bed)?.areas ?? [])
          .filter(inScope)
          .flatMap((area) => area.layers.map((layer) => display?.material(layer.material) ?? layer.material.name)),
      ),
    ];
    if (materials.length) lines.push(t('work.mulchSummary', { materials: materials.join(', ') }));
    if (activity === 'planting' || activity === 'care' || activity === 'harvest') {
      for (const [index, area] of rows.entries()) {
        if (!inScope(area)) continue;
        const areaIndex = bed.areaPlan ? bed.areaPlan.areas.findIndex((item) => item.id === area.id) : index;
        const location = t('work.area', { bed: bed.name, number: number(areaIndex + 1) });
        const components =
          preview && !preview.error
            ? areaPlantCounts(area, preview, index)
            : patternComponents(area.pattern).map((entry) => ({ ...entry, plants: undefined }));
        for (const [componentIndex, component] of components.entries()) {
          const crop = plant(component.plant);
          if (activity === 'planting') {
            const quantity =
              component.plants === undefined
                ? crop
                : t(component.plants === 1 ? 'work.cropPlant' : 'work.cropPlants', {
                    crop,
                    count: number(component.plants),
                  });
            const entry = { number: number(componentIndex + 1) };
            const arrangement =
              area.pattern.kind === 'alternating'
                ? t('work.rowEntry', entry)
                : area.pattern.kind === 'in-row'
                  ? t('work.inRowEntry', { ...entry, sequence: t(sequencePhrases[area.pattern.sequence]) })
                  : t('work.savedRows');
            add(t('work.plant', { quantity, location, arrangement }));
          }
          if (activity === 'care') add(t('work.care', { crop, location }));
          if (activity === 'harvest') add(t('work.harvest', { crop, location }));
        }
      }
      for (const [index, area] of (bed.areaPlan?.areas ?? []).entries())
        if (area.kind === 'broadcast' && inScope(area)) {
          const location = t('work.area', { bed: bed.name, number: number(index + 1) }),
            name = seed(area);
          if (activity === 'planting')
            add(
              t('work.sow', {
                quantity: seedQuantity(area),
                name,
                location,
                surface: formatArea(area.widthCm * area.lengthCm, locale),
              }),
            );
          if (activity === 'care') add(t('work.sowingCare', { name, location }));
          if (activity === 'harvest' && area.purpose !== 'green_manure')
            add(t('work.sowingHarvest', { name, location }));
        }
    }
    if (activity === 'mulch')
      for (const [index, area] of (savedMulchPlan(bed)?.areas ?? []).entries()) {
        if (!inScope(area)) continue;
        const location = t(bed.areaPlan ? 'work.area' : 'work.mulchArea', {
          bed: bed.name,
          number: number(bed.areaPlan ? bed.areaPlan.areas.findIndex((item) => item.id === area.id) + 1 : index + 1),
        });
        add(
          t('work.applyMulch', {
            location,
            materials: area.layers.map((layer) => display?.material(layer.material) ?? layer.material.name).join(' → '),
            surface: formatArea(area.widthCm * area.lengthCm, locale),
          }),
        );
      }
    if (activity === 'other' && !areaId) add(t('work.other', dimensions));
  }
  if (instructions.length > MAX_WORK_ITEMS) {
    instructions.length = MAX_WORK_ITEMS - 1;
    instructions.push(t('work.remaining'));
  }
  if (!instructions.length)
    add(
      t(
        activity === 'mulch'
          ? 'work.emptyMulch'
          : activity === 'harvest'
            ? 'work.emptyHarvest'
            : activity === 'planting'
              ? 'work.emptyPlanting'
              : 'work.emptyOther',
      ),
    );
  const scope = bedId
    ? beds[0].name
    : t(garden.beds.length === 1 ? 'work.gardenBed' : 'work.gardenBeds', {
        garden: garden.name,
        count: number(garden.beds.length),
      });
  return {
    workRecap: bounded([scope, ...lines].join('\n'), MAX_WORK_RECAP_LENGTH),
    workItems: instructions.map((text) => ({ id: crypto.randomUUID(), text, done: false })),
  };
}

const bounded = (value: string, length: number) => (value.length > length ? value.slice(0, length - 1) + '…' : value);
