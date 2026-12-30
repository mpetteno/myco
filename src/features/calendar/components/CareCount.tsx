import { useI18n } from '@/shared/i18n/I18nProvider';

/** «2 cares to do», as a small label that asks for attention on the line of what was planted; nothing for none. */
export function CareCount({ count }: { count: number }) {
  const { t } = useI18n();
  if (count <= 0) return null;
  return (
    <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-900 dark:bg-amber-900 dark:text-amber-100">
      {t('care.count', { count })}
    </span>
  );
}
