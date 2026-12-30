import { snapshot, bed } from './planting.mjs';
export { bed };

export const unplanted = (values = {}) => ({
  id: 'area-a',
  name: '',
  xCm: 0,
  yCm: 0,
  widthCm: 100,
  lengthCm: 200,
  kind: 'unplanted',
  purpose: 'crop',
  mulch: [],
  ...values,
});

// A row of one crop. `crop` and `plantSpacingCm` are shorthand for its pattern.
/** The prepared ground left where a draft removed the planting of `area`, as the app saves it. */
export const clearedGround = ({ id, name, xCm, yCm, widthCm, lengthCm, mulch }) =>
  unplanted({ id, name, xCm, yCm, widthCm, lengthCm, mulch, prepared: true });

export const rows = ({ crop = { ...snapshot }, plantSpacingCm = 30, ...values } = {}) =>
  unplanted({
    kind: 'rows',
    rowDirection: 'length',
    rowCount: 2,
    rowSpacingCm: 40,
    pattern: { kind: 'single', crop, plantSpacingCm },
    ...values,
  });

export const mixture = () => ({
  id: 'mix-a',
  name: 'Green manure mix',
  notes: 'Fixture',
  version: 1,
  components: [
    { crop: { ...snapshot }, percentage: 60 },
    { crop: { ...snapshot, id: 'type-b', name: 'Type B' }, percentage: 40 },
  ],
});

export const broadcast = (values = {}) =>
  unplanted({
    kind: 'broadcast',
    purpose: 'green_manure',
    sowing: { kind: 'mixture', mixture: mixture() },
    density: 12.5,
    densityUnit: 'g_m2',
    ...values,
  });

export const areaPlan = (...areas) => ({ version: 6, respectAreaSpacing: false, areas });

/**
 * The shape from before patterns existed: the crop sits on the row and the plan is version 5.
 * The app no longer builds it; the database must refuse it.
 */
export const plainRows = (values = {}) => {
  const { pattern, ...row } = rows(values);
  return { ...row, crop: pattern.crop, plantSpacingCm: pattern.plantSpacingCm };
};

export const plainPlan = (...areas) => ({ version: 5, respectAreaSpacing: false, areas });
