import type { WorkspaceNotices } from '@/features/garden-workspace/types/workspaceHeader';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';

type Props = { notices: WorkspaceNotices };

/** The workspace's error, with a button that reads everything again; nothing while there is none. */
export function WorkspaceError({ notices }: Props) {
  const { t } = useI18n();
  if (!notices.error) return null;
  return (
    <div
      role="alert"
      className="flex shrink-0 items-center gap-2 bg-red-50 px-3 py-2 text-sm text-red-800 dark:bg-red-950 dark:text-red-200"
    >
      <span className="min-w-0 flex-1 break-words">{notices.error}</span>
      <Button variant="link" disabled={notices.refreshing} onClick={notices.retry}>
        {t('timeline.refresh')}
      </Button>
    </div>
  );
}
