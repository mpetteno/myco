/*
 * Edits to the rows of a plan: changing the kind of pattern, adding, removing and moving its
 * entries, splitting an area in two. Each returns a new value. Only a split is checked: the
 * others may leave a blank entry or a row spacing of 0, which a plan cannot be saved with.
 * See docs/mixed-crop-planting.md, "Controls and draft behavior".
 */

import { english } from '@/shared/i18n/i18n';
import type { Translator } from '@/shared/i18n/i18n';

import { copyAreaPlan, MAX_AREAS } from './areaPlan';
import type { BedAreaPlan, PlanArea, PatternRowArea } from './areaPlan';
import { validateAreaPlan } from './areaPlanValidation';
import { GRID_SIZE_CM, halfOnGridCm } from './garden';
import type { GardenDimensions } from './garden';
import type { RowPattern, RowComponent } from './rowPattern';
import { patternComponents, MAX_ROW_COMPONENTS } from './rowPattern';

const blank = (first: RowComponent): RowComponent => ({
  id: crypto.randomUUID(),
  plant: {
    ...first.plant,
    id: '',
    name: '',
    cultivarId: undefined,
    cultivarName: undefined,
    cultivarVersion: undefined,
  },
  plantSpacingCm: 0,
});

export function replaceArea(plan: BedAreaPlan, next: PlanArea): BedAreaPlan {
  return { ...plan, areas: plan.areas.map((area) => (area.id === next.id ? next : area)) };
}

export function changeRowPattern(
  plan: BedAreaPlan,
  areaId: string,
  kind: RowPattern['kind'],
  retainedId?: string,
): BedAreaPlan {
  const current = plan.areas.find((area) => area.id === areaId);
  if (!current || current.kind !== 'rows') return plan;
  const old = current.pattern;
  if (old.kind === kind) return plan;
  const entries = patternComponents(old);
  let pattern: RowPattern;
  if (kind === 'single') {
    const entry = entries.find((entry) => entry.id === retainedId) ?? entries[0];
    pattern = { kind, plant: entry.plant, plantSpacingCm: entry.plantSpacingCm };
  } else {
    const mixed = old.kind === 'single' ? [{ ...entries[0], id: crypto.randomUUID() }, blank(entries[0])] : entries;
    const components = mixed.map(({ id, plant, plantSpacingCm }) => ({ id, plant, plantSpacingCm }));
    pattern = kind === 'in-row' ? { kind, sequence: 'repeat', entries: components } : { kind, entries: components };
  }
  return replaceArea(plan, {
    ...current,
    pattern,
    ...(old.kind === 'single' && kind !== 'single' ? { rowSpacingCm: 0 } : {}),
  });
}

export function addRowComponent({ pattern }: PatternRowArea): RowPattern {
  if (pattern.kind === 'single' || pattern.entries.length >= MAX_ROW_COMPONENTS) return pattern;
  return { ...pattern, entries: [...pattern.entries, blank(pattern.entries[0])] };
}

export function removeRowComponent({ pattern }: PatternRowArea, index: number): RowPattern {
  if (pattern.kind === 'single' || pattern.entries.length <= 2) return pattern;
  return { ...pattern, entries: pattern.entries.filter((_, i) => i !== index) };
}

export function reorderRowComponent(pattern: RowPattern, index: number, step: number): RowPattern {
  if (pattern.kind === 'single') return pattern;
  const entries = [...pattern.entries],
    target = index + step;
  if (target < 0 || target >= entries.length) return pattern;
  [entries[index], entries[target]] = [entries[target], entries[index]];
  return { ...pattern, entries };
}

export function splitPlanArea(
  plan: BedAreaPlan,
  id: string,
  bed: GardenDimensions,
  t: Translator = english,
): { plan?: BedAreaPlan; selectedId?: string; error?: string } {
  const selected = plan.areas.find((area) => area.id === id);
  if (!selected || plan.areas.length >= MAX_AREAS) return {};
  const width = selected.widthCm >= selected.lengthCm,
    size = width ? selected.widthCm : selected.lengthCm;
  if (size < 2 * GRID_SIZE_CM) return { error: t('planting.validation.smallSplit') };
  const half = halfOnGridCm(size);
  const first = { ...selected, ...(width ? { widthCm: half } : { lengthCm: half }) };
  const clone = copyAreaPlan({ ...plan, areas: [selected] }).areas[0];
  const second = {
    ...clone,
    ...(width
      ? { xCm: selected.xCm + half, widthCm: size - half }
      : { yCm: selected.yCm + half, lengthCm: size - half }),
  };
  const next = { ...plan, areas: plan.areas.flatMap((area) => (area.id === id ? [first, second] : [area])) };
  const error = validateAreaPlan(next, bed, t);
  return error ? { error: t('planting.validation.splitFit', { error }) } : { plan: next, selectedId: second.id };
}
