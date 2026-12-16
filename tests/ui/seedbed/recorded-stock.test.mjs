import assert from 'node:assert/strict';
import { test } from 'node:test';

import { patternArea, patternPlan } from '../../support/fixtures/patterns.mjs';
import {
  canvasProps,
  act,
  agenda,
  assignTransplant,
  button,
  calendar,
  change,
  choosePlanDate,
  click,
  currentForm,
  draft,
  editDraft,
  f,
  field,
  garden,
  historyPanel,
  open,
  planCards,
  planRows,
  plantingProposalsFor,
  rowButton,
  selectedGardenView,
  submit,
  switchPage,
  switchView,
  visible,
} from '../../support/ui/workspace.mjs';

test('Garden shows recorded seedbed stock by date after sowing, actual transplants, losses and discards', async () => {
  const row = patternArea('single');
  const plant = row.pattern.crop;
  const bed = { ...garden.beds[0], lengthCm: 200, areaPlan: patternPlan(row) };
  const withSeedbed = draft();
  withSeedbed.document = {
    ...withSeedbed.document,
    beds: [bed],
    seedbed: {
      links: [{ bedId: bed.id, areaId: row.id, cropKey: plant.id, transplantOnly: true }],
      manual: [{ crop: plant, seeds: 4 }],
    },
  };
  await open({ drafts: [withSeedbed], historyEvents: [] });
  const stock = () => document.querySelector('section[aria-label="Recorded seedbed"]');
  const setDay = async (date) => change(visible('aside[aria-label="Calendar"] input[type="date"]')[0], date);
  const schedule = async (type, title, date) => {
    await editDraft();
    if (selectedGardenView() === 'Seedbed') await switchView('layout');
    f().activityProposals = plantingProposalsFor;
    if (!visible('#garden-advice').length) await click('Advice');
    const activityLabel = type === 'seedbed_sowing' ? 'Seedbed sowing' : 'Transplanting';
    const card = visible('#garden-advice article').find((item) =>
      item.querySelector('h3')?.textContent.startsWith(activityLabel),
    );
    await act(async () => rowButton(card, 'Plan activity').click());
    if (type === 'seedbed_sowing') {
      await change(field('Title'), title);
      await choosePlanDate(planRows()[0], date);
      assert.match(currentForm().textContent, /4 seeds to sow/);
    } else {
      await assignTransplant(planCards(title)[0], date);
      assert.match(planCards(title)[0].textContent, /12 selected/);
    }
    await submit();
    await switchPage('inspect');
    await calendar();
    await setDay(date);
    const activity = agenda().find((item) => item.textContent.includes(title));
    assert.ok(activity);
    await act(async () => activity.click());
  };
  const finish = async (date, label, amount, skipped = 0) => {
    await click('Record done');
    await change(field('Date'), date);
    const positions = [...currentForm().querySelectorAll('button[aria-pressed="true"][aria-label^="Type A, row"]')];
    for (const position of positions.slice(0, skipped)) await act(async () => position.click());
    await change(field(label), amount);
    await act(async () => field('I confirm').click());
    await submit();
  };

  await schedule('seedbed_sowing', 'Sow spring crops', '2026-03-01');
  assert.match(visible('[aria-label="Planned quantities"]')[0].textContent, /4 seeds to sow/);
  await click('Back to day view');
  assert.equal(visible('[aria-label="Planned quantities"]').length, 0);
  assert.equal(stock(), null);
  await act(async () =>
    agenda()
      .find((item) => item.textContent.includes('Sow spring crops'))
      .click(),
  );
  await finish('2026-03-01', 'Actually sown', '16');
  assert.match(stock().textContent, /16 remaining/);
  assert.equal(f().historyEvents.length, 0);

  await schedule('transplant', 'Transplant · Type A · Area 1', '2026-03-12');
  await finish('2026-03-12', 'Home-grown seedlings transplanted', '10', 2);
  assert.equal(f().historyEvents.length, 1);
  if (button('Select fixture bed')) {
    await click('Select fixture bed');
    await click('Inspect bed');
  }
  if (!visible('aside[aria-label="Area details"]').length)
    await act(async () => canvasProps().selection.onSelect(row.id));
  assert.equal(visible('aside[aria-label="Calendar"]').length, 0);
  assert.match(visible('aside[aria-label="Area details"]')[0].textContent, /10 transplanted/);
  await click('Back to garden');
  await switchView('seedbed');
  assert.match(stock().textContent, /6 remaining/);

  async function adjust(kind, date, label, count) {
    await click('Record loss or discard');
    await change(field('Date'), date);
    await change(field('Activity'), kind);
    await change(field('Crop'), plant.id);
    await change(field(label), count);
    await submit();
  }
  await adjust('seedbed_loss', '2026-03-14', 'Lost', '2');
  assert.match(stock().textContent, /4 remaining/);
  await calendar();
  assert.ok(agenda().some((item) => item.textContent.includes('Seedbed loss')));
  await adjust('seedbed_discard', '2026-03-15', 'Discarded', '1');
  assert.match(stock().textContent, /3 remaining/);
  assert.ok(agenda().some((item) => item.textContent.includes('Seedbed discard')));
  await setDay('2026-03-01');
  assert.match(stock().textContent, /16 remaining/);
  await setDay('2026-02-28');
  assert.match(stock().textContent, /no recorded sowings remaining/);
  await click('Today');
  assert.match(stock().textContent, /3 remaining/);
  await editDraft();
  await click('History');
  assert.equal(button('Calendar'), undefined);
  assert.match(historyPanel().textContent, /Recorded cropsType A/);
});
