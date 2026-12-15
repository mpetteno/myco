import { useState, useEffect } from 'react';

import type { Catalogue } from '@/domain/catalogue/catalogue';
import type { SeedMixture } from '@/domain/catalogue/seedMixture';
import type { GardenDocument } from '@/domain/gardens/gardenDocument';
import type { BedAreaPlan, PlanArea } from '@/domain/layout/areaPlan';
import type { Bed } from '@/domain/layout/bed';
import { useBedSuggestions } from '@/features/advice/hooks/useBedSuggestions';
import { catalogueError } from '@/features/catalogue/api/catalogueErrors';
import { loadCatalogue } from '@/features/catalogue/api/catalogueRepository';
import { useCatalogueText } from '@/features/catalogue/localization/components/CatalogueTranslationsProvider';
import { loadSeedMixtures } from '@/features/catalogue/seed-mixtures/api/seedMixtureRepository';
import { storageErrorText } from '@/shared/errors/gardenErrors';
import type { GardenStorageError } from '@/shared/errors/gardenErrors';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { SelectField } from '@/shared/ui/SelectField';

import { AdviceReasons } from './AdviceReasons';
import { CropChoices } from './CropChoices';

export function AreaCropIdeas({
  bed,
  plan,
  area,
  date,
  location,
  userId,
  gardenId,
  revision,
}: {
  bed: Bed;
  plan: BedAreaPlan;
  area: PlanArea;
  date: string;
  location: GardenDocument['location'];
  userId: string;
  gardenId: string;
  revision: string;
}) {
  const { t } = useI18n();
  const display = useCatalogueText();
  const [componentId, setComponentId] = useState<string>();
  const [attempt, setAttempt] = useState(0);
  // The error keeps its kind (no access, no connection) as the catalogue mapper words it.
  const [state, setState] = useState<{
    catalogue: Catalogue | null;
    mixtures: readonly SeedMixture[];
    error: GardenStorageError | null;
  }>({ catalogue: null, mixtures: [], error: null });
  const pattern = area.kind === 'rows' ? area.pattern : undefined;
  const mixed = pattern && pattern.kind !== 'single' ? pattern : undefined;
  const component = mixed?.entries.find((entry) => entry.id === componentId) ?? mixed?.entries[0];
  const advice = useBedSuggestions(
    userId,
    { gardenId, enabled: !!gardenId, location, revision, initialDate: date },
    {
      bed,
      plan,
      selectedId: area.id,
      componentId: component?.id,
      catalogue: state.catalogue,
      mixtures: state.mixtures,
    },
    attempt,
  );
  useEffect(() => {
    let active = true;
    void Promise.allSettled([loadCatalogue(userId), loadSeedMixtures()]).then(([catalogue, mixtures]) => {
      if (!active) return;
      const failure = [catalogue, mixtures].find((result) => result.status === 'rejected');
      setState({
        catalogue: catalogue.status === 'fulfilled' ? catalogue.value : null,
        mixtures: mixtures.status === 'fulfilled' ? mixtures.value : [],
        error: failure ? catalogueError(failure.reason) : null,
      });
    });
    return () => {
      active = false;
    };
  }, [userId, attempt]);
  return (
    <div className="space-y-3 text-sm">
      {mixed && (
        <SelectField
          id="advice-component"
          label={t('suggestions.component')}
          value={component?.id ?? ''}
          onChange={(event) => setComponentId(event.target.value)}
        >
          {mixed.entries.map((entry, index) => (
            <option key={entry.id} value={entry.id}>
              {t(mixed.kind === 'in-row' ? 'suggestions.sequenceEntry' : 'suggestions.rowEntry', {
                number: index + 1,
                plant: display.plant(entry.plant) || '—',
              })}
            </option>
          ))}
        </SelectField>
      )}
      {(advice.loading || (!state.catalogue && !state.error)) && <p role="status">{t('suggestions.loading')}</p>}
      {state.error && <p role="status">{storageErrorText(state.error, t)}</p>}
      {!state.error && advice.referenceError && <p role="status">{t('suggestions.referencesFailed')}</p>}
      {advice.historyError && <p role="status">{t('suggestions.historyFailed')}</p>}
      {(state.error || advice.referenceError || advice.historyError) && (
        <Button
          variant="secondary"
          onClick={() => {
            setAttempt((value) => value + 1);
            advice.retry();
          }}
        >
          {t('suggestions.retry')}
        </Button>
      )}
      {advice.result && (
        <>
          <AdviceReasons
            items={advice.result.notices.filter(
              (reason) =>
                reason.code !== 'suggestions.historyEvidence' && reason.code !== 'suggestions.componentHistoryEvidence',
            )}
          />
          <CropChoices
            key={component?.id}
            candidates={advice.result.candidates}
            mixed={!!mixed}
            references={advice.references}
            location={location}
            date={date}
            broadcast={area.kind === 'broadcast'}
          />
        </>
      )}
    </div>
  );
}
