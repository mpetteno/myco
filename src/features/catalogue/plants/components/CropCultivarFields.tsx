import { useState } from 'react';

import type { PlantCatalogue } from '@/domain/catalogue/catalogue';
import type { CropSnapshot } from '@/domain/layout/cropSnapshot';
import { pickerKey, snapshotFromPickerKey } from '@/domain/layout/pickerKey';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Hint } from '@/shared/ui/Hint';
import { SelectField } from '@/shared/ui/SelectField';

import { CropSearchField } from './CropSearchField';

/** Picks a crop, with a cultivar if it has any, by family, by name or by search: it hands back the crop. */
export function CropCultivarFields({
  catalogue,
  crop,
  onCrop,
  idPrefix = 'planting',
  searchable = false,
  error,
}: {
  catalogue: PlantCatalogue;
  crop?: Pick<CropSnapshot, 'id' | 'name' | 'typeVersion' | 'cultivarId' | 'cultivarName' | 'cultivarVersion'>;
  onCrop: (crop: CropSnapshot) => void;
  idPrefix?: string;
  searchable?: boolean;
  /** What is wrong with the crop. */
  error?: string;
}) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  // The crop or cultivar a field or a search result names, as the catalogue has it now.
  const pick = (key: string) => {
    const next = snapshotFromPickerKey(key, catalogue);
    if (next) onCrop(next);
  };
  // A browsing filter never changes the planting until an actual crop is chosen.
  const [familyId, setFamilyId] = useState('');
  const activeFamily = catalogue.families.some((family) => family.id === familyId) ? familyId : '';
  const cropId = crop?.id ?? '';
  const families = catalogue.families
    .map((family) => ({ id: family.id, name: display.name('plant_families', family) }))
    .sort((a, b) => a.name.localeCompare(b.name, locale));
  const crops = catalogue.crops
    .filter((item) => !activeFamily || item.familyId === activeFamily)
    .map((item) => ({ id: item.id, name: display.name('crops', item) }))
    .sort((a, b) => a.name.localeCompare(b.name, locale));
  const outsideFilter = !!crop && !crops.some((item) => item.id === crop.id) && !!activeFamily;
  const cultivars = (catalogue.cultivars ?? [])
    .filter((cultivar) => cultivar.cropId === cropId)
    .map((cultivar) => ({ id: cultivar.id, name: display.name('plant_cultivars', cultivar) }))
    .sort((a, b) => a.name.localeCompare(b.name, locale));
  const savedCrop = !!crop && !catalogue.crops.some((item) => item.id === crop.id);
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
        error={error}
        onChange={(event) => pick(pickerKey('crop', event.target.value))}
      >
        {(!crop || outsideFilter) && (
          <option value="" disabled>
            {activeFamily ? t('planting.chooseFilteredCrop') : t('catalogue.choosePlant')}
          </option>
        )}
        {savedCrop && !outsideFilter && (
          <option value={cropId}>
            {t('planting.savedReference', {
              name: display.field('crops', { id: crop.id, version: crop.typeVersion }, 'name', crop.name),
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
            name: display.field('crops', { id: crop.id, version: crop.typeVersion }, 'name', crop.name),
          })}
        </Hint>
      )}
      {!outsideFilter && (cultivars.length > 0 || crop?.cultivarId) && (
        <SelectField
          id={`${idPrefix}-cultivar`}
          label={t('catalogue.cultivarOptional')}
          value={crop?.cultivarId ?? ''}
          onChange={(event) =>
            pick(event.target.value ? pickerKey('cultivar', event.target.value) : pickerKey('crop', cropId))
          }
        >
          <option value="">{t('catalogue.unspecifiedCultivar')}</option>
          {crop?.cultivarId && !cultivars.some((cultivar) => cultivar.id === crop.cultivarId) && (
            <option value={crop.cultivarId}>
              {t('planting.savedReference', {
                name: display.field(
                  'plant_cultivars',
                  { id: crop.cultivarId, version: crop.cultivarVersion },
                  'name',
                  crop.cultivarName ?? '',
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
