import type { RefObject } from 'react';

import { CatalogueBack } from '@/features/catalogue/components/CatalogueBack';
import { useCatalogueText } from '@/features/catalogue/localization/components/CatalogueTranslationsProvider';
import type { CropEditorView } from '@/features/catalogue/plants/types/cropEditorScope';
import { formText } from '@/features/catalogue/plants/utils/cropEditor';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { faintText } from '@/shared/ui/classNames';

type Props = {
  editor: CropEditorView;
  name: string;
  headingRef: RefObject<HTMLHeadingElement | null>;
  onBack: () => void;
};

export function CropEditorHeading({ editor, name, headingRef, onBack }: Props) {
  const { t } = useI18n();
  const display = useCatalogueText();
  const { cultivarId, crop, family, owner, admin, pending } = editor;
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <CatalogueBack onBack={onBack} disabled={pending} />
        <span className={faintText}>
          {cultivarId
            ? `${t('catalogue.label.cultivar')} · ${display.field('plant_types', { id: crop.id, version: crop.version }, 'name', String(crop.name))}`
            : `${t('catalogue.label.crop')} · ${family ? display.field('plant_families', { id: family.id, version: family.version }, 'name', String(family.name)) : ''}`}
        </span>
      </div>
      <div>
        <h3 ref={headingRef} tabIndex={-1} className="text-2xl font-semibold tracking-tight">
          {display.field(
            cultivarId ? 'plant_cultivars' : 'plant_types',
            { id: owner.id },
            'name',
            formText(owner.name ?? name),
          )}
        </h3>
        <p className="mt-1 text-sm text-stone-500 dark:text-stone-400">
          {admin ? t('catalogue.editPageHint') : t('catalogue.readPageHint')}
        </p>
      </div>
    </>
  );
}
