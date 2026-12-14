import { useI18n } from '@/shared/i18n/I18nProvider';

export function PhoneNoteSaved() {
  const { t } = useI18n();
  return (
    <p role="status" className="text-sm font-medium text-green-800 dark:text-green-400">
      {t('phone.noteSaved')}
    </p>
  );
}
