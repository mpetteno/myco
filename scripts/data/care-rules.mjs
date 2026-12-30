/*
 * The care rules of a file, written into the catalogue of a database. A file names each rule's
 * family or crops by their English name, with the rule's text in English and in Italian, and the
 * rule is written once for each of them. A rule the catalogue already has (same owner, kind and
 * name) is brought to what the file says, so a file can be loaded again after it is corrected;
 * rules the file does not name are left alone.
 * See docs/catalogues.md, "Care after planting".
 */

/** What a care file calls itself. */
export const CARE_FILE_FORMAT = 'myco-care-rules';

/** The version of the care file this loader reads. */
export const CARE_FILE_VERSION = 1;

const kinds = ['feeding', 'treatment', 'protection', 'plant_work', 'mulch'];

// What a mulch rule says of mulching its crop, and what its mulch is laid as.
const mulchAdvices = ['advised', 'optional', 'avoid'];
const mulchForms = ['loose', 'sheet'];

// The columns of a rule the file decides, apart from its owner.
const columns = [
  'kind',
  'name',
  'notes',
  'condition_notes',
  'start_days',
  'repeat_days',
  'end_days',
  'start_month',
  'end_month',
  'product_category_id',
  'source_url',
  'mulch_advice',
  'mulch_form',
  'sowing_start_days',
  'then_name',
  'then_days',
];

const isText = (value) => typeof value === 'string' && value.trim() !== '';

/** What stops a care file from being loaded, in words; nothing when it can be. */
export function careFileProblems(contents) {
  if (contents?.format !== CARE_FILE_FORMAT) return [`This is not a care file: its format is not ${CARE_FILE_FORMAT}.`];
  if (contents.formatVersion !== CARE_FILE_VERSION)
    return [`This loader reads version ${CARE_FILE_VERSION} of the care file.`];
  if (!Array.isArray(contents.rules) || contents.rules.length === 0) return ['The file has no rule.'];
  const seen = new Set();
  return contents.rules.flatMap((rule, index) => ruleProblems(rule, seen).map((text) => `Rule ${index + 1}: ${text}`));
}

/**
 * Writes the rules of a care file through `query`, which runs one statement with its values and
 * gives its rows. Nothing is written when the catalogue lacks a family, a crop or a product
 * category the file names. The caller owns the transaction. Gives how many rules were added,
 * changed and left as they were.
 */
export async function loadCareRules(query, contents) {
  const problems = careFileProblems(contents);
  if (problems.length > 0) throw new Error(problems.join('\n'));
  const names = await catalogueNames(query);
  const missing = contents.rules.flatMap((rule) => missingNames(rule, names));
  if (missing.length > 0) throw new Error(`The catalogue does not have: ${[...new Set(missing)].join(', ')}.`);
  const counts = { added: 0, changed: 0, unchanged: 0 };
  for (const rule of contents.rules) {
    for (const owner of ownersOf(rule, names)) counts[await writeRule(query, owner, rowOf(rule, names))] += 1;
  }
  return counts;
}

function ruleProblems(rule, seen) {
  const problems = [];
  const crops = Array.isArray(rule?.crops) ? rule.crops : [];
  const owned = isText(rule?.family) !== crops.length > 0 && crops.every(isText);
  if (!owned) problems.push('name either a family or one or more crops.');
  if (!kinds.includes(rule?.kind)) problems.push(`its kind is one of ${kinds.join(', ')}.`);
  if (!isText(rule?.name)) problems.push('it needs a name.');
  if (!isText(rule?.it?.name)) problems.push('it needs an Italian name.');
  problems.push(...mulchProblems(rule), ...secondStepProblems(rule));
  const owners = isText(rule?.family) ? [`family ${rule.family}`] : crops.map((crop) => `crop ${crop}`);
  for (const owner of owned ? owners : []) {
    const key = [owner, rule?.kind, rule?.name].join('|');
    if (seen.has(key)) problems.push(`${owner} already has a rule of this kind and name.`);
    seen.add(key);
  }
  return problems;
}

// What the second step of a care done in two lacks; the database refuses the rest.
function secondStepProblems(rule) {
  const step = rule?.secondStep;
  if (step === undefined)
    return rule?.it?.secondStep === undefined ? [] : ['only a care done in two has it.secondStep.'];
  const problems = [];
  if (!isText(step.name) || !isText(rule.it?.secondStep))
    problems.push('its second step needs a name in both languages.');
  if (rule.kind === 'mulch' || rule.repeatDays != null)
    problems.push('a mulch or a care that repeats has no second step.');
  if (rule.startDays == null && rule.startMonth == null)
    problems.push('a care done in two has a first day or a season.');
  if (step.days == null && rule.endMonth == null)
    problems.push('its second step needs its days, or a season to end with.');
  return problems;
}

