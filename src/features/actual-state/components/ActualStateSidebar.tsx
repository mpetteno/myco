import type { ActualStateControls } from '@/features/actual-state/types/actualStatePage';
import { useI18n } from '@/shared/i18n/I18nProvider';

type Props = { controls: ActualStateControls; seedbed: boolean };

/** The narrow sidebar holding the add buttons, where no canvas navigation holds them. */
export function ActualStateSidebar({ controls, seedbed }: Props) {
  const { t } = useI18n();
  if (!controls.note && !controls.composter) return null;
  return (
    <aside
      data-canvas-sidebar={seedbed ? 'seedbed' : 'garden'}
      aria-label={t(seedbed ? 'seedbed.title' : 'editor.gardenView')}
      className="flex shrink-0 flex-col justify-center border-r border-stone-200 bg-white p-1 dark:border-stone-800 dark:bg-stone-900"
    >
      {controls.note}
      {controls.composter}
    </aside>
  );
}
