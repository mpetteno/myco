/*
 * Which areas a tool that takes several at once can change. See docs/areas.md, "Several areas at
 * once".
 */

import type { PlanArea } from '@/domain/layout/areaPlan';
import type { EnteredTogether } from '@/features/layout-editor/bed/hooks/useChosenTogether';

import type { ChoosingTool } from './bedPanel';

/**
 * Whether a tool can change an area: only one planted in rows goes in by turns, and only what is there
 * is taken away, spent plants from an area that shows some. Planting again chooses places, and no area.
 */
export function changedBy(tool: ChoosingTool | null, area: PlanArea, entered?: EnteredTogether): boolean {
  if (tool === 'replant') return false;
  if (tool === 'turns') return area.kind === 'rows';
  if (tool === 'clearPlants') return entered?.spentOnly ? hasSpentPlants(area) : area.kind !== 'unplanted';
  return tool !== 'clearMulch' || area.mulch.length > 0;
}

/** Whether an area shows plants that stand dead or at the end of their cycle. */
export const hasSpentPlants = (area: PlanArea): boolean => area.kind === 'rows' && !!area.spentPlantPositions;