// What a mulch rule lacks, and what another kind of rule has of one.
function mulchProblems(rule) {
  const said = ['mulchAdvice', 'mulchForm', 'sowingStartDays'].filter((key) => rule?.[key] != null);
  if (rule?.kind !== 'mulch') return said.map((key) => `only a mulch rule has ${key}.`);
  const problems = [];
  if (!mulchAdvices.includes(rule.mulchAdvice)) problems.push(`its mulchAdvice is one of ${mulchAdvices.join(', ')}.`);
  if (rule.mulchForm != null && !mulchForms.includes(rule.mulchForm))
    problems.push(`its mulchForm is one of ${mulchForms.join(', ')}.`);
  if (rule.repeatDays != null || rule.product != null) problems.push('a mulch rule has no repeatDays and no product.');
  return problems;
}

// The ids of the families, crops and product categories of the catalogue, by name.
async function catalogueNames(query) {
  const byName = async (table) =>
    new Map((await query(`select id, name from public.${table}`)).rows.map(({ id, name }) => [name, id]));
  return {
    family: await byName('plant_families'),
    crop: await byName('crops'),
    product: await byName('product_categories'),
  };
}

function missingNames(rule, names) {
  const wanted = [
    ...(rule.family ? [['family', rule.family]] : rule.crops.map((crop) => ['crop', crop])),
    ...(rule.product ? [['product', rule.product]] : []),
  ];
  return wanted
    .filter(([type, name]) => !names[type].has(name))
    .map(([type, name]) => `${type === 'product' ? 'product category' : type} ${name}`);
}

// The column that names the owner of a rule, with the owner's id: one for each owner of the rule.
const ownersOf = (rule, names) =>
  rule.family
    ? [{ column: 'family_id', id: names.family.get(rule.family) }]
    : rule.crops.map((crop) => ({ column: 'crop_id', id: names.crop.get(crop) }));

// A rule of the file as the columns of its row, with its Italian wording beside.
function rowOf(rule, names) {
  return {
    values: {
      kind: rule.kind,
      name: rule.name,
      notes: rule.notes ?? '',
      condition_notes: rule.condition ?? '',
      start_days: rule.startDays ?? null,
      repeat_days: rule.repeatDays ?? null,
      end_days: rule.endDays ?? null,
      start_month: rule.startMonth ?? null,
      end_month: rule.endMonth ?? null,
      product_category_id: rule.product ? names.product.get(rule.product) : null,
      source_url: rule.source ?? '',
      mulch_advice: rule.mulchAdvice ?? null,
      mulch_form: rule.mulchForm ?? null,
      sowing_start_days: rule.sowingStartDays ?? null,
      then_name: rule.secondStep?.name ?? null,
      then_days: rule.secondStep?.days ?? null,
    },
    italian: {
      name: rule.it.name,
      notes: rule.it.notes ?? '',
      condition_notes: rule.it.condition ?? '',
      then_name: rule.it.secondStep ?? null,
    },
  };
}

// Writes one rule for one owner and says what happened to it: added, changed or unchanged.
async function writeRule(query, owner, { values, italian }) {
  const {
    rows: [found],
  } = await query(
    `select id, version, ${columns.join(', ')} from public.care_rules
     where replaces_id is null and ${owner.column} = $1 and kind = $2 and name = $3`,
    [owner.id, values.kind, values.name],
  );
  const same = found && columns.every((column) => found[column] === values[column]);
  const saved = same ? found : await saveRule(query, owner, values, found?.id);
  const translated = await saveItalian(query, saved, values, italian);
  if (!found) return 'added';
  return same && !translated ? 'unchanged' : 'changed';
}

async function saveRule(query, owner, values, id) {
  const places = columns.map((_, index) => `$${index + 2}`).join(', ');
  const statement = id
    ? `update public.care_rules set (${columns.join(', ')}) = (${places}) where id = $1 returning id, version`
    : `insert into public.care_rules(${owner.column}, ${columns.join(', ')}) values ($1, ${places}) returning id, version`;
  const { rows } = await query(statement, [id ?? owner.id, ...columns.map((column) => values[column])]);
  return rows[0];
}

// Writes the Italian wording of a rule, made from the English text the rule has now; false when it was already so.
async function saveItalian(query, rule, values, italian) {
  const { name, notes, condition_notes, then_name } = values;
  const source = { name, notes, condition_notes, then_name };
  const { rows } = await query(
    `insert into public.catalogue_translations as t (entity, entry_id, locale, fields, source_fields, source_version)
     values ('care_rules', $1, 'it', $2::jsonb, $3::jsonb, $4)
     on conflict (entity, entry_id, locale) do update
       set fields = excluded.fields, source_fields = excluded.source_fields,
         source_version = excluded.source_version, version = t.version + 1, updated_at = now()
       where (t.fields, t.source_fields, t.source_version)
         is distinct from (excluded.fields, excluded.source_fields, excluded.source_version)
     returning t.entry_id`,
    [rule.id, JSON.stringify(italian), JSON.stringify(source), rule.version],
  );
  return rows.length > 0;
}
