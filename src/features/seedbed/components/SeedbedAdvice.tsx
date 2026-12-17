import { useState } from 'react';

import type { GardenLocation } from '@/domain/gardens/gardenLocation';
import { dayKey } from '@/domain/records/gardenHistory';
import type { SeedbedPlant } from '@/domain/seedbed/seedbed';
import { useSeedbedReferences } from '@/features/seedbed/hooks/useSeedbedReferences';
import type { SeedbedReferences } from '@/features/seedbed/hooks/useSeedbedReferences';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { StatusText } from '@/shared/ui/StatusText';

import { SeedbedSeason } from './SeedbedSeason';

export function SeedbedAdvice({ location, crop: plant }: { location?: GardenLocation; crop: SeedbedPlant }) {
  const { t } = useI18n();
  const [date, setDate] = useState(dayKey);
  const region = location?.regionCode;
  const { references, retry } = useSeedbedReferences(region);
  return (
    <section
      aria-label={t('seedbed.sowingAdvice')}
      className="space-y-2 border-t border-stone-200 pt-3 text-sm dark:border-stone-800"
    >
      <h3 className="font-semibold">{t('seedbed.sowingAdvice')}</h3>
      {region && references ? (
        <SeedbedSeason references={references} location={location} crop={plant} date={date} onDate={setDate} />
      ) : (
        <AdviceStatus region={region} references={references} retry={retry} />
      )}
    </section>
  );
}

// Why there is no advice to show yet: no region, still loading, or a failed load.
function AdviceStatus({ region, references, retry }: SeedbedReferences & { region?: string }) {
  const { t } = useI18n();
  if (!region) return <p>{t('suggestions.regionMissing')}</p>;
  if (references === undefined) return <StatusText>{t('suggestions.loading')}</StatusText>;
  return (
    <>
      <StatusText alert>{t('seedbed.adviceFailed')}</StatusText>
      <Button variant="secondary" onClick={retry}>
        {t('suggestions.retry')}
      </Button>
    </>
  );
}
