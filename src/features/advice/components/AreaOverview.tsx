import type { GardenDocument } from '@/domain/gardens/gardenDocument';
import type { AreaPlan } from '@/domain/layout/areaPlan';
import type { Bed } from '@/domain/layout/bed';
import { useBedSuggestions } from '@/features/advice/hooks/useBedSuggestions';
import { useIdeaCatalogues } from '@/features/advice/hooks/useIdeaCatalogues';

import { AreaOverviewRow } from './AreaOverviewRow';
import { SuggestionStatus } from './SuggestionStatus';

/** The areas of a bed, each with what its ground has had, to choose the one to plan. */
export function AreaOverview({
  bed,
  plan,
  date,
  location,
  gardenId,
  onChoose,
}: {
  bed: Bed;
  plan: AreaPlan;
  date: string;
  location: GardenDocument['location'];
  gardenId: string;
  onChoose: (areaId: string) => void;
}) {
  const catalogues = useIdeaCatalogues();
  const input = { bed, plan, selectedId: null, catalogue: catalogues.catalogue, mixtures: catalogues.mixtures };
  const advice = useBedSuggestions({ gardenId, enabled: !!gardenId, shown: true, location, initialDate: date }, input);
  const retry = () => {
    catalogues.retry();
    advice.retry();
  };
  return (
    <div className="space-y-2">
      <SuggestionStatus
        loading={advice.loading}
        catalogueError={catalogues.error}
        referenceError={advice.referenceError}
        historyError={advice.historyError}
        onRetry={retry}
      />
      <ul className="space-y-2">
        {plan.areas.map((area, index) => (
          <AreaOverviewRow key={area.id} area={area} index={index} storyOf={advice.storyOf} onChoose={onChoose} />
        ))}
      </ul>
    </div>
  );
}
