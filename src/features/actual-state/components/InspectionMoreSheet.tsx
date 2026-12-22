import { useInspectionCommands, useInspectionShown } from '@/features/actual-state/hooks/inspectionContext';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { Sheet } from '@/shared/ui/Sheet';

import { TimelineSelectionActions } from './TimelineSelectionActions';

/** The sheet with the day's other actions: open the drafts, or act on the inspected activity. */
export function InspectionMoreSheet() {
  const { t } = useI18n();
  const { inspection, screen, navigation } = useInspectionShown().props;
  const commands = useInspectionCommands();
  return (
    <Sheet title={t('editor.moreGardenActions')} onClose={commands.closePanel}>
      <div className="space-y-3">
        {!navigation.bedFocus && (
          <Button variant="secondary" onClick={commands.openDrafts}>
            {t('workspace.openDrafts')}
          </Button>
        )}
        <TimelineSelectionActions
          inspection={inspection}
          variant="sheet"
          busy={screen.busy}
          canEditLayout
          onAction={commands.act}
        />
      </div>
    </Sheet>
  );
}
