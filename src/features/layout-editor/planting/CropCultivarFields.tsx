import { useRef, useState } from 'react';

import type { Catalogue } from '@/domain/catalogue/catalogue';
import type { PlantSnapshot } from '@/domain/layout/plantingPlan';
import { useCatalogueText } from '@/features/catalogue/localization/CatalogueTranslationsProvider';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { SelectField } from '@/shared/ui/SelectField';
import { TextField } from '@/shared/ui/TextField';

export function CropCultivarFields({
  catalogue,
  plant,
  onPlant,
  idPrefix = 'planting',
  searchable = false,
}: {
  catalogue: Catalogue;
  plant?: Pick<PlantSnapshot, 'id' | 'name' | 'typeVersion' | 'cultivarId' | 'cultivarName' | 'cultivarVersion'>;
  onPlant: (key: string) => void;
  idPrefix?: string;
  searchable?: boolean;
}) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  // A browsing filter never changes the planting until an actual crop is chosen.
  const [familyId, setFamilyId] = useState('');
  const [search, setSearch] = useState('');
  const searchInput = useRef<HTMLInputElement>(null);
  const activeFamily = catalogue.families.some((family) => family.id === familyId) ? familyId : '';
  const cropId = plant?.id ?? '';
  const families = catalogue.families
    .map((family) => ({ id: family.id, name: display.name('plant_families', family) }))
    .sort((a, b) => a.name.localeCompare(b.name, locale));
  const crops = catalogue.plants
    .filter((crop) => !activeFamily || crop.familyId === activeFamily)
    .map((crop) => ({ id: crop.id, name: display.name('plant_types', crop) }))
    .sort((a, b) => a.name.localeCompare(b.name, locale));
  const outsideFilter = !!plant && !crops.some((crop) => crop.id === plant.id) && !!activeFamily;
  const cultivars = (catalogue.cultivars ?? [])
    .filter((cultivar) => cultivar.plantTypeId === cropId)
    .map((cultivar) => ({ id: cultivar.id, name: display.name('plant_cultivars', cultivar) }))
    .sort((a, b) => a.name.localeCompare(b.name, locale));
  const savedCrop = !!plant && !catalogue.plants.some((crop) => crop.id === plant.id);
  const normalize = (value: string) => value.toLocaleLowerCase(locale).normalize('NFD').replace(/\p{M}/gu, '');
  const query = normalize(search.trim());
  const results: { key: string; name: string; label: string }[] = [];
  if (query) {
    const cropNames = new Map(crops.map((crop) => [crop.id, crop.name]));
    for (const crop of crops) {
      if (normalize(crop.name).includes(query)) results.push({ key: crop.id, name: crop.name, label: crop.name });
    }
    for (const cultivar of catalogue.cultivars ?? []) {
      const cropName = cropNames.get(cultivar.plantTypeId);
      if (cropName === undefined) continue;
      const name = display.name('plant_cultivars', cultivar);
      if (normalize(name).includes(query) || normalize(`${cropName} ${name}`).includes(query)) {
        results.push({ key: `cultivar:${cultivar.id}`, name, label: `${name} · ${cropName}` });
      }
    }
    results.sort((a, b) => a.name.localeCompare(b.name, locale) || a.label.localeCompare(b.label, locale));
  }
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
      {searchable && (
        <div className="space-y-2">
          <TextField
            ref={searchInput}
            id={`${idPrefix}-search`}
            label={t('planting.searchCropsCultivars')}
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
          {query &&
            (results.length ? (
              <ul className="max-h-56 overflow-y-auto rounded-lg border border-stone-300 dark:border-stone-700">
                {results.map((result) => (
                  <li key={result.key}>
                    <button
                      type="button"
                      className="min-h-11 w-full cursor-pointer px-3 py-2 text-start text-sm hover:bg-stone-100 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-green-600 dark:hover:bg-stone-800"
                      onClick={() => {
                        onPlant(result.key);
                        setSearch('');
                        searchInput.current?.focus();
                      }}
                    >
                      {result.label}
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p role="status" className="text-sm text-stone-600 dark:text-stone-400">
                {t('translation.noMatches')}
              </p>
            ))}
        </div>
      )}
      <SelectField
        id={`${idPrefix}-crop`}
        label={t('catalogue.label.crop')}
        value={outsideFilter ? '' : cropId}
        onChange={(event) => onPlant(event.target.value)}
      >
        {(!plant || outsideFilter) && (
          <option value="" disabled>
            {activeFamily ? t('planting.chooseFilteredCrop') : t('catalogue.choosePlant')}
          </option>
        )}
        {savedCrop && !outsideFilter && (
          <option value={cropId}>
            {t('planting.savedReference', {
              name: display.field('plant_types', plant.id, 'name', plant.name, plant.typeVersion),
            })}
          </option>
        )}
        {crops.map((crop) => (
          <option key={crop.id} value={crop.id}>
            {crop.name}
          </option>
        ))}
      </SelectField>
      {!crops.length && (
        <p className="text-sm text-stone-600 dark:text-stone-400">
          {t(activeFamily ? 'planting.noFamilyCrops' : 'planting.noCrops')}
        </p>
      )}
      {outsideFilter && (
        <p role="status" className="text-sm text-stone-600 dark:text-stone-400">
          {t('planting.currentOutsideFilter', {
            name: display.field('plant_types', plant.id, 'name', plant.name, plant.typeVersion),
          })}
        </p>
      )}
      {!outsideFilter && (cultivars.length > 0 || plant?.cultivarId) && (
        <SelectField
          id={`${idPrefix}-cultivar`}
          label={t('catalogue.cultivarOptional')}
          value={plant?.cultivarId ?? ''}
          onChange={(event) => onPlant(event.target.value ? `cultivar:${event.target.value}` : cropId)}
        >
          <option value="">{t('catalogue.unspecifiedCultivar')}</option>
          {plant?.cultivarId && !cultivars.some((cultivar) => cultivar.id === plant.cultivarId) && (
            <option value={plant.cultivarId}>
              {t('planting.savedReference', {
                name: display.field(
                  'plant_cultivars',
                  plant.cultivarId,
                  'name',
                  plant.cultivarName ?? '',
                  plant.cultivarVersion,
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
