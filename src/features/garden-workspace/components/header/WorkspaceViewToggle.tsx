import { useI18n } from '@/shared/i18n/I18nProvider';
import { gardenWorkspaceViews } from '@/shared/navigation/address';
import type { GardenWorkspaceView } from '@/shared/navigation/address';

type Props = {
  view: GardenWorkspaceView;
  disabled: boolean;
  onView: (view: GardenWorkspaceView) => void;
};

const viewLabels = { layout: 'seedbed.layout', seedbed: 'seedbed.title' } as const satisfies Record<
  GardenWorkspaceView,
  string
>;

export function WorkspaceViewToggle({ view, disabled, onView }: Props) {
  const { t } = useI18n();
  return (
    <div
      role="group"
      aria-label={t('seedbed.views')}
      className="inline-flex shrink-0 items-center gap-0.5 rounded-xl border border-stone-200 bg-stone-50 p-0.5 whitespace-nowrap max-[360px]:p-px dark:border-stone-700 dark:bg-stone-950"
    >
      {gardenWorkspaceViews.map((value) => (
        <button
          key={value}
          type="button"
          disabled={disabled}
          aria-pressed={view === value}
          onClick={() => onView(value)}
          className="min-h-11 min-w-11 cursor-pointer rounded-lg px-1.5 text-xs font-medium text-stone-700 hover:bg-stone-100 focus-visible:outline-2 focus-visible:outline-green-600 disabled:opacity-50 aria-pressed:bg-green-800 aria-pressed:text-white max-[360px]:px-1 max-[360px]:text-[11px] sm:px-3 sm:text-sm dark:text-stone-200 dark:hover:bg-stone-800 dark:aria-pressed:bg-green-500 dark:aria-pressed:text-green-950"
        >
          {t(viewLabels[value])}
        </button>
      ))}
    </div>
  );
}
