import { useWorkspaceController } from '@/features/garden-workspace/hooks/useWorkspaceController';
import type { WorkspaceProps } from '@/features/garden-workspace/types/workspaceTypes';
import { GardenNotes } from '@/features/notes/components/GardenNotes';
import { useVisualViewport } from '@/shared/hooks/useVisualViewport';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { CalendarOpenerScope } from '@/shared/navigation/CalendarOpenerScope';
import { Button } from '@/shared/ui/Button';
import { Sheet } from '@/shared/ui/Sheet';

import { DraftActionsSheet } from './DraftActionsSheet';
import { WorkspacePhoneRecap } from './phone/WorkspacePhoneRecap';
import { WorkspaceDrafts } from './screens/WorkspaceDrafts';
import { WorkspaceFullCalendar } from './screens/WorkspaceFullCalendar';
import { WorkspaceInspection } from './screens/WorkspaceInspection';
import { WorkspaceStandalonePlanner } from './screens/WorkspaceStandalonePlanner';
import { WorkspaceActionForm } from './WorkspaceActionForm';
import { WorkspaceError } from './WorkspaceError';

type DiscardProps = {
  /** Runs once the changes have been given up. */
  onDiscard: () => void;
  onStay: () => void;
};

/** The workspace of one garden: Actual state, Drafts, the notes and the full calendar. */
export function GardenTimelinePage(props: WorkspaceProps) {
  const { page, screens, header } = useWorkspaceController(props);
  const viewport = useVisualViewport();
  const { model, shown, data, commands } = page;
  const { phone } = shown;
  const { action, discard } = model;
  const { draft, notes, garden } = data;
  const form = action && <WorkspaceActionForm {...screens.actionForm} />;

  return (
    <CalendarOpenerScope value={commands.openCalendar}>
      <div
        style={{ height: viewport.heightPx, ...(phone ? { position: 'relative', top: viewport.topPx } : {}) }}
        className="flex min-h-0 flex-col overflow-hidden bg-stone-50 text-stone-900 [--editor-top:0px] dark:bg-stone-950 dark:text-stone-100"
      >
        {!phone && <WorkspaceError notices={header.notices} />}
        {(phone || data.phoneVisited) && <WorkspacePhoneRecap {...screens.phoneRecap} />}
        {(!phone || model.phoneInspection) && (
          <WorkspaceInspection {...screens.inspection} header={header} form={form} />
        )}
        {notes && (
          <GardenNotes
            key={garden.id}
            garden={{
              id: garden.id,
              name: garden.name,
              targets: data.targets,
              locationsUnavailable: phone && data.locationsUnavailable,
              onRetryLocations: commands.retryLocations,
            }}
            opening={notes}
            display={{ phone }}
            onClose={commands.closeNotes}
            events={{
              onChange: phone ? commands.noteChanged : undefined,
              onChooseGardens: commands.chooseGardens,
            }}
          />
        )}
        <WorkspaceDrafts
          {...screens.drafts}
          header={header}
          draftEditor={screens.draftEditor}
          correctionEditor={screens.correctionEditor}
          form={form}
        />
        {(data.fullOpen || data.fullVisit) && (
          <WorkspaceFullCalendar {...screens.fullCalendar} fullSelection={screens.fullSelection} form={form} />
        )}
        {shown.draftVisible && !data.correction && draft && model.draftActionsOpen && (
          <DraftActionsSheet {...screens.draftActions} draft={draft} />
        )}
        {shown.standalonePlanner && action && draft ? (
          <WorkspaceStandalonePlanner
            {...screens.standalonePlanner}
            action={action}
            draft={draft}
            form={form}
            notices={header.notices}
          />
        ) : (
          action && !shown.inline && form
        )}
        {discard && <DiscardSheet onDiscard={commands.discard} onStay={commands.stay} />}
      </div>
    </CalendarOpenerScope>
  );
}

// Asks whether to give up the changes of a correction.
function DiscardSheet({ onDiscard, onStay }: DiscardProps) {
  const { t } = useI18n();
  return (
    <Sheet title={t('timeline.discardTitle')} onClose={onStay}>
      <div className="space-y-3">
        <p>{t('timeline.discardHelp')}</p>
        <Button variant="danger" onClick={onDiscard}>
          {t('timeline.discard')}
        </Button>
        <Button variant="secondary" onClick={onStay}>
          {t('timeline.stay')}
        </Button>
      </div>
    </Sheet>
  );
}
