import type { InspectionView } from '@/features/actual-state/hooks/useInspectionPage';
import type { InspectionControls } from '@/features/actual-state/types/inspectionPage';
import type { GardenInspection } from '@/features/actual-state/utils/gardenInspection';
import type { TranslationKey } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';

import { InspectionSidebar } from './InspectionSidebar';

type Props = { view: InspectionView; controls: InspectionControls };

/** What Actual state shows with nothing to draw: the record being read, a missing bed, or no record. */
export function MissingInspection({ view, controls }: Props) {
  const { t } = useI18n();
  const { inspection, screen, navigation } = view.props;
  const { bedFocus } = navigation;
  return (
    <div className="flex min-h-0 flex-1">
      {!bedFocus && <InspectionSidebar seedbed={false} controls={controls} />}
      <div className="flex min-w-0 flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
        {screen.loading ? (
          <p role="status" className="text-sm">
            {t('workspace.readingVersion')}
          </p>
        ) : (
          <>
            <p className="text-sm">{t(missingMessage(inspection, { inBed: !!bedFocus }))}</p>
            {!screen.phone && !bedFocus && (
              <div className="max-w-xs">
                <Button onClick={navigation.onDrafts}>{t('workspace.openDrafts')}</Button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

// Why there is nothing to draw.
function missingMessage(inspection: GardenInspection, { inBed }: { inBed: boolean }): TranslationKey {
  if (inBed) return 'editor.missingBedHistory';
  return inspection.kind === 'planned' ? 'workspace.planSourceMissing' : 'workspace.noState';
}
