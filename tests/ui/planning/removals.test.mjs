import assert from 'node:assert/strict';
import { test } from 'node:test';

import { mulchArea } from '../../support/fixtures/mulch.mjs';
import { patternArea, patternPlan } from '../../support/fixtures/patterns.mjs';
import {
  act,
  activityRow,
  assignTransplant,
  button,
  change,
  choosePlanDate,
  chooser,
  click,
  currentForm,
  draft,
  editDraft,
  f,
  field,
  garden,
  manualPlan,
  move,
  open,
  planCalendar,
  planCard,
  planCards,
  planDay,
  planRows,
  plantingProposalsFor,
  record,
  root,
  rowButton,
  submit,
  transplantReadinessFixture,
  visible,
} from '../../support/ui/workspace.mjs';

async function stageSowingCropRemoval(row = planRows().find((item) => rowButton(item, 'Remove crops from draft'))) {
  const action = rowButton(row, 'Remove crops from draft');
  const details = action.closest('details');
  if (!details.open) await act(async () => details.querySelector('summary').click());
  await act(async () => action.click());
}

test('saving a removed sowing updates its draft object and keeps the transplant activity', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  const fixture = transplantReadinessFixture();
  fixture.drafts[0].document.seedbed.manual.push({ plant: fixture.plant, seeds: 3 });
  const original = structuredClone(fixture.drafts[0].document);
  await open(fixture);
  await editDraft();
  await click('Plan draft');
  const sowing = activityRow('Seedbed sowing');
  const cardTitles = () =>
    planCards('').map((card) => card.querySelector(':scope > summary > span > span').textContent);
  await choosePlanDate(sowing, '2026-03-20');
  await act(async () => rowButton(sowing, 'Remove from schedule').click());
  assert.deepEqual(planRows(), []);
  assert.deepEqual(cardTitles(), ['Transplant · Type A · Area 1']);
  assert.deepEqual(f().drafts[0].document, original);
  await click('Save draft changes');
  assert.equal(f().draftWrites.length, 1);
  assert.deepEqual(f().drafts[0].document.beds, original.beds);
  assert.deepEqual(f().drafts[0].document.seedbed, {
    links: [{ ...original.seedbed.links[0], transplantOnly: true }],
    manual: [],
  });
  assert.equal(f().planWrites, undefined);
  await click('Back to draft');
  await click('Plan draft');
  assert.deepEqual(planRows(), []);
  assert.deepEqual(cardTitles(), ['Transplant · Type A · Area 1']);
  await assignTransplant(planCards('Transplant')[0], '2026-05-05');
  assert.equal(rowButton(planCards('Transplant')[0], 'Plan sowing'), undefined);
  await click('Back to draft');
  await click('Discard and leave');
  await click('Advice');
  assert.ok(
    visible('#garden-advice article').every(
      (card) => !card.querySelector('h3')?.textContent.startsWith('Seedbed sowing'),
    ),
  );
  await click('Plan draft');
  assert.deepEqual(cardTitles(), ['Transplant · Type A · Area 1']);
  assert.doesNotMatch(currentForm().textContent, /Removed suggestions/);
  await click('Back to draft');
  assert.equal(document.querySelector('dialog[open]'), null);
  await click('Plan draft');
  assert.match(visible('section[aria-label="Seedbed"]')[0].textContent, /0 seeds to sow/);
});

test('removing the only activity in focused Plan can save and leave', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  await open(transplantReadinessFixture());
  await editDraft();
  await click('Advice');
  const card = visible('#garden-advice article').find((item) =>
    item.querySelector('h3')?.textContent.startsWith('Seedbed sowing'),
  );
  await act(async () => card.querySelector('button').click());
  const [onlySowing] = planRows();
  await choosePlanDate(onlySowing, '2026-03-20');
  await act(async () => rowButton(onlySowing, 'Remove from schedule').click());
  assert.equal(planRows().length, 0);
  await click('Back to draft');
  await click('Save and leave');
  assert.equal(document.querySelector('dialog[open]'), null);
  assert.equal(currentForm(), undefined);
  assert.equal(f().planWrites, undefined);
  assert.ok(
    visible('#garden-advice article').every(
      (card) => !card.querySelector('h3')?.textContent.startsWith('Seedbed sowing'),
    ),
  );
});

