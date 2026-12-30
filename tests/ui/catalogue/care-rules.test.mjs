/*
 * The care rules on a crop's and a cultivar's page: the form an administrator fills in, with the
 * rules the entry inherits, its own versions of them and those it leaves out, and the text a
 * reader sees. See docs/catalogues.md, "Care after planting".
 */

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { careRule } from '../../support/fixtures/care.mjs';
import {
  act,
  alertText,
  button,
  CataloguePage,
  change,
  click,
  createElement,
  fixture,
  I18nProvider,
  open,
  showCatalogueSection,
} from '../../support/ui/catalogue.mjs';
import { emulatePhone } from '../../support/ui/dom.mjs';

// The columns of a care rule, each empty: what a rule without an id, a kind and a name holds.
const { id: _id, kind: _kind, name: _name, ...none } = careRule();

const hoeing = { ...none, id: 'hoe', family_id: 'family', kind: 'plant_work', name: 'Hoe between the rows' };

const feeding = {
  ...none,
  id: 'feed',
  crop_id: 'crop',
  kind: 'feeding',
  name: 'Top dressing',
  notes: 'Rich in potassium.',
  start_days: 21,
  repeat_days: 21,
  product_category_id: 'products-organic',
  source_url: 'https://example.test/watermelon',
};

// The catalogue with `rules`, opened on the crop, on its cultivar or on its family.
async function openEntry(rules, { cultivar = false, family = false, admin = true } = {}) {
  const data = fixture(admin);
  data.references.care_rules = rules;
  await open(CataloguePage, { onBack: () => {} }, data);
  const crops = cultivar ? 'plant_cultivars' : 'plants';
  await showCatalogueSection(family ? 'families' : crops);
  await click(admin ? 'Edit' : 'View');
  return data;
}

const section = (id = 'crop-care-rules-heading') => document.getElementById(id).closest('section');

const familySection = () => section('family-care-rules-heading');

const careChanges = (data) => data.writes.at(-1).changes.filter((row) => row.table === 'care_rules');

// A rule as a save sends it: without the version, which goes beside it.
const sent = ({ version: _, ...rule }) => rule;

// Presses Add care on the open form: answers what the ids of the new rule's fields start with.
async function addCare(part = section) {
  await click('Add care');
  const name = [...part().querySelectorAll('input[id$="-name"]')].at(-1);
  return name.id.slice(0, -'-name'.length);
}

test('a crop’s form shows the care of its family as inherited beside its own, which alone can be removed', async () => {
  await openEntry([hoeing, feeding]);
  assert.match(section().textContent, /Hoe between the rows\s*Inherited/);
  assert.match(section().textContent, /Care of Cucurbitaceae/);
  assert.equal(document.getElementById('care-feed-start_days').value, '21');
  assert.equal(document.getElementById('care-feed-product_category_id').value, 'products-organic');
  assert.equal(button('Remove Hoe between the rows'), undefined);
  assert.ok(button('Remove Top dressing'));
});

test('a new care given its first month ends in that month until another is chosen', async () => {
  await openEntry([hoeing, feeding]);
  const key = await addCare();
  await change(`${key}-start_month`, '6');
  assert.equal(document.getElementById(`${key}-end_month`).value, '6');
});

test('a crop adds a care rule of its own', async () => {
  const data = await openEntry([hoeing, feeding]);
  const key = await addCare();
  await change(`${key}-name`, ' Shade net ');
  await change(`${key}-kind`, 'protection');
  await change(`${key}-start_month`, '6');
  await change(`${key}-end_month`, '8');
  await click('Save');
  const [added] = careChanges(data);
  assert.deepEqual(
    { id: added.id, ...added.details },
    {
      ...sent(none),
      id: null,
      crop_id: 'crop',
      kind: 'protection',
      name: 'Shade net',
      start_month: 6,
      end_month: 8,
    },
  );
});

