import type { ReactNode } from 'react';

import { useI18n } from '@/shared/i18n/I18nProvider';
import { ValueList } from '@/shared/ui/ValueList';
import type { LabelledValue } from '@/shared/ui/ValueList';

import { CatalogueBack } from './CatalogueBack';

type Props = {
  /** The entry's name, in the reader's language. */
  title: string;
  /** What the entry holds, but its name. */
  values: readonly LabelledValue[];
  onBack: () => void;
  /** The links to the entries beside it. */
  navigation?: ReactNode;
  /** What the entry has besides its values, such as a photo. */
  children?: ReactNode;
};

/** The page of an entry for a person who may only read the catalogue: its name, and what it holds as text. */
export function EntryReading({ title, values, onBack, navigation, children }: Props) {
  const { t } = useI18n();
  return (
    <div className="space-y-4">
      <CatalogueBack onBack={onBack} disabled={false} />
      <h3 tabIndex={-1} className="font-semibold focus:outline-none">
        {title}
      </h3>
      {navigation}
      <ValueList values={values} empty={children ? undefined : t('catalogue.nothingRecorded')} />
      {children}
    </div>
  );
}
