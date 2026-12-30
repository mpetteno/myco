import type { ReactNode } from 'react';

import { useI18n } from '@/shared/i18n/I18nProvider';
import { bottomBar } from '@/shared/ui/classNames';

type GardenToolbarProps = {
  /** The step of the workflow the editor is opened for, and the one beside it. */
  primary?: ReactNode;
  secondary?: ReactNode;
  disabled?: boolean;
  /** The garden's tools, each in a box of its own. */
  children: ReactNode;
};

/** The bar under the garden editor: the workflow's buttons, when it has one, over the garden's tools. */
export function GardenToolbar({ primary, secondary, disabled = false, children }: GardenToolbarProps) {
  const { t } = useI18n();
  return (
    <footer inert={disabled} className={bottomBar}>
      <div className="mx-auto max-w-7xl space-y-2">
        {primary && (
          <div className="grid grid-cols-2 gap-1 sm:gap-2">
            {primary}
            {secondary}
          </div>
        )}
        <nav
          aria-label={t('editor.gardenTools')}
          className="flex flex-wrap gap-1 sm:gap-2 [&_button]:h-full [&_button]:px-1 [&_button]:py-1 [&_button]:text-xs [&_button]:leading-tight [&_button]:wrap-break-word max-[379px]:[&_button]:px-0.5 max-[379px]:[&_button]:text-[11px] sm:[&_button]:px-3 sm:[&_button]:text-sm"
        >
          {children}
        </nav>
      </div>
    </footer>
  );
}
