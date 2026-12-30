/*
 * A care rule of the catalogue as the database holds it (public.care_rules): every column, each
 * empty but its id, its kind and its name. A test gives the owner (a family, a crop or a
 * cultivar), the days, the season and whatever else it reads.
 */

/** Plant work of no owner, with no days and no season: advice, until `values` say otherwise. */
export const careRule = (values = {}) => ({
  id: 'care',
  version: 1,
  family_id: null,
  crop_id: null,
  cultivar_id: null,
  replaces_id: null,
  applies: true,
  kind: 'plant_work',
  name: 'Care',
  notes: '',
  condition_notes: '',
  start_days: null,
  repeat_days: null,
  end_days: null,
  start_month: null,
  end_month: null,
  product_category_id: null,
  source_url: '',
  mulch_advice: null,
  mulch_form: null,
  sowing_start_days: null,
  then_name: null,
  then_days: null,
  ...values,
});

/** A mulch rule that advises loose mulch, on no day. */
export const mulchRule = (values = {}) =>
  careRule({ kind: 'mulch', mulch_advice: 'advised', mulch_form: 'loose', ...values });
