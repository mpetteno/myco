import { referenceSections } from '@/domain/catalogue/referenceTables';
import type { ReferenceField } from '@/domain/catalogue/referenceTables';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import type { CropEditorActions, CropEditorView } from '@/features/catalogue/plants/types/cropEditorView';
import { detailsSummary } from '@/features/catalogue/plants/utils/blockSummaries';
import { inheritedDetail } from '@/features/catalogue/plants/utils/cropInheritance';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { inTextOrder } from '@/shared/i18n/textOrder';
import { PhotoField } from '@/shared/photos/PhotoField';
import type { PhotoDraft } from '@/shared/photos/usePhotoDraft';
import { SelectField } from '@/shared/ui/SelectField';

import { CropEditorSection } from './CropEditorSection';
import { CropField } from './CropField';

const cropOnlyFields: ReferenceField[] = [
  { key: 'family_id', label: 'catalogue.label.family', required: true, choices: [] },
  { key: 'scientific_name', label: 'catalogue.scientificName' },
];

type Props = {
  view: CropEditorView;
  actions: CropEditorActions;
  photo: PhotoDraft;
};

export function CropDetailsSection({ view, actions, photo }: Props) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const { draft, catalogue, cultivarId, owner, locked } = view;
  const detailFields: ReferenceField[] = [
    { key: 'name', label: 'catalogue.label.name', required: true },
    ...(cultivarId ? [] : cropOnlyFields),
    ...referenceSections.plant_cultivars.fields.filter((item) => !['name', 'crop_id'].includes(item.key)),
  ];
  const families = inTextOrder(catalogue.families, (row) => display.name('plant_families', row), locale);
  return (
    <CropEditorSection id="crop-details-heading" title={t('catalogue.details')} summary={detailsSummary(view, t)}>
      <div className="grid gap-4 sm:grid-cols-2">
        {detailFields.map((field) => {
          if (field.key === 'family_id')
            return (
              <SelectField
                key={field.key}
                id="details-family_id"
                label={t('catalogue.label.family')}
                value={draft.details.family_id}
                required
                disabled={locked}
                onChange={(e) => actions.changeDetail(field.key, e.target.value)}
              >
                <option value="">{t('catalogue.label.choose')}</option>
                {families.map((row) => (
                  <option key={row.id} value={row.id}>
                    {display.name('plant_families', row)}
                  </option>
                ))}
              </SelectField>
            );
          return (
            <CropField
              key={field.key}
              field={detailSpec(field, cultivarId)}
              values={draft.details}
              onChange={actions.changeDetail}
              rowKey="details"
              inherited={inheritedDetail(view, field.key)}
              view={view}
            />
          );
        })}
      </div>
      {cultivarId && (
        <PhotoField
          path={typeof owner.photo_path === 'string' ? owner.photo_path : null}
          value={photo.value}
          onChange={actions.changePhoto}
          onBlocked={photo.reportBlocked}
          name={display.name('plant_cultivars', { ...owner, name: String(owner.name) })}
          disabled={locked}
        />
      )}
    </CropEditorSection>
  );
}

// A detail's field as the form shows it: a crop must give its border and living mulch; a cultivar may take the crop's.
function detailSpec(field: ReferenceField, cultivarId: string | undefined): ReferenceField {
  return ['border_distance_cm', 'living_mulch_enabled'].includes(field.key)
    ? { ...field, required: !cultivarId }
    : field;
}
