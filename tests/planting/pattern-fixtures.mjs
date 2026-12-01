import { snapshot, bed } from './fixtures.mjs';
export { bed };
export const component = (id, values = {}) => ({ id, plant: { ...snapshot, id: `crop-${id}`, name: `Crop ${id}` }, plantSpacingCm: id === 'a' ? 20 : 30, ...values });
export const patternArea = (kind = 'alternating', values = {}) => ({
  id: 'area-a', name: '', kind: 'rows', purpose: 'crop', mulch: [], xCm: 0, yCm: 0, widthCm: 100, lengthCm: 200,
  rowDirection: 'length', rowCount: 2, rowSpacingCm: 40,
  pattern: kind === 'single' ? { kind, plant: { ...snapshot }, plantSpacingCm: 30 } : { kind, ...(kind === 'in-row' ? { sequence: 'repeat' } : {}), entries: [component('a'), component('b')].map(entry => kind === 'sections' ? { ...entry, lengthWeight: 1 } : entry) },
  ...values,
});
export const patternPlan = (...areas) => ({ version: 6, respectAreaSpacing: false, areas });
