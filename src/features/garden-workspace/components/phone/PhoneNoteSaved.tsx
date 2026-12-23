import { useI18n } from '@/shared/i18n/I18nProvider';

/** Says that a note was saved. The line stays in the page while there is nothing to say. */
export function PhoneNoteSaved({ saved }: { saved: boolean }) {
  const { t } = useI18n();
  return (
    <p role="status" className="text-sm font-medium text-green-800 empty:sr-only dark:text-green-400">
      {saved && t('phone.noteSaved')}
    </p>
  );
}