test('a care of its family that a crop changes becomes the crop’s own version', async () => {
  const data = await openEntry([hoeing, feeding]);
  await change('care-hoe-repeat_days', '10');
  assert.match(section().textContent, /Hoe between the rows\s*Unsaved override/);
  await click('Save');
  const [own] = careChanges(data);
  assert.deepEqual(
    { id: own.id, source: own.source_id, ...own.details },
    {
      ...sent(hoeing),
      id: null,
      source: 'hoe',
      family_id: null,
      crop_id: 'crop',
      replaces_id: 'hoe',
      repeat_days: 10,
    },
  );
});

test('a crop’s new care with a source that is no web address is not saved', async () => {
  const data = await openEntry([hoeing, feeding]);
  const key = await addCare();
  await change(`${key}-name`, 'Shade net');
  await change(`${key}-source_url`, 'ortomio');
  await click('Save');
  assert.match(alertText(), /web address that starts with http/);
  assert.equal(data.writes.length, 0);
});

test('a cultivar leaves out a rule of its crop and takes back one it had left out', async () => {
  const left = { ...hoeing, id: 'left', family_id: null, cultivar_id: 'cultivar', replaces_id: 'hoe', applies: false };
  const data = await openEntry([hoeing, feeding, left], { cultivar: true });
  assert.match(section().textContent, /Hoe between the rows is left out here\./);
  assert.match(section().textContent, /Care of Watermelon/);

  await click('Leave out Top dressing here');
  assert.match(section().textContent, /Top dressing is left out here\./);
  assert.equal(document.getElementById('care-feed-name'), null);
  // Leaving out is undone before the save; a rule left out earlier is applied again by the save.
  await click('Undo');
  assert.equal(document.getElementById('care-feed-name').value, 'Top dressing');
  await click('Leave out Top dressing here');
  await click('Apply again');
  assert.match(section().textContent, /Hoe between the rows will apply again when you save\./);

  await click('Save');
  const [removed, off] = careChanges(data);
  assert.deepEqual([removed.id, removed.remove], ['left', true]);
  assert.deepEqual(
    [off.id, off.source_id, off.details.cultivar_id, off.details.crop_id, off.details.replaces_id, off.details.applies],
    [null, 'feed', 'cultivar', null, 'feed', false],
  );
});

test('a reader sees the care that applies, each rule with its timing in words and its source', async () => {
  const left = { ...hoeing, id: 'left', family_id: null, crop_id: 'crop', replaces_id: 'hoe', applies: false };
  const advice = { ...none, id: 'advice', family_id: 'family', kind: 'treatment', name: 'Watch for mildew' };
  await openEntry([hoeing, feeding, left, advice], { admin: false });
  const text = section().textContent;
  assert.doesNotMatch(text, /Hoe between the rows/);
  assert.match(text, /Top dressing/);
  assert.match(text, /Top dressing.*21 days after planting, every 21 days/);
  assert.match(text, /Rich in potassium\./);
  assert.match(text, /Kind of product\s*Organic/);
  assert.match(text, /Watch for mildew\s*Inherited.*Advice, without dates/);
  const links = [...section().querySelectorAll('a')];
  assert.deepEqual(
    links.map((link) => [link.textContent, link.href, link.rel]),
    [['Source', 'https://example.test/watermelon', 'noopener noreferrer']],
  );
  assert.equal(section().querySelectorAll('input, select, textarea, button').length, 0);
});

const spraying = { ...none, id: 'spray', family_id: 'family', kind: 'treatment', name: 'Sulphur against mildew' };

test('a family’s form holds the care of the family, not that of its crops', async () => {
  await openEntry([hoeing, spraying, feeding], { family: true });
  assert.equal(document.getElementById('care-feed-name'), null);
  assert.equal(document.getElementById('care-hoe-name').value, 'Hoe between the rows');
});

test('a family saved with none of its care changed is saved on its own, as before', async () => {
  const data = await openEntry([hoeing, spraying, feeding], { family: true });
  await change('catalogue-entry-notes', 'Thirsty plants.');
  await click('Save entry');
  assert.equal(data.writes.at(-1).care, undefined);
});

