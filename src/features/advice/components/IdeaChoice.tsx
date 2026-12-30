import type { PlantingSuggestion } from '@/domain/advice/suggestionCandidates';
import type { SuggestionReason } from '@/domain/advice/suggestionReasons';
import type { ChoosingIdeas } from '@/features/advice/types/choosingIdeas';
import type { TranslationKey } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';

import { AdviceReasons } from './AdviceReasons';
import { CropWindows } from './CropWindows';
import { PlantingFacts } from './PlantingFacts';

/** An idea opened: why it suits or not, when it goes in, what planting takes, and the buttons that plant it. */
export function IdeaChoice({ candidate, choosing }: { candidate: PlantingSuggestion; choosing: ChoosingIdeas }) {
  const { t } = useI18n();
  const { mixed, apply, disabled, windows } = choosing;
  const { references } = windows;
  const reasons = [...candidate.reasons].sort((a, b) => Number(!warns(a)) - Number(!warns(b)));
  // What the draft has in the area already stays as it is: only another way of sowing it changes it.
  const unchanged = !!candidate.planned && !candidate.action?.sowing;
  return (
    <div className="space-y-3 pt-1">
      <AdviceReasons items={reasons} />
      <CropWindows candidate={candidate} {...windows} />
      {candidate.category === 'planting' &&
        references &&
        candidate.crops.map((crop) => <PlantingFacts key={crop.id} crop={crop} references={references} />)}
      {apply && candidate.action && (
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" disabled={disabled || unchanged} onClick={() => apply(candidate)}>
            {t(applyLabel(candidate, mixed))}
          </Button>
          {candidate.scatter && (
            <Button
              variant="secondary"
              disabled={disabled}
              onClick={() => apply({ ...candidate, action: candidate.scatter })}
            >
              {t('suggestions.useBroadcast')}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}

// The warnings and the notes beside them are read first.
const warns = (reason: SuggestionReason): boolean => !!reason.caution || !!reason.note;

function applyLabel(candidate: PlantingSuggestion, mixed?: boolean): TranslationKey {
  if (mixed) return 'suggestions.replaceComponent';
  if (candidate.action?.sowing)
    return candidate.action.sowing === 'rows' ? 'suggestions.useRows' : 'suggestions.useBroadcast';
  return candidate.category === 'green_manure' ? 'suggestions.useMixture' : 'suggestions.use';
}