test('saved sowing removals survive a reload and apply only to their draft', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  const fixture = transplantReadinessFixture();
  fixture.drafts.push({ ...structuredClone(fixture.drafts[0]), id: 'draft-b', title: 'Summer' });
  await open(fixture);
  await editDraft();
  await click('Plan draft');
  const sowing = activityRow('Seedbed sowing');
  await act(async () => rowButton(sowing, 'Remove from schedule').click());
  await click('Back to draft');
  await click('Save and leave');
  fixture.drafts = structuredClone(f().drafts);
  await act(async () => root.unmount());
  await open(fixture);
  await editDraft();
  await click('Plan draft');
  assert.deepEqual(planRows(), []);
  assert.deepEqual(
    planCards('').map((card) => card.querySelector(':scope > summary > span > span').textContent),
    ['Transplant · Type A · Area 1'],
  );
  await click('Back to draft');
  await chooser();
  await editDraft('draft-b');
  await click('Plan draft');
  assert.ok(activityRow('Seedbed sowing'));
  assert.doesNotMatch(currentForm().textContent, /Removed suggestions/);
});

test('a dated transplant can be scheduled separately after saving its sowing removal', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  await open(transplantReadinessFixture());
  await editDraft();
  await click('Plan draft');
  const transplant = () => planCards('Transplant')[0];
  const sowing = activityRow('Seedbed sowing');
  await choosePlanDate(sowing, '2026-03-10');
  await assignTransplant(transplant(), '2026-04-18');
  await act(async () => rowButton(sowing, 'Remove from schedule').click());
  assert.match(planDay(transplant(), '2026-04-18').textContent, /○ 6/);
  await click('Save draft changes');
  assert.deepEqual(planRows(), []);
  assert.equal(planDay(transplant(), '2026-04-18').getAttribute('aria-pressed'), 'true');
  assert.match(planDay(transplant(), '2026-04-18').textContent, /○ 6/);
  await submit();
  assert.equal(document.querySelector('dialog[open]'), null);
  assert.equal(currentForm(), undefined);
  assert.deepEqual(
    f().planWrites.map(({ details }) => [details.activityType, details.plannedDate]),
    [['transplant', '2026-04-18']],
  );
  assert.equal(f().draftWrites.length, 1);
  assert.equal(f().drafts[0].document.beds[0].areaPlan.areas[0].kind, 'rows');
  assert.equal(f().drafts[0].document.seedbed.links.length, 1);
  await click('Plan draft');
  assert.equal(planRows().length, 0);
  assert.match(
    transplant().querySelector(':scope > summary').textContent,
    /6 scheduled · 0 transplanted · 0 awaiting a date/,
  );
  assert.doesNotMatch(currentForm().textContent, /Removed suggestions/);
});

test('removing a bed move saves the original position and retains other draft edits', async () => {
  const area = patternArea('single', { lengthCm: 100 });
  const originalBed = { ...garden.beds[0], areaPlan: patternPlan(area) };
  const recorded = { ...garden, beds: [originalBed] };
  const updatedArea = { ...area, mulch: mulchArea().layers };
  const draftBed = { ...originalBed, areaPlan: patternPlan(updatedArea) };
  await open({
    garden: recorded,
    drafts: [draft('draft-a', 'Spring', { ...recorded, beds: [draftBed] })],
    historyEvents: [record('existing', '2026-01-01', recorded)],
    activityProposals: ({ garden: current }) => {
      const currentBed = current.beds[0];
      return [
        ...(currentBed.xCm === originalBed.xCm
          ? []
          : [
              {
                type: 'layout',
                bedId: currentBed.id,
                changes: [{ facet: 'bed', bed: currentBed.id, area: null, before: originalBed, after: currentBed }],
              },
            ]),
        {
          type: 'mulch',
          bedId: currentBed.id,
          areaId: area.id,
          changes: [{ facet: 'mulch', bed: currentBed.id, area: area.id, before: [], after: updatedArea.mulch }],
        },
      ];
    },
  });
  await editDraft();
  await move(75);
  await click('Plan draft');
  const [layout, mulch] = planRows();
  assert.match(layout.querySelector('legend').textContent, /^Layout work/);
  await choosePlanDate(mulch, '2026-11-25');
  await change(mulch.querySelector('textarea'), 'Use the straw first.');
  await act(async () => rowButton(layout, 'Remove from schedule').click());
  assert.equal(f().drafts[0].document.beds[0].xCm, 75);
  assert.match(currentForm().textContent, /Pending activity removals/);
  await click('Save draft changes');
  assert.deepEqual(f().drafts[0].document.beds, [draftBed]);
  assert.equal(planRows().length, 1);
  assert.equal(planRows()[0].querySelector('textarea').value, 'Use the straw first.');
  assert.equal(planDay(planRows()[0], '2026-11-25').getAttribute('aria-pressed'), 'true');
  assert.doesNotMatch(currentForm().textContent, /Removed suggestions|Layout work/);
});

