import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  act,
  backLineButtons,
  alertText,
  AppShell,
  button,
  CataloguePage,
  change,
  click,
  clickBack,
  createElement,
  entryBack,
  entryTitle,
  fixture,
  goBack,
  open,
  openFromMenu,
  root,
  SeasonalGuidance,
  showCatalogueSection,
  shownAll,
} from '../../support/ui/catalogue.mjs';
import { queries } from '../../support/ui/dom.mjs';

function withStore(active) {
  const data = fixture();
  data.store = {
    active,
    gardens: active ? [active] : [],
    editorVersion: 1,
    loading: false,
    error: '',
    updateListed() {},
    async choose() {},
    async create() {},
    async refresh() {},
    retry() {},
  };
  // The repository stand-ins read the same gardens the stubbed useGardens hands out.
  data.gardens = data.store.gardens;
  if (active) data.currentGarden = active;
  return data;
}

test('workspace opens a dedicated catalogue and returns without remounting or losing the editor draft', async () => {
  const active = {
    beds: [],
    id: 'garden',
    name: 'Kitchen garden',
    ownerId: 'admin',
    dimensions: { widthCm: 500, lengthCm: 500 },
  };
  await open(AppShell, {}, withStore(active));
  await click('Edit fixture plan');
  await click('Your gardens');
  assert.equal(
    [...document.querySelectorAll('dialog button')].some((b) => b.textContent.trim() === 'Catalogue'),
    false,
  );
  assert.equal(document.querySelectorAll('dialog button[aria-label^="Switch to"]').length, 0);
  await click('Close');
  await openFromMenu('Catalogue');
  assert.equal(document.querySelector('dialog'), null);
  const editor = document.querySelector('[data-testid="garden"]');
  assert.ok(editor.closest('[hidden]'));
  assert.ok(editor.closest('[inert]'));
  assert.equal(editor.dataset.paused, 'true');
  assert.equal(document.querySelector('h1').textContent, 'Catalogue');
  await showCatalogueSection('materials');
  await clickBack('Back to garden');
  assert.equal(document.querySelector('dialog'), null);
  assert.equal(document.querySelector('[data-testid="garden"]'), editor);
  assert.equal(editor.closest('[hidden]'), null);
  assert.equal(editor.dataset.paused, 'false');
  assert.equal(document.getElementById('draft-value').textContent, '1');
  assert.equal(globalThis.__fixture.mounts, 1);
});

test('catalogue is available before creating a garden', async () => {
  await open(AppShell, {}, withStore(null));
  assert.equal(button('Plant catalogue'), undefined);
  assert.equal(button('Mulch catalogue'), undefined);
  assert.equal(button('Catalogue'), undefined);
  assert.ok(button('Menu'));
  await openFromMenu('Catalogue');
  assert.ok(document.querySelector('[aria-label="Catalogue groups"]'));
  await clickBack('Back to gardens');
  assert.ok(button('Create a garden'));
  assert.equal(document.querySelector('dialog'), null);
});

test('reload reopens Catalogue and Back returns to the garden', async () => {
  const active = {
    beds: [],
    id: 'garden',
    name: 'Kitchen garden',
    ownerId: 'admin',
    dimensions: { widthCm: 500, lengthCm: 500 },
  };
  await open(AppShell, {}, withStore(active));
  await openFromMenu('Catalogue');
  await act(async () => root.unmount());
  await open(AppShell, {}, withStore(active));
  assert.equal(document.querySelector('h1').textContent, 'Catalogue');
  assert.equal(window.location.pathname, '/catalogue');
  await clickBack('Back to garden');
  assert.equal(document.querySelector('[data-testid="garden"]').closest('[hidden]'), null);
});

test("a calendar's address shows the gardens once they have loaded without an open garden", async () => {
  window.history.replaceState(null, '', '/g/garden/calendar');
  const data = withStore(null);
  data.store.loading = true;
  await open(AppShell, {}, data);
  assert.equal(button('Create a garden'), undefined);

  data.store = { ...data.store, loading: false };
  await act(async () => root.render(createElement(AppShell)));

  assert.ok(button('Create a garden'));
  assert.equal(document.querySelector('[data-workspace-screen="calendar"]'), null);
  assert.equal(window.location.pathname, '/g/garden/calendar', 'the address is left as the person wrote it');
});

// Help opened from the menu before any garden exists: answers the button of the menu, the page, its index and the button that shows the index.
async function openHelp() {
  await open(AppShell, {}, withStore(null));
  const menu = button('Menu');
  await click('Menu');
  await click('Help');
  const page = document.querySelector('[data-workspace-screen="help"]');
  return {
    menu,
    page,
    index: page.querySelector('nav'),
    indexToggle: page.querySelector('button[aria-controls="guide-topic-list"]'),
  };
}

