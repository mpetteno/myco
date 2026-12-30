/*
 * The form of the care dialog for one row: its day, the areas ticked in each bed, the notes and,
 * for a top dressing, a material with its amount for each bed. The amount is what the product's
 * dose comes to on the areas ticked, until the person types another. Recording care as done can
 * plan the next time too, and the first step of a care done in two plans its second, unless that
 * one is planned already. The form answers the saves it asks for, or what is missing and, when
 * one field says it all, which field.
 * See docs/activities.md, "Care after planting".
 */

import { useState } from 'react';

import { amendmentsToSpread } from '@/domain/activities/amendments';
import type { CareRow } from '@/domain/calendar/careDue';
import { careDayAfter, careThenDay } from '@/domain/calendar/careOccurrence';
import { careActivities, careAgainOn, careAmount, careGroundCm2, careThenOn } from '@/domain/calendar/careWork';
import type { CareActivityToAdd } from '@/domain/calendar/careWork';
import { amendmentMaterials } from '@/domain/catalogue/baseDressing';
import type { AmendmentMaterial } from '@/domain/catalogue/baseDressing';
import { validAmount } from '@/domain/catalogue/productCatalogue';
import type { CareGarden, CareStep, CareWorkMode } from '@/features/calendar/types/careDue';
import { materialName } from '@/features/calendar/utils/amendmentText';
import { careName } from '@/features/calendar/utils/careText';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { useProductCatalogue } from '@/features/catalogue/products/hooks/useProductCatalogue';
import type { Message } from '@/shared/i18n/i18n';
import { sameData } from '@/shared/types/sameData';
import { parseDay } from '@/shared/units/days';

/** What the care dialog is opened on. */
export type CareWorkSubject = { readonly garden: CareGarden; readonly row: CareRow; readonly mode: CareWorkMode };

/** What keeps the form from being sent, and the one field it is about when there is one. */
export type CareWorkProblem = { readonly message: Message; readonly field?: 'date' | 'thenDate' };

// What the person types or ticks.
type Fields = {
  readonly date: string;
  readonly notes: string;
  /** The areas ticked in each bed. */
  readonly areas: Readonly<Record<string, readonly string[]>>;
  /** The material chosen: a category of the catalogue or one of its products, empty for none; not chosen yet when absent. */
  readonly materialKey?: string;
  /** The amounts typed, by bed, in grams. */
  readonly amounts: Readonly<Record<string, number>>;
  /** Whether the next time, or the second step of a care done in two, is planned too. */
  readonly next: boolean;
  /** The day typed for the second step; until then, the one the rule gives. */
  readonly thenDate?: string;
};

/** The form of the care dialog. */
export type CareWorkForm = Omit<Fields, 'amounts' | 'materialKey' | 'thenDate'> & {
  /** The material chosen; until the person chooses, the kind of product the rule names, when it is offered. */
  readonly materialKey: string;
  /** The materials to choose from: none unless the care is a top dressing. */
  readonly materials: readonly AmendmentMaterial[];
  /** The day the next time would be planned for; none for care asked once, or care only planned. */
  readonly nextDate: string | undefined;
  /** The second step that can be planned with the first: its name and day. */
  readonly second: { readonly title: string; readonly date: string } | undefined;
  /** The ground of the areas ticked in a bed, in square centimetres. */
  readonly groundOf: (bedId: string) => number;
  /** The material's amount for a bed, in grams: typed, else what its dose comes to; none when nobody says. */
  readonly amountOf: (bedId: string) => number | undefined;
  readonly change: (part: Partial<Pick<Fields, 'date' | 'notes' | 'materialKey' | 'next' | 'thenDate'>>) => void;
  readonly toggleArea: (bedId: string, areaId: string) => void;
  readonly setAmount: (bedId: string, grams: number) => void;
  /** Something was typed, ticked or chosen since the form opened. */
  readonly dirty: boolean;
  /** The saves the form asks for, in order, or what is missing. */
  readonly steps: () => readonly CareStep[] | CareWorkProblem;
};