test('removing an add-bed activity deletes the new bed, its planned areas, and seedbed links', async () => {
  const row = patternArea('single', { lengthCm: 100 });
  const newBed = { ...garden.beds[0], id: 'new-bed', name: 'New bed', xCm: 150, areaPlan: patternPlan(row) };
  const saved = draft('draft-a', 'Spring', { ...garden, beds: [...garden.beds, newBed] });
  saved.document.seedbed = { links: [{ bedId: newBed.id, areaId: row.id, cropKey: row.pattern.plant.id }], manual: [] };
  await open({
    drafts: [saved],
    activityProposals: ({ garden: current }) =>
      current.beds.some((bed) => bed.id === newBed.id)
        ? [
            {
              type: 'layout',
              bedId: newBed.id,
              changes: [
                { facet: 'bed', bed: newBed.id, area: null, before: null, after: newBed },
                { facet: 'area', bed: newBed.id, area: row.id, before: null, after: row },
              ],
            },
            ...plantingProposalsFor({ garden: current }),
          ]
        : [],
  });
  await editDraft();
  await click('Plan draft');
  const layout = activityRow('Layout work');
  assert.deepEqual(
    planCards('').map((card) => card.querySelector(':scope > summary > span > span').textContent),
    ['Transplant · Type A · Area 1', 'Seedbed sowing · Type A', 'Layout work'],
  );
  assert.equal(layout.querySelector('legend').textContent, 'Layout work');
  await act(async () => rowButton(layout, 'Remove from schedule').click());
  await click('Back to draft');
  await click('Save and leave');
  assert.deepEqual(f().drafts[0].document.beds, garden.beds);
  assert.deepEqual(f().drafts[0].document.seedbed, { links: [], manual: [] });
  assert.equal(f().planWrites, undefined);
  await click('Plan draft');
  assert.equal(planCards('').length, 0);
  assert.doesNotMatch(currentForm().textContent, /Removed suggestions/);
});

test('removing an activity whose change added an area leaves no such area in the saved draft', async () => {
  const added = patternArea('single', { id: 'added', lengthCm: 100 });
  const bed = { ...garden.beds[0], areaPlan: patternPlan(added) };
  await open({
    drafts: [draft('draft-a', 'Spring', { ...garden, beds: [bed] })],
    activityProposals: ({ garden: current }) =>
      current.beds[0].areaPlan?.areas.length
        ? [
            {
              type: 'layout',
              bedId: bed.id,
              changes: [{ facet: 'area', bed: bed.id, area: added.id, before: null, after: added }],
            },
          ]
        : [],
  });
  await editDraft();
  await click('Plan draft');
  await act(async () => rowButton(activityRow('Layout work'), 'Remove from schedule').click());
  await click('Back to draft');
  await click('Save and leave');
  assert.deepEqual(f().drafts[0].document.beds[0].areaPlan?.areas ?? [], []);
});

