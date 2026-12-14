import { useEffect, useId, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';

import { isTranslatableCatalogueField } from '@/domain/catalogue/catalogueTranslation';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { FieldScope } from '@/shared/ui/FieldScope';

import { CatalogueLanguageDialog } from './CatalogueLanguageDialog';
import { useCatalogueText } from './CatalogueTranslationsProvider';

export type CatalogueLanguageTarget = {
  entity: string;
  current?: { id: string; version: number };
  field: string;
  label: string;
  sourceValue: string;
  disabled?: boolean;
  readOnly?: boolean;
};

export function CatalogueLanguageField({
  children,
  className = '',
  showPreview = false,
  ...target
}: CatalogueLanguageTarget & {
  children: ReactNode;
  className?: string;
  showPreview?: boolean;
}) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  if (!isTranslatableCatalogueField(target.entity, target.field)) return children;
  const preview =
    target.current && (!target.readOnly || showPreview)
      ? display.field(target.entity, target.current.id, target.field, target.sourceValue)
      : target.sourceValue;
  return (
    <div className={`min-w-0 ${className}`}>
      <div className="flex min-w-0 items-end gap-2">
        <div className="min-w-0 flex-1">{children}</div>
        <CatalogueLanguageButton {...target} />
      </div>
      {preview !== target.sourceValue && (
        <p className="mt-1 text-sm break-words whitespace-pre-wrap text-stone-600 dark:text-stone-400" lang={locale}>
          {preview ? t('translation.sessionPreview', { value: preview }) : t('translation.sessionPreviewEmpty')}
        </p>
      )}
    </div>
  );
}

export function CatalogueLanguageButton({
  entity,
  current,
  field,
  label,
  sourceValue,
  disabled,
  readOnly,
}: CatalogueLanguageTarget) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const prefix = `${useId()}-language-`;
  const wasOpen = useRef(false);
  useEffect(() => {
    if (wasOpen.current && !open) button.current?.focus({ preventScroll: true });
    wasOpen.current = open;
  }, [open]);
  if (!isTranslatableCatalogueField(entity, field)) return null;
  return (
    <>
      <button
        ref={button}
        type="button"
        aria-label={t('language.languagesFor', { field: label })}
        title={t('language.languagesFor', { field: label })}
        aria-haspopup="dialog"
        disabled={disabled}
        onClick={() => setOpen(true)}
        className="flex min-h-12 min-w-11 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-stone-300 bg-white px-2 text-green-800 hover:bg-stone-100 focus-visible:outline-2 focus-visible:outline-green-600 disabled:opacity-50 dark:border-stone-700 dark:bg-stone-900 dark:text-green-300 dark:hover:bg-stone-800"
      >
        <svg
          aria-hidden="true"
          width="22"
          height="22"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
        >
          <circle cx="12" cy="12" r="9" />
          <path d="M3 12h18M12 3c5 5 5 13 0 18-5-5-5-13 0-18Z" />
        </svg>
      </button>
      {open &&
        createPortal(
          <FieldScope prefix={prefix}>
            <CatalogueLanguageDialog
              entity={entity}
              current={current}
              field={field}
              sourceValue={sourceValue}
              readOnly={readOnly}
              onClose={() => setOpen(false)}
            />
          </FieldScope>,
          document.body,
        )}
    </>
  );
}