test('a family’s form saves its care rules with the family: one added, one changed and one removed', async () => {
  const data = await openEntry([hoeing, spraying, feeding], { family: true });
  // A first save, of the notes alone.
  await change('catalogue-entry-notes', 'Thirsty plants.');
  await click('Save entry');

  await change('care-hoe-start_days', '15');
  await click('Remove Sulphur against mildew');
  assert.match(familySection().textContent, /Sulphur against mildew will be removed when you save\./);
  const key = await addCare(familySection);
  await change(`${key}-name`, 'Mulch the fruit');
  await click('Save entry');
  assert.equal(data.writes.length, 2);
  const { care, current, details } = data.writes.at(-1);
  assert.deepEqual([current.id, details.notes], ['family', 'Thirsty plants.']);
  assert.deepEqual(
    care.map((item) => [item.id, item.version, item.remove, item.details.family_id, item.details.name]),
    [
      ['spray', 1, true, 'family', 'Sulphur against mildew'],
      ['hoe', 1, false, 'family', 'Hoe between the rows'],
      [null, null, false, 'family', 'Mulch the fruit'],
    ],
  );
  assert.equal(care[1].details.start_days, 15);
  assert.deepEqual([care[2].details.crop_id, care[2].details.replaces_id, care[2].details.applies], [null, null, true]);
});

test('a family’s form stands on what it wrote: the next save sends only what changed since', async () => {
  const data = await openEntry([hoeing, spraying, feeding], { family: true });
  await change('care-hoe-start_days', '15');
  await click('Remove Sulphur against mildew');
  await click('Save entry');
  assert.doesNotMatch(familySection().textContent, /Sulphur against mildew/);
  await change('care-hoe-start_days', '20');
  await click('Save entry');
  assert.deepEqual(
    data.writes.at(-1).care.map((item) => [item.id, item.version, item.details.start_days]),
    [['hoe', 2, 20]],
  );
});

test('a family saved with its care again after a lost answer is written once', async () => {
  const data = await openEntry([hoeing], { family: true });
  data.losing('saveCatalogueEntry');
  await change('care-hoe-start_days', '15');
  await click('Save entry');
  assert.match(alertText(), /Could not connect/);
  await click('Save entry');
  assert.equal(alertText(), '');
  assert.equal(data.writes.length, 1, 'the family and its care are written once');
  assert.match(document.body.textContent, /Catalogue saved\./);
});

test('a family’s care with a source that is no web address is not saved', async () => {
  const data = await openEntry([hoeing], { family: true });
  await change('care-hoe-source_url', 'a book');
  await click('Save entry');
  assert.match(alertText(), /web address that starts with http/);
  assert.equal(data.writes.length, 0);
});

test('a reader sees the care of a family on its page', async () => {
  await openEntry([{ ...hoeing, start_days: 15, repeat_days: 15 }, feeding], { family: true, admin: false });
  const text = section().textContent;
  assert.match(text, /Hoe between the rows/);
  assert.match(text, /15 days after planting, every 15 days/);
  assert.doesNotMatch(text, /Top dressing|Inherited/);
  assert.equal(section().querySelectorAll('input, select, textarea, button').length, 0);
});

// A new rule on the crop's form, named and made a mulch rule: answers the fixture, a field of the rule and how to fill one in.
async function addMulchRule() {
  const data = await openEntry([]);
  const key = await addCare();
  await change(`${key}-name`, 'Straw mulch');
  await change(`${key}-kind`, 'mulch');
  return {
    data,
    field: (column) => document.getElementById(`${key}-${column}`),
    set: (column, value) => change(`${key}-${column}`, value),
  };
}

test('a mulch rule asks whether to mulch and laid as what, in place of how often and with which product', async () => {
  const { field } = await addMulchRule();
  // Advised until another advice is chosen; a mulch is laid once and spreads no product.
  assert.equal(field('mulch_advice').value, 'advised');
  assert.equal(field('mulch_form').value, '');
  assert.equal(field('repeat_days'), null);
  assert.equal(field('product_category_id'), null);
  assert.match(section().textContent, /recalled in the care to do/);
});

