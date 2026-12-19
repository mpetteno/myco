import type { GardenDraft } from '@/domain/activities/gardenTimeline';
import { DraftActions } from '@/features/drafts/components/DraftActions';
import type { DraftActionsScreen } from '@/features/garden-workspace/types/draftScreens';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Sheet } from '@/shared/ui/Sheet';

type Props = DraftActionsScreen & { draft: GardenDraft };

/** On a phone: the actions on the open draft, in a sheet that closes when one is chosen. */
export function DraftActionsSheet({ data, commands, draft }: Props) {
  const { t } = useI18n();
  function choose(operation: () => void) {
    commands.close();
    operation();
  }
  return (
    <Sheet title={t('workspace.draftActions')} onClose={commands.close}>
      <DraftActions
        stacked
        busy={data.busy}
        onDuplicate={() => choose(commands.duplicate)}
        onRename={() => choose(() => commands.begin('rename'))}
        onRecord={() => choose(() => commands.begin('done'))}
        onRemove={() => choose(() => commands.begin('remove'))}
        onCloseDraft={data.closableIds.has(draft.id) ? () => choose(() => commands.setClosed(draft, true)) : undefined}
      />
    </Sheet>
  );
}
