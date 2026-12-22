import { useState } from 'react';

import type { AdviceNotices, SuggestionReason } from '@/domain/advice/suggestionEngine';
import type { GardenDocument } from '@/domain/gardens/gardenDocument';
import type { BedAreaPlan, PlanArea } from '@/domain/layout/areaPlan';
import type { Bed } from '@/domain/layout/bed';
import { useBedSuggestions } from '@/features/advice/hooks/useBedSuggestions';
import { useIdeaCatalogues } from '@/features/advice/hooks/useIdeaCatalogues';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { errorText } from '@/shared/errors/dataError';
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
  gardenId,
}: {
  bed: Bed;
  plan: BedAreaPlan;
  area: PlanArea;
  date: string;
  location: GardenDocument['location'];
  gardenId: string;
}) {
  const { t } = useI18n();
  const display = useCatalogueText();
  const [componentId, setComponentId] = useState<string>();
  const state = useIdeaCatalogues();
  const pattern = area.kind === 'rows' ? area.pattern : undefined;
  const mixed = pattern && pattern.kind !== 'single' ? pattern : undefined;
  const component = mixed?.entries.find((entry) => entry.id === componentId) ?? mixed?.entries[0];
  const advice = useBedSuggestions(
    { gardenId, enabled: !!gardenId, location, initialDate: date },
    {
      bed,
      plan,
      selectedId: area.id,
      componentId: component?.id,
      catalogue: state.catalogue,
      mixtures: state.mixtures,
    },
  );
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
                plant: display.plant(entry.crop) || '—',
              })}
            </option>
          ))}
        </SelectField>
      )}
      {(advice.loading || (!state.catalogue && !state.error)) && <p role="status">{t('suggestions.loading')}</p>}
      {state.error && <p role="status">{errorText(state.error, t)}</p>}
      {!state.error && advice.referenceError && <p role="status">{t('suggestions.referencesFailed')}</p>}
      {advice.historyError && <p role="status">{t('suggestions.historyFailed')}</p>}
      {(state.error || advice.referenceError || advice.historyError) && (
        <Button
          variant="secondary"
          onClick={() => {
            state.retry();
            advice.retry();
          }}
        >
          {t('suggestions.retry')}
        </Button>
      )}
      {advice.result && (
        <>
          <AdviceReasons items={adviceNotes(advice.result.notices)} />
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

// Every notice but the crops that grew on the ground, which crop ideas do not list.
const adviceNotes = ({ location, ground, other }: AdviceNotices): SuggestionReason[] => [
  ...location,
  ...other,
  ...ground.rotation,
];
