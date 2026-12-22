import { useActualStateCommands, useActualStateShown } from '@/features/actual-state/hooks/actualStateContext';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { Sheet } from '@/shared/ui/Sheet';

import { VersionActions } from './VersionActions';

/** The sheet with the day's other actions: open the drafts, or act on the activity shown. */
export function ActualStateMoreSheet() {
  const { t } = useI18n();
  const { shownState, screen, navigation } = useActualStateShown().props;
  const commands = useActualStateCommands();
  return (
    <Sheet title={t('editor.moreGardenActions')} onClose={commands.closePanel}>
      <div className="space-y-3">
        {!navigation.bedFocus && (
          <Button variant="secondary" onClick={commands.openDrafts}>
            {t('workspace.openDrafts')}
          </Button>
        )}
        <VersionActions
          shownState={shownState}
          variant="sheet"
          busy={screen.busy}
          canEditLayout
          onAction={commands.act}
        />
      </div>
    </Sheet>
  );
}
