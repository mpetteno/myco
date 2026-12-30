/*
 * The words that name a field to correct away from the field itself: in the question asked before
 * going back, and in the bed's summary. One crop of a mixture, one mulch layer and one border are
 * named with the field, as each has fields with the same label.
 */

import { mixedPattern } from '@/domain/layout/areaPlan';
import type { PlanArea } from '@/domain/layout/areaPlan';
import { cropLetter } from '@/domain/layout/cropLetter';
import { mulchEstimateSettings } from '@/domain/layout/mulchEstimate';
import type { PlanFieldProblem } from '@/domain/layout/planFieldProblems';
import { clearanceSideLabels, clearanceSides } from '@/domain/layout/plantClearances';
import type { Message, TranslationKey } from '@/shared/i18n/i18n';

/** The field's name as its label reads, with the crop, the layer or the border it is of. */
export function fieldProblemName({ area, field, part }: PlanFieldProblem): Message {
  const label: Message = { key: fieldLabel(area, field, part) };
  const owner = fieldOwner(area, field, part);
  return owner ? { key: 'editor.fieldOf', values: { owner, field: label } } : label;
}

function fieldLabel(area: PlanArea, field: PlanFieldProblem['field'], part: string | undefined): TranslationKey {
  switch (field) {
    case 'rowCount':
      return 'editor.rowCount';
    case 'rowSpacing':
      return mixedPattern(area) ? 'editor.rowTarget' : 'editor.betweenRows';
    case 'maxPlants':
      return 'editor.maxPlants';
    case 'successionTurns':
      return 'editor.successionTurns';
    case 'successionDays':
      return 'editor.successionDays';
    case 'crop':
      return 'catalogue.label.crop';
    case 'plantSpacing':
      return 'editor.betweenPlants';
    case 'clearance': {
      const side = clearanceSides.find((name) => name === part);
      return side ? clearanceSideLabels[side] : 'editor.clearances';
    }
    case 'mixture':
      return 'editor.seedMixture';
    case 'density':
      return 'editor.sowingDensity';
    case 'mulchDepth':
      return 'mulch.layerDepth';
    case 'mulchWeight': {
      const layer = area.mulch.find(({ id }) => id === part);
      const bulk = layer && mulchEstimateSettings(layer.material)?.estimateMode === 'bulk';
      return bulk ? 'mulch.bulkDensity' : 'mulch.sheetWeight';
    }
  }
}

function fieldOwner(area: PlanArea, field: PlanFieldProblem['field'], part: string | undefined): Message | undefined {
  if (field === 'clearance') return { key: 'editor.clearances' };
  if (field === 'mulchDepth' || field === 'mulchWeight')
    return { key: 'editor.layer', values: { number: area.mulch.findIndex(({ id }) => id === part) + 1 } };
  const crop = mixedPattern(area)?.components.findIndex(({ id }) => id === part) ?? -1;
  return crop < 0 ? undefined : { key: 'editor.patternCrop', values: { letter: cropLetter(crop) } };
}
