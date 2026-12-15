import type { ReactNode } from 'react';

import type { Bed } from '@/domain/layout/bed';
import { BedPage } from '@/features/layout-editor/bed/components/BedPage';
import type { GardenEditorModel } from '@/features/layout-editor/garden/types/gardenEditor';

type Props = { editor: GardenEditorModel; bed: Bed; feedback: ReactNode };

/** The garden editor with one bed open in the bed editor. */
export function GardenBedEditor({ editor, bed, feedback }: Props) {
  const { session, persistence, layout, view, handlers, user, garden, active } = editor;
  const { advice, draftHistory } = session;
  const { onOpenCalendar } = editor.actions;
  return (
    <BedPage
      key={bed.id}
      bed={bed}
      garden={{
        gardenId: garden.id,
        userId: user.id,
        getCurrent: () => ({ ...persistence.getCurrent(), location: garden.location }),
        status: persistence.status,
        areaClipboard: editor.areaClipboard,
      }}
      session={{
        active,
        initialAdvice: view.bedAdvice,
        planning: advice && {
          session: advice,
          source: editor.adviceSource,
          saving: !active || persistence.status.state === 'saving',
          saveFailed: persistence.status.state === 'error',
          saveConflict: persistence.status.state === 'error' && persistence.status.conflict,
        },
        draftHistory: draftHistory && {
          open: view.historyOpen,
          render: (scope, onSelectArea) => draftHistory.render(scope, () => view.setHistoryOpen(false), onSelectArea),
          onToggle: handlers.toggleHistory,
          onClose: () => view.setHistoryOpen(false),
        },
        workflowBusy: session.busy,
        workflowActions: session.secondaryAction ? (
          <>
            {session.primaryAction}
            {session.secondaryAction}
          </>
        ) : undefined,
        historyRevision: session.historyRevision,
        historyDraft: !!session.hasLocalChanges,
        returnToBedRecap: session.phoneBedOrigin === bed.id,
      }}
      frame={{
        feedback,
        renderHeader: editor.renderHeader,
        user,
        onOpenCalendar: onOpenCalendar ? () => void editor.leave.openCalendar() : undefined,
        onEditorContextChange: editor.actions.onEditorContextChange,
        onValidityChange: editor.onBedValidityChange,
      }}
      actions={{
        onSaveDetails: (details) => layout.saveBed(details, bed.id),
        onSavePlan: (plans, size) => layout.saveBedPlan(bed.id, plans, size),
        onPosition: (position) => layout.positionBed(bed.id, position),
        beforeLeaving: persistence.beforeLeaving,
        onBack: () => {
          view.setEditingBedId(null);
          if (view.bedAdvice) view.setPanel('advice');
          view.setBedAdvice(undefined);
          if (session.phoneBedOrigin === bed.id) session.onReturnToBedRecap?.();
        },
        onDelete: () => handlers.removeBed(bed.id),
        onCopy: editor.clipboard.copy,
        copyMessage: editor.clipboard.feedback.text,
      }}
    />
  );
}