test('removing an activity that resized the garden saves the earlier size', async () => {
  const larger = { widthCm: garden.dimensions.widthCm + 100, lengthCm: garden.dimensions.lengthCm };
  await open({
    drafts: [draft('draft-a', 'Spring', { ...garden, dimensions: larger })],
    activityProposals: ({ garden: current }) =>
      current.dimensions.widthCm === larger.widthCm
        ? [
            {
              type: 'layout',
              changes: [{ facet: 'garden', bed: null, area: null, before: garden.dimensions, after: larger }],
            },
          ]
        : [],
  });
  await editDraft();
  await click('Plan draft');
  await act(async () => rowButton(activityRow('Layout work'), 'Remove from schedule').click());
  await click('Back to draft');
  await click('Save and leave');
  assert.deepEqual(f().drafts[0].document.dimensions, garden.dimensions);
});

test('removing planting and mulch activities restores only those editor objects', async () => {
  const original = patternArea('single', { lengthCm: 100, mulch: [mulchArea().layers[0]] });
  const edited = {
    ...original,
    mulch: mulchArea().layers,
    pattern: { ...original.pattern, plant: { ...original.pattern.plant, id: 'new-crop', name: 'New crop' } },
  };
  const recorded = { ...garden, beds: [{ ...garden.beds[0], areaPlan: patternPlan(original) }] };
  await open({
    garden: recorded,
    historyEvents: [record('existing', '2026-01-01', recorded)],
    drafts: [draft('draft-a', 'Spring', { ...garden, beds: [{ ...garden.beds[0], areaPlan: patternPlan(edited) }] })],
    activityProposals: ({ garden: current }) => {
      const area = current.beds[0].areaPlan.areas[0];
      return [
        ...(area.pattern.plant.id !== original.pattern.plant.id
          ? [
              {
                type: 'planting',
                bedId: garden.beds[0].id,
                areaId: area.id,
                changes: [
                  {
                    facet: 'crop',
                    bed: garden.beds[0].id,
                    area: area.id,
                    before: { pattern: original.pattern },
                    after: { pattern: edited.pattern },
                  },
                ],
              },
            ]
          : []),
        ...(area.mulch.length !== original.mulch.length
          ? [
              {
                type: 'mulch',
                bedId: garden.beds[0].id,
                areaId: area.id,
                changes: [
                  {
                    facet: 'mulch',
                    bed: garden.beds[0].id,
                    area: area.id,
                    before: original.mulch,
                    after: edited.mulch,
                  },
                ],
              },
            ]
          : []),
      ];
    },
  });
  await editDraft();
  await click('Plan draft');
  const [planting, mulch] = planRows();
  await act(async () => rowButton(planting, 'Remove from schedule').click());
  await act(async () => rowButton(mulch, 'Remove from schedule').click());
  await click('Save draft changes');
  assert.deepEqual(f().drafts[0].document.beds[0].areaPlan.areas, [original]);
  assert.equal(planRows().length, 0);
});

test('removing a manual activity with no editor object preserves the selected bed', async () => {
  await open();
  await editDraft();
  await manualPlan();
  const [manual] = planRows();
  await change(field('Title'), 'Check the beds');
  await act(async () => rowButton(manual, 'Remove from schedule').click());
  await click('Save draft changes');
  assert.equal(planRows().length, 0);
  assert.equal(f().draftWrites, undefined);
  assert.equal(f().planWrites, undefined);
  assert.deepEqual(f().drafts[0].document.beds, garden.beds);
});

test('save and leave saves a removal and keeps an edited, unscheduled transplant in Plan', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  await open(transplantReadinessFixture());
  await editDraft();
  await click('Plan draft');
  const transplant = () => planCards('Transplant')[0];
  const notes = () => transplant().querySelector('textarea[aria-label="Notes"]');
  await assignTransplant(transplant(), '2026-05-05');
  await change(notes(), 'Water after transplanting.');
  await act(async () => rowButton(activityRow('Seedbed sowing'), 'Remove from schedule').click());
  await click('Back to draft');
  assert.match(
    document.querySelector('dialog[open]').textContent,
    /apply the pending removals and keep the other activities as draft work/,
  );
  await click('Save and leave');
  assert.equal(currentForm(), undefined);
  assert.equal(f().planWrites, undefined);
  assert.equal(f().draftWrites.length, 1);
  assert.equal(f().drafts[0].document.seedbed.links[0].transplantOnly, true);
  await click('Plan draft');
  assert.deepEqual(planRows(), []);
  assert.match(planDay(transplant(), '2026-05-05').textContent, /○ 6/);
  assert.equal(notes().value, 'Water after transplanting.');
  assert.deepEqual(f().tasks, []);
  await click('Back to draft');
  assert.equal(document.querySelector('dialog[open]'), null);
});