test('a sheet counts no days after the planting, which a loose mulch chosen again still has', async () => {
  const { field, set } = await addMulchRule();
  await set('start_days', '14');
  await set('sowing_start_days', '30');
  // A sheet goes down before the planting: it counts no days.
  await set('mulch_form', 'sheet');
  assert.equal(field('start_days'), null);
  assert.equal(field('sowing_start_days'), null);
  assert.ok(field('start_month'));
  await set('mulch_form', 'loose');
  assert.equal(field('sowing_start_days').value, '30');
});

test('a mulch a crop is better without has no time and no material', async () => {
  const { field, set } = await addMulchRule();
  await set('mulch_advice', 'avoid');
  assert.equal(field('mulch_form'), null);
  assert.equal(field('start_days'), null);
  assert.equal(field('start_month'), null);
  assert.match(section().textContent, /A draft warns when an area with this crop is mulched/);
});

test('a mulch rule is saved with what was typed for it, whatever form and advice were chosen in between', async () => {
  const { data, set } = await addMulchRule();
  await set('start_days', '14');
  await set('sowing_start_days', '30');
  await set('start_month', '6');
  await set('end_month', '8');
  await set('mulch_form', 'sheet');
  await set('mulch_form', 'loose');
  await set('mulch_advice', 'avoid');
  await set('mulch_advice', 'advised');

  await click('Save');
  const [added] = careChanges(data);
  assert.deepEqual(added.details, {
    ...sent(none),
    crop_id: 'crop',
    kind: 'mulch',
    name: 'Straw mulch',
    mulch_advice: 'advised',
    mulch_form: 'loose',
    start_days: 14,
    sowing_start_days: 30,
    start_month: 6,
    end_month: 8,
  });
});

test('a reader sees whether a mulch is advised, laid as what and when', async () => {
  const mulch = { ...none, crop_id: 'crop', kind: 'mulch', mulch_advice: 'advised' };
  const straw = {
    ...mulch,
    id: 'straw',
    name: 'Straw mulch',
    mulch_form: 'loose',
    start_days: 14,
    sowing_start_days: 30,
    end_days: 60,
    start_month: 6,
    end_month: 8,
  };
  const film = { ...mulch, id: 'film', name: 'Dark film', mulch_advice: 'optional', mulch_form: 'sheet' };
  const bare = { ...mulch, id: 'bare', name: 'No mulch', mulch_advice: 'avoid', notes: 'It is earthed up.' };
  const any = { ...mulch, id: 'any', name: 'Any mulch' };
  await openEntry([straw, film, bare, any], { admin: false });
  const text = section().textContent;
  assert.match(text, /Straw mulch.*Kind of careMulch.*AdviceAdvised.*Laid asLoose material/);
  assert.match(text, /When14 days after a transplant, 30 days after a direct sowing, until day 60 · Jun–Aug/);
  assert.match(text, /Dark film.*AdviceOptional.*Laid asSheet.*WhenBefore the planting/);
  assert.match(text, /No mulch.*AdviceBetter without.*It is earthed up\./);
  assert.match(text, /Any mulch.*Laid asLoose material or sheet.*WhenFrom the planting day/);
});

// A block of a page: whether it is open, and what its closed line says.
const block = (id) => section(id).querySelector('details');
const line = (id) => section(id).querySelector('summary').textContent;

// The closed lines of the care rules, and whether each is open.
const ruleLines = () =>
  [...section().querySelectorAll('details details')].map((row) => [row.querySelector('summary').textContent, row.open]);

test('a crop’s page starts with every block closed, each saying what it holds', async () => {
  await openEntry([hoeing, feeding]);
  assert.deepEqual(
    [...document.querySelectorAll('details')].filter((part) => part.open),
    [],
  );
  assert.match(line('crop-details-heading'), /^Details\d+ of \d+ filled in$/);
  assert.equal(line('crop-care-rules-heading'), 'Care after planting2 cares');
  assert.equal(line('crop-depths-heading'), 'Planting depths1 depth');
  assert.deepEqual(ruleLines(), [
    ['Top dressing', false],
    ['Hoe between the rowsInherited', false],
  ]);
});

