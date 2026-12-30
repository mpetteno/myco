import type { GardenCorrection } from '@/features/actual-state/utils/shownState';
import { WorkspacePageHeader } from '@/features/garden-workspace/components/header/WorkspacePageHeader';
import type { CorrectionEditorScreen } from '@/features/garden-workspace/types/draftScreens';
import type { HeaderPage } from '@/features/garden-workspace/types/workspaceHeader';
import { correctedGarden } from '@/features/garden-workspace/utils/draftProps';
import { GardenEditor } from '@/features/layout-editor/garden/components/GardenEditor';
import type { GardenEditorHost } from '@/features/layout-editor/garden/types/gardenEditorHost';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';

type Props = CorrectionEditorScreen & { header: HeaderPage; correction: GardenCorrection };

/** A record of the garden opened in the layout editor to correct it. */
export function WorkspaceCorrectionEditor({ model, shown, data, commands, header, correction }: Props) {
  const { t } = useI18n();
  const { busy } = data;
  const host: GardenEditorHost = {
    kind: 'correction',
    renderHeader: (context) => <WorkspacePageHeader page={header} context={context} />,
    busy,
    primaryAction: (
      <Button disabled={busy || !!model.action} onClick={commands.review}>
        {t('record.saveCorrection')}
      </Button>
    ),
    secondaryAction: (
      <Button variant="secondary" disabled={busy} onClick={commands.cancel}>
        {t('record.cancelCorrection')}
      </Button>
    ),
    onReloadVersion: () => void commands.editorActions.onReload(),
    bridge: commands.bridge,
    save: async (current, document) => ({ ...current, ...document, version: current.version + 1 }),
    correctionBedId: correction.record.bedId,
    hasLocalChanges: commands.hasLocalChanges,
  };
  return (
    <GardenEditor
      key={correction.key}
      garden={correctedGarden(data.garden, correction)}
      host={host}
      active={shown.active && model.page === 'drafts' && !shown.editorHidden}
      screenCallbacks={commands.editorActions}
    />
  );
}
