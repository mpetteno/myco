import { useMemo, useState } from 'react';

import type { PlanArea } from '@/domain/layout/areaPlan';
import { mixedPattern } from '@/domain/layout/areaPlan';
import { useStoryText } from '@/features/advice/hooks/useStoryText';
import type { BedAdvice } from '@/features/advice/types/bedAdvice';
import type { WindowContext } from '@/features/advice/utils/ideaWindows';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Disclosure } from '@/shared/ui/Disclosure';

import { AdviceContent } from './AdviceContent';
import { ComponentPicker } from './ComponentPicker';

export function AreaIdeas({
  area,
  index,
  advice: bedAdvice,
  windowContext,
}: {
  area: PlanArea;
  index: number;
  advice: BedAdvice;
  windowContext: WindowContext;
}) {
  const { t } = useI18n();
  const display = useCatalogueText();
  const advice = bedAdvice.suggestions;
  const { forArea, storyOf } = advice;
  const words = useStoryText();
  const [open, setOpen] = useState(false);
  const [componentId, setComponentId] = useState<string>();
  // Kept by hand: it reads the whole history for this area.
  const story = useMemo(() => storyOf(area), [storyOf, area]);
  const pattern = mixedPattern(area);
  const component = pattern?.components.find((entry) => entry.id === componentId) ?? pattern?.components[0];
  // Kept by hand: it works out the crop ideas of the area.
  const result = useMemo(
    () => (open ? forArea(area.id, component?.id) : null),
    [open, forArea, area.id, component?.id],
  );
  return (
    <Disclosure
      title={`${t('editor.areaNumber', { number: index + 1 })} · ${display.area(area, t)}`}
      description={story ? words.line(story) : undefined}
      onToggle={(event) => {
        if (event.target === event.currentTarget) setOpen(event.currentTarget.open);
      }}
    >
      {open && result && (
        <>
          {pattern && (
            <ComponentPicker
              id={`bed-advice-component-${index}`}
              pattern={pattern}
              value={component?.id ?? ''}
              onChange={setComponentId}
            />
          )}
          <AdviceContent
            key={component?.id}
            result={result}
            area={area}
            mixed={!!pattern}
            windowContext={windowContext}
            disabled={bedAdvice.busy || advice.loading}
            apply={(suggestion) => bedAdvice.applyToArea(suggestion, area.id, component?.id ?? null)}
          />
        </>
      )}
    </Disclosure>
  );
}