test('Help is available without a garden, a page with one index beside its text', async () => {
  const { menu, page, index } = await openHelp();
  assert.equal(page.querySelector('aside'), null, 'the index is one landmark, not two of the same name');
  assert.equal(page.querySelector('[data-page-scroll]').contains(index), false);
  assert.match(page.querySelector('section').textContent, /garden planner and work log.*Actual state.*Record done/s);
  assert.equal(document.activeElement, page.querySelector('h1'));
  assert.equal(document.querySelector('dialog'), null);
  assert.ok(menu.closest('[inert]'));
});

test('the index of Help is closed until Topic index is pressed', async () => {
  const { indexToggle } = await openHelp();
  assert.equal(indexToggle.getAttribute('aria-expanded'), 'false');
  await click('Topic index');
  assert.equal(indexToggle.getAttribute('aria-expanded'), 'true');
});

test('the search of Help narrows the index and says how many topics match', async () => {
  const { page, index } = await openHelp();
  await click('Topic index');
  await change('guide-search', 'CONFIRMED email');
  assert.equal(index.querySelectorAll('button').length, 1);
  assert.equal(page.querySelector('[role="status"]').textContent, '1 matching topic');
});

test('a topic chosen in the index of Help takes the focus and closes the index', async () => {
  const { indexToggle } = await openHelp();
  await click('Topic index');
  await change('guide-search', 'CONFIRMED email');
  await click('Share a garden and recover saves');
  assert.equal(document.activeElement, document.getElementById('guide-topic-sharing'));
  assert.equal(indexToggle.getAttribute('aria-expanded'), 'false');
});

test('a search of Help that finds no topic says so and shows no index', async () => {
  const { page } = await openHelp();
  await change('guide-search', 'no-such-topic');
  assert.match(page.querySelector('[role="status"]').textContent, /No matching topics/);
  assert.equal(page.querySelector('nav'), null);
});

test('Clear search brings every topic of Help back and takes the focus to the search', async () => {
  const { page, index } = await openHelp();
  const topics = index.querySelectorAll('button').length;
  await change('guide-search', 'no-such-topic');
  await click('Clear search');
  assert.equal(page.querySelectorAll('nav button').length, topics);
  assert.equal(document.activeElement, document.getElementById('guide-search'));
});

test('Back from Help returns to the page it was opened from, with the focus on the Menu', async () => {
  const { menu } = await openHelp();
  await click('Back to gardens');
  assert.equal(document.querySelector('[data-workspace-screen="help"]'), null);
  assert.equal(document.activeElement, menu);
  assert.ok(button('Create a garden'));
});

test('opening Help keeps an unsaved catalogue form and the original navigation guard', async () => {
  const data = fixture();
  await open(CataloguePage, { onBack() {} }, data);
  await click('Edit');
  await change('catalogue-entry-name', 'Unsaved family');
  const field = document.getElementById('catalogue-entry-name');
  await click('Menu');
  await click('Help');
  assert.equal(document.querySelector('dialog'), null);
  assert.ok(field.closest('[inert]'));
  await goBack();
  assert.equal(document.getElementById('catalogue-entry-name'), field);
  assert.equal(field.value, 'Unsaved family');
  assert.equal(data.writes.length, 0);
  await click('Mulch');
  assert.match(document.querySelector('dialog').textContent, /Unsaved changes/);
  await click('Stay');
  assert.equal(field.value, 'Unsaved family');
});

test('direct garden catalogue navigation returns straight to the preserved draft', async () => {
  const active = {
    beds: [],
    id: 'garden',
    name: 'Kitchen garden',
    ownerId: 'admin',
    dimensions: { widthCm: 500, lengthCm: 500 },
  };
  await open(AppShell, {}, withStore(active));
  await click('Edit fixture plan');
  const editor = document.querySelector('[data-testid="garden"]');
  await openFromMenu('Catalogue');
  assert.equal(document.querySelector('h1').textContent, 'Catalogue');
  await click('Back to garden');
  assert.equal(document.querySelector('dialog'), null);
  assert.equal(document.querySelector('[data-testid="garden"]'), editor);
  assert.equal(document.getElementById('draft-value').textContent, '1');
  assert.equal(globalThis.__fixture.mounts, 1);
});

test('garden creation uses the sheet header Back to return to its list without closing the picker', async () => {
  const data = withStore({
    id: 'garden',
    name: 'Kitchen',
    ownerId: 'admin',
    dimensions: { widthCm: 500, lengthCm: 500 },
    beds: [],
  });
  await open(AppShell, {}, data);
  await click('Your gardens');
  await click('Create another garden');
  assert.equal(document.querySelector('dialog h2').textContent, 'Create garden');
  assert.ok(button('Back to gardens').closest('dialog header:not([data-page-header])'));
  await click('Back to gardens');
  assert.equal(document.querySelector('dialog h2').textContent, 'Your gardens');
  assert.ok(document.querySelector('dialog'));
  assert.ok(button('Create another garden'));
  await click('Close');
  assert.equal(document.querySelector('dialog'), null);
});

