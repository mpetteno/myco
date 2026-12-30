/*
 * Edits to the rows of a plan: changing the kind of pattern, adding, removing and moving its
 * components, splitting an area in two. Each returns a new value. Only a split is checked: the
 * others may leave a blank component or a row spacing of 0, which a plan cannot be saved with.
 * See docs/mixed-crop-planting.md, "Controls and draft behavior".
 */

import type { Message } from '@/shared/i18n/i18n';

import { copyAreaPlan } from './areaPlan';
import type { AreaPlan, PlanArea, PatternRowArea } from './areaPlan';
import { validateAreaPlan } from './areaPlanValidation';
import { FALLBACK_ROW_SPACING_CM } from './areaRows';
import { GRID_SIZE_CM, halfOnGridCm } from './garden';
import type { SizeCm } from './garden';
import type { RowPattern, RowComponent } from './rowPattern';
import { patternComponents, MAX_ROW_COMPONENTS } from './rowPattern';

export function changeRowPattern(
  plan: AreaPlan,
  areaId: string,
  kind: RowPattern['kind'],
  keptComponentId?: string,
): AreaPlan {
  const current = plan.areas.find((area) => area.id === areaId);
  if (!current || current.kind !== 'rows') return plan;
  const old = current.pattern;
  if (old.kind === kind) return plan;
  const previous = patternComponents(old);
  let pattern: RowPattern;
  if (kind === 'single') {
    const kept = previous.find((component) => component.id === keptComponentId) ?? previous[0];
    pattern = { kind, crop: kept.crop, plantSpacingCm: kept.plantSpacingCm };
  } else {
    const mixed = old.kind === 'single' ? [{ ...previous[0], id: crypto.randomUUID() }, blank(previous[0])] : previous;
    const components = mixed.map(({ id, crop, plantSpacingCm }) => ({ id, crop, plantSpacingCm }));
    pattern = kind === 'in-row' ? { kind, sequence: 'repeat', components } : { kind, components };
  }
  return replaceArea(plan, {
    ...current,
    pattern,
    ...(old.kind === 'single' ? { rowSpacingCm: 0 } : {}),
    ...(pattern.kind === 'single' ? rowSpacingKept(current, pattern) : {}),
  });
}

export function addRowComponent({ pattern }: PatternRowArea): RowPattern {
  if (pattern.kind === 'single' || pattern.components.length >= MAX_ROW_COMPONENTS) return pattern;
  return { ...pattern, components: [...pattern.components, blank(pattern.components[0])] };
}

export function removeRowComponent({ pattern }: PatternRowArea, index: number): RowPattern {
  if (pattern.kind === 'single' || pattern.components.length <= 2) return pattern;
  return { ...pattern, components: pattern.components.filter((_, other) => other !== index) };
}

export function reorderRowComponent(pattern: RowPattern, index: number, step: number): RowPattern {
  if (pattern.kind === 'single') return pattern;
  const components = [...pattern.components],
    target = index + step;
  if (target < 0 || target >= components.length) return pattern;
  [components[index], components[target]] = [components[target], components[index]];
  return { ...pattern, components };
}

/**
 * The area cut in two along its longer side: the new plan with the half to select, why it
 * cannot be cut, or nothing when the plan has no such area.
 */
export function splitPlanArea(
  plan: AreaPlan,
  id: string,
  bed: SizeCm,
): { readonly plan: AreaPlan; readonly selectedId: string } | { readonly error: Message } | null {
  const selected = plan.areas.find((area) => area.id === id);
  if (!selected) return null;
  const width = selected.widthCm >= selected.lengthCm,
    size = width ? selected.widthCm : selected.lengthCm;
  if (size < 2 * GRID_SIZE_CM) return { error: { key: 'planting.validation.smallSplit' } };
  const half = halfOnGridCm(size);
  const [firstMaximum, secondMaximum] = halvedMaximum(selected);
  const first = { ...selected, ...firstMaximum, ...(width ? { widthCm: half } : { lengthCm: half }) };
  const clone = copyAreaPlan({ ...plan, areas: [selected] }).areas[0];
  const second = {
    ...clone,
    ...secondMaximum,
    ...(width
      ? { xCm: selected.xCm + half, widthCm: size - half }
      : { yCm: selected.yCm + half, lengthCm: size - half }),
  };
  const next = { ...plan, areas: plan.areas.flatMap((area) => (area.id === id ? [first, second] : [area])) };
  const error = validateAreaPlan(next, bed);
  return error
    ? { error: { key: 'planting.validation.splitFit', values: { error } } }
    : { plan: next, selectedId: second.id };
}

// A new mixture asks for its row distance; one crop with none left takes the crop's own, as its
// field is hidden while the number of rows is given.
const rowSpacingKept = ({ rowSpacingCm }: PatternRowArea, { crop }: { readonly crop: RowComponent['crop'] }) => ({
  rowSpacingCm: rowSpacingCm > 0 ? rowSpacingCm : (crop.rowSpacingCm ?? FALLBACK_ROW_SPACING_CM),
});

const blank = (first: RowComponent): RowComponent => ({
  id: crypto.randomUUID(),
  crop: {
    ...first.crop,
    id: '',
    name: '',
    cultivarId: undefined,
    cultivarName: undefined,
    cultivarVersion: undefined,
    format: undefined,
  },
  plantSpacingCm: 0,
});

// The maximum number of plants shared between two halves, so that together they still keep to it.
function halvedMaximum(area: PlanArea): readonly { readonly maxPlants?: number }[] {
  if (area.kind !== 'rows' || area.maxPlants === undefined) return [{}, {}];
  const first = Math.ceil(area.maxPlants / 2);
  return [{ maxPlants: first }, { maxPlants: area.maxPlants - first }];
}

function replaceArea(plan: AreaPlan, next: PlanArea): AreaPlan {
  return { ...plan, areas: plan.areas.map((area) => (area.id === next.id ? next : area)) };
}
