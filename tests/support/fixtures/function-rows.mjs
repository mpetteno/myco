/*
 * One row for each kind of row the app's database functions return, as
 * PostgREST sends it: keyed by the table the function returns a row of, or by
 * the function's name when it returns its own columns. Repository tests answer
 * a function call with functionRow, so their answers have the database's
 * columns. tests/architecture/database-surface.test.mjs checks every row
 * against the schema: the same columns, and values the column's type accepts.
 */

const garden = '0f6f1c6e-1a39-4c4a-9a0e-6c1c7b1c0001';
const user = '0f6f1c6e-1a39-4c4a-9a0e-6c1c7b1c0002';
const request = '0f6f1c6e-1a39-4c4a-9a0e-6c1c7b1c0003';
const draft = '0f6f1c6e-1a39-4c4a-9a0e-6c1c7b1c0004';
const document = { name: 'Garden', dimensions: { widthCm: 500, lengthCm: 300 }, beds: [] };

export const functionRows = {
  gardens: {
    id: garden,
    owner_id: user,
    name: 'Garden',
    width_cm: 500,
    length_cm: 300,
    location: { countryCode: 'IT', regionCode: 'IT-25', displayName: 'Lombardia' },
    version: 1,
    created_at: '2026-04-01T08:00:00+00:00',
    updated_at: '2026-04-01T08:00:00+00:00',
  },
  garden_activities: {
    id: '0f6f1c6e-1a39-4c4a-9a0e-6c1c7b1c0010',
    garden_id: garden,
    activity_order: 1,
    activity_type: 'care',
    status: 'planned',
    version: 1,
    bed_id: null,
    bed_name: null,
    area_id: null,
    area_number: null,
    planned_date: '2026-04-02',
    title: 'Water',
    notes: '',
    work_recap: '',
    work_items: [],
    amendments: [],
    completed_amendments: [],
    care: null,
    source_draft_id: null,
    source_draft_version: null,
    planned_snapshot: null,
    activity_changes: [],
    seedbed_lines: null,
    sowing_batch_id: null,
    green_manure_sowing: false,
    green_manure_cut: null,
    green_manure_sowing_id: null,
    completed_date: null,
    completed_notes: null,
    completion_record_id: null,
    completed_transplant_positions: null,
    completed_transplant_seedbed_count: null,
    completed_transplant_count: null,
    created_at: '2026-04-01T08:00:00+00:00',
    updated_at: '2026-04-01T08:00:00+00:00',
    last_request_id: request,
    last_request_actor: user,
    last_request_hash: 'hash',
    area_numbers: null,
  },
  garden_records: {
    id: '0f6f1c6e-1a39-4c4a-9a0e-6c1c7b1c0020',
    garden_id: garden,
    record_order: 1,
    record_date: '2026-02-10',
    kind: 'layout',
    bed_id: null,
    bed_name: null,
    title: 'First layout',
    notes: '',
    scene: document,
    plant_outcome: null,
    activity_planned_date: null,
    source_draft_id: null,
    source_draft_version: null,
    version: 1,
    actor_id: user,
    recorded_at: '2026-02-11T10:00:00+00:00',
    updated_at: '2026-02-11T10:00:00+00:00',
    deleted_at: null,
    last_request_id: request,
    last_request_actor: user,
    last_request_hash: 'hash',
    area_numbers: null,
  },
  garden_drafts: {
    id: draft,
    garden_id: garden,
    title: 'Spring plan',
    document,
    version: 1,
    missed_areas: [],
    closed_at: null,
    created_by: user,
    created_at: '2026-03-01T08:00:00+00:00',
    updated_at: '2026-03-02T08:00:00+00:00',
    last_request_id: request,
    last_request_actor: user,
    last_request_hash: 'hash',
  },
  garden_draft_activities: {
    draft_id: draft,
    garden_id: garden,
    activities: [],
    version: 1,
    last_request_id: request,
    last_request_actor: user,
    last_request_hash: 'hash',
  },
  garden_notes: {
    id: '0f6f1c6e-1a39-4c4a-9a0e-6c1c7b1c0030',
    garden_id: garden,
    target_kind: 'garden',
    target_id: null,
    bed_id: null,
    target_label: null,
    observed_on: '2026-05-01',
    body: 'Aphids on the beans',
    category: null,
    photo_path: null,
    version: 1,
    author_id: user,
    created_at: '2026-05-01T08:00:00+00:00',
    last_request_id: request,
    last_request_actor: user,
    last_request_hash: 'hash',
  },
  garden_composter_readings: {
    id: '0f6f1c6e-1a39-4c4a-9a0e-6c1c7b1c0040',
    garden_id: garden,
    composter_id: '0f6f1c6e-1a39-4c4a-9a0e-6c1c7b1c0041',
    reading_order: 1,
    percent: 50,
    recorded_at: '2026-05-01T08:00:00+00:00',
    actor_id: user,
    request_hash: 'hash',
  },
  seed_mixtures: {
    id: '0f6f1c6e-1a39-4c4a-9a0e-6c1c7b1c0060',
    name: 'Cover mix',
    notes: '',
    version: 1,
    created_at: '2026-04-01T08:00:00+00:00',
    updated_at: '2026-04-01T08:00:00+00:00',
  },
  list_garden_draft_creators: { user_id: user, display_label: 'Owner' },
  list_garden_members: { user_id: user, email: 'editor@example.test' },
};

/**
 * A copy of the row of `kind` with `values` in place of its own. A value for a
 * column the row does not have throws, so a test cannot answer with a column
 * the database never sends.
 */
export function functionRow(kind, values = {}) {
  const row = functionRows[kind];
  if (!row) throw new Error(`No function row for ${kind}`);
  const unknown = Object.keys(values).filter((key) => !Object.hasOwn(row, key));
  if (unknown.length) throw new Error(`${kind} has no column ${unknown.join(', ')}`);
  return { ...structuredClone(row), ...values };
}