test('save and leave keeps draft dates and manual activities without scheduling either', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  const fixture = transplantReadinessFixture();
  await open(fixture);
  await editDraft();
  await click('Plan draft');
  await choosePlanDate(planRows()[0], '2026-03-20');
  await click('Add activity');
  await change(
    planRows()
      .find((row) => row.querySelector('select'))
      .querySelector('input[maxlength="120"]'),
    'Check the greenhouse',
  );
  await click('Back to draft');
  await click('Save and leave');
  assert.equal(currentForm(), undefined);
  assert.equal(f().planWrites, undefined);
  assert.equal(f().draftWrites, undefined);
  assert.deepEqual(f().tasks, []);
  await act(async () => root.unmount());
  await open(fixture);
  await editDraft();
  await click('Plan draft');
  const [manual, sowing] = planRows();
  assert.equal(planDay(sowing, '2026-03-20').getAttribute('aria-pressed'), 'true');
  assert.equal(planCalendar(manual).querySelector('[aria-pressed="true"]'), null);
  assert.match(manual.querySelector('legend').textContent, /Check the greenhouse/);
  await choosePlanDate(sowing, '2026-03-20');
  await click('Back to draft');
  assert.equal(document.querySelector('dialog[open]'), null);
});

test('staged sowing removal can be undone or discarded, and save and leave clears the crop in the draft', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  const fixture = transplantReadinessFixture();
  const original = fixture.drafts[0].document.beds[0].areaPlan.areas[0];
  original.mulch = mulchArea().layers;
  const initialDocument = structuredClone(fixture.drafts[0].document);
  fixture.activityProposals = (source) => [
    ...plantingProposalsFor(source),
    {
      type: 'mulch',
      bedId: fixture.bed.id,
      areaId: original.id,
      changes: [{ facet: 'mulch', bed: fixture.bed.id, area: original.id, before: [], after: original.mulch }],
    },
  ];
  await open(fixture);
  await editDraft();
  await click('Plan draft');
  await choosePlanDate(activityRow('Seedbed sowing'), '2026-03-20');
  assert.equal(rowButton(activityRow('Seedbed sowing'), 'Remove crops from draft').closest('details').open, false);
  await stageSowingCropRemoval();
  const summary = currentForm().querySelector('section[aria-labelledby]');
  assert.match(summary.textContent, /Pending sowing removals.*Type A.*Herbs · Area 1/s);
  assert.equal(document.activeElement, summary);
  assert.equal(button('Schedule activities').disabled, true);
  assert.equal(f().draftWrites, undefined);
  await click('Undo removal of Seedbed sowing · Type A');
  const restored = planCard(activityRow('Seedbed sowing'));
  assert.ok(restored.open);
  assert.equal(document.activeElement, restored.querySelector(':scope > summary'));
  assert.equal(planDay(restored, '2026-03-20').getAttribute('aria-pressed'), 'true');
  await stageSowingCropRemoval();
  await click('Back to draft');
  await click('Discard and leave');
  assert.deepEqual(f().drafts[0].document, initialDocument);
  assert.equal(f().draftWrites, undefined);

  await click('Plan draft');
  await stageSowingCropRemoval();
  await click('Back to draft');
  await click('Save and leave');
  assert.equal(currentForm(), undefined);
  assert.equal(f().draftWrites.length, 1);
  assert.equal(f().draftWrites[0].version, 1);
  assert.equal(f().planWrites, undefined);
  const updated = f().drafts[0].document;
  const { pattern, rowCount, rowSpacingCm, rowDirection, ...area } = original;
  assert.deepEqual(updated.beds[0].areaPlan.areas, [{ ...area, kind: 'unplanted', prepared: true }]);
  assert.deepEqual(updated.seedbed, { links: [], manual: [] });
  await click('Plan draft');
  assert.match(visible('section[aria-label="Seedbed"]')[0].textContent, /Plan a sowing from a transplant card/);
  assert.deepEqual(
    planRows().map((row) => row.querySelector('legend').textContent),
    ['Mulch · Area 1'],
  );
});

