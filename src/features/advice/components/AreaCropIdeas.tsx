import type { AdviceNotices } from '@/domain/advice/suggestionEngine';
import type { SuggestionReason } from '@/domain/advice/suggestionReasons';
import { useCropIdeas } from '@/features/advice/hooks/useCropIdeas';
import type { CropIdeasScope } from '@/features/advice/hooks/useCropIdeas';

import { AdviceReasons } from './AdviceReasons';
import { ComponentPicker } from './ComponentPicker';
import { CropChoices } from './CropChoices';
import { SuggestionStatus } from './SuggestionStatus';

export function AreaCropIdeas(scope: CropIdeasScope) {
  const { area, location, date } = scope;
  const ideas = useCropIdeas(scope);
  const { pattern, status } = ideas;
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
          <AdviceReasons items={adviceNotes(ideas.result.notices)} />
          <CropChoices
            key={ideas.componentId}
            candidates={ideas.result.candidates}
            mixed={!!pattern}
            references={ideas.references}
            location={location}
            date={date}
            broadcast={area.kind === 'broadcast'}
          />
        </>
      )}
    </div>
  );
}

// Every notice but the crops that grew on the ground, which crop ideas do not list.
const adviceNotes = ({ location, ground, other }: AdviceNotices): SuggestionReason[] => [
  ...location,
  ...other,
  ...ground.rotation,
];