test('grouped navigation protects unsaved edits, handles failed saves, and permits discard', async () => {
  let backs = 0;
  const data = fixture();
  await open(CataloguePage, { onBack: () => backs++ }, data);
  assert.deepEqual(
    [...document.querySelectorAll('[aria-label="Catalogue groups"] button')].map((item) => item.textContent),
    ['Plants', 'Mulch', 'Products', 'Data'],
  );
  await showCatalogueSection('plants');
  await click('Edit');
  await change('details-name', 'Changed');
  await goBack();
  assert.equal(backs, 0);
  await click('Stay');
  assert.equal(document.getElementById('details-name').value, 'Changed');
  data.saveError = '40001';
  await goBack();
  await click('Save and leave');
  assert.equal(backs, 0);
  assert.equal(document.getElementById('details-name').value, 'Changed');
  await click('Stay');
  data.saveError = null;
  await goBack();
  await click('Save and leave');
  assert.equal(backs, 0);
  await click('Back to gardens');
  assert.equal(backs, 1);
  assert.equal(data.writes.at(-1).details.name, 'Changed');
  await click('Edit');
  await change('details-name', 'Discard me');
  await click('Mulch');
  await click('Discard and leave');
  assert.ok(button('Add mulch type'));
  // A section opens on its list: the crop that was open there is closed.
  await showCatalogueSection('plants');
  assert.equal(document.getElementById('details-name'), null);
  await click('Edit');
  assert.equal(document.getElementById('details-name').value, 'Watermelon');
});

test('ordinary users browse groups without administrator configuration or editing controls', async () => {
  await open(CataloguePage, { onBack: () => {} }, fixture(false));
  assert.deepEqual(
    [...document.querySelectorAll('[aria-label="Catalogue groups"] button')].map((item) => item.textContent),
    ['Plants', 'Mulch', 'Products'],
    'catalogue transfer is for administrators only',
  );
  for (const group of ['Plants', 'Mulch', 'Products']) {
    await click(group);
    assert.equal(button('Edit'), undefined);
    assert.equal(button('Remove'), undefined);
    assert.equal(
      [...document.querySelectorAll('[aria-label="Catalogue sections"] button')].some((item) =>
        item.textContent.startsWith('Configure'),
      ),
      false,
    );
  }
  assert.equal(globalThis.__fixture.writes.length, 0);
});

test('readers see the whole page without editing or saving controls', async () => {
  await open(CataloguePage, { onBack: () => {} }, fixture(false));
  await showCatalogueSection('plants');
  await click(globalThis.__fixture.catalogueAdmin ? 'Edit' : 'View');
  assert.equal(document.querySelectorAll('h4').length, 7);
  assert.equal(button('Save'), undefined);
  assert.equal(button('Add companion'), undefined);
  assert.equal(shownAll('form').length, 0);
});

test('monthly calendar searches and filters crops, handles winter windows and shows cultivar overrides', async () => {
  const data = fixture();
  data.references.plant_calendar_entries.push(
    {
      ...data.references.plant_calendar_entries[0],
      id: 'winter',
      activity: 'harvest',
      planting_method: 'plant',
      notes: 'Nov-Feb',
    },
    {
      ...data.references.plant_calendar_entries[0],
      id: 'seedbed',
      activity: 'seedbed_sowing',
      notes: 'Sow under cover.',
    },
    { ...data.references.plant_calendar_entries[0], id: 'override', cultivar_id: 'cultivar' },
  );
  data.references.calendar_windows.push(
    { id: 'winter-window', calendar_entry_id: 'winter', start_month: 11, end_month: 2 },
    { id: 'seedbed-window', calendar_entry_id: 'seedbed', start_month: 4, end_month: 4 },
    { id: 'override-window', calendar_entry_id: 'override', start_month: 2, end_month: 3 },
  );
  await open(
    SeasonalGuidance,
    {
      garden: {
        name: 'Kitchen',
        beds: [],
        dimensions: { widthCm: 100, lengthCm: 100 },
        location: { countryCode: 'IT', regionCode: 'IT-25', displayName: 'Lombardia' },
      },
    },
    data,
  );
  await change('growing-month', '4');
  assert.ok(button('Watermelon'));
  assert.equal(button('Watermelon · Crimson Sweet'), undefined);
  assert.equal(document.querySelector('#growing-activity option[value="seedbed_sowing"]'), null);
  assert.doesNotMatch(document.body.textContent, /Sow under cover/);
  await change('growing-month', '2');
  assert.ok(button('Watermelon · Crimson Sweet'));
  assert.match(document.body.textContent, /Cultivar override/);
  await change('growing-activity', 'harvest');
  assert.match(document.body.textContent, /Nov–Feb/);
  await change('growing-search', 'unknown');
  assert.match(document.body.textContent, /No matching activities/);
  await change('growing-search', '');
  await click('Annual view');
  assert.ok(document.querySelector('[role="img"]'));
  const checkbox = document.querySelector('input[type="checkbox"]');
  await act(async () => checkbox.click());
  assert.match(document.body.textContent, /0 crops and cultivars/);
});

