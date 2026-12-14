import { useI18n } from '@/shared/i18n/I18nProvider';

/** Asks for the draft to plan in, after planning was requested with no draft open. */
export function PlanDraftPrompt({ onCancel }: { onCancel: () => void }) {
  const { t } = useI18n();
  return (
    <div className="flex shrink-0 items-center gap-2 bg-amber-50 px-3 text-sm dark:bg-amber-950">
      <p className="min-w-0 flex-1 break-words">{t('workspace.choosePlanDraft')}</p>
      <button type="button" className="min-h-11 cursor-pointer px-2 underline" onClick={onCancel}>
        {t('timeline.cancel')}
      </button>
    </div>
  );
}
