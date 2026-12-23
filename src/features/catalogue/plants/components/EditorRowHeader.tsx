import { rowStatus } from '@/features/catalogue/plants/utils/cropEditor';
import type { CropDraft, EditorRow } from '@/features/catalogue/plants/utils/cropEditor';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { dangerText } from '@/shared/ui/classNames';

type Props = {
  row: EditorRow;
  label: string;
  initialDraft: CropDraft;
  /** Whether the row can be removed: the person is an administrator and the row is the entry's own. */
  removable: boolean;
  disabled: boolean;
  onRemove: () => void;
};

export function EditorRowHeader({ row, label, initialDraft, removable, disabled, onRemove }: Props) {
  const { t } = useI18n();
  const overridden = rowStatus(row, initialDraft) === 'overridden';
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <span className="text-sm font-medium">
        {label}
        {row.inherited && (
          <span className="ml-2 rounded-full bg-stone-100 px-2 py-1 text-xs font-normal text-stone-600 dark:bg-stone-800 dark:text-stone-300">
            {t(overridden ? 'catalogue.unsavedOverride' : 'catalogue.inherited')}
          </span>
        )}
      </span>
      {removable && (
        <Button
          type="button"
          variant="link"
          disabled={disabled}
          aria-label={t('catalogue.removeNamed', { name: label })}
          className={dangerText}
          onClick={onRemove}
        >
          {t('catalogue.remove')}
        </Button>
      )}
    </div>
  );
}