test('calendar load failures allow retry; seedbed sowing shows only outside a garden; missing regional coverage remains explicit', async () => {
  const data = fixture();
  data.referenceLoadError = true;
  await open(SeasonalGuidance, {}, data);
  assert.ok(document.querySelector('[role="alert"]'));
  data.referenceLoadError = false;
  await click('Try again');
  assert.ok(document.querySelector('#growing-activity option[value="seedbed_sowing"]'));
  await click('Annual view');
  await click('Watermelon');
  assert.ok(document.getElementById('crop-calendar-heading'));
  assert.equal(document.getElementById('calendar-entry-window-0-start_month').tagName, 'SELECT');
  await act(async () => root.unmount());
  const location = { countryCode: 'IT', regionCode: 'missing', displayName: 'Unknown region' };
  const garden = { dimensions: { widthCm: 500, lengthCm: 500 }, beds: [], location };
  await open(SeasonalGuidance, { garden }, data);
  assert.equal(document.querySelector('#growing-activity option[value="seedbed_sowing"]'), null);
  assert.match(document.body.textContent, /No calendar covers this garden/);
  assert.match(document.body.textContent, /not specific to your garden/);
});

test("the growing calendar's Refresh reads the crops and cultivars again", async () => {
  const data = fixture();
  await open(SeasonalGuidance, {}, data);
  await click('Annual view');
  // Another administrator adds a cultivar with a sowing entry of its own.
  data.catalogue.cultivars.push({ ...data.catalogue.cultivars[0], id: 'sugar-baby', name: 'Sugar Baby' });
  const [entry] = data.references.plant_calendar_entries;
  data.references.plant_calendar_entries.push({ ...entry, id: 'sugar-baby-entry', cultivar_id: 'sugar-baby' });
  data.references.calendar_windows.push({
    id: 'sugar-baby-window',
    calendar_entry_id: 'sugar-baby-entry',
    start_month: 5,
    end_month: 7,
    version: 1,
  });
  await click('Refresh calendar');
  assert.ok(button('Watermelon · Sugar Baby'));
});

test('a Refresh of the growing calendar that fails says so over the calendar it keeps, and one that reads takes the words away', async () => {
  const data = fixture();
  await open(SeasonalGuidance, {}, data);
  await click('Annual view');
  data.referenceLoadError = true;
  await click('Refresh calendar');
  assert.equal(alertText(), 'Could not load calendar guidance. Use Refresh calendar to try again.');
  assert.ok(button('Watermelon'), 'the calendar read before stays');
  data.referenceLoadError = false;
  await click('Refresh calendar');
  assert.equal(alertText(), '');
});

test('a read of the growing calendar that the store makes on its own and that fails says nothing over the calendar it keeps', async () => {
  const data = fixture();
  await open(SeasonalGuidance, {}, data);
  data.referenceLoadError = true;
  await act(async () =>
    queries()
      .refetchQueries({ queryKey: ['catalogue'], type: 'active' })
      .catch(() => {}),
  );
  for (let turn = 0; turn < 5; turn++) await act(async () => {});
  assert.ok(button('Annual view'), 'the calendar read before stays');
  assert.equal(alertText(), '');
});

test("the growing calendar's Refresh reads every catalogue part it shows again, the translated names too", async () => {
  const data = fixture();
  await open(SeasonalGuidance, {}, data);
  data.reads.length = 0;
  await click('Refresh calendar');
  for (let turn = 0; turn < 5; turn++) await act(async () => {});
  assert.ok(data.reads.includes('translations'), `read again: ${data.reads.join(', ')}`);
  assert.ok(data.reads.includes('plants'));
});

test("the growing calendar's Refresh cannot start again while it reads", async () => {
  const data = fixture();
  await open(SeasonalGuidance, {}, data);
  let release;
  const gate = new Promise((resolve) => (release = resolve));
  data.referenceLoad = async () => {
    await gate;
    return structuredClone(data.references);
  };
  await click('Refresh calendar');
  assert.equal(button('Refresh calendar').disabled, true);
  release();
  for (let turn = 0; turn < 5; turn++) await act(async () => {});
  assert.equal(button('Refresh calendar').disabled, false);
  assert.ok(button('Annual view'), 'the calendar read again is shown');
});

test('family form Back uses the same Save, Discard and Stay protection', async () => {
  await open(CataloguePage, { onBack: () => {} });
  await showCatalogueSection('families');
  await click('Edit');
  await change('catalogue-entry-name', 'Changed family');
  await goBack();
  await click('Stay');
  assert.equal(document.getElementById('catalogue-entry-name').value, 'Changed family');
  await goBack();
  await click('Save and leave');
  assert.equal(globalThis.__fixture.writes.at(-1).details.name, 'Changed family');
  assert.equal(document.querySelector('form'), null);
});