test('saving a shared sowing removal preserves other cultivars, mulch, and unaffected activity edits', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  const fixture = transplantReadinessFixture();
  const early = { ...fixture.plant, cultivarId: 'early', cultivarName: 'Early', cultivarVersion: 1 };
  const late = { ...fixture.plant, cultivarId: 'late', cultivarName: 'Late', cultivarVersion: 1 };
  const mixed = patternArea('alternating', { mulch: mulchArea().layers });
  mixed.pattern.entries[0].plant = early;
  mixed.pattern.entries[1].plant = late;
  const second = patternArea('single', { id: 'second', yCm: 200, lengthCm: 100 });
  second.pattern.plant = early;
  const third = patternArea('single', { id: 'third', yCm: 300, lengthCm: 100 });
  const bed = { ...fixture.bed, lengthCm: 400, areaPlan: patternPlan(mixed, second, third) };
  fixture.garden.beds = [bed];
  fixture.drafts[0].document.beds = [bed];
  const earlyLinks = [mixed, second].map((area) => ({ bedId: bed.id, areaId: area.id, cropKey: `${early.id}:early` }));
  const lateLink = { bedId: bed.id, areaId: mixed.id, cropKey: `${late.id}:late` };
  fixture.drafts[0].document.seedbed = {
    links: [...earlyLinks, lateLink],
    manual: [
      { plant: early, seeds: 4 },
      { plant: late, seeds: 3 },
    ],
  };
  fixture.activityProposals = (source) => [
    ...plantingProposalsFor(source),
    {
      type: 'mulch',
      bedId: bed.id,
      areaId: third.id,
      changes: [{ facet: 'mulch', bed: bed.id, area: third.id, before: [], after: mulchArea().layers }],
    },
  ];
  await open(fixture);
  await editDraft();
  await click('Plan draft');
  const earlySowing = planRows().find(
    (row) => row.querySelector('legend').textContent === 'Seedbed sowing · Type A · Early',
  );
  const mulch = planRows().find((row) => row.querySelector('legend').textContent.startsWith('Mulch'));
  await choosePlanDate(mulch, '2026-03-25');
  await change(mulch.querySelector('textarea'), 'Cover the paths first.');
  await stageSowingCropRemoval(earlySowing);
  const summary = currentForm().querySelector('section[aria-labelledby]');
  assert.match(summary.textContent, /Early.*Herbs · Area 1.*Herbs · Area 2.*Extra seeds to remove · 4/s);
  assert.doesNotMatch(summary.textContent, /Late/);
  await click('Back to draft');
  assert.equal(button('Save and leave').disabled, false);
  await click('Stay');
  await click('Save draft changes');
  assert.equal(f().draftWrites.length, 1);
  assert.equal(f().planWrites, undefined);
  const saved = f().drafts[0].document;
  assert.deepEqual(saved.seedbed, { links: [lateLink], manual: [{ plant: late, seeds: 3 }] });
  const [trimmed, unplanted, untouched] = saved.beds[0].areaPlan.areas;
  const { pattern: oldPattern, ...mixedSettings } = mixed;
  assert.deepEqual(trimmed, { ...mixedSettings, pattern: { kind: 'single', plant: late, plantSpacingCm: 30 } });
  assert.equal(unplanted.kind, 'unplanted');
  assert.equal(unplanted.id, second.id);
  assert.deepEqual(untouched, third);
  const headings = planRows().map((row) => row.querySelector('legend').textContent);
  assert.ok(headings.some((title) => title.startsWith('Seedbed sowing') && title.includes('Late')));
  assert.ok(headings.every((title) => !title.includes('Early') && title !== 'Transplant · Area 2'));
  assert.equal(planDay(mulch, '2026-03-25').getAttribute('aria-pressed'), 'true');
  assert.equal(mulch.querySelector('textarea').value, 'Cover the paths first.');
  for (const row of planRows().filter((row) => row !== mulch)) await choosePlanDate(row, '2026-03-28');
  await submit();
  assert.ok(f().planWrites.every((write) => write.source.version === 2));
  assert.equal(
    f().planWrites.find((write) => write.details.activityType === 'mulch').details.notes,
    'Cover the paths first.',
  );
});

