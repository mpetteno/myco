import { referenceSections } from '@/domain/catalogue/referenceTables';
import type { ReferenceField } from '@/domain/catalogue/referenceTables';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import type { CropEditorActions, CropEditorView } from '@/features/catalogue/plants/types/cropEditorView';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { PhotoField } from '@/shared/photos/PhotoField';
import type { PhotoDraft } from '@/shared/photos/usePhotoDraft';
import { SelectField } from '@/shared/ui/SelectField';

import { CropEditorSection } from './CropEditorSection';
import { CropField } from './CropField';

// Details a cultivar takes from its crop when left empty.
const inheritableDetails = [
  'plant_spacing_cm',
  'row_spacing_cm',
  'border_distance_cm',
  'living_mulch_enabled',
  'moon_preference',
];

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
  const { t } = useI18n();
  const display = useCatalogueText();
  const { draft, catalogue, cultivarId, owner, admin, locked } = view;
  const detailFields: ReferenceField[] = [
    { key: 'name', label: 'catalogue.label.name', required: true },
    ...(cultivarId ? [] : cropOnlyFields),
    ...referenceSections.plant_cultivars.fields.filter((item) => !['name', 'crop_id'].includes(item.key)),
  ];
  return (
    <CropEditorSection id="crop-details-heading" title={t('catalogue.details')}>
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
                disabled={!admin || locked}
                onChange={(e) => actions.changeDetail(field.key, e.target.value)}
              >
                <option value="">{t('catalogue.label.choose')}</option>
                {catalogue.families.map((row) => (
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
              inherited={detailInherited(view, field.key)}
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
          onBlocked={photo.setBlocked}
          name={display.name('plant_cultivars', { ...owner, name: String(owner.name) })}
          readOnly={!admin}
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

// What a detail inherits: a cultivar takes the crop's value, a crop its family's spacing.
function detailInherited({ cultivarId, crop, family }: CropEditorView, key: string): unknown {
  if (cultivarId) return inheritableDetails.includes(key) ? crop[key] : undefined;
  return key.endsWith('_spacing_cm') ? family?.[key] : undefined;
}