test('catalogue starts at Families, uses compact lists and retains saved family identity', async () => {
  await open(CataloguePage, { onBack() {} });
  assert.deepEqual(
    [...document.querySelectorAll('[aria-label="Catalogue sections"] button')].map((item) => item.textContent),
    ['Families', 'Crops', 'Cultivars', 'Seed mixtures'],
  );
  assert.equal(
    document.querySelector('[aria-label="Catalogue sections"] [aria-current="page"]').textContent,
    'Families',
  );
  assert.doesNotMatch(document.body.textContent, /Between plants:/);
  await click('Add family');
  await change('catalogue-entry-name', 'New family');
  await click('Save entry');
  const form = document.querySelector('form');
  assert.ok(form);
  await change('catalogue-entry-name', 'Updated family');
  await click('Save entry');
  assert.equal(document.querySelector('form'), form);
  const [first, write] = globalThis.__fixture.writes;
  assert.ok(first.created, 'the new family is saved under an id the app names');
  assert.equal(write.current.id, first.created);
  assert.equal(write.current.version, 1);
  await goBack();
  assert.equal(button('Stay'), undefined);
  assert.match(document.body.textContent, /Updated family/);
});

test('read-only family, mixture and mulch details preserve access without save actions', async () => {
  await open(CataloguePage, { onBack() {} }, fixture(false));
  for (const section of ['families', 'seed_mixtures', 'materials']) {
    await showCatalogueSection(section);
    await click('View');
    assert.equal(shownAll('form').length, 0);
    assert.ok(entryTitle());
    await goBack();
  }
  assert.equal(globalThis.__fixture.writes.length, 0);
});

for (const admin of [true, false])
  test(`catalogue sections share consistent ${admin ? 'administrator' : 'reader'} descriptions`, async () => {
    await open(CataloguePage, { onBack() {} }, fixture(admin));
    const expected = admin
      ? 'Shared across all gardens. You can add, edit and remove entries.'
      : 'Shared across all gardens. Catalogue administrators manage these entries.';
    const sections = [
      'families',
      'plants',
      'plant_cultivars',
      'seed_mixtures',
      'materials',
      ...(admin ? ['mulch_categories'] : []),
    ];
    for (const section of sections) {
      await showCatalogueSection(section);
      const messages = [...document.querySelectorAll('p')].filter(
        (item) => !item.closest('[hidden]') && item.textContent.startsWith('Shared across all gardens.'),
      );
      assert.deepEqual(
        messages.map((item) => item.textContent),
        [expected],
        section,
      );
      assert.doesNotMatch(document.body.textContent, /An app-wide|You are a catalogue administrator/);
    }
    if (admin) {
      await click('Edit');
      assert.doesNotMatch(document.querySelector('form').textContent, /Cultivars inherit crop guidance/);
    }
  });

test("an entry's Back is on the catalogue's own line, named for the list it leads to", async () => {
  await open(CataloguePage, { onBack() {} });
  const header = document.querySelector('[data-page-header]');
  assert.equal(entryBack(), null, 'a list has no Back of its own');
  await click('Edit');
  assert.equal(entryBack().textContent, 'List of families');
  assert.equal(entryBack().title, 'List of families');
  assert.equal(entryBack().closest('[data-page-header]'), null);
  assert.equal(backLineButtons().length, 1, 'no second way to the same list');
  assert.equal(button('Back to gardens').closest('[data-page-header]'), header);
});

test("an entry's Back shows its list and stays in the catalogue", async () => {
  let returns = 0;
  await open(CataloguePage, { onBack: () => returns++ });
  await click('Edit');
  await goBack();
  assert.equal(returns, 0);
  assert.equal(entryBack(), null);
  assert.ok(button('Edit'));
});

test('the arrow of the header leaves the catalogue with an entry open', async () => {
  let returns = 0;
  await open(CataloguePage, { onBack: () => returns++ });
  await click('Edit');
  await click('Back to gardens');
  assert.equal(returns, 1);
});

test('families offer confirmed removal beside Edit and preserve entries on dependency failures', async () => {
  const data = fixture();
  data.catalogue.families.push({ ...data.catalogue.families[0], id: 'unused', name: 'Unused family' });
  await open(CataloguePage, { onBack() {} }, data);
  await click('Remove Unused family');
  assert.match(document.querySelector('dialog').textContent, /Unused family/);
  await click('Cancel');
  assert.equal(data.removals, undefined);
  data.removalError = '23503';
  await click('Remove Cucurbitaceae');
  await click('Remove from catalogue');
  assert.match(document.querySelector('dialog').textContent, /used by crops or relationship rules/);
  assert.ok(button('Edit Cucurbitaceae'));
  await click('Cancel');
  data.removalError = null;
  await click('Remove Unused family');
  await click('Remove from catalogue');
  assert.equal(button('Edit Unused family'), undefined);
  assert.ok(button('Edit Cucurbitaceae'));
  assert.equal(data.removals.at(-1).kind, 'plant_family');
  assert.equal(data.removals.at(-1).current.id, 'unused');
});

