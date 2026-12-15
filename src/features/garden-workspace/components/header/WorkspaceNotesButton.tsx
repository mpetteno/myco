import { useI18n } from '@/shared/i18n/I18nProvider';

type Props = {
  disabled: boolean;
  onNotes: () => void;
};

export function WorkspaceNotesButton({ disabled, onNotes }: Props) {
  const { t } = useI18n();
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onNotes}
      className="min-h-11 shrink-0 cursor-pointer rounded-lg border border-stone-200 px-2 text-sm font-medium hover:bg-stone-100 focus-visible:outline-2 focus-visible:outline-green-600 disabled:opacity-50 dark:border-stone-700 dark:hover:bg-stone-800"
    >
      {t('notes.title')}
    </button>
  );
}
