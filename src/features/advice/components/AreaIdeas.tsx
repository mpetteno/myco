import { useMemo, useState } from 'react';

import type { PlanArea } from '@/domain/layout/areaPlan';
import { mixedPattern } from '@/features/advice/utils/mixedPattern';
import { useCatalogueText } from '@/features/catalogue/localization/components/CatalogueTranslationsProvider';
import type { BedEditor } from '@/features/layout-editor/bed/hooks/useBedEditor';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Disclosure } from '@/shared/ui/Disclosure';

import { AdviceContent } from './AdviceContent';
import { ComponentPicker } from './ComponentPicker';
import type { WindowContext } from './CropWindows';

export function AreaIdeas({
  area,
  index,
  editor,
  windowContext,
}: {
  area: PlanArea;
  index: number;
  editor: BedEditor;
  windowContext: WindowContext;
}) {
  const { t } = useI18n();
  const display = useCatalogueText();
  const advice = editor.suggestions;
  const { forArea } = advice;
  const [open, setOpen] = useState(false);
  const [componentId, setComponentId] = useState<string>();
  const pattern = mixedPattern(area);
  const component = pattern?.entries.find((entry) => entry.id === componentId) ?? pattern?.entries[0];
  const result = useMemo(
    () => (open ? forArea(area.id, component?.id) : null),
    [open, forArea, area.id, component?.id],
  );
  return (
    <Disclosure
      title={t('editor.areaNumber', { number: index + 1 })}
      description={display.area(area, t)}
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
            disabled={editor.leaving || editor.draft.loading || advice.loading}
            apply={(suggestion) => editor.applyAreaSuggestion(suggestion, area.id, component?.id ?? null)}
          />
        </>
      )}
    </Disclosure>
  );
}