test('crops explain guidance cleanup and keep their Remove action after a failed request', async () => {
  const data = fixture();
  data.catalogue.cultivars = [];
  await open(CataloguePage, { onBack() {} }, data);
  await showCatalogueSection('plants');
  await click('Remove Watermelon');
  assert.match(document.querySelector('dialog').textContent, /care, planting depths, companion rules/);
  data.removalError = '23503';
  await click('Remove from catalogue');
  assert.ok(button('Edit Watermelon'));
  assert.match(document.querySelector('dialog').textContent, /used by cultivars, seed mixtures or living mulch/);
  data.removalError = null;
  await click('Remove from catalogue');
  assert.equal(button('Edit Watermelon'), undefined);
  assert.equal(data.removals.at(-1).kind, 'crop');
  assert.equal(data.removals.at(-1).current.version, 1);
});

test('seed mixtures and mulch categories have confirmed removal with pending-request protection', async () => {
  const data = fixture();
  data.mulchCatalogue.types = [];
  await open(CataloguePage, { onBack() {} }, data);
  await showCatalogueSection('seed_mixtures');
  await click('Remove Cover mix');
  let release;
  const held = new Promise((resolve) => {
    release = resolve;
  });
  data.removalWait = () => held;
  await click('Remove from catalogue');
  assert.equal(button('Removing…').disabled, true);
  assert.equal(button('Cancel').disabled, true);
  await act(async () => release());
  assert.equal(button('Remove Cover mix'), undefined);
  assert.equal(data.removals.at(-1).kind, 'seed_mixture');
  await showCatalogueSection('mulch_categories');
  await click('Remove Organic');
  data.removalError = '23503';
  await click('Remove from catalogue');
  assert.match(document.querySelector('dialog').textContent, /used by materials or enabled living-mulch plants/);
  data.removalError = null;
  await click('Remove from catalogue');
  assert.equal(button('Remove Organic'), undefined);
  assert.equal(data.removals.at(-1).kind, 'mulch_category');
});

test('readers have no Remove actions in any plant section or mulch category configuration', async () => {
  await open(CataloguePage, { onBack() {} }, fixture(false));
  for (const section of ['families', 'plants', 'plant_cultivars', 'seed_mixtures', 'materials']) {
    await showCatalogueSection(section);
    assert.equal(button('Remove'), undefined);
  }
  assert.equal(button('Configure mulch categories'), undefined);
});

test('Create pressed again after a lost answer sends the same garden id, so only one garden is made', async () => {
  const data = withStore(null);
  const ids = [];
  data.store.create = async (_document, id) => {
    ids.push(id);
    if (ids.length === 1) throw new Error('The answer was lost');
  };
  await open(AppShell, {}, data);
  await click('Create a garden');
  await change('new-garden-name', 'Roof');
  await change('new-garden-width', '3');
  await change('new-garden-length', '4');
  await change('garden-location-region', 'IT-25');
  const create = () => act(async () => document.getElementById('new-garden-name').form.requestSubmit());
  await create();
  await create();
  assert.equal(ids.length, 2);
  assert.match(ids[0] ?? '', /^[0-9a-f-]{36}$/);
  assert.equal(ids[1], ids[0]);
});

test('Create pressed again after a lost answer and an edit first says the first garden may exist', async () => {
  const data = withStore(null);
  const sent = [];
  data.store.create = async (document, id) => {
    sent.push({ name: document.name, id });
    if (sent.length === 1) throw new Error('The answer was lost');
  };
  await open(AppShell, {}, data);
  await click('Create a garden');
  await change('new-garden-name', 'Roof');
  await change('new-garden-width', '3');
  await change('new-garden-length', '4');
  await change('garden-location-region', 'IT-25');
  const create = () => act(async () => document.getElementById('new-garden-name').form.requestSubmit());
  await create();
  await change('new-garden-name', 'Roof terrace');
  await create();
  assert.equal(sent.length, 1, 'the edited form is not sent yet');
  assert.match(document.body.textContent, /may already have made a garden/);
  await create();
  assert.equal(sent.length, 2, 'pressed again, it is sent');
  assert.equal(sent[1].id, sent[0].id, 'under the same id, so the first garden opens if it was made');
});

test('Crops opened after Families reads the plant catalogue once', async () => {
  const data = fixture();
  await open(CataloguePage, { onBack() {} }, data);
  await showCatalogueSection('families');
  await showCatalogueSection('plants');
  const count = (name) => data.reads.filter((read) => read === name).length;
  assert.equal(count('plants'), 1);
  assert.equal(count('administrator'), 1, 'and the administrator flag once for every section');
});

