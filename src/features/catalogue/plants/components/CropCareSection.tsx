import { referenceSections } from '@/domain/catalogue/referenceTables';
import type { ReferenceRow } from '@/domain/catalogue/referenceTables';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import type { CropEditorActions, CropEditorView } from '@/features/catalogue/plants/types/cropEditorView';
import { guidanceSummary } from '@/features/catalogue/plants/utils/blockSummaries';
import { useI18n } from '@/shared/i18n/I18nProvider';

import { CropEditorSection } from './CropEditorSection';
import { CropField } from './CropField';

type Props = {
  view: CropEditorView;
  actions: CropEditorActions;
};

export function CropCareSection({ view, actions }: Props) {
  const { t } = useI18n();
  const display = useCatalogueText();
  const { cultivarId, baseCare, care } = view;
  // The form names each field by its column.
  const base: ReferenceRow | undefined = baseCare;
  return (
    <CropEditorSection
      id="crop-care-heading"
      title={t('catalogue.careGuidance')}
      summary={guidanceSummary(view, t)}
      description={t('catalogue.baseDressingHint')}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        {referenceSections.plant_guidance.fields
          .filter((field) => !field.reference)
          .map((field) => {
            const inherited = cultivarId ? base?.[field.key] : undefined;
            const inheritedValue =
              field.key === 'watering_notes' && baseCare && typeof inherited === 'string'
                ? display.field('plant_guidance', { id: baseCare.id, version: baseCare.version }, field.key, inherited)
                : inherited;
            return (
              <CropField
                key={field.key}
                field={field}
                values={care.values}
                onChange={(key, value) => actions.changeRowValue(care.key, key, value)}
                rowKey="care"
                inherited={inheritedValue}
                view={view}
              />
            );
          })}
      </div>
    </CropEditorSection>
  );
}
