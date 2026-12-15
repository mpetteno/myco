import { referenceSections } from '@/domain/catalogue/referenceModel';
import type { Field } from '@/domain/catalogue/referenceModel';
import { useCatalogueText } from '@/features/catalogue/localization/components/CatalogueTranslationsProvider';
import type { CropDraftEdits, CropEditorView } from '@/features/catalogue/plants/types/cropEditorScope';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { PhotoField } from '@/shared/photos/PhotoField';
import { downloadPhoto } from '@/shared/photos/photoRepository';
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

const cropOnlyFields: Field[] = [
  { key: 'family_id', label: 'catalogue.label.family', required: true, choices: [] },
  { key: 'scientific_name', label: 'catalogue.scientificName' },
];

type Props = {
  editor: CropEditorView;
  edits: CropDraftEdits;
  photo: PhotoDraft;
};

export function CropDetailsSection({ editor, edits, photo }: Props) {
  const { t } = useI18n();
  const display = useCatalogueText();
  const { draft, catalogue, cultivarId, owner, admin, locked } = editor;
  const detailFields: Field[] = [
    { key: 'name', label: 'catalogue.label.name', required: true },
    ...(cultivarId ? [] : cropOnlyFields),
    ...referenceSections.plant_cultivars.fields.filter((item) => !['name', 'plant_type_id'].includes(item.key)),
  ];
  return (
    <CropEditorSection id="crop-details-heading" title={t('catalogue.details')}>
      <div className="grid gap-4 sm:grid-cols-2">
        {detailFields.map((spec) => {
          if (spec.key === 'family_id')
            return (
              <SelectField
                key={spec.key}
                id="details-family_id"
                label={t('catalogue.label.family')}
                value={draft.details.family_id}
                required
                disabled={!admin || locked}
                onChange={(e) => edits.changeDetails(spec.key, e.target.value)}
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
              key={spec.key}
              spec={{
                ...spec,
                ...(spec.key === 'border_distance_cm' ? { required: !cultivarId } : {}),
                ...(spec.key === 'living_mulch_enabled' ? { required: !cultivarId } : {}),
              }}
              values={draft.details}
              onChange={edits.changeDetails}
              prefix="details"
              inherited={detailInherited(editor, spec.key)}
              editor={editor}
            />
          );
        })}
      </div>
      {cultivarId && (
        <PhotoField
          path={typeof owner.photo_path === 'string' ? owner.photo_path : null}
          value={photo.value}
          download={downloadPhoto}
          onChange={(value) => {
            edits.clearMessage();
            photo.change(value);
          }}
          onBlocked={photo.setBlocked}
          readOnly={!admin}
          disabled={locked}
        />
      )}
    </CropEditorSection>
  );
}

// What a detail inherits: a cultivar takes the crop's value, a crop its family's spacing.
function detailInherited({ cultivarId, crop, family }: CropEditorView, key: string): unknown {
  if (cultivarId) return inheritableDetails.includes(key) ? crop[key] : undefined;
  return key.endsWith('_spacing_cm') ? family?.[key] : undefined;
}
