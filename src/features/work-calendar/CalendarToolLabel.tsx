import { useI18n } from '../../shared/i18n/I18nProvider';

export function CalendarToolLabel() {
  const { t } = useI18n();
  return <>
    <svg aria-hidden="true" className="mx-auto min-[380px]:hidden" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="5" width="18" height="16" rx="2" /><path d="M7 3v4m10-4v4M3 10h18" />
    </svg>
    <span className="hidden min-[380px]:inline">{t('editor.calendar')}</span>
  </>;
}
