import type { GardenDraft } from '@/domain/activities/gardenTimeline';
import { dayKey } from '@/domain/records/gardenHistory';
import { DraftHistoryPanel } from '@/features/drafts/components/DraftHistoryPanel';
import { renderWorkspaceHeader } from '@/features/garden-workspace/components/header/WorkspacePageHeader';
import type { WorkspaceScreen } from '@/features/garden-workspace/hooks/useWorkspaceController';
import { GardenPage } from '@/features/layout-editor/garden/components/GardenPage';
import type { GardenSession } from '@/features/layout-editor/garden/types/gardenSession';

type Props = { screen: WorkspaceScreen; draft: GardenDraft };

/** The open draft in the layout editor, with its history and the advice on its plan. */
export function WorkspaceDraftEditor({ screen, draft }: Props) {
  const { props, metadata, today, workLoaded, seedbedEvents, tasks } = screen;
  const session: GardenSession = {
    renderHeader: renderWorkspaceHeader,
    settings: screen.settings,
    bridge: screen.editor,
    draftHistory: {
      loadLayouts: screen.requestHistory,
      render: (scope, onClose, onSelectArea) => (
        <DraftHistoryPanel
          onSelectArea={onSelectArea}
          scope={scope}
          layouts={screen.draftHistory}
          today={today}
          onClose={onClose}
          entries={workLoaded ? screen.entries : undefined}
          workError={screen.workError}
          seedbedEvents={seedbedEvents}
          seedbedError={screen.seedbedError}
          refreshing={screen.refreshing}
          onRefresh={() => void screen.refresh({ updateInspection: false })}
        />
      ),
    },
    onValidityChange: () => {},
    busy: screen.busy,
    historyRevision: screen.historyRevision,
    save: screen.draftSave,
    isolated: true,
    onSaveError: screen.onSaveError,
    bedToOpen: screen.bedToOpen,
    phoneBedOrigin: screen.phoneBedEdit?.id,
    onReturnToBedRecap: screen.returnToPhoneRecap,
    advice: {
      draftId: draft.id,
      title: draft.title,
      seedbedEvents,
      reviewRevision: JSON.stringify(
        tasks.filter((task) => task.sourceDraftId === draft.id).map((task) => [task.id, task.status, task.version]),
      ),
      onPlanActivity: (key) => screen.beginDraft('plan', dayKey(), undefined, undefined, undefined, undefined, key),
    },
  };
  return (
    <GardenPage
      key={`${draft.id}:${screen.editorRevision}`}
      garden={{ ...metadata, ...draft.document, version: draft.version }}
      session={session}
      active={screen.editorActive}
      user={props.user}
      renderHeader={props.renderHeader}
      pickerOpen={props.pickerOpen || screen.editorHidden}
      actions={{
        onSaved: screen.draftSaved,
        onChooseGardens: screen.chooseGardens,
        onReload: screen.reloadDraft,
        onDiscardChanges: () => void screen.reloadDraft(),
        onEditorContextChange: props.onEditorContextChange,
        onOpenCalendar: props.onOpenCalendar,
        onDeleteGarden: props.onDeleteGarden,
      }}
    />
  );
}
