import assert from 'node:assert/strict';
import { test } from 'node:test';

import { mulchArea } from '../../support/fixtures/mulch.mjs';
import { patternArea, patternPlan } from '../../support/fixtures/patterns.mjs';
import { labelled } from '../../support/ui/dom.mjs';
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
  withManualSowing,
  visible,
} from '../../support/ui/workspace.mjs';

// Stages the removal of a sowing, by default the first one in the plan.
async function stageSowingRemoval(row = activityRow('Seedbed sowing')) {
  await act(async () => rowButton(row, 'Remove from draft').click());
}

test('saving a removed sowing updates its draft object and keeps the transplant activity', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  const fixture = transplantReadinessFixture();
  fixture.drafts[0].document.seedbed.manual.push({ crop: fixture.crop, seeds: 3 });
  const original = structuredClone(fixture.drafts[0].document);
  await open(fixture);
  await editDraft();
  await click('Plan draft');
  const sowing = activityRow('Seedbed sowing');
  const cardTitles = () =>
    planCards('').map((card) => card.querySelector(':scope > summary > span > span').textContent);
  await choosePlanDate(sowing, '2026-03-20');
  await act(async () => rowButton(sowing, 'Remove from draft').click());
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
  await click('Plan draft');
  assert.deepEqual(cardTitles(), ['Transplant · Type A · Area 1']);
  assert.doesNotMatch(currentForm().textContent, /Removed suggestions/);
  await click('Back to draft');
  assert.equal(document.querySelector('dialog[open]'), null);
  await click('Plan draft');
  assert.match(visible('section[aria-label="Seedbed"]')[0].textContent, /0 seeds to sow/);
});

test('a removed sowing can be saved from the leave prompt', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  await open(withManualSowing(transplantReadinessFixture()));
  await editDraft();
  await click('Plan draft');
  const sowing = activityRow('Seedbed sowing');
  await choosePlanDate(sowing, '2026-03-20');
  await act(async () => rowButton(sowing, 'Remove from draft').click());
  assert.equal(activityRow('Seedbed sowing'), undefined);
  await click('Back to draft');
  await click('Save and leave');
  assert.equal(document.querySelector('dialog[open]'), null);
  assert.equal(currentForm(), undefined);
  assert.equal(f().planWrites, undefined);
  await click('Plan draft');
  assert.equal(activityRow('Seedbed sowing'), undefined, 'the removal was saved');
});

test('saved sowing removals survive a reload and apply only to their draft', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  const fixture = withManualSowing(transplantReadinessFixture());
  fixture.drafts.push({ ...structuredClone(fixture.drafts[0]), id: 'draft-b', title: 'Summer' });
  await open(fixture);
  await editDraft();
  await click('Plan draft');
  const sowing = activityRow('Seedbed sowing');
  await act(async () => rowButton(sowing, 'Remove from draft').click());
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
  await open(withManualSowing(transplantReadinessFixture()));
  await editDraft();
  await click('Plan draft');
  const transplant = () => planCards('Transplant')[0];
  const sowing = activityRow('Seedbed sowing');
  await choosePlanDate(sowing, '2026-03-10');
  await assignTransplant(transplant(), '2026-04-18');
  await act(async () => rowButton(sowing, 'Remove from draft').click());
  assert.match(planDay(transplant(), '2026-04-18').textContent, /◐ 6/);
  await click('Save draft changes');
  assert.deepEqual(planRows(), []);
  assert.equal(planDay(transplant(), '2026-04-18').getAttribute('aria-pressed'), 'true');
  assert.match(planDay(transplant(), '2026-04-18').textContent, /◐ 6/);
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
  assert.match(transplant().querySelector(':scope > summary').textContent, /Apr 18, 2026 · Scheduled$/);
  assert.doesNotMatch(currentForm().textContent, /Removed suggestions/);
});

