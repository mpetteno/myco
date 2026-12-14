import { useMemo, useState } from 'react';

import { MAX_AREAS } from '@/domain/layout/areaPlan';
import type { PlanArea } from '@/domain/layout/areaPlan';
import { useCatalogueText } from '@/features/catalogue/localization/components/CatalogueTranslationsProvider';
import type { BedEditor } from '@/features/layout-editor/bed/hooks/useBedEditor';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { Disclosure } from '@/shared/ui/Disclosure';
import { Hint } from '@/shared/ui/Hint';
import { SelectField } from '@/shared/ui/SelectField';

import { AdviceContent } from './AdviceContent';
import { AdviceDate, AdviceReasons } from './CropAdvice';
import type { WindowContext } from './CropAdvice';

function mixedPattern(area?: PlanArea) {
  const pattern = area?.kind === 'rows' ? area.pattern : undefined;
  return pattern?.kind === 'single' ? undefined : pattern;
}

function ComponentPicker({
  id,
  pattern,
  value,
  onChange,
}: {
  id: string;
  pattern: NonNullable<ReturnType<typeof mixedPattern>>;
  value: string;
  onChange: (id: string) => void;
}) {
  const { t } = useI18n();
  const display = useCatalogueText();
  return (
    <SelectField
      id={id}
      label={t('suggestions.component')}
      value={value}
      onChange={(event) => onChange(event.target.value)}
    >
      {pattern.entries.map((entry, index) => (
        <option key={entry.id} value={entry.id}>
          {t(pattern.kind === 'in-row' ? 'suggestions.sequenceEntry' : 'suggestions.rowEntry', {
            number: index + 1,
            plant: display.plant(entry.plant) || '—',
          })}
        </option>
      ))}
    </SelectField>
  );
}

function AreaIdeas({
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
  const [open, setOpen] = useState(false);
  const [componentId, setComponentId] = useState<string>();
  const pattern = mixedPattern(area);
  const component = pattern?.entries.find((entry) => entry.id === componentId) ?? pattern?.entries[0];
  const result = useMemo(
    () => (open ? advice.forArea(area.id, component?.id) : null),
    [open, advice.forArea, area.id, component?.id],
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

export function BedSuggestions({ editor, onEditMulch }: { editor: BedEditor; onEditMulch?: () => void }) {
  const advice = editor.suggestions;
  const { t } = useI18n();
  if (!advice.enabled) return null;
  const { selected, plan } = editor.draft;
  const pattern = mixedPattern(selected);
  const windowContext = { date: advice.date, location: editor.suggestionLocation, references: advice.references };
  return (
    <section aria-label={t('suggestions.title')} className="space-y-4 text-sm">
      <div className="space-y-2 rounded-xl bg-stone-50 p-3 dark:bg-stone-800/60">
        <AdviceDate date={advice.date} onChange={advice.setDate} onToday={advice.today} />
        {editor.suggestionLocation && <Hint>{editor.suggestionLocation.displayName}</Hint>}
        <AdviceReasons
          items={
            advice.result?.notices.filter(
              (reason) => reason.code === 'suggestions.regionMissing' || reason.code === 'suggestions.calendarMissing',
            ) ?? []
          }
        />
      </div>
      {pattern && (
        <div className="space-y-2">
          <ComponentPicker
            id="suggestion-component"
            pattern={pattern}
            value={editor.suggestionComponentId ?? ''}
            onChange={editor.selectSuggestionComponent}
          />
          <Hint>{t('suggestions.keepArrangement')}</Hint>
        </div>
      )}
      {advice.loading && <div role="status">{t('suggestions.loading')}</div>}
      {advice.referenceError && <div role="status">{t('suggestions.referencesFailed')}</div>}
      {advice.historyError && <div role="status">{t('suggestions.historyFailed')}</div>}
      {(advice.referenceError || advice.historyError) && (
        <Button variant="secondary" width="auto" onClick={advice.retry}>
          {t('suggestions.retry')}
        </Button>
      )}
      {advice.result && (
        <AdviceContent
          key={selected ? `${selected.id}:${editor.suggestionComponentId}` : 'bed'}
          result={advice.result}
          windowContext={windowContext}
          area={selected}
          mixed={!!pattern}
          apply={editor.applySuggestion}
          disabled={editor.leaving || editor.draft.loading || advice.loading}
          onEditMulch={onEditMulch}
        >
          {!selected &&
            (plan.areas.length ? (
              <section className="space-y-2">
                <h3 className="font-semibold">{t('editor.areas')}</h3>
                {plan.areas.map((area, index) => (
                  <AreaIdeas key={area.id} area={area} index={index} editor={editor} windowContext={windowContext} />
                ))}
              </section>
            ) : (
              <div className="space-y-2">
                <p>{t('suggestions.chooseArea')}</p>
                <Button
                  variant="secondary"
                  width="auto"
                  disabled={editor.leaving || editor.draft.loading || plan.areas.length >= MAX_AREAS}
                  onClick={editor.draft.addArea}
                >
                  {t('suggestions.add')}
                </Button>
              </div>
            ))}
        </AdviceContent>
      )}
    </section>
  );
}
