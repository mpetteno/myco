import type { GardenCorrection } from '@/features/actual-state/utils/gardenInspection';
import { renderWorkspaceHeader } from '@/features/garden-workspace/components/header/WorkspacePageHeader';
import type { WorkspaceScreen } from '@/features/garden-workspace/hooks/useWorkspaceController';
import { GardenPage } from '@/features/layout-editor/garden/components/GardenPage';
import type { GardenSession } from '@/features/layout-editor/garden/components/GardenPage';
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
    isolated: true,
    bedId: correction.event.bedId,
    hasLocalChanges: screen.isCorrectionDirty,
  };
  return (
    <GardenPage
      {...props}
      key={correction.key}
      garden={{ ...screen.metadata, ...correction.event.document, version: 1 }}
      session={session}
      active={props.active !== false && screen.page === 'drafts' && !screen.editorHidden}
      onSaved={screen.correctionSaved}
      onChooseGardens={screen.chooseGardens}
      pickerOpen={props.pickerOpen || screen.editorHidden}
      onReload={screen.reloadDraft}
      onDiscardChanges={cancel}
    />
  );
}
