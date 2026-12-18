import { useWorkspaceController } from '@/features/garden-workspace/hooks/useWorkspaceController';
import { WorkspacePageContext } from '@/features/garden-workspace/hooks/workspacePageContext';
import type { WorkspaceProps } from '@/features/garden-workspace/types/workspaceTypes';
import { GardenNotes } from '@/features/notes/components/GardenNotes';
import { useVisualViewport } from '@/shared/hooks/useVisualViewport';

import { DiscardSheet } from './DiscardSheet';
import { DraftActionsSheet } from './DraftActionsSheet';
import { WorkspacePhoneRecap } from './phone/WorkspacePhoneRecap';
import { PlanDraftPrompt } from './PlanDraftPrompt';
import { WorkspaceDrafts } from './screens/WorkspaceDrafts';
import { WorkspaceFullCalendar } from './screens/WorkspaceFullCalendar';
import { WorkspaceInspection } from './screens/WorkspaceInspection';
import { WorkspaceStandalonePlanner } from './screens/WorkspaceStandalonePlanner';
import { TimelineFeedback } from './TimelineFeedback';
import { WorkspaceActionForm } from './WorkspaceActionForm';

/** The workspace of one garden: Actual state, Drafts, the notes and the full calendar. */
export function GardenTimelinePage(props: WorkspaceProps) {
  const screen = useWorkspaceController(props);
  const viewport = useVisualViewport();
  const { phone, action, draft, notes, metadata, discard, standalonePlanner, feedbackMessage } = screen;
  const values = screen.screenValues;
  const form = action && <WorkspaceActionForm {...values.actionForm} />;
  const feedback = feedbackMessage ? (
    <TimelineFeedback
      message={feedbackMessage}
      refreshing={screen.refreshing}
      onRefresh={() => {
        screen.clearError();
        void screen.refresh(screen.viewingCurrentLayout ? 'todaysGarden' : 'readDayAgain');
      }}
    />
  ) : null;
  const planPrompt = screen.requestedPlan && (
    <PlanDraftPrompt onCancel={() => screen.send({ type: 'requestedPlanCancelled' })} />
  );

  return (
    <WorkspacePageContext value={{ ...screen.workspacePage, feedback, planPrompt }}>
      <div
        style={{ height: viewport.heightPx, ...(phone ? { position: 'relative', top: viewport.topPx } : {}) }}
        className="flex min-h-0 flex-col overflow-hidden bg-stone-50 text-stone-900 [--editor-top:0px] dark:bg-stone-950 dark:text-stone-100"
      >
        {!phone && feedback}
        {(phone || screen.phoneVisited) && <WorkspacePhoneRecap {...values.phoneRecap} />}
        {(!phone || screen.phoneInspection) && <WorkspaceInspection {...values.inspection} form={form} />}
        {notes && (
          <GardenNotes
            key={metadata.id}
            garden={{
              id: metadata.id,
              name: metadata.name,
              targets: screen.targets,
              locationsUnavailable: phone && screen.locationsUnavailable,
              onRetryLocations: screen.refreshPhone,
            }}
            opening={notes}
            display={{ phone }}
            onClose={screen.closeNotes}
            events={{
              onChange: phone ? screen.noteChanged : undefined,
              onChooseGardens: screen.chooseGardens,
            }}
          />
        )}
        <WorkspaceDrafts
          {...values.drafts}
          draftEditor={values.draftEditor}
          correctionEditor={values.correctionEditor}
          form={form}
          planPrompt={planPrompt}
        />
        {(screen.fullOpen || screen.fullVisit) && (
          <WorkspaceFullCalendar {...values.fullCalendar} fullSelection={values.fullSelection} form={form} />
        )}
        {screen.draftVisible && !screen.correction && draft && screen.draftActionsOpen && (
          <DraftActionsSheet {...values.draftActions} draft={draft} />
        )}
        {standalonePlanner && action && draft ? (
          <WorkspaceStandalonePlanner
            {...values.standalonePlanner}
            action={action}
            draft={draft}
            form={form}
            feedback={feedback}
          />
        ) : (
          action && !screen.inline && form
        )}
        {discard && (
          <DiscardSheet
            onDiscard={() => {
              const next = discard.run;
              screen.send({ type: 'discardAnswered' });
              next();
            }}
            onStay={() => screen.send({ type: 'discardAnswered' })}
          />
        )}
      </div>
    </WorkspacePageContext>
  );
}
