import { useCropIdeas } from '@/features/advice/hooks/useCropIdeas';
import type { CropIdeasScope } from '@/features/advice/hooks/useCropIdeas';

import { AdviceReasons } from './AdviceReasons';
import { ComponentPicker } from './ComponentPicker';
import { CropChoices } from './CropChoices';
import { GroundStoryPanel } from './GroundStoryPanel';
import { SuggestionStatus } from './SuggestionStatus';

export function AreaCropIdeas(scope: CropIdeasScope) {
  const { area, location, date } = scope;
  const ideas = useCropIdeas(scope);
  const { pattern, status } = ideas;
  const windows = { references: ideas.references, location, date, broadcast: area.kind === 'broadcast' };
  const choosing = { mixed: !!pattern, windows };
  return (
    <div className="space-y-3 text-sm">
      {pattern && (
        <ComponentPicker
          id="advice-component"
          pattern={pattern}
          value={ideas.componentId ?? ''}
          onChange={ideas.selectComponent}
        />
      )}
      <SuggestionStatus
        loading={status.loading}
        catalogueError={status.catalogueError}
        referenceError={status.referenceError}
        historyError={status.historyError}
        onRetry={ideas.retry}
      />
      {ideas.result && (
        <>
          <AdviceReasons items={ideas.result.notices.location} />
          <AdviceReasons items={ideas.result.notices.other} />
          <GroundStoryPanel story={ideas.result.story} />
          <CropChoices key={ideas.componentId} groups={ideas.result.groups} choosing={choosing} />
        </>
      )}
    </div>
  );
}
