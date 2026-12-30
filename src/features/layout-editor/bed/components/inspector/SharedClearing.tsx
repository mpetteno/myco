import type { PlanArea } from '@/domain/layout/areaPlan';
import type { PlanPreview } from '@/domain/layout/planPreview';
import { spentText } from '@/domain/layout/spentPlants';
import type { SpentMarks } from '@/domain/layout/spentPlants';
import type { ChosenTogether } from '@/features/layout-editor/bed/hooks/useChosenTogether';
import type { ClearingTool } from '@/features/layout-editor/bed/utils/bedPanel';
import { hasSpentPlants } from '@/features/layout-editor/bed/utils/chosenAreas';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { Hint } from '@/shared/ui/Hint';
import { SelectField } from '@/shared/ui/SelectField';

import { ChosenAreasField } from './ChosenAreasField';

type Props = {
  /** What goes: the plants, or the mulch. */
  tool: ClearingTool;
  /** The areas as they are shown: with the marks of their spent plants. */
  areas: readonly PlanArea[];
  /** The plants counted in each row area. */
  counts: PlanPreview['areas'];
  together: ChosenTogether;
  /** Takes the plants out of the areas, or all their mulch off them; with marks, only the plants marked. */
  onClear: (ids: readonly string[], tool: ClearingTool, spent?: ReadonlyMap<string, SpentMarks>) => void;
};

// What each tool says: what becomes of an area, and its button.
const texts = {
  clearPlants: { hint: 'editor.clearPlantsHint', apply: 'editor.clearPlantsApply' },
  clearMulch: { hint: 'editor.clearMulchHint', apply: 'editor.clearMulchApply' },
} as const;

// Which plants go: all of them, or those that stand dead or at the end of their cycle.
const whichPlants = ['all', 'spent'] as const;

/**
 * Takes the plants out of several areas, or their mulch off them: which areas, and what the plan makes of
 * it. Where plants stand dead or at the end of their cycle, they alone can go.
 */
export function SharedClearing({ tool, areas, counts, together, onClear }: Props) {
  const { t } = useI18n();
  const { ids, entered } = together;
  const spentOnly = tool === 'clearPlants' && !!entered.spentOnly;
  const chosen = areas.filter((area) => ids.includes(area.id));
  // An area whose plants are all spent is cleared whole.
  const partly = chosen.filter((area) => area.kind === 'rows' && !!counts.get(area.id)?.plants);
  const going = chosen.reduce((sum, { id }) => sum + (counts.get(id)?.dead ?? 0) + (counts.get(id)?.finished ?? 0), 0);
  function clear() {
    const marks = partly.flatMap((area) =>
      area.kind === 'rows' && area.spentPlantPositions ? [[area.id, area.spentPlantPositions] as const] : [],
    );
    together.toggle(tool);
    onClear(ids, tool, spentOnly ? new Map(marks) : undefined);
  }
  const goingFrom = ({ id }: PlanArea) => {
    const count = counts.get(id);
    return count ? `${t('editor.clearSpentCount', { count: spentTotal(count) })} · ${spentText(t, count)}` : '';
  };
  return (
    <div className="space-y-4">
      <ChosenAreasField areas={areas} together={together} chosenNote={spentOnly ? goingFrom : undefined} />
      {tool === 'clearPlants' && (spentOnly || chosen.some(hasSpentPlants)) && (
        <SelectField
          id="shared-clearing-plants"
          label={t('editor.clearWhichPlants')}
          value={spentOnly ? 'spent' : 'all'}
          values={whichPlants}
          onChoose={(value) => together.enter({ spentOnly: value === 'spent' })}
        >
          <option value="all">{t('editor.clearAllPlants')}</option>
          <option value="spent">{t('editor.clearSpentPlants')}</option>
        </SelectField>
      )}
      <Hint>{t(spentOnly ? 'editor.clearSpentHint' : texts[tool].hint)}</Hint>
      <Button variant="danger" disabled={!ids.length} onClick={clear}>
        {spentOnly ? t('editor.clearSpentApply', { count: going }) : t(texts[tool].apply, { count: ids.length })}
      </Button>
      <Hint>{t('editor.clearingInPlan')}</Hint>
    </div>
  );
}

const spentTotal = ({ dead = 0, finished = 0 }: { readonly dead?: number; readonly finished?: number }) =>
  dead + finished;
