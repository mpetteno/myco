import type { CropEditorSave } from '@/features/catalogue/plants/hooks/useCropEditor';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { subduedText } from '@/shared/ui/classNames';
import { ErrorText } from '@/shared/ui/ErrorText';

type Props = {
  save: CropEditorSave;
  dirty: boolean;
  photoBlocked: boolean;
  onDiscard: () => void;
};

export function CropEditorFooter({ save, dirty, photoBlocked, onDiscard }: Props) {
  const { t } = useI18n();
  const { pending, unread, error, message } = save;
  return (
    <div className="sticky bottom-0 z-10 -mx-1 space-y-2 rounded-xl border border-stone-200 bg-white p-3 shadow-lg dark:border-stone-700 dark:bg-stone-900">
      {unread && !pending && (
        <Button type="button" variant="secondary" onClick={save.refresh}>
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
            <Button
              type="button"
              variant="link"
              disabled={pending || unread}
              className={subduedText}
              onClick={onDiscard}
            >
              {t('catalogue.discardChanges')}
            </Button>
          )}
          <div className="w-36">
            <Button type="submit" disabled={!dirty || pending || unread || photoBlocked}>
              {t('catalogue.saveAll')}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
