import type { ReactNode } from 'react';

import { isTranslatableCatalogueField } from '@/domain/catalogue/catalogueTranslation';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import type { CatalogueLanguageTarget } from '@/features/catalogue/localization/types/catalogueLanguageTarget';
import { useI18n } from '@/shared/i18n/I18nProvider';

import { CatalogueLanguageButton } from './CatalogueLanguageButton';

type Props = {
  /** The saved field the translation is written for. */
  target: CatalogueLanguageTarget;
  children: ReactNode;
  className?: string;
  /** Shows the translation of a field the person only reads. */
  showPreview?: boolean;
};

export function CatalogueLanguageField({ target, children, className = '', showPreview = false }: Props) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  if (!isTranslatableCatalogueField(target.entity, target.field)) return children;
  const preview =
    target.current && (!target.readOnly || showPreview)
      ? display.field(target.entity, { id: target.current.id }, target.field, target.sourceValue)
      : target.sourceValue;
  return (
    <div className={`min-w-0 ${className}`}>
      {/* An error under the field takes a line: the button stays beside the field, not beside the error. */}
      <div className="flex min-w-0 items-end gap-2 has-aria-invalid:[&>button]:mb-6.5">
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
