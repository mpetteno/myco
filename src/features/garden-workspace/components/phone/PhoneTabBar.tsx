import type { PhoneTab } from '@/features/garden-workspace/types/phoneWorkspace';
import { phoneTabLabels, phoneTabs } from '@/features/garden-workspace/utils/phoneTabs';
import { useI18n } from '@/shared/i18n/I18nProvider';

type Props = {
  tab: PhoneTab;
  onTab: (tab: PhoneTab) => void;
};

export function PhoneTabBar({ tab, onTab }: Props) {
  const { t } = useI18n();
  return (
    <nav
      aria-label={t('menu.navigation')}
      className="shrink-0 border-t border-stone-200 bg-white px-2 pt-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))] dark:border-stone-800 dark:bg-stone-900"
    >
      <div className="mx-auto grid max-w-xl grid-cols-[repeat(3,minmax(min-content,1fr))] gap-1">
        {phoneTabs.map((item) => (
          <button
            key={item}
            type="button"
            aria-current={tab === item ? 'page' : undefined}
            className="min-h-11 min-w-0 cursor-pointer rounded-lg px-1 py-1 text-sm font-medium break-words focus-visible:outline-2 focus-visible:outline-green-700 aria-[current=page]:bg-green-100 aria-[current=page]:font-semibold aria-[current=page]:text-green-950 dark:focus-visible:outline-green-400 dark:aria-[current=page]:bg-green-950 dark:aria-[current=page]:text-green-200"
            onClick={() => onTab(item)}
          >
            {t(phoneTabLabels[item])}
          </button>
        ))}
      </div>
    </nav>
  );
}
