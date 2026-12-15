import type { GardenCorrection } from '@/features/actual-state/utils/gardenInspection';
import { renderWorkspaceHeader } from '@/features/garden-workspace/components/header/WorkspacePageHeader';
import type { WorkspaceScreen } from '@/features/garden-workspace/hooks/useWorkspaceController';
import { GardenEditor } from '@/features/layout-editor/garden/components/GardenEditor';
import type { GardenSession } from '@/features/layout-editor/garden/types/gardenSession';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';

type Props = { screen: WorkspaceScreen; correction: GardenCorrection };

/** A record of the garden opened in the layout editor to correct it. */
export function WorkspaceCorrectionEditor({ screen, correction }: Props) {
  const { t } = useI18n();
  const { props, busy } = screen;
  function cancel() {
    screen.leaveCorrection(() => {
      screen.clearCorrection();
      screen.setPage('inspect');
    });
  }
  const session: GardenSession = {
    renderHeader: renderWorkspaceHeader,
    busy,
    correctingRecordedLayout: true,
    primaryAction: (
      <Button disabled={busy || !!screen.action} onClick={screen.reviewCorrection}>
        {t('timeline.saveCorrection')}
      </Button>
    ),
    secondaryAction: (
      <Button variant="secondary" disabled={busy} onClick={cancel}>
        {t('workspace.cancelCorrection')}
      </Button>
    ),
    onReloadVersion: () => void screen.reloadDraft(),
    bridge: screen.corrector,
    onValidityChange: screen.setCorrectionValid,
    save: async (current, document) => ({ ...current, ...document, version: current.version + 1 }),
    bedId: correction.event.bedId,
    hasLocalChanges: screen.isCorrectionDirty,
  };
  return (
    <GardenEditor
      key={correction.key}
      garden={{ ...screen.metadata, ...correction.event.document, version: 1 }}
      session={session}
      active={props.active !== false && screen.page === 'drafts' && !screen.editorHidden}
      user={props.user}
      renderHeader={props.renderHeader}
      pickerOpen={props.pickerOpen || screen.editorHidden}
      actions={{
        onSaved: screen.correctionSaved,
        onReload: screen.reloadDraft,
        onDiscardChanges: cancel,
        onEditorContextChange: screen.reportEditorContext,
      }}
    />
  );
}
