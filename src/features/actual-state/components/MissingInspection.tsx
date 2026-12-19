import { useInspectionShown } from '@/features/actual-state/hooks/inspectionContext';
import type { InspectionControls } from '@/features/actual-state/types/inspectionPage';
import { missingMessage } from '@/features/actual-state/utils/gardenInspection';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';

import { InspectionSidebar } from './InspectionSidebar';

type Props = { controls: InspectionControls };

/** What Actual state shows with nothing to draw: the record being read, or why there is none. */
export function MissingInspection({ controls }: Props) {
  const { t } = useI18n();
  const { props, document } = useInspectionShown();
  const { inspection, screen, navigation } = props;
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
            <p className="text-sm">{t(missingMessage(inspection, document))}</p>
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
