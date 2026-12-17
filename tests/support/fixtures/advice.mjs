/*
 * Catalogue, calendar and garden-history rows for the advice tests: crops and
 * their snapshots, beds and plans, layout events, calendar entries and windows,
 * reference data, suggestion input and rotation rules. Plain data, shared by the
 * two advice test files.
 */

export const crop = (id = 'crop', familyId = 'family') => ({
  id,
  familyId,
  name: id,
  notes: '',
  version: 1,
  plantSpacingCm: 20,
  rowSpacingCm: 30,
  borderDistanceCm: 15,
});

export const plant = (id = 'crop', familyId = 'family') => ({
  id,
  familyId,
  name: id,
  familyName: familyId,
  typeVersion: 1,
  familyVersion: 1,
  plantSpacingCm: 20,
  rowSpacingCm: 30,
  borderDistanceCm: 15,
});

export const bounds = { xCm: 0, yCm: 0, widthCm: 100, lengthCm: 100 };

/** A row of one crop; `plant` is shorthand for the crop of its pattern. */
export const area = ({ crop = plant(), ...values } = {}) => ({
  ...bounds,
  id: 'area',
  name: '',
  purpose: 'crop',
  kind: 'rows',
  rowCount: 2,
  rowDirection: 'length',
  rowSpacingCm: 30,
  pattern: { kind: 'single', crop, plantSpacingCm: 20 },
  mulch: [],
  ...values,
});

export const plan = (...areas) => ({ version: 6, respectAreaSpacing: false, areas });
export const bed = (values = {}) => ({ ...bounds, id: 'bed', name: 'Bed', areaPlan: plan(area()), ...values });

export const event = (id, date, beds, values = {}) => ({
  id,
  date,
  order: Number(id),
  status: 'completed',
  kind: 'layout',
  document: { name: 'Garden', dimensions: { widthCm: 1000, lengthCm: 1000 }, beds },
  ...values,
});

export const entry = (values = {}) => ({
  id: 'entry',
  version: 1,
  crop_id: 'crop',
  cultivar_id: null,
  calendar_profile_id: 'profile',
  activity: 'direct_sowing',
  planting_method: 'seed',
  notes: '',
  ...values,
});

export const window = (values = {}) => ({
  id: 'window',
  version: 1,
  calendar_entry_id: 'entry',
  start_month: 10,
  end_month: 2,
  ...values,
});

/** The plant catalogue the reference data carries: crops and varieties with the app's names. */
export const plantCatalogue = (values = {}) => ({
  families: [],
  plants: [],
  cultivars: [],
  rules: [],
  isAdmin: false,
  ...values,
});

export const references = (values = {}) => ({
  plants: plantCatalogue(),
  plant_guidance: [],
  plant_depths: [],
  rotation_rules: [],
  mulch_categories: [],
  isAdmin: false,
  calendar_profiles: [{ id: 'profile', code: 'italy', name: 'Italy', version: 1 }],
  calendar_coverage: [
    { id: 'coverage', country_code: 'IT', region_code: 'IT-25', calendar_profile_id: 'profile', version: 1 },
  ],
  plant_calendar_entries: [entry()],
  calendar_windows: [window()],
  ...values,
});

export const input = (values = {}) => ({
  bed: bed(),
  plan: plan(area()),
  selectedId: 'area',
  date: '2026-11-18',
  location: { countryCode: 'IT', regionCode: 'IT-25', displayName: 'Lombardia' },
  catalogue: {
    isAdmin: false,
    families: [{ ...crop('family'), id: 'family' }],
    plants: [crop()],
    cultivars: [],
    rules: [],
  },
  references: references(),
  mixtures: [],
  history: [],
  ...values,
});

export const codes = (item) => item.reasons.map((r) => r.code);

export const rotation = (values = {}) => ({
  id: 'rotation',
  version: 1,
  current_family_id: 'family',
  current_crop_id: null,
  previous_family_id: 'old-family',
  previous_crop_id: null,
  relationship: 'avoid_after',
  notes: '',
  ...values,
});
