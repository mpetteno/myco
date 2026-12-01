import { english } from '../../shared/i18n/i18n';
import type { Translator } from '../../shared/i18n/i18n';
import type { BedAreaPlan, PlanArea, RowArea } from './areaPlan';
import { copyAreaPlan, validateAreaPlan } from './areaPlan';
import { patternDraft } from './areaPlanV6';
import type { PatternRowArea } from './areaPlanV6';
import type { RowPattern, RowComponent, RowSection } from '../planting/rowPattern';
import { allocateSectionLengths, patternComponents } from '../planting/rowPattern';
import type { GardenDimensions } from '../garden/garden';

export type EditableRow = RowArea | PatternRowArea;
export const rowPattern = (area: EditableRow): RowPattern => 'pattern' in area ? area.pattern : { kind: 'single', plant: area.plant, plantSpacingCm: area.plantSpacingCm };
const blank = (first: RowComponent): RowComponent => ({ id: crypto.randomUUID(), plant: { ...first.plant, id: '', name: '', cultivarId: undefined, cultivarName: undefined, cultivarVersion: undefined }, plantSpacingCm: 0 });
export function sectionLengths(area: EditableRow): number[] {
  const pattern = rowPattern(area);
  if (pattern.kind !== 'sections') return [];
  try { return allocateSectionLengths(area.rowDirection === 'width' ? area.widthCm : area.lengthCm, pattern.entries.map(entry => entry.lengthWeight)); }
  catch { return pattern.entries.map(entry => entry.lengthWeight * 5); }
}
export function replaceArea(plan: BedAreaPlan, next: PlanArea): BedAreaPlan {
  return { ...plan, areas: plan.areas.map(area => area.id === next.id ? next : area) };
}
export function changeRowPattern(plan: BedAreaPlan, areaId: string, kind: RowPattern['kind'], retainedId?: string): BedAreaPlan {
  const current = plan.areas.find(area => area.id === areaId);
  if (!current || current.kind !== 'rows') return plan;
  const old = rowPattern(current);
  if (old.kind === kind) return plan;
  const entries = patternComponents(old);
  let pattern: RowPattern;
  if (kind === 'single') {
    const entry = entries.find(entry => entry.id === retainedId) ?? entries[0];
    pattern = { kind, plant: entry.plant, plantSpacingCm: entry.plantSpacingCm };
  } else {
    const mixed = old.kind === 'single' ? [{ ...entries[0], id: crypto.randomUUID() }, blank(entries[0])] : entries;
    const components = mixed.map(({ id, plant, plantSpacingCm }) => ({ id, plant, plantSpacingCm }));
    pattern = kind === 'sections' ? { kind, entries: mixed.map(entry => ({ ...entry, lengthWeight: 1 })) }
      : kind === 'in-row' ? { kind, sequence: 'repeat', entries: components } : { kind, entries: components };
  }
  const upgraded = patternDraft(plan), area = upgraded.areas.find(area => area.id === areaId)! as PatternRowArea;
  return replaceArea(upgraded, { ...area, pattern, ...(old.kind === 'single' && kind !== 'single' ? { rowSpacingCm: 0 } : {}) });
}
export function editSectionLength(area: EditableRow, index: number, cm: number): RowPattern {
  const pattern = rowPattern(area);
  if (pattern.kind !== 'sections') return pattern;
  const lengths = sectionLengths(area), neighbor = index + 1 < lengths.length ? index + 1 : index - 1;
  lengths[neighbor] += lengths[index] - cm; lengths[index] = cm;
  return { kind: 'sections', entries: pattern.entries.map((entry, i) => ({ ...entry, lengthWeight: lengths[i] / 5 })) };
}
export function addRowComponent(area: EditableRow): RowPattern {
  const pattern = rowPattern(area);
  if (pattern.kind === 'single' || pattern.entries.length >= 8) return pattern;
  const entry = blank(pattern.entries[0]);
  if (pattern.kind !== 'sections') return { ...pattern, entries: [...pattern.entries, entry] };
  const lengths = sectionLengths(area), last = lengths.length - 1, half = Math.floor(lengths[last] / 10) * 5;
  return { ...pattern, entries: [...pattern.entries.map((entry, i) => ({ ...entry, lengthWeight: (i === last ? half : lengths[i]) / 5 })), { ...entry, lengthWeight: (lengths[last] - half) / 5 }] };
}
export function removeRowComponent(area: EditableRow, index: number): RowPattern {
  const pattern = rowPattern(area);
  if (pattern.kind === 'single' || pattern.entries.length <= 2) return pattern;
  if (pattern.kind !== 'sections') return { ...pattern, entries: pattern.entries.filter((_, i) => i !== index) };
  const lengths = sectionLengths(area), neighbor = index + 1 < lengths.length ? index + 1 : index - 1;
  lengths[neighbor] += lengths[index];
  return { ...pattern, entries: pattern.entries.map((entry, i) => ({ ...entry, lengthWeight: lengths[i] / 5 })).filter((_, i) => i !== index) };
}
export function reorderRowComponent(pattern: RowPattern, index: number, step: number): RowPattern {
  if (pattern.kind === 'single') return pattern;
  const entries = [...pattern.entries], target = index + step;
  if (target < 0 || target >= entries.length) return pattern;
  [entries[index], entries[target]] = [entries[target], entries[index]];
  return pattern.kind === 'sections' ? { ...pattern, entries: entries as RowSection[] } : { ...pattern, entries };
}
export function splitPlanArea(plan: BedAreaPlan, id: string, bed: GardenDimensions, t: Translator = english): { plan?: BedAreaPlan; selectedId?: string; error?: string } {
  const selected = plan.areas.find(area => area.id === id);
  if (!selected || plan.areas.length >= 12) return {};
  const width = selected.widthCm >= selected.lengthCm, size = width ? selected.widthCm : selected.lengthCm;
  if (size < 10) return { error: t('planting.validation.smallSplit') };
  const half = Math.floor(size / 10) * 5;
  const first = { ...selected, ...(width ? { widthCm: half } : { lengthCm: half }) };
  const clone = copyAreaPlan({ ...plan, areas: [selected] }).areas[0];
  const second = { ...clone, ...(width ? { xCm: selected.xCm + half, widthCm: size - half } : { yCm: selected.yCm + half, lengthCm: size - half }) };
  const next = { ...plan, areas: plan.areas.flatMap(area => area.id === id ? [first, second] : [area]) };
  const error = validateAreaPlan(next, bed, t);
  return error ? { error: t('planting.validation.splitFit', { error }) } : { plan: next, selectedId: second.id };
}
