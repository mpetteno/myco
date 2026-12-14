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
  const form = action && <WorkspaceActionForm screen={screen} />;
  const feedback = feedbackMessage ? (
    <TimelineFeedback
      message={feedbackMessage}
      refreshing={screen.refreshing}
      onRefresh={() => {
        screen.setError('');
        void screen.refresh({ inspectCurrentLayout: screen.viewingCurrentLayout });
      }}
    />
  ) : null;
  const planPrompt = screen.requestedPlan && <PlanDraftPrompt onCancel={() => screen.setRequestedPlan(undefined)} />;

  return (
    <WorkspacePageContext value={{ ...screen.workspacePage, feedback, planPrompt }}>
      <div
        style={{ height: viewport.heightPx, ...(phone ? { position: 'relative', top: viewport.topPx } : {}) }}
        className="flex min-h-0 flex-col overflow-hidden bg-stone-50 text-stone-900 [--editor-top:0px] dark:bg-stone-950 dark:text-stone-100"
      >
        {!phone && feedback}
        {(phone || screen.phoneVisited) && <WorkspacePhoneRecap screen={screen} />}
        {(!phone || screen.phoneInspection) && <WorkspaceInspection screen={screen} form={form} />}
        {notes && (
          <GardenNotes
            key={metadata.id}
            gardenId={metadata.id}
            gardenName={metadata.name}
            target={notes.target}
            defaultTarget={notes.defaultTarget}
            startInForm={notes.startInForm}
            backLabel={notes.backLabel}
            targets={screen.targets}
            phone={phone}
            locationsUnavailable={phone && screen.locationsUnavailable}
            onRetryLocations={screen.refreshPhone}
            onChange={phone ? () => screen.setExternalNoteRevision((value) => value + 1) : undefined}
            onClose={() => screen.setNotes(undefined)}
            onChooseGardens={screen.chooseGardens}
          />
        )}
        <WorkspaceDrafts screen={screen} form={form} planPrompt={planPrompt} />
        {(screen.fullOpen || screen.fullVisit) && <WorkspaceFullCalendar screen={screen} form={form} />}
        {screen.draftVisible && !screen.correction && draft && screen.draftActionsOpen && (
          <DraftActionsSheet screen={screen} draft={draft} />
        )}
        {standalonePlanner && action && draft ? (
          <WorkspaceStandalonePlanner screen={screen} action={action} draft={draft} form={form} feedback={feedback} />
        ) : (
          action && !screen.inline && form
        )}
        {discard && (
          <DiscardSheet
            onDiscard={() => {
              const next = discard.run;
              screen.setDiscard(undefined);
              next();
            }}
            onStay={() => screen.setDiscard(undefined)}
          />
        )}
      </div>
    </WorkspacePageContext>
  );
}
