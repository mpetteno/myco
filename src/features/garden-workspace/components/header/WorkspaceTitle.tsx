import { useI18n } from '@/shared/i18n/I18nProvider';
import { Chevron } from '@/shared/ui/Chevron';

type Props = {
  title: string;
  subtitle?: string;
  disabled: boolean;
  /** Turns the name into a button that opens the list of gardens. */
  onName?: () => void;
};

export function WorkspaceTitle({ title, subtitle, disabled, onName }: Props) {
  const { t } = useI18n();
  const name = (
    <span className="min-w-0">
      <span title={title} className="block truncate text-sm leading-5 font-semibold sm:text-base sm:leading-6">
        {title}
      </span>
      {subtitle && (
        <span title={subtitle} className="block truncate text-xs leading-4 text-stone-600 dark:text-stone-400">
          {subtitle}
        </span>
      )}
    </span>
  );
  if (!onName) return name;
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onName}
      title={title}
      aria-label={t('editor.chooseGarden', { name: title })}
      aria-haspopup="dialog"
      className="flex min-h-11 max-w-full cursor-pointer items-center gap-1 rounded-lg px-1 text-left hover:bg-stone-100 focus-visible:outline-2 focus-visible:outline-green-600 max-[359px]:min-w-11 max-[359px]:justify-center max-[359px]:px-0 dark:hover:bg-stone-800"
    >
      <span className="min-w-0 max-[359px]:hidden">{name}</span>
      <svg
        aria-hidden="true"
        className="hidden shrink-0 max-[359px]:block"
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <rect x="3" y="4" width="18" height="16" rx="2" />
        <path d="M8 8v8m4-8v8m4-8v8" />
      </svg>
      <Chevron size={12} />
    </button>
  );
}
