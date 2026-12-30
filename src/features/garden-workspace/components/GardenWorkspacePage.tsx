import { useContext } from 'react';

import { useWorkspaceController } from '@/features/garden-workspace/hooks/useWorkspaceController';
import type { WorkspaceProps } from '@/features/garden-workspace/types/workspaceTypes';
import { screenTitle } from '@/features/garden-workspace/utils/screenTitle';
import { GardenNotes } from '@/features/notes/components/GardenNotes';
import { WorkSaveScope } from '@/features/records/hooks/workSaveScope';
import { useVisualViewport } from '@/shared/hooks/useVisualViewport';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { useBackStep } from '@/shared/navigation/AddressProvider';
import { backLevels } from '@/shared/navigation/backSteps';
import { BackStepsScope } from '@/shared/navigation/BackStepsScope';
import { CalendarOpenerScope } from '@/shared/navigation/CalendarOpenerScope';
import { useTabTitle } from '@/shared/navigation/useTabTitle';
import { ConfirmSheet } from '@/shared/ui/ConfirmSheet';

import { DraftActionsSheet } from './DraftActionsSheet';
import { WorkspacePhoneRecap } from './phone/WorkspacePhoneRecap';
import { WorkspaceActualState } from './screens/WorkspaceActualState';
import { WorkspaceDraftPlan } from './screens/WorkspaceDraftPlan';
import { WorkspaceDrafts } from './screens/WorkspaceDrafts';
import { WorkspaceFullCalendar } from './screens/WorkspaceFullCalendar';
import { TodaysWork } from './TodaysWork';
import { WorkspaceActionForm } from './WorkspaceActionForm';
import { WorkspaceError } from './WorkspaceError';

type DiscardProps = {
  /** Runs once the changes have been given up. */
  onDiscard: () => void;
  onStay: () => void;
};

/** The workspace of one garden: Actual state, Drafts, the notes and the full calendar. */
export function GardenWorkspacePage(props: WorkspaceProps) {
  const { t } = useI18n();
  const { page, screens, header } = useWorkspaceController(props);
  const viewport = useVisualViewport();
  const { model, shown, data, commands } = page;
  const { phoneLayout } = shown;
  const { action, discard } = model;
  const { draft, notes, garden } = data;
  useTabTitle(screenTitle(page, t), garden.name);
  const stepsCount = useContext(BackStepsScope);
  // The draft or the map under the planner or the notes stays open under them for the phone's Back.
  const covered = (!!notes || shown.draftPlanVisible) && !data.fullCalendarOpen;
  const leftOpen = model.page === 'drafts' || !!model.phoneFocus;
  useBackStep(backLevels.covered, covered && leftOpen ? { onClick: () => {} } : undefined);
  const form = action && <WorkspaceActionForm {...screens.actionForm} />;

  return (
    <CalendarOpenerScope value={commands.openCalendar}>
      <WorkSaveScope value={commands.saveWork}>
        <TodaysWork
          entries={data.entries}
          work={data.work}
          care={data.care}
          offered={!phoneLayout}
          onOpen={commands.openWorkEntry}
        >
          <div
            style={{ height: viewport.heightPx, ...(phoneLayout ? { position: 'relative', top: viewport.topPx } : {}) }}
            className="flex min-h-0 flex-col overflow-hidden bg-stone-50 text-stone-900 [--editor-top:0px] dark:bg-stone-950 dark:text-stone-100"
          >
            {!phoneLayout && <WorkspaceError notices={header.notices} />}
            {(phoneLayout || data.phoneVisited) && (
              <BackStepsScope value={stepsCount && !data.fullCalendarOpen}>
                <WorkspacePhoneRecap {...screens.phoneRecap} />
              </BackStepsScope>
            )}
            {(!phoneLayout || model.phoneFocus) && (
              <WorkspaceActualState {...screens.actualState} header={header} form={form} />
            )}
            {notes && (
              <GardenNotes
                key={garden.id}
                garden={data.notesGarden}
                opening={notes}
                onClose={commands.closeNotes}
                onChooseGardens={commands.chooseGardens}
              />
            )}
            <WorkspaceDrafts
              {...screens.drafts}
              header={header}
              draftEditor={screens.draftEditor}
              correctionEditor={screens.correctionEditor}
              form={form}
            />
            {(data.fullCalendarOpen || data.fullCalendarVisited) && (
              <WorkspaceFullCalendar
                {...screens.fullCalendar}
                fullCalendarSelection={screens.fullCalendarSelection}
                form={form}
              />
            )}
            {shown.draftVisible && !data.correction && draft && model.draftActionsOpen && (
              <DraftActionsSheet {...screens.draftActions} draft={draft} />
            )}
            {shown.draftPlanVisible && action && draft ? (
              <WorkspaceDraftPlan
                {...screens.draftPlanVisible}
                action={action}
                draft={draft}
                form={form}
                notices={header.notices}
              />
            ) : (
              action && !shown.inlineDialogSurface && form
            )}
            {discard && <DiscardSheet onDiscard={commands.discard} onStay={commands.stay} />}
          </div>
        </TodaysWork>
      </WorkSaveScope>
    </CalendarOpenerScope>
  );
}

// Asks whether to give up the changes of a correction.
function DiscardSheet({ onDiscard, onStay }: DiscardProps) {
  const { t } = useI18n();
  return (
    <ConfirmSheet
      title={t('workspace.discardTitle')}
      actionLabel={t('workspace.discard')}
      cancelLabel={t('workspace.keepEditing')}
      onConfirm={async () => onDiscard()}
      onCancel={onStay}
    >
      <p>{t('workspace.discardHelp')}</p>
    </ConfirmSheet>
  );
}
