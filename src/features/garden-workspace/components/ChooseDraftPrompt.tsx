import type { WorkspaceNotices } from '@/features/garden-workspace/types/workspaceHeader';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';

type Props = { notices: WorkspaceNotices };

/** Asks for the draft to plan in, after planning was asked for with no draft open; nothing otherwise. */
export function ChooseDraftPrompt({ notices }: Props) {
  const { t } = useI18n();
  if (!notices.planRequested) return null;
  return (
    <div className="flex shrink-0 items-center gap-2 bg-amber-50 px-3 text-sm dark:bg-amber-950">
      <p className="min-w-0 flex-1 break-words">{t('workspace.choosePlanDraft')}</p>
      <Button variant="link" onClick={notices.cancelPlanPrompt}>
        {t('timeline.cancel')}
      </Button>
    </div>
  );
}
