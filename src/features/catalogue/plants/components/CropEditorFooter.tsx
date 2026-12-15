import type { CropSave } from '@/features/catalogue/plants/hooks/useCropSave';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { subduedText } from '@/shared/ui/classNames';
import { ErrorText } from '@/shared/ui/ErrorText';

type Props = {
  save: CropSave;
  dirty: boolean;
  photoBlocked: boolean;
  onDiscard: () => void;
};

export function CropEditorFooter({ save, dirty, photoBlocked, onDiscard }: Props) {
  const { t } = useI18n();
  const { pending, needsRefresh, error, message } = save;
  return (
    <div className="sticky bottom-0 z-10 -mx-1 space-y-2 rounded-xl border border-stone-200 bg-white p-3 shadow-lg dark:border-stone-700 dark:bg-stone-900">
      {needsRefresh && !pending && (
        <Button type="button" variant="secondary" onClick={save.reloadSaved}>
          {t('translation.refreshSaved')}
        </Button>
      )}
      {error && <ErrorText role="alert">{error}</ErrorText>}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p role="status" className={`text-sm ${subduedText}`}>
          {pending ? t('catalogue.savingAll') : message || (dirty ? t('catalogue.unsaved') : t('catalogue.noChanges'))}
        </p>
        <div className="flex gap-2">
          {dirty && (
            <button
              type="button"
              disabled={pending || needsRefresh}
              className="min-h-11 cursor-pointer px-2 text-sm text-stone-600 underline dark:text-stone-300"
              onClick={onDiscard}
            >
              {t('catalogue.discardChanges')}
            </button>
          )}
          <div className="w-36">
            <Button type="submit" disabled={!dirty || pending || needsRefresh || photoBlocked}>
              {t('catalogue.saveAll')}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
