import { referenceSections } from '@/domain/catalogue/referenceModel';
import type { ReferenceRow } from '@/domain/catalogue/referenceModel';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import type { CropEditorActions, CropEditorView } from '@/features/catalogue/plants/types/cropEditorScope';
import { useI18n } from '@/shared/i18n/I18nProvider';

import { CropEditorSection } from './CropEditorSection';
import { CropField } from './CropField';

type Props = {
  editor: CropEditorView;
  actions: CropEditorActions;
};

export function CropCareSection({ editor, actions }: Props) {
  const { t } = useI18n();
  const display = useCatalogueText();
  const { cultivarId, baseCare, care } = editor;
  // The form names each field by its column.
  const base: ReferenceRow | undefined = baseCare;
  return (
    <CropEditorSection id="crop-care-heading" title={t('translation.care')}>
      <div className="grid gap-4 sm:grid-cols-2">
        {referenceSections.plant_guidance.fields
          .filter((spec) => !spec.reference)
          .map((spec) => {
            const inherited = cultivarId ? base?.[spec.key] : undefined;
            const inheritedValue =
              spec.key === 'watering_notes' && baseCare && typeof inherited === 'string'
                ? display.field('plant_guidance', { id: baseCare.id, version: baseCare.version }, spec.key, inherited)
                : inherited;
            return (
              <CropField
                key={spec.key}
                spec={spec}
                values={care.values}
                onChange={(key, value) => actions.changeRowValue(care.key, key, value)}
                prefix="care"
                inherited={inheritedValue}
                editor={editor}
              />
            );
          })}
      </div>
    </CropEditorSection>
  );
}
