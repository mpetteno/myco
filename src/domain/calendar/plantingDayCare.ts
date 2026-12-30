/*
 * The care of the planting day: the care rules the catalogue asks for on the day a crop goes in
 * the ground (isPlantingDayCare), for the crops an activity plants, sows or transplants. Each is
 * one more line of that work, like the planting hole's (domain/activities/plantingHole.ts): the
 * catalogue may be read after the plan opens, so the line joins the row where it is shown and
 * sent. A rule with a season is left out of work planned for a day outside it. The line of a care
 * done in two also says its second step, with its day when the work has one.
 * See docs/activities.md, "Care after planting".
 */

import type { ActivityProposal } from '@/domain/activities/activityProposals';
import { MAX_WORK_ITEM_LENGTH } from '@/domain/activities/activityWork';
import { cropsPutInGround } from '@/domain/activities/plantingHole';
import { lineKey } from '@/domain/activities/workItems';
import type { WorkLine } from '@/domain/activities/workItems';
import { catalogueCareRules } from '@/domain/catalogue/careRules';
import type { CatalogueText, EntryTextName } from '@/domain/catalogue/catalogueTranslation';
import type { CareRule, ReferenceTablesWithCrops } from '@/domain/catalogue/referenceTables';
import { cutToLength } from '@/domain/fieldLimits';
import type { GardenDocument } from '@/domain/gardens/gardenDocument';
import type { CropIdentity } from '@/domain/layout/cropSnapshot';
import type { Translator } from '@/shared/i18n/i18n';
import { formatList } from '@/shared/i18n/lists';

import { byCareRule } from './careDue';
import { careThenDay, isCareSeason, isPlantingDayCare } from './careOccurrence';
import { careThenText } from './careThenText';

/** A care of the planting day, with the crops planted that follow it, and the day of its second step when it has one. */
export type PlantingDayCare = {
  readonly rule: CareRule;
  readonly crops: readonly CropIdentity[];
  readonly secondDate?: string;
};

/** The garden the work plants in, and the day it is planned for, when it has one. */
export type PlantingDay = { readonly garden: GardenDocument; readonly day?: string };

// The words a line is written with.
type Words = { readonly t: Translator; readonly locale: string; readonly display: CatalogueText };

/** The care asked on the day `activity` puts its crops in the ground, by kind and then by name. */
export function plantingDayCare(
  activity: ActivityProposal,
  { garden, day }: PlantingDay,
  references: ReferenceTablesWithCrops | null,
): PlantingDayCare[] {
  if (!references) return [];
  const rows = new Map<string, { rule: CareRule; crops: CropIdentity[] }>();
  for (const crop of cropsPutInGround(activity, garden)) {
    for (const { rule } of catalogueCareRules(references, crop)) {
      if (!isPlantingDayCare(rule) || (day && !isCareSeason(rule, day))) continue;
      const row = rows.get(rule.id) ?? { rule, crops: [] };
      row.crops.push(crop);
      rows.set(rule.id, row);
    }
  }
  return [...rows.values()]
    .sort((a, b) => byCareRule(a.rule, b.rule))
    .map(({ rule, crops }) => ({
      rule,
      crops,
      ...(day && rule.then_name ? { secondDate: careThenDay(rule, day) } : {}),
    }));
}

/** The line of the planting work for one care of the planting day: the care, its crops, what the catalogue says to do, and its second step. */
export function plantingDayCareLine({ rule, crops, secondDate }: PlantingDayCare, words: Words): WorkLine {
  const { t, locale, display } = words;
  const field = (name: EntryTextName) => display.field('care_rules', { id: rule.id }, name, rule[name]);
  const names = formatList(crops.map(display.crop), locale);
  const second = rule.then_name ? `${careThenText(rule, words, secondDate)}.` : '';
  const text = [t('work.plantingDayCare', { care: field('name'), crops: names }), field('notes'), second]
    .filter(Boolean)
    .join(' ');
  return { key: lineKey('care', rule.id), text: cutToLength(text, MAX_WORK_ITEM_LENGTH) };
}
