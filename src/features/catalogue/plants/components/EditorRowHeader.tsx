import type { CropDraft, EditorRow } from '@/features/catalogue/plants/utils/cropEditor';
import { useI18n } from '@/shared/i18n/I18nProvider';

type Props = {
  row: EditorRow;
  label: string;
  initial: CropDraft;
  /** Whether the row can be removed: the person is an administrator and the row is the entry's own. */
  removable: boolean;
  disabled: boolean;
  onRemove: () => void;
};

export function EditorRowHeader({ row, label, initial, removable, disabled, onRemove }: Props) {
  const { t } = useI18n();
  const before = initial.rows.find((item) => item.key === row.key);
  const changed =
    row.inherited &&
    before &&
    (JSON.stringify(row.values) !== JSON.stringify(before.values) ||
      JSON.stringify(row.windows) !== JSON.stringify(before.windows));
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <span className="text-sm font-medium">
        {label}
        {row.inherited && (
          <span className="ml-2 rounded-full bg-stone-100 px-2 py-1 text-xs font-normal text-stone-600 dark:bg-stone-800 dark:text-stone-300">
            {t(changed ? 'catalogue.unsavedOverride' : 'catalogue.inherited')}
          </span>
        )}
      </span>
      {removable && (
        <button
          type="button"
          disabled={disabled}
          aria-label={t('catalogue.removeNamed', { name: label })}
          className="min-h-10 cursor-pointer text-sm text-red-700 underline dark:text-red-400"
          onClick={onRemove}
        >
          {t('catalogue.remove')}
        </button>
      )}
    </div>
  );
}
