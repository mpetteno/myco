import type { InspectionView } from '@/features/actual-state/hooks/useInspectionPage';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { Sheet } from '@/shared/ui/Sheet';

import { TimelineSelectionActions } from './TimelineSelectionActions';

type Props = { view: InspectionView };

/** The sheet with the day's other actions: open the drafts, or act on the inspected activity. */
export function InspectionMoreSheet({ view }: Props) {
  const { t } = useI18n();
  const { inspection, screen, navigation } = view.props;
  const { setPanel } = view.scene.panels;
  return (
    <Sheet title={t('editor.moreGardenActions')} onClose={() => setPanel(undefined)}>
      <div className="space-y-3">
        {!navigation.bedFocus && (
          <Button
            variant="secondary"
            onClick={() => {
              setPanel(undefined);
              navigation.onDrafts();
            }}
          >
            {t('workspace.openDrafts')}
          </Button>
        )}
        <TimelineSelectionActions
          inspection={inspection}
          busy={screen.busy}
          summary="activity"
          onAction={(action, selection) => {
            setPanel(undefined);
            navigation.onAction(action, selection);
          }}
        />
      </div>
    </Sheet>
  );
}