test('Save entry stays busy until the catalogue was read again', async () => {
  const data = fixture();
  await open(CataloguePage, { onBack() {} }, data);
  await showCatalogueSection('families');
  await click('Add family');
  await change('catalogue-entry-name', 'Brassicaceae');
  // The read the save causes waits here.
  let answer;
  data.catalogueLoadWait = () =>
    new Promise((resolve) => {
      answer = resolve;
    });
  await click('Save entry');
  assert.equal(data.writes.length, 1, 'the family is saved');
  assert.equal(button('Saving…').disabled, true, 'and the form waits for the catalogue');
  data.catalogueLoadWait = undefined;
  await act(async () => answer());
  assert.equal(button('Save entry').disabled, false);
  assert.match(document.body.textContent, /Catalogue saved\./);
  await goBack();
  assert.ok(button('Edit Brassicaceae'), 'the list shows the family as the server has it');
});

test('a family added in Families is offered by Add crop when Crops is shown again, in the order of the names', async () => {
  await open(CataloguePage, { onBack() {} });
  await showCatalogueSection('plants');
  await showCatalogueSection('families');
  await click('Add family');
  await change('catalogue-entry-name', 'Brassicaceae');
  await click('Save entry');
  await goBack();
  await showCatalogueSection('plants');
  await click('Add crop');
  assert.deepEqual(
    [...document.getElementById('catalogue-family').options].map((option) => option.textContent),
    ['Choose a family', 'Brassicaceae', 'Cucurbitaceae'],
  );
});

test('coverage added in Calendar settings covers the region after Back', async () => {
  const data = fixture();
  const location = { countryCode: 'IT', regionCode: 'IT-34', displayName: 'Veneto' };
  const garden = { dimensions: { widthCm: 500, lengthCm: 500 }, beds: [], location };
  await open(SeasonalGuidance, { garden }, data);
  assert.match(document.body.textContent, /No calendar covers this garden/);
  await click('Regional coverage');
  await click('Add entry');
  await change('reference-calendar_profile_id', 'calendar');
  await change('reference-country_code', 'IT');
  await change('reference-region_code', 'IT-34');
  await click('Save entry');
  assert.equal(data.writes.at(-1).table, 'calendar_coverage');
  await click('Back to seasonal guidance');
  assert.doesNotMatch(document.body.textContent, /No calendar covers this garden/);
});

test('saving a product without a connection says so, not that the entry changed', async () => {
  const data = fixture();
  await open(CataloguePage, { onBack() {} }, data);
  await click('Products');
  await click('Add product');
  await change('ground-name', 'New product');
  await change('ground-category', 'products-organic');
  // A network failure comes back from Supabase with an empty code.
  data.saveWait = () => Promise.reject({ message: 'TypeError: Failed to fetch', code: '' });
  await click('Save entry');
  const alert = alertText();
  assert.match(alert, /Could not connect\. Check your connection and try again\./);
  assert.doesNotMatch(alert, /changed/);
});

test('a failed administrator check says the administrator sections are hidden, and Try again shows them', async () => {
  const data = fixture();
  data.adminCheckError = true;
  data.referenceLoadError = true;
  await open(CataloguePage, { onBack() {} }, data);
  const sections = () => [...document.querySelectorAll('[aria-label="Catalogue sections"] button')];
  assert.equal(
    sections().some((item) => item.textContent === 'Data'),
    false,
  );
  assert.match(document.body.textContent, /administrator sections are hidden/);
  data.adminCheckError = false;
  data.referenceLoadError = false;
  await click('Try again');
  assert.doesNotMatch(document.body.textContent, /administrator sections are hidden/);
});

for (const [section, entry] of [
  ['families', 'Edit Cucurbitaceae'],
  ['seed_mixtures', 'Edit Cover mix'],
  ['materials', undefined],
  ['mulch_categories', undefined],
  ['products', undefined],
]) {
  test(`Refresh catalogue in ${section} says it reads, then why the read failed, and keeps the list`, async () => {
    const data = fixture();
    await open(CataloguePage, { onBack() {} }, data);
    await showCatalogueSection(section);
    let answer;
    data.catalogueLoadWait = () =>
      new Promise((resolve) => {
        answer = resolve;
      });
    data.catalogueLoadError = true;
    await click('Refresh catalogue');
    assert.equal(button('Refreshing catalogue…')?.disabled, true, 'the button says it reads');
    data.catalogueLoadWait = undefined;
    await act(async () => answer());
    assert.match(alertText(), /Could not connect\. Check your connection and try again\./, 'the failure is said');
    assert.equal(button('Refresh catalogue')?.disabled, false, 'Refresh can be pressed again');
    if (entry) assert.ok(button(entry), 'the list stays');
  });
}

test('a family saved on its detail page while the catalogue cannot be read again is saved again from the new version', async () => {
  const data = fixture();
  await open(CataloguePage, { onBack() {} }, data);
  await showCatalogueSection('families');
  await click('Edit Cucurbitaceae');
  await change('catalogue-entry-name', 'Cucurbits');
  data.catalogueLoadError = true;
  await click('Save entry');
  assert.match(alertText(), /Saved, but the catalogue could not be read again/);
  data.catalogueLoadError = false;
  await change('catalogue-entry-name', 'Gourds');
  await click('Save entry');
  assert.deepEqual(
    data.writes.map((write) => write.current?.version),
    [1, 2],
    'the second save names the version the first one made',
  );
});

