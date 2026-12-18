import type { GardenCorrection } from '@/features/actual-state/utils/gardenInspection';
import { renderWorkspaceHeader } from '@/features/garden-workspace/components/header/WorkspacePageHeader';
import type { CorrectionEditorScreen } from '@/features/garden-workspace/types/draftScreens';
import { GardenEditor } from '@/features/layout-editor/garden/components/GardenEditor';
import type { GardenSession } from '@/features/layout-editor/garden/types/gardenSession';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';

type Props = CorrectionEditorScreen & { correction: GardenCorrection };

/** A record of the garden opened in the layout editor to correct it. */
export function WorkspaceCorrectionEditor({ model, shown, data, commands, correction }: Props) {
  const { t } = useI18n();
  const { busy } = data;
  const session: GardenSession = {
    renderHeader: renderWorkspaceHeader,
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
