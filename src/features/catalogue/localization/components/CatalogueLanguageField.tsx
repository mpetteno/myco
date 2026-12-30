import type { ReactNode } from 'react';

import { isTranslatableCatalogueField } from '@/domain/catalogue/catalogueTranslation';
import type { CatalogueLanguageTarget } from '@/features/catalogue/localization/types/catalogueLanguageTarget';

import { CatalogueLanguageButton } from './CatalogueLanguageButton';

type Props = {
  /** The saved field the translation is written for. */
  target: CatalogueLanguageTarget;
  children: ReactNode;
  className?: string;
};

/** A field with the button that edits its languages, when it can be translated. */
export function CatalogueLanguageField({ target, children, className = '' }: Props) {
  if (!isTranslatableCatalogueField(target.entity, target.field)) return children;
  return (
    <div className={`min-w-0 ${className}`}>
      {/* An error under the field takes a line: the button stays beside the field, not beside the error. */}
      <div className="flex min-w-0 items-end gap-2 has-aria-invalid:[&>button]:mb-6.5">
        <div className="min-w-0 flex-1">{children}</div>
        <CatalogueLanguageButton {...target} />
      </div>
    </div>
  );
}
