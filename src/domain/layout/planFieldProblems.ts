/*
 * Which fields of a plan hold a value that cannot be saved, for the editor to mark them. The whole
 * plan is checked by areaPlanValidation.ts; this names the values a person types or chooses in an
 * area's own fields, in the order the fields are shown. What belongs to no field, such as rows that
 * do not fit, is told by that check alone. See docs/areas.md, "Editor".
 */

import { validMulchMeasurement } from '@/domain/catalogue/mulchCatalogue';
import { MAX_SUCCESSION_DAYS, MAX_SUCCESSION_TURNS, MIN_SUCCESSION_TURNS } from '@/domain/catalogue/referenceTables';
import type { Message } from '@/shared/i18n/i18n';

import { MAX_SOWING_DENSITY_G_PER_M2, rowClearanceSettings } from './areaPlan';
import type { AreaPlan, BroadcastArea, PatternRowArea, PlanArea } from './areaPlan';
import { MAX_AREA_ROWS, MAX_PLANTS_PER_BED } from './areaRows';
import type { MulchLayer } from './mulchPlan';
import { clearanceSides, clearancesOrDefault, validClearance } from './plantClearances';
import { validMaxPlants } from './plantLimit';
import { patternComponents } from './rowPattern';
import { validInterval, validTurns } from './succession';
import type { Succession } from './succession';

const areaFields = [
  'rowCount',
  'rowSpacing',
  'maxPlants',
  'successionTurns',
  'successionDays',
  'crop',
  'plantSpacing',
  'clearance',
  'mixture',
  'density',
  'mulchDepth',
  'mulchWeight',
] as const;

/** A field of an area whose value can be one that cannot be saved. */
export type AreaField = (typeof areaFields)[number];

/** One field of an area that has to be corrected, and why. */
export type AreaFieldProblem = {
  readonly field: AreaField;
  /** Which of several: the id of a crop of the pattern or of a mulch layer, or the side of a border. */
  readonly part?: string;
  readonly error: Message;
};

/** The first value of a plan to correct, with the area it is in. */
export type PlanFieldProblem = AreaFieldProblem & { readonly area: PlanArea };

const distanceNeeded: Message = { key: 'editor.distanceNeeded' };
const cropNeeded: Message = { key: 'editor.cropNeeded' };

/** The first field of the plan to correct, or null when what refuses it belongs to no field. */
export function firstFieldProblem(plan: AreaPlan): PlanFieldProblem | null {
  for (const area of plan.areas) {
    const [problem] = areaFieldProblems(area);
    if (problem) return { ...problem, area };
  }
  return null;
}

/** The fields of one area to correct, in the order the editor shows them. */
export function areaFieldProblems(area: PlanArea): AreaFieldProblem[] {
  return [
    ...(area.kind === 'rows' ? rowProblems(area) : []),
    ...(area.kind === 'broadcast' ? sowingProblems(area) : []),
    ...area.mulch.flatMap(mulchLayerProblems),
  ];
}

/** The amounts of a mulch layer to correct. */
export function mulchLayerProblems({ id, depthCm, weightPerUnit }: MulchLayer): AreaFieldProblem[] {
  const problems: AreaFieldProblem[] = [];
  if (depthCm !== undefined && !validMulchMeasurement(depthCm))
    problems.push({ field: 'mulchDepth', part: id, error: { key: 'mulch.invalidDepth' } });
  if (weightPerUnit !== undefined && !validMulchMeasurement(weightPerUnit))
    problems.push({ field: 'mulchWeight', part: id, error: { key: 'mulch.invalidWeight' } });
  return problems;
}

/** What to correct of the turns an area is planted in; a number not given is the catalogue's. */
export function successionProblems(succession: Partial<Succession> | undefined): AreaFieldProblem[] {
  if (!succession) return [];
  const turns = { minimum: MIN_SUCCESSION_TURNS, maximum: MAX_SUCCESSION_TURNS };
  const days = { minimum: 1, maximum: MAX_SUCCESSION_DAYS };
  return [
    ...(succession.turns === undefined || validTurns(succession.turns)
      ? []
      : [
          {
            field: 'successionTurns' as const,
            error: { key: 'editor.successionTurnsInvalid' as const, values: turns },
          },
        ]),
    ...(validInterval(succession.intervalDays)
      ? []
      : [{ field: 'successionDays' as const, error: { key: 'editor.successionDaysInvalid' as const, values: days } }]),
  ];
}

function rowProblems(area: PatternRowArea): AreaFieldProblem[] {
  const { rowCount, rowSpacingCm } = area;
  const problems: AreaFieldProblem[] = [];
  if (rowCount !== null && !(Number.isSafeInteger(rowCount) && rowCount >= 1 && rowCount <= MAX_AREA_ROWS))
    problems.push({ field: 'rowCount', error: { key: 'editor.rowCountInvalid', values: { maximum: MAX_AREA_ROWS } } });
  // One crop in a given number of rows has no field for the row distance.
  if ((area.pattern.kind !== 'single' || rowCount === null) && !(rowSpacingCm > 0))
    problems.push({ field: 'rowSpacing', error: distanceNeeded });
  if (!validMaxPlants(area))
    problems.push({
      field: 'maxPlants',
      error: {
        key: 'editor.maxPlantsInvalid',
        values: { minimum: patternComponents(area.pattern).length, maximum: MAX_PLANTS_PER_BED },
      },
    });
  problems.push(...successionProblems(area.succession));
  for (const { id, crop, plantSpacingCm } of patternComponents(area.pattern)) {
    if (!crop.id) problems.push({ field: 'crop', part: id, error: cropNeeded });
    if (!(plantSpacingCm > 0)) problems.push({ field: 'plantSpacing', part: id, error: distanceNeeded });
  }
  return [...problems, ...clearanceProblems(area)];
}

function clearanceProblems(area: PatternRowArea): AreaFieldProblem[] {
  const values = clearancesOrDefault(rowClearanceSettings(area));
  return clearanceSides
    .filter((side) => !validClearance(values[side]))
    .map((side) => ({ field: 'clearance', part: side, error: { key: 'planting.validation.clearances' } }));
}

function sowingProblems({ sowing, density }: BroadcastArea): AreaFieldProblem[] {
  const problems: AreaFieldProblem[] = [];
  if (sowing.kind === 'crop' && !sowing.crop.id) problems.push({ field: 'crop', error: cropNeeded });
  if (sowing.kind === 'mixture' && !sowing.mixture.id)
    problems.push({ field: 'mixture', error: { key: 'planting.validation.greenMixture' } });
  if (!(density > 0)) problems.push({ field: 'density', error: { key: 'editor.densityNeeded' } });
  else if (density > MAX_SOWING_DENSITY_G_PER_M2)
    problems.push({ field: 'density', error: { key: 'planting.validation.density' } });
  return problems;
}
