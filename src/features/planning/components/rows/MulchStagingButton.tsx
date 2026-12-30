import type { ActivityProposal } from '@/domain/activities/activityProposals';
import { otherStaging } from '@/domain/activities/mulchLayers';
import type { MulchStaging } from '@/domain/activities/mulchLayers';
import { usePlannerActions, usePlannerView } from '@/features/planning/hooks/plannerContext';
import type { TranslationKey } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';

const stagingLabels = {
  byLayer: 'planning.layersApart',
  together: 'planning.layersTogether',
} as const satisfies Record<MulchStaging, TranslationKey>;

/** Divides a mulch of several layers into one activity for each, or puts them together again. Pressing it saves the draft. */
export function MulchStagingButton({ mulch }: { mulch: ActivityProposal }) {
  const { t } = useI18n();
  const { review, hasRemovals } = usePlannerView();
  const { stageMulch } = usePlannerActions();
  const staging = otherStaging(mulch, review);
  if (!staging) return null;
  return (
    <Button
      type="button"
      width="auto"
      variant="secondary"
      disabled={hasRemovals}
      onClick={() => stageMulch(mulch, staging)}
    >
      {t(stagingLabels[staging])}
    </Button>
  );
}
