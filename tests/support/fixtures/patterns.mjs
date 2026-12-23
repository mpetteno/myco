import { snapshot, bed } from './planting.mjs';
export { bed };

export const component = (id, values = {}) => ({
  id,
  crop: { ...snapshot, id: `crop-${id}`, name: `Crop ${id}` },
  plantSpacingCm: id === 'a' ? 20 : 30,
  ...values,
});

export const patternArea = (kind = 'alternating', values = {}) => ({
  id: 'area-a',
  name: '',
  kind: 'rows',
  purpose: 'crop',
  mulch: [],
  xCm: 0,
  yCm: 0,
  widthCm: 100,
  lengthCm: 200,
  rowDirection: 'length',
  rowCount: 2,
  rowSpacingCm: 40,
  pattern:
    kind === 'single'
      ? { kind, crop: { ...snapshot }, plantSpacingCm: 30 }
      : { kind, ...(kind === 'in-row' ? { sequence: 'repeat' } : {}), components: [component('a'), component('b')] },
  ...values,
});

export const patternPlan = (...areas) => ({ version: 6, respectAreaSpacing: false, areas });
