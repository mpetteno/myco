import { useI18n } from '@/shared/i18n/I18nProvider';

type Props = {
  disabled: boolean;
  onDraftActions?: () => void;
  onChooseDraft?: () => void;
};

export function WorkspaceDraftButtons({ disabled, onDraftActions, onChooseDraft }: Props) {
  const { t } = useI18n();
  const draftControls = [
    { label: 'workspace.draftActions', onClick: onDraftActions },
    { label: 'workspace.chooseDraft', onClick: onChooseDraft },
  ] as const;
  return draftControls.map(
    ({ label, onClick }) =>
      onClick && (
        <button
          key={label}
          type="button"
          disabled={disabled}
          onClick={onClick}
          aria-haspopup={label === 'workspace.chooseDraft' ? undefined : 'dialog'}
          className="inline-flex h-11 min-w-11 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-stone-200 px-2 text-sm font-medium whitespace-nowrap hover:bg-stone-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green-600 disabled:cursor-not-allowed disabled:opacity-50 sm:px-3 dark:border-stone-700 dark:hover:bg-stone-800"
        >
          {t(label)}
        </button>
      ),
  );
}
