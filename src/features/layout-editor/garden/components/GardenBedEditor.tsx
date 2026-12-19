import type { ReactNode } from 'react';

import type { Bed } from '@/domain/layout/bed';
import { BedPage } from '@/features/layout-editor/bed/components/BedPage';
import type { GardenEditorModel } from '@/features/layout-editor/garden/types/gardenEditor';

type Props = { editor: GardenEditorModel; bed: Bed; feedback: ReactNode };

/** The garden editor with one bed open in the bed editor. */
export function GardenBedEditor({ editor, bed, feedback }: Props) {
  const { session, draft, correction, persistence, layout, view, send, handlers, garden, active } = editor;
  const draftHistory = draft?.draftHistory;
  const fromRecap = draft?.phoneBedOrigin === bed.id;
  return (
    <BedPage
      key={bed.id}
      bed={bed}
      garden={{
        gardenId: garden.id,
        getCurrent: editor.savedGarden,
        status: persistence.status,
        locked: persistence.locked,
        canEdit: persistence.canEdit,
        areaClipboard: editor.areaClipboard,
      }}
      session={{
        active,
        initialAdvice: view.bedAdvice,
        planning: editor.advicePlanning,
        draftHistory: draftHistory && {
          open: view.historyOpen,
          render: (scope, onSelectArea) =>
            draftHistory.render(scope, () => send({ type: 'historyClosed' }), onSelectArea),
          onToggle: () => send({ type: 'historyToggled' }),
          onClose: () => send({ type: 'historyClosed' }),
        },
        workflowBusy: session.busy,
        workflowActions: correction ? (
          <>
            {correction.primaryAction}
            {correction.secondaryAction}
          </>
        ) : undefined,
        historyRevision: draft?.historyRevision,
        historyDraft: !!correction,
        returnToBedRecap: fromRecap,
      }}
      frame={{
        feedback,
        renderHeader: session.renderHeader,
        onEditorContextChange: editor.actions.onEditorContextChange,
        onValidityChange: editor.onBedValidityChange,
      }}
      actions={{
        onSaveDetails: (details) => layout.saveBed(details, bed.id),
        onSavePlan: (plans, size) => layout.saveBedPlan(bed.id, plans, size),
        onPosition: (position) => layout.positionBed(bed.id, position),
        beforeLeaving: persistence.beforeLeaving,
        onBack: () => {
          send({ type: 'bedClosed' });
          if (fromRecap) draft?.onReturnToBedRecap?.();
        },
        onDelete: () => handlers.removeBed(bed.id),
        onCopy: editor.clipboard.copy,
        copyMessage: editor.clipboard.feedback.text,
      }}
    />
  );
}
