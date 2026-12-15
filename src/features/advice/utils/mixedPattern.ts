/* The pattern of a row area that mixes crops, which bed advice suggests companions for. */

import type { PlanArea } from '@/domain/layout/areaPlan';
import type { RowPattern } from '@/domain/layout/rowPattern';

export function mixedPattern(area?: PlanArea): Exclude<RowPattern, { kind: 'single' }> | undefined {
  const pattern = area?.kind === 'rows' ? area.pattern : undefined;
  return pattern?.kind === 'single' ? undefined : pattern;
}
