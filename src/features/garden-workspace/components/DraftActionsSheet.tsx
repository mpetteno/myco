import type { GardenDraft } from '@/domain/activities/gardenTimeline';
import { DraftActions } from '@/features/drafts/components/DraftActions';
import type { WorkspaceScreen } from '@/features/garden-workspace/hooks/useWorkspaceController';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Sheet } from '@/shared/ui/Sheet';

type Props = { screen: WorkspaceScreen; draft: GardenDraft };

/** On a phone: the actions on the open draft, in a sheet that closes when one is chosen. */
export function DraftActionsSheet({ screen, draft }: Props) {
  const { t } = useI18n();
  function choose(operation: () => void) {
    screen.send({ type: 'draftActionsClosed' });
    operation();
  }
  return (
    <Sheet title={t('workspace.draftActions')} onClose={() => screen.send({ type: 'draftActionsClosed' })}>
      <DraftActions
        stacked
        busy={screen.busy}
        onDuplicate={() => choose(() => screen.beginCopy(undefined, { duplicate: true }))}
        onRename={() => choose(() => screen.beginDraft('rename'))}
        onRecord={() => choose(() => screen.beginDraft('done'))}
        onRemove={() => choose(() => screen.beginDraft('remove'))}
        onCloseDraft={
          screen.closableDraftIds.has(draft.id) ? () => choose(() => screen.changeDraftClosed(draft, true)) : undefined
        }
      />
    </Sheet>
  );
}
