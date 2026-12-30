import { useMemo } from 'react';

import type { PlanArea } from '@/domain/layout/areaPlan';
import type { BedSuggestionState } from '@/features/advice/hooks/useBedSuggestions';
import { useStoryText } from '@/features/advice/hooks/useStoryText';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';

export function AreaOverviewRow({
  area,
  index,
  storyOf,
  onChoose,
}: {
  area: PlanArea;
  index: number;
  storyOf: BedSuggestionState['storyOf'];
  onChoose: (areaId: string) => void;
}) {
  const { t } = useI18n();
  const display = useCatalogueText();
  const words = useStoryText();
  // Kept by hand: it reads the whole history for this area.
  const story = useMemo(() => storyOf(area), [storyOf, area]);
  return (
    <li>
      <Button variant="secondary" onClick={() => onChoose(area.id)}>
        <span className="block">
          {t('editor.areaNumber', { number: index + 1 })} · {display.area(area, t)}
        </span>
        {story && <span className="block text-xs font-normal">{words.line(story)}</span>}
      </Button>
    </li>
  );
}
