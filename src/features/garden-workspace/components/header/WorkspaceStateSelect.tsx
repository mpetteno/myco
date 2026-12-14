import type { GardenWorkspacePage } from '@/features/gardens/utils/workspaceSession';
import { useI18n } from '@/shared/i18n/I18nProvider';

import { HeaderChevron } from './HeaderChevron';

type Props = {
  page: GardenWorkspacePage;
  disabled: boolean;
  onChange: (page: GardenWorkspacePage) => void;
};

export function WorkspaceStateSelect({ page, disabled, onChange }: Props) {
  const { t } = useI18n();
  const actualState = t('workspace.actualState');
  const drafts = t('workspace.drafts');
  return (
    <label className="relative inline-flex min-h-11 shrink-0 items-center gap-0.5 rounded-lg border border-stone-200 bg-stone-50 px-1.5 text-xs font-medium whitespace-nowrap text-stone-800 focus-within:outline-2 focus-within:outline-offset-1 focus-within:outline-green-600 hover:border-stone-400 has-disabled:opacity-50 max-[359px]:px-1 max-[359px]:text-[11px] sm:gap-1 sm:px-2 sm:text-sm dark:border-stone-700 dark:bg-stone-950 dark:text-stone-100 dark:hover:border-stone-500">
      <span aria-hidden="true">{page === 'inspect' ? actualState : drafts}</span>
      <HeaderChevron />
      <select
        aria-label={t('workspace.pages')}
        value={page}
        disabled={disabled}
        className="absolute inset-0 h-full w-full cursor-pointer opacity-0 disabled:cursor-default"
        onChange={(event) => onChange(event.target.value === 'drafts' ? 'drafts' : 'inspect')}
      >
        <option value="inspect">{actualState}</option>
        <option value="drafts">{drafts}</option>
      </select>
    </label>
  );
}