test('removing a bed move saves the original position and retains other draft edits', async () => {
  const area = patternArea('single', { lengthCm: 100 });
  const originalBed = { ...garden.beds[0], areaPlan: patternPlan(area) };
  const recorded = { ...garden, beds: [originalBed] };
  const updatedArea = { ...area, mulch: mulchArea().mulch };
  const draftBed = { ...originalBed, areaPlan: patternPlan(updatedArea) };
  await open({
    garden: recorded,
    drafts: [draft('draft-a', 'Spring', { ...recorded, beds: [draftBed] })],
    records: [record('existing', '2026-01-01', recorded)],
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
  await act(async () => rowButton(layout, 'Remove from draft').click());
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
  saved.document.seedbed = {
    links: [{ bedId: newBed.id, areaId: row.id, cropKey: row.pattern.crop.id, transplantOnly: true }],
    manual: [],
  };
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
    ['Transplant · Type A · Area 1', 'Layout work'],
  );
  assert.equal(layout.querySelector('legend').textContent, 'Layout work');
  await act(async () => rowButton(layout, 'Remove from draft').click());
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
  await act(async () => rowButton(activityRow('Layout work'), 'Remove from draft').click());
  await click('Back to draft');
  await click('Save and leave');
  assert.deepEqual(f().drafts[0].document.beds[0].areaPlan?.areas ?? [], []);
});

test('work that replants an area says that removing it brings back the recorded one', async () => {
  const [recorded, again] = ['recorded', 'again'].map((id) => patternArea('single', { id, lengthCm: 100 }));
  const planned = (area) => ({ ...garden.beds[0], areaPlan: patternPlan(area) });
  const change = (area, before, after) => ({ facet: 'area', bed: garden.beds[0].id, area: area.id, before, after });
  await open({
    drafts: [draft('draft-a', 'Spring', { ...garden, beds: [planned(again)] })],
    records: [record('planted', '2026-01-01', { ...garden, beds: [planned(recorded)] })],
    activityProposals: [
      {
        type: 'layout',
        bedId: garden.beds[0].id,
        changes: [change(recorded, recorded, null), change(again, null, again)],
      },
    ],
  });
  await editDraft();
  await click('Plan draft');
  assert.match(
    activityRow('Layout work').textContent,
    /Remove from draft puts the areas back as they were, and takes out the new ones with their planting: Herbs · Area 1\./,
  );
});

test('work that replants several areas names them as a list', async () => {
  const recorded = patternArea('single', { id: 'recorded', lengthCm: 150 });
  const again = [0, 1, 2].map((index) =>
    patternArea('single', { id: `again-${index}`, yCm: index * 50, lengthCm: 50 }),
  );
  const planned = (...areas) => ({ ...garden.beds[0], areaPlan: patternPlan(...areas) });
  const change = (area, before, after) => ({ facet: 'area', bed: garden.beds[0].id, area: area.id, before, after });
  await open({
    drafts: [draft('draft-a', 'Spring', { ...garden, beds: [planned(...again)] })],
    records: [record('planted', '2026-01-01', { ...garden, beds: [planned(recorded)] })],
    activityProposals: [
      {
        type: 'layout',
        bedId: garden.beds[0].id,
        changes: [change(recorded, recorded, null), ...again.map((area) => change(area, null, area))],
      },
    ],
  });
  await editDraft();
  await click('Plan draft');
  assert.match(
    activityRow('Layout work').textContent,
    /with their planting: Herbs · Area 1, Herbs · Area 2, and Herbs · Area 3\./,
  );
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
  await act(async () => rowButton(activityRow('Layout work'), 'Remove from draft').click());
  await click('Back to draft');
  await click('Save and leave');
  assert.deepEqual(f().drafts[0].document.dimensions, garden.dimensions);
});

test('a removal that leaves a garden no draft can be is refused with its reason, and stays pending', async () => {
  const larger = { widthCm: garden.dimensions.widthCm + 100, lengthCm: garden.dimensions.lengthCm };
  const added = { ...garden.beds[0], id: 'new-bed', name: 'New bed', xCm: garden.dimensions.widthCm };
  const document = { ...garden, dimensions: larger, beds: [...garden.beds, added] };
  await open({
    drafts: [draft('draft-a', 'Spring', document)],
    activityProposals: () => [
      {
        type: 'layout',
        changes: [{ facet: 'garden', bed: null, area: null, before: garden.dimensions, after: larger }],
      },
      {
        type: 'layout',
        bedId: added.id,
        changes: [{ facet: 'bed', bed: added.id, area: null, before: null, after: added }],
      },
    ],
  });
  await editDraft();
  await click('Plan draft');
  // The garden goes back to its earlier size, and the new bed is past its edge.
  await act(async () => rowButton(planRows()[0], 'Remove from draft').click());
  await click('Save draft changes');
  const said = visible('[role="alert"]')
    .map((item) => item.textContent)
    .join(' ');
  assert.match(said, /A bed has invalid dimensions or a position outside the garden\./);
  assert.equal(f().draftWrites?.length ?? 0, 0);
  assert.deepEqual(f().drafts[0].document.dimensions, larger);
  assert.match(currentForm().textContent, /Pending activity removals/);
});

test('removing planting and mulch activities restores only those editor objects', async () => {
  const original = patternArea('single', { lengthCm: 100, mulch: [mulchArea().mulch[0]] });
  const edited = {
    ...original,
    mulch: mulchArea().mulch,
    pattern: { ...original.pattern, crop: { ...original.pattern.crop, id: 'new-crop', name: 'New crop' } },
  };
  const recorded = { ...garden, beds: [{ ...garden.beds[0], areaPlan: patternPlan(original) }] };
  await open({
    garden: recorded,
    records: [record('existing', '2026-01-01', recorded)],
    drafts: [draft('draft-a', 'Spring', { ...garden, beds: [{ ...garden.beds[0], areaPlan: patternPlan(edited) }] })],
    activityProposals: ({ garden: current }) => {
      const area = current.beds[0].areaPlan.areas[0];
      return [
        ...(area.pattern.crop.id !== original.pattern.crop.id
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
  await act(async () => rowButton(planting, 'Remove from draft').click());
  await act(async () => rowButton(mulch, 'Remove from draft').click());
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
  await act(async () => rowButton(manual, 'Remove from draft').click());
  await click('Save draft changes');
  assert.equal(planRows().length, 0);
  assert.equal(f().draftWrites, undefined);
  assert.equal(f().planWrites, undefined);
  assert.deepEqual(f().drafts[0].document.beds, garden.beds);
});

test('save and leave saves a removal and keeps an edited, unscheduled transplant in Plan', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  await open(withManualSowing(transplantReadinessFixture()));
  await editDraft();
  await click('Plan draft');
  const transplant = () => planCards('Transplant')[0];
  const notes = () => labelled('Notes', transplant());
  await assignTransplant(transplant(), '2026-05-05');
  await change(notes(), 'Water after transplanting.');
  await act(async () => rowButton(activityRow('Seedbed sowing'), 'Remove from draft').click());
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
  assert.match(planDay(transplant(), '2026-05-05').textContent, /◐ 6/);
  assert.equal(notes().value, 'Water after transplanting.');
  assert.deepEqual(f().activities, []);
  await click('Back to draft');
  assert.equal(document.querySelector('dialog[open]'), null);
});

test('save and leave keeps draft dates and manual activities without scheduling either', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  const fixture = withManualSowing(transplantReadinessFixture());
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
  assert.deepEqual(f().activities, []);
  const saved = f();
  await act(async () => root.unmount());
  await open(saved);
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

test('staged sowing removal can be undone or discarded, and save and leave takes its seeds out of the draft', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  const fixture = withManualSowing(transplantReadinessFixture());
  const initialDocument = structuredClone(fixture.drafts[0].document);
  await open(fixture);
  await editDraft();
  await click('Plan draft');
  await choosePlanDate(activityRow('Seedbed sowing'), '2026-03-20');
  await stageSowingRemoval();
  const summary = currentForm().querySelector('section[aria-labelledby]');
  assert.match(summary.textContent, /Pending sowing removals.*Type A.*Extra seeds to remove · 8/s);
  assert.equal(document.activeElement, summary);
  assert.equal(button('Schedule activities').disabled, true);
  assert.equal(f().draftWrites, undefined);
  await click('Undo removal of Seedbed sowing · Type A');
  const restored = planCard(activityRow('Seedbed sowing'));
  assert.ok(restored.open);
  assert.equal(document.activeElement, restored.querySelector(':scope > summary'));
  assert.equal(planDay(restored, '2026-03-20').getAttribute('aria-pressed'), 'true');
  await stageSowingRemoval();
  await click('Back to draft');
  await click('Discard and leave');
  assert.deepEqual(f().drafts[0].document, initialDocument);
  assert.equal(f().draftWrites, undefined);

  await click('Plan draft');
  await stageSowingRemoval();
  await click('Back to draft');
  await click('Save and leave');
  assert.equal(currentForm(), undefined);
  assert.equal(f().draftWrites.length, 1);
  assert.equal(f().draftWrites[0].version, 1);
  assert.equal(f().planWrites, undefined);
  const updated = f().drafts[0].document;
  assert.deepEqual(updated.beds, initialDocument.beds);
  assert.deepEqual(updated.seedbed, { ...initialDocument.seedbed, manual: [] });
  await click('Plan draft');
  assert.match(visible('section[aria-label="Seedbed"]')[0].textContent, /Plan a sowing from a transplant card/);
  assert.equal(planCards('Seedbed sowing').length, 0);
});

test('removing a manually added extras-only sowing clears the extra seeds and keeps the bed', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  const fixture = transplantReadinessFixture();
  fixture.drafts[0].document.seedbed = { links: [], manual: [{ crop: fixture.crop, seeds: 7 }] };
  fixture.activityProposals = [];
  const beds = structuredClone(fixture.drafts[0].document.beds);
  await open(fixture);
  await editDraft();
  await manualPlan();
  await change(field('Activity'), 'seedbed_sowing');
  await stageSowingRemoval(planRows().find((row) => row.querySelector('select')));
  assert.match(currentForm().textContent, /Extra seeds to remove · 7/);
  await click('Save draft changes');
  assert.equal(f().draftWrites.length, 1);
  assert.deepEqual(f().drafts[0].document.seedbed, { links: [], manual: [] });
  assert.deepEqual(f().drafts[0].document.beds, beds);
  assert.equal(planRows().length, 0);
});

test('a stale draft leaves the removal staged and preserves the newer draft', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  await open(withManualSowing(transplantReadinessFixture()));
  await editDraft();
  await click('Plan draft');
  await stageSowingRemoval();
  f().drafts[0].version += 1;
  f().drafts[0].document.seedbed.manual.push({ crop: f().crop, seeds: 5 });
  const latest = structuredClone(f().drafts[0]);
  await click('Save draft changes');
  assert.deepEqual(f().drafts[0], latest);
  assert.match(currentForm().querySelector('[role=alert]').textContent, /Someone changed this plan or its garden/);
  assert.match(currentForm().textContent, /Pending sowing removals/);
  assert.equal(button('Schedule activities').disabled, true);
  assert.equal(f().planWrites, undefined);
});

test('retrying a failed review after saving a crop removal reads the updated draft without writing it again', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  const fixture = withManualSowing(transplantReadinessFixture());
  let canRead = false;
  fixture.activityProposals = (source) => {
    if (source.version > 1 && !canRead) throw Error('Review unavailable');
    return plantingProposalsFor(source);
  };
  await open(fixture);
  await editDraft();
  await click('Plan draft');
  await stageSowingRemoval();
  await click('Save draft changes');
  assert.equal(f().draftWrites.length, 1);
  assert.equal(button('Schedule activities').disabled, true);
  assert.match(currentForm().textContent, /The draft was saved. Refresh the plan/);
  canRead = true;
  await click('Refresh plan');
  assert.equal(f().draftWrites.length, 1);
  assert.equal(planRows().length, 0);
  assert.match(currentForm().textContent, /Draft changes saved/);
});

test('a removal that leaves too little room names the crop in the language of the reader', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-03-10T10:00:00Z') });
  const area = patternArea('single', { lengthCm: 100, rowCount: 12, rowSpacingCm: 5 });
  const { pattern, rowCount: _count, rowSpacingCm: _spacing, rowDirection: _direction, ...bounds } = area;
  const { crop } = pattern;
  const gardenWith = (value) => ({ ...garden, beds: [{ ...garden.beds[0], areaPlan: patternPlan(value) }] });
  const place = ({ xCm, yCm, widthCm, lengthCm }) => ({ xCm, yCm, widthCm, lengthCm });
  const recorded = { ...bounds, widthCm: 50, kind: 'unplanted', prepared: true };
  const planned = gardenWith(area);
  await open({
    garden: planned,
    locale: 'it',
    drafts: [draft('draft-a', 'Spring', planned)],
    records: [record('r', '2026-01-01', gardenWith(recorded))],
    translations: {
      entries: [],
      translations: [
        {
          entity: 'crops',
          entry_id: crop.id,
          locale: 'it',
          source_version: crop.typeVersion,
          source_fields: { name: crop.name },
          version: 1,
          fields: { name: 'Carciofo' },
        },
      ],
    },
    activityProposals: [
      {
        type: 'layout',
        bedId: 'bed-a',
        areaId: 'area-a',
        changes: [{ facet: 'area', bed: 'bed-a', area: 'area-a', before: place(recorded), after: place(area) }],
      },
      {
        type: 'planting',
        bedId: 'bed-a',
        areaId: 'area-a',
        changes: [{ facet: 'crop', bed: 'bed-a', area: 'area-a', before: null, after: { pattern } }],
      },
    ],
  });
  await editDraft('draft-a', 'Vai alla bozza');
  await click('Pianifica bozza');
  const preparation = [...currentForm().querySelectorAll('fieldset[id]')].find((row) =>
    row.querySelector('legend')?.textContent.startsWith('Lavori di preparazione'),
  );
  await act(async () => rowButton(preparation, 'Rimuovi dalla bozza').click());
  await click('Salva modifiche alla bozza');
  const refusal = [...document.querySelectorAll('[role="alert"]')].map((line) => line.textContent).join(' ');
  assert.match(refusal, /Area Carciofo/);
  assert.doesNotMatch(refusal, new RegExp(crop.name));
});
