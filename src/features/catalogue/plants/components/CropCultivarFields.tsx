import { useState } from 'react';

import type { Catalogue } from '@/domain/catalogue/catalogue';
import type { PlantSnapshot } from '@/domain/layout/plantingPlan';
import { pickerKey, snapshotFromPickerKey } from '@/domain/layout/plantingPlan';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Hint } from '@/shared/ui/Hint';
import { SelectField } from '@/shared/ui/SelectField';

import { CropSearchField } from './CropSearchField';

/** Picks a crop, with a variety if it has any, by family, by name or by search: it hands back the crop. */
export function CropCultivarFields({
  catalogue,
  crop: plant,
  onCrop,
  idPrefix = 'planting',
  searchable = false,
}: {
  catalogue: Catalogue;
  crop?: Pick<PlantSnapshot, 'id' | 'name' | 'typeVersion' | 'cultivarId' | 'cultivarName' | 'cultivarVersion'>;
  onCrop: (plant: PlantSnapshot) => void;
  idPrefix?: string;
  searchable?: boolean;
}) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  // The crop or variety a field or a search result names, as the catalogue has it now.
  const pick = (key: string) => {
    const next = snapshotFromPickerKey(key, catalogue);
    if (next) onCrop(next);
  };
  // A browsing filter never changes the planting until an actual crop is chosen.
  const [familyId, setFamilyId] = useState('');
  const activeFamily = catalogue.families.some((family) => family.id === familyId) ? familyId : '';
  const cropId = plant?.id ?? '';
  const families = catalogue.families
    .map((family) => ({ id: family.id, name: display.name('plant_families', family) }))
    .sort((a, b) => a.name.localeCompare(b.name, locale));
  const crops = catalogue.plants
    .filter((crop) => !activeFamily || crop.familyId === activeFamily)
    .map((crop) => ({ id: crop.id, name: display.name('crops', crop) }))
    .sort((a, b) => a.name.localeCompare(b.name, locale));
  const outsideFilter = !!plant && !crops.some((crop) => crop.id === plant.id) && !!activeFamily;
  const cultivars = (catalogue.cultivars ?? [])
    .filter((cultivar) => cultivar.cropId === cropId)
    .map((cultivar) => ({ id: cultivar.id, name: display.name('plant_cultivars', cultivar) }))
    .sort((a, b) => a.name.localeCompare(b.name, locale));
  const savedCrop = !!plant && !catalogue.plants.some((crop) => crop.id === plant.id);
  return (
    <div className="space-y-3">
      <SelectField
        id={`${idPrefix}-family`}
        label={t('planting.filterFamily')}
        value={activeFamily}
        onChange={(event) => setFamilyId(event.target.value)}
      >
        <option value="">{t('planting.allFamilies')}</option>
        {families.map((family) => (
          <option key={family.id} value={family.id}>
            {family.name}
          </option>
        ))}
      </SelectField>
      {searchable && <CropSearchField idPrefix={idPrefix} catalogue={catalogue} crops={crops} onPick={pick} />}
      <SelectField
        id={`${idPrefix}-crop`}
        label={t('catalogue.label.crop')}
        value={outsideFilter ? '' : cropId}
        onChange={(event) => pick(pickerKey('crop', event.target.value))}
      >
        {(!plant || outsideFilter) && (
          <option value="" disabled>
            {activeFamily ? t('planting.chooseFilteredCrop') : t('catalogue.choosePlant')}
          </option>
        )}
        {savedCrop && !outsideFilter && (
          <option value={cropId}>
            {t('planting.savedReference', {
              name: display.field('crops', { id: plant.id, version: plant.typeVersion }, 'name', plant.name),
            })}
          </option>
        )}
        {crops.map((crop) => (
          <option key={crop.id} value={crop.id}>
            {crop.name}
          </option>
        ))}
      </SelectField>
      {!crops.length && <Hint size="sm">{t(activeFamily ? 'planting.noFamilyCrops' : 'planting.noCrops')}</Hint>}
      {outsideFilter && (
        <Hint size="sm" role="status">
          {t('planting.currentOutsideFilter', {
            name: display.field('crops', { id: plant.id, version: plant.typeVersion }, 'name', plant.name),
          })}
        </Hint>
      )}
      {!outsideFilter && (cultivars.length > 0 || plant?.cultivarId) && (
        <SelectField
          id={`${idPrefix}-cultivar`}
          label={t('catalogue.cultivarOptional')}
          value={plant?.cultivarId ?? ''}
          onChange={(event) =>
            pick(event.target.value ? pickerKey('cultivar', event.target.value) : pickerKey('crop', cropId))
          }
        >
          <option value="">{t('catalogue.unspecifiedCultivar')}</option>
          {plant?.cultivarId && !cultivars.some((cultivar) => cultivar.id === plant.cultivarId) && (
            <option value={plant.cultivarId}>
              {t('planting.savedReference', {
                name: display.field(
                  'plant_cultivars',
                  { id: plant.cultivarId, version: plant.cultivarVersion },
                  'name',
                  plant.cultivarName ?? '',
                ),
              })}
            </option>
          )}
          {cultivars.map((cultivar) => (
            <option key={cultivar.id} value={cultivar.id}>
              {cultivar.name}
            </option>
          ))}
        </SelectField>
      )}
    </div>
  );
}
