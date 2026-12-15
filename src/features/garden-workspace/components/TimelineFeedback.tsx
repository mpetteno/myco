import { useI18n } from '@/shared/i18n/I18nProvider';

type Props = { message: string; refreshing: boolean; onRefresh: () => void };

/** An error of the workspace, with a button that reads everything again. */
export function TimelineFeedback({ message, refreshing, onRefresh }: Props) {
  const { t } = useI18n();
  return (
    <div
      role="alert"
      className="flex shrink-0 items-center gap-2 bg-red-50 px-3 py-2 text-sm text-red-800 dark:bg-red-950 dark:text-red-200"
    >
      <span className="min-w-0 flex-1 break-words">{message}</span>
      <button
        type="button"
        className="min-h-11 shrink-0 cursor-pointer px-2 underline"
        disabled={refreshing}
        onClick={onRefresh}
      >
        {t('timeline.refresh')}
      </button>
    </div>
  );
}
