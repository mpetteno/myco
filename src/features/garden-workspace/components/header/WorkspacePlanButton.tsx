import { useI18n } from '@/shared/i18n/I18nProvider';

type Props = {
  disabled: boolean;
  onPlan: () => void;
};

export function WorkspacePlanButton({ disabled, onPlan }: Props) {
  const { t } = useI18n();
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onPlan}
      className="inline-flex h-11 min-w-11 shrink-0 cursor-pointer items-center justify-center rounded-lg bg-green-800 px-2 text-sm font-medium whitespace-nowrap text-white hover:bg-green-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green-600 disabled:cursor-not-allowed disabled:opacity-50 sm:px-3 dark:bg-green-500 dark:text-green-950 dark:hover:bg-green-400"
    >
      {t('planning.title')}
    </button>
  );
}