test('a care added is open and counted on the line of its block', async () => {
  await openEntry([hoeing, feeding]);
  await click('Add care');
  assert.deepEqual(ruleLines().at(-1), ['Care 3', true]);
  assert.equal(line('crop-care-rules-heading'), 'Care after planting3 cares');
});

test('a save refused for a field in a closed block opens it', async () => {
  const data = await openEntry([feeding]);
  await click('Add care');
  const row = [...section().querySelectorAll('details details')].at(-1);
  const name = row.querySelector('input[id$="-name"]');
  row.open = false;
  await click('Save');
  assert.equal(data.writes.length, 0);
  assert.deepEqual([block('crop-care-rules-heading').open, row.open], [true, true]);
  assert.equal(document.activeElement, name);
});

test('what is open stays open after a save', async () => {
  const data = await openEntry([feeding]);
  // The block is opened as a person opens it, before the care is added in it.
  block('crop-care-rules-heading').open = true;
  const key = await addCare();
  await change(`${key}-name`, 'Shade net');
  await click('Save');
  assert.equal(data.writes.length, 1);
  assert.equal(block('crop-care-rules-heading').open, true);
});

test('a block with nothing says so', async () => {
  await openEntry([]);
  assert.equal(line('crop-care-rules-heading'), 'Care after plantingNothing yet');
});

test('a care that cannot be saved says why on its closed line', async () => {
  await openEntry([feeding]);
  await change('care-feed-source_url', 'ortomio');
  assert.match(ruleLines()[0][0], /^Top dressing.*web address that starts with http/);
});

test('on a phone, a crop chosen from the one list of sections takes a care rule and saves it', async (t) => {
  t.after(emulatePhone());
  const data = fixture();
  data.references.care_rules = [feeding];
  await open(CataloguePage, { onBack() {} }, data);
  // A phone offers the sections as one list to choose from.
  const sections = document.querySelector('select[aria-label="Catalogue sections"]');
  await act(async () => {
    sections.value = 'plants';
    sections.dispatchEvent(new window.Event('change', { bubbles: true }));
  });
  await click('Edit');
  const key = await addCare();
  await change(`${key}-name`, 'Shade net');
  await click('Save');
  assert.deepEqual(
    careChanges(data).map(({ details }) => [details.crop_id, details.name]),
    [['crop', 'Shade net']],
  );
});

// What a reader of the Italian catalogue reads of the care of the crop, with `rules`.
async function careInItalian(rules) {
  const data = fixture(false);
  data.references.care_rules = rules;
  const Italian = (props) => createElement(I18nProvider, { locale: 'it' }, createElement(CataloguePage, props));
  await open(Italian, { onBack() {} }, data);
  await click('Piante');
  await click('Colture');
  await click('Visualizza');
  return section().textContent;
}

test('in Italian, a reader reads when a care comes, with one day or several and the months of its season', async () => {
  const text = await careInItalian([
    feeding,
    { ...hoeing, start_days: 1, repeat_days: 2, end_days: 60, start_month: 6, end_month: 8 },
  ]);
  assert.match(text, /Top dressing.*21 giorni dopo l’impianto, ogni 21 giorni/);
  assert.match(text, /Hoe between the rows.*1 giorno dopo l’impianto, ogni 2 giorni, fino al giorno 60 · giu–ago/);
});

test('a reader reads a care that comes back every day as «every day», without the number', async () => {
  await openEntry([{ ...hoeing, start_days: 1, repeat_days: 1 }], { family: true, admin: false });
  assert.match(section().textContent, /Hoe between the rows.*1 day after planting, every day/);
  assert.doesNotMatch(section().textContent, /every 1 day/);
});

test('in Italian, a reader reads a care that comes back every day as «ogni giorno»', async () => {
  const text = await careInItalian([{ ...hoeing, start_days: 1, repeat_days: 1 }]);
  assert.match(text, /Hoe between the rows.*1 giorno dopo l’impianto, ogni giorno/);
  assert.doesNotMatch(text, /ogni 1 giorno/);
});