test("a mixture's page is titled with its name", async () => {
  await open(CataloguePage, { onBack() {} });
  await showCatalogueSection('seed_mixtures');
  await click('Edit Cover mix');
  const title = () => [...document.querySelectorAll('h3')].find((item) => !item.closest('[hidden]')).textContent;
  assert.equal(title(), 'Cover mix');
  await goBack();
  await click('Add seed mixture');
  assert.equal(title(), 'Add seed mixture');
});

test("a calendar's code the database would refuse is explained at its field and not sent", async () => {
  const data = fixture();
  await open(SeasonalGuidance, {}, data);
  await click('Calendar profiles');
  await click('Add entry');
  await change('reference-name', 'North');
  const field = () => document.getElementById('reference-code');
  const described = () =>
    (field().getAttribute('aria-describedby') ?? '')
      .split(' ')
      .map((id) => document.getElementById(id)?.textContent)
      .join(' ');
  for (const wrong of ['North Italy', '1north', 'Nord', 'a'.repeat(65)]) {
    await change('reference-code', wrong);
    await click('Save entry');
    assert.equal(data.writes.length, 0, wrong);
    assert.equal(field().getAttribute('aria-invalid'), 'true', wrong);
    assert.match(described(), /small letters, numbers, _ and -/i, wrong);
    assert.equal(document.activeElement, field(), 'the field to correct has the focus');
  }
  await change('reference-code', 'north-italy_2');
  assert.notEqual(field().getAttribute('aria-invalid'), 'true', 'a code put right is not refused any more');
  await click('Save entry');
  assert.equal(data.writes.at(-1).details.code, 'north-italy_2');
});

test("the region's own calendar chosen again is still the region's", async () => {
  const data = fixture();
  data.references.calendar_profiles.push({ id: 'other', name: 'Alps', code: 'alps', notes: '', version: 1 });
  const location = { countryCode: 'IT', regionCode: 'IT-25', displayName: 'Lombardia' };
  await open(SeasonalGuidance, { garden: { dimensions: { widthCm: 500, lengthCm: 500 }, beds: [], location } }, data);
  await change('growing-profile', 'other');
  assert.match(document.body.textContent, /Reference calendar/);
  await change('growing-profile', 'calendar');
  assert.doesNotMatch(document.body.textContent, /Reference calendar/);
  assert.match(document.body.textContent, /Lombardia/);
});

test('the buttons that repeat in a list say what they act on', async () => {
  const data = fixture();
  await open(CataloguePage, { onBack() {} }, data);
  await showCatalogueSection('plant_cultivars');
  assert.ok(button('Edit Crimson Sweet'));
  await showCatalogueSection('mulch_categories');
  assert.ok(button('Edit Organic'));
  await open(SeasonalGuidance, { onPlan() {} }, fixture());
  await change('growing-month', '4');
  assert.ok(button('View details of Watermelon'));
  assert.ok(button('Plan an activity for Watermelon'));
});

test('notes have several lines in every form of the catalogue', async () => {
  await open(CataloguePage, { onBack() {} });
  const forms = [
    ['families', 'Edit Cucurbitaceae', 'catalogue-entry-notes'],
    ['seed_mixtures', 'Edit Cover mix', 'mixture-notes'],
    ['materials', 'Edit Straw', 'mulch-type-notes'],
  ];
  for (const [section, open_, notes] of forms) {
    await showCatalogueSection(section);
    await click(open_);
    assert.equal(document.getElementById(notes).tagName, 'TEXTAREA', section);
    await goBack();
  }
  await showCatalogueSection('mulch_categories');
  await click('Add mulch category');
  assert.equal(document.getElementById('reference-notes').tagName, 'TEXTAREA', 'mulch_categories');
});

test('a refused calendar code takes the words of the last save away', async () => {
  await open(SeasonalGuidance, {}, fixture());
  await click('Calendar profiles');
  await click('Add entry');
  await change('reference-name', 'North');
  await change('reference-code', 'north');
  await click('Save entry');
  assert.match(document.body.textContent, /Catalogue saved\./);
  await change('reference-code', 'North Italy');
  await click('Save entry');
  assert.doesNotMatch(document.body.textContent, /Catalogue saved\./);
});

test('the calendars to choose from follow the alphabet', async () => {
  const data = fixture();
  data.references.calendar_profiles.push({ id: 'alps', name: 'Alps', code: 'alps', notes: '', version: 1 });
  await open(SeasonalGuidance, {}, data);
  assert.deepEqual(
    [...document.getElementById('growing-profile').options].map((option) => option.textContent),
    ['Alps', 'Italy'],
  );
});
