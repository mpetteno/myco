import type { ReactNode } from 'react';

import { rowStatus } from '@/features/catalogue/plants/utils/cropEditor';
import type { CropDraft, EditorRow } from '@/features/catalogue/plants/utils/cropEditor';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { dangerText } from '@/shared/ui/classNames';
import { Disclosure } from '@/shared/ui/Disclosure';

type Props = {
  row: EditorRow;
  label: string;
  /** What the closed line says under the label. */
  summary?: ReactNode;
  /** The draft as loaded, which tells an inherited row that was changed; a family's form has none. */
  initialDraft?: CropDraft;
  disabled: boolean;
  /** Takes the row away; absent for one the entry inherits. */
  onRemove?: () => void;
  children: ReactNode;
};

/**
 * One care rule or calendar activity of a form: closed, its name; opened, its fields and the way
 * to remove it. One just added starts open.
 */
export function EditorRowDisclosure({ row, label, summary, initialDraft, disabled, onRemove, children }: Props) {
  const { t } = useI18n();
  const overridden = !!initialDraft && rowStatus(row, initialDraft) === 'overridden';
  return (
    <Disclosure
      title={
        <>
          {label}
          {row.inherited && (
            <span className="ml-2 rounded-full bg-stone-100 px-2 py-1 text-xs font-normal text-stone-600 dark:bg-stone-800 dark:text-stone-300">
              {t(overridden ? 'catalogue.unsavedOverride' : 'catalogue.inherited')}
            </span>
          )}
        </>
      }
      description={summary}
      open={!row.original && !row.source}
    >
      {children}
      {onRemove && (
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
    </Disclosure>
  );
}
