import { useState } from 'react';

import { MAX_NAME_LENGTH } from '@/domain/fieldLimits';
import { createRegionLocation, supportedRegions, regionLabels } from '@/domain/gardens/gardenLocation';
import type { GardenLocation } from '@/domain/gardens/gardenLocation';
import { useCoveredRegions } from '@/features/gardens/hooks/useCoveredRegions';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { SelectField } from '@/shared/ui/SelectField';
import { TextField } from '@/shared/ui/TextField';

export function GardenLocationFields({
  value,
  onChange,
  disabled,
  showTitle = true,
  error,
}: {
  value?: GardenLocation;
  onChange: (location: GardenLocation | undefined) => void;
  disabled?: boolean;
  showTitle?: boolean;
  /** What is wrong with the region, shown under it. */
  error?: string;
}) {
  const { t } = useI18n();
  const covered = useCoveredRegions();
  const [region, setRegion] = useState(value?.regionCode ?? '');
  // The garden's own region stays on offer, also when the calendar no longer covers it.
  const offered = supportedRegions.filter(
    (code) => !covered.regions || covered.regions.includes(code) || code === value?.regionCode,
  );
  const blocked = covered.none && !value;
  const [city, setCity] = useState(value?.city ?? '');
  return (
    <fieldset className="space-y-3" disabled={disabled} aria-label={!showTitle ? t('location.title') : undefined}>
      {showTitle && <legend className="font-medium">{t('location.title')}</legend>}
      <SelectField
        id="garden-location-region"
        label={t('location.region')}
        required
        disabled={blocked}
        value={region}
        error={blocked ? t('location.noCoverage') : error}
        onChange={(event) => {
          setRegion(event.target.value);
          onChange(createRegionLocation(event.target.value, city));
        }}
      >
        <option value="">{t('location.chooseRegion')}</option>
        {offered.map((code) => (
          <option key={code} value={code}>
            {t(regionLabels[code])}
          </option>
        ))}
      </SelectField>
      <TextField
        id="garden-location-city"
        label={t('location.city')}
        maxLength={MAX_NAME_LENGTH}
        value={city}
        onChange={(event) => {
          setCity(event.target.value);
          onChange(createRegionLocation(region, event.target.value));
        }}
      />
    </fieldset>
  );
}
