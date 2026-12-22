import { useRef, useState } from 'react';

import type { PlantCatalogue } from '@/domain/catalogue/catalogue';
import { pickerKey } from '@/domain/layout/pickerKey';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Hint } from '@/shared/ui/Hint';
import { TextField } from '@/shared/ui/TextField';

type Named = { id: string; name: string };
type SearchResult = { key: string; name: string; label: string };

type Props = {
  idPrefix: string;
  catalogue: PlantCatalogue;
  /** The crops the family filter leaves, already named. */
  crops: readonly Named[];
  /** Takes the picker key of the crop or cultivar chosen. */
  onPick: (key: string) => void;
};

/** Finds a crop or cultivar by name among the filtered crops; choosing one clears the search. */
export function CropSearchField({ idPrefix, catalogue, crops, onPick }: Props) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const [search, setSearch] = useState('');
  const searchInput = useRef<HTMLInputElement>(null);
  const normalize = (value: string) => value.toLocaleLowerCase(locale).normalize('NFD').replace(/\p{M}/gu, '');
  const query = normalize(search.trim());
  const results: SearchResult[] = [];
  if (query) {
    const cropNames = new Map(crops.map((crop) => [crop.id, crop.name]));
    for (const crop of crops) {
      if (normalize(crop.name).includes(query))
        results.push({ key: pickerKey('crop', crop.id), name: crop.name, label: crop.name });
    }
    for (const cultivar of catalogue.cultivars ?? []) {
      const cropName = cropNames.get(cultivar.cropId);
      if (cropName === undefined) continue;
      const name = display.name('plant_cultivars', cultivar);
      if (normalize(name).includes(query) || normalize(`${cropName} ${name}`).includes(query)) {
        results.push({ key: pickerKey('cultivar', cultivar.id), name, label: `${name} · ${cropName}` });
      }
    }
    results.sort((a, b) => a.name.localeCompare(b.name, locale) || a.label.localeCompare(b.label, locale));
  }
  return (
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
                    onPick(result.key);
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
          <Hint size="sm" role="status">
            {t('translation.noMatches')}
          </Hint>
        ))}
    </div>
  );
}