/** The form of the care dialog opened on `subject`. */
export function useCareWorkForm({ garden, row, mode }: CareWorkSubject): CareWorkForm {
  const display = useCatalogueText();
  const { catalogue } = useProductCatalogue({ enabled: row.rule.kind === 'feeding' && mode !== 'record' });
  const materials = catalogue && row.rule.kind === 'feeding' && mode !== 'record' ? amendmentMaterials(catalogue) : [];
  const secondTitle =
    row.step === 1 && row.rule.then_name && !secondPlanned(garden, row)
      ? careName({ rule: row.rule, step: 2 }, { display })
      : undefined;
  const [opened] = useState<Fields>(() => ({
    date: mode === 'plan' && row.date > garden.today ? row.date : garden.today,
    notes: '',
    areas: Object.fromEntries(row.beds.map((bed) => [bed.id, bed.areas.map(({ id }) => id)])),
    amounts: {},
    next: secondTitle !== undefined,
  }));
  const [fields, setFields] = useState(opened);
  const { date, notes, areas, amounts, next } = fields;
  const named = materials.find(({ key }) => key === row.rule.product_category_id)?.key ?? '';
  const materialKey = fields.materialKey ?? named;
  const chosen = materials.find(({ key }) => key === materialKey);
  const material = chosen && { ...chosen, name: materialName(chosen, display) };
  const nextDate = mode === 'plan' ? undefined : careDayAfter(row.rule, date);
  const second =
    secondTitle === undefined
      ? undefined
      : { title: secondTitle, date: fields.thenDate ?? careThenDay(row.rule, date) };
  const groundOf = (bedId: string) => careGroundCm2(garden.beds, bedId, areas[bedId] ?? []);
  const amountOf = (bedId: string) => amounts[bedId] ?? careAmount(material, groundOf(bedId));

  // The care activities the row's planned ones become once more, on the next day.
  function plannedAgain(on: string): CareActivityToAdd[] {
    return planned(garden, row).flatMap(({ care, amendments, gardenId, bedId, title, workRecap }) =>
      care
        ? [
            {
              gardenId,
              bedId,
              activityType: 'care' as const,
              plannedDate: on,
              title,
              notes: '',
              workRecap: workRecap ?? '',
              workItems: [],
              care,
              ...(amendments?.length ? { amendments: amendmentsToSpread(amendments) } : {}),
            },
          ]
        : [],
    );
  }

  function steps(): readonly CareStep[] | CareWorkProblem {
    const done = mode !== 'plan';
    if (!parseDay(date)) return { field: 'date', message: { key: 'activity.invalidDate' } };
    if (done && date > garden.today) return { field: 'date', message: { key: 'activity.futureDate' } };
    const again = done && next ? nextDate : undefined;
    const then = next ? second : undefined;
    if (then && !parseDay(then.date)) return { field: 'thenDate', message: { key: 'activity.invalidDate' } };
    if (then && then.date < date) return { field: 'thenDate', message: { key: 'care.thenBeforeFirst' } };
    if (mode === 'record')
      return [
        ...planned(garden, row).map((complete) => ({ complete, date, notes })),
        ...(again ? plannedAgain(again).map((add) => ({ add, done: false })) : []),
        ...(then
          ? plannedAgain(then.date).map((add) => ({ add: careThenOn(add, then.date, then.title), done: false }))
          : []),
      ];
    const beds = row.beds.map((bed) => ({ bedId: bed.id, areaIds: areas[bed.id] ?? [], grams: amountOf(bed.id) }));
    const ticked = beds.filter(({ areaIds }) => areaIds.length);
    if (!ticked.length) return { message: { key: 'care.chooseArea' } };
    if (material && ticked.some(({ grams }) => grams === undefined || !validAmount(grams)))
      return { message: { key: 'care.amountMissing' } };
    const recap = display.field('care_rules', { id: row.rule.id }, 'notes', row.rule.notes);
    const choice = { gardenId: garden.id, date, title: careName(row, { display }), recap, notes, beds, material };
    return careActivities(row, choice).flatMap((add) => [
      { add, done },
      ...(again ? [{ add: careAgainOn(add, again), done: false }] : []),
      ...(then ? [{ add: careThenOn(add, then.date, then.title), done: false }] : []),
    ]);
  }

  return {
    date,
    notes,
    areas,
    materialKey,
    next,
    materials,
    nextDate,
    second,
    groundOf,
    amountOf,
    dirty: !sameData(fields, opened),
    // Another material, or other areas, and the amount is worked out again.
    change: (part) =>
      setFields((current) => ({ ...current, ...part, ...(part.materialKey === undefined ? {} : { amounts: {} }) })),
    toggleArea: (bedId, areaId) =>
      setFields((current) => {
        const ticked = current.areas[bedId] ?? [];
        const now = ticked.includes(areaId) ? ticked.filter((id) => id !== areaId) : [...ticked, areaId];
        const amounts = Object.fromEntries(Object.entries(current.amounts).filter(([id]) => id !== bedId));
        return { ...current, areas: { ...current.areas, [bedId]: now }, amounts };
      }),
    setAmount: (bedId, grams) =>
      setFields((current) => ({ ...current, amounts: { ...current.amounts, [bedId]: grams } })),
    steps,
  };
}

// Whether the second step of the row's care is in the calendar already, in one of its beds.
function secondPlanned({ activities }: CareGarden, row: CareRow): boolean {
  return activities.some(
    ({ status, care, bedId }) =>
      status === 'planned' && care?.ruleId === row.ruleId && care.step === 2 && row.beds.some(({ id }) => id === bedId),
  );
}

// The activities that plan the row's care and are still to do.
function planned({ activities }: CareGarden, row: CareRow) {
  const ids = new Set(row.beds.flatMap((bed) => bed.activityIds));
  return activities.filter(({ id, status }) => ids.has(id) && status === 'planned');
}