test('removing a manually added extras-only sowing clears the extra seeds and keeps the bed', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  const fixture = transplantReadinessFixture();
  fixture.drafts[0].document.seedbed = { links: [], manual: [{ plant: fixture.plant, seeds: 7 }] };
  fixture.activityProposals = [];
  const beds = structuredClone(fixture.drafts[0].document.beds);
  await open(fixture);
  await editDraft();
  await manualPlan();
  await change(field('Activity'), 'seedbed_sowing');
  await stageSowingCropRemoval(planRows().find((row) => row.querySelector('select')));
  assert.match(currentForm().textContent, /Extra seeds to remove · 7/);
  await click('Save draft changes');
  assert.equal(f().draftWrites.length, 1);
  assert.deepEqual(f().drafts[0].document.seedbed, { links: [], manual: [] });
  assert.deepEqual(f().drafts[0].document.beds, beds);
  assert.equal(planRows().length, 0);
});

test('a stale draft leaves the removal staged and preserves the newer draft', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  await open(transplantReadinessFixture());
  await editDraft();
  await click('Plan draft');
  await stageSowingCropRemoval();
  f().drafts[0].version += 1;
  f().drafts[0].document.seedbed.manual.push({ plant: f().plant, seeds: 5 });
  const latest = structuredClone(f().drafts[0]);
  await click('Save draft changes');
  assert.deepEqual(f().drafts[0], latest);
  assert.match(currentForm().querySelector('[role=alert]').textContent, /This version changed/);
  assert.match(currentForm().textContent, /Pending sowing removals/);
  assert.equal(button('Schedule activities').disabled, true);
  assert.equal(f().planWrites, undefined);
});

test('a removal that produces invalid planting geometry keeps the existing draft intact', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  const fixture = transplantReadinessFixture();
  const area = patternArea('in-row', { widthCm: 500, lengthCm: 1500, rowCount: 90, rowSpacingCm: 5 });
  area.pattern.entries[0].plantSpacingCm = 5;
  area.pattern.entries[1].plantSpacingCm = 80;
  const bed = { ...fixture.bed, widthCm: 500, lengthCm: 1500, areaPlan: patternPlan(area) };
  fixture.garden.beds = [bed];
  fixture.garden.dimensions = { widthCm: 500, lengthCm: 1500 };
  fixture.drafts[0].document.beds = [bed];
  fixture.drafts[0].document.dimensions = fixture.garden.dimensions;
  fixture.drafts[0].document.seedbed.links[0].cropKey = area.pattern.entries[1].plant.id;
  fixture.activityProposals = plantingProposalsFor;
  const initial = structuredClone(fixture.drafts[0]);
  await open(fixture);
  await editDraft();
  await click('Plan draft');
  await stageSowingCropRemoval();
  await click('Save draft changes');
  assert.match(currentForm().querySelector('[role=alert]').textContent, /exceeds 20,000 candidate plants/);
  assert.equal(f().draftWrites, undefined);
  assert.deepEqual(f().drafts[0], initial);
  assert.match(currentForm().textContent, /Pending sowing removals/);
});

test('retrying a failed review after saving a crop removal reads the updated draft without writing it again', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  const fixture = transplantReadinessFixture();
  let canRead = false;
  fixture.activityProposals = (source) => {
    if (source.version > 1 && !canRead) throw Error('Review unavailable');
    return plantingProposalsFor(source);
  };
  await open(fixture);
  await editDraft();
  await click('Plan draft');
  await stageSowingCropRemoval();
  await click('Save draft changes');
  assert.equal(f().draftWrites.length, 1);
  assert.equal(button('Schedule activities').disabled, true);
  assert.match(currentForm().textContent, /The draft was saved. Refresh Plan/);
  canRead = true;
  await click('Refresh calendar');
  assert.equal(f().draftWrites.length, 1);
  assert.equal(planRows().length, 0);
  assert.match(currentForm().textContent, /Draft changes saved/);
});
