import type { ReactNode } from 'react';

import type { PlantingSuggestion } from '@/domain/advice/suggestionCandidates';
import type { SuggestionResult } from '@/domain/advice/suggestionEngine';
import type { PlanArea } from '@/domain/layout/areaPlan';
import type { WindowContext } from '@/features/advice/utils/ideaWindows';

import { AdviceReasons } from './AdviceReasons';
import { CropChoices } from './CropChoices';
import { GroundStoryPanel } from './GroundStoryPanel';

export function AdviceContent({
  result,
  windowContext,
  area,
  mixed,
  apply,
  disabled,
  children,
}: {
  result: SuggestionResult;
  windowContext: WindowContext;
  area?: PlanArea;
  mixed?: boolean;
  apply?: (suggestion: PlantingSuggestion) => void;
  disabled?: boolean;
  children?: ReactNode;
}) {
  const choosing = { mixed, apply, disabled, windows: { ...windowContext, broadcast: area?.kind === 'broadcast' } };
  return (
    <>
      <AdviceReasons items={result.notices.other} />
      <GroundStoryPanel story={result.story} cover={result.cover} />
      {area && <CropChoices groups={result.groups} choosing={choosing} />}
      {children}
    </>
  );
}
