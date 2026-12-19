import type { GardenCorrection } from '@/features/actual-state/utils/gardenInspection';
import { WorkspacePageHeader } from '@/features/garden-workspace/components/header/WorkspacePageHeader';
import type { CorrectionEditorScreen } from '@/features/garden-workspace/types/draftScreens';
import type { HeaderPage } from '@/features/garden-workspace/types/workspaceHeader';
import { GardenEditor } from '@/features/layout-editor/garden/components/GardenEditor';
import type { GardenSession } from '@/features/layout-editor/garden/types/gardenSession';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';

type Props = CorrectionEditorScreen & { header: HeaderPage; correction: GardenCorrection };

/** A record of the garden opened in the layout editor to correct it. */
export function WorkspaceCorrectionEditor({ model, shown, data, commands, header, correction }: Props) {
  const { t } = useI18n();
  const { busy } = data;
  const session: GardenSession = {
    renderHeader: (context) => <WorkspacePageHeader page={header} context={context} />,
    busy,
    correctingRecordedLayout: true,
    primaryAction: (
      <Button disabled={busy || !!model.action} onClick={commands.review}>
        {t('timeline.saveCorrection')}
      </Button>
    ),
    secondaryAction: (
      <Button variant="secondary" disabled={busy} onClick={commands.cancel}>
        {t('workspace.cancelCorrection')}
      </Button>
    ),
    onReloadVersion: () => void commands.editorActions.onReload(),
    bridge: commands.bridge,
    onValidityChange: commands.validityChanged,
    save: async (current, document) => ({ ...current, ...document, version: current.version + 1 }),
    bedId: correction.event.bedId,
    hasLocalChanges: commands.hasLocalChanges,
  };
  return (
    <GardenEditor
      key={correction.key}
      garden={{ ...data.garden, ...correction.event.document, version: 1 }}
      session={session}
      active={shown.active && model.page === 'drafts' && !shown.editorHidden}
      actions={commands.editorActions}
    />
  );
}
