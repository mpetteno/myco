import { useMemo, useState } from 'react';
import type { ReactNode } from 'react';

import { useI18n } from '../../shared/i18n/I18nProvider';
import { Button } from '../../shared/ui/Button';
import { Disclosure } from '../../shared/ui/Disclosure';
import { SelectField } from '../../shared/ui/SelectField';
import { MAX_AREAS } from '../area-editor/areaPlan';
import type { PlanArea } from '../area-editor/areaPlan';
import { rowPattern } from '../area-editor/rowPatternEdits';
import type { useBedEditor } from '../bed-editor/useBedEditor';
import { useCatalogueText } from '../catalogue-localization/CatalogueTranslationsProvider';
import { AdviceDate, AdviceReasons, CropCare, CropChoices, CropName, CropWindows } from './CropAdvice';
import type { WindowContext } from './CropAdvice';
import { GroundRotationHistory, isGroundNotice } from './GroundRotationHistory';
import type { PlantingSuggestion, SuggestionResult } from './suggestionEngine';

function mixedPattern(area?: PlanArea) {
  const pattern = area?.kind === 'rows' ? rowPattern(area) : undefined;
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

function AdviceContent({
  result,
  windowContext,
  area,
  mixed,
  apply,
  disabled,
  onEditMulch,
  children,
}: {
  result: SuggestionResult;
  windowContext: WindowContext;
  area?: PlanArea;
  mixed?: boolean;
  apply?: (suggestion: PlantingSuggestion) => void;
  disabled?: boolean;
  onEditMulch?: () => void;
  children?: ReactNode;
}) {
  const { t } = useI18n();
  const context = { ...windowContext, broadcast: area?.kind === 'broadcast' };
  return (
    <>
      <AdviceReasons
        items={result.notices.filter(
          (reason) =>
            !isGroundNotice(reason) &&
            reason.code !== 'suggestions.regionMissing' &&
            reason.code !== 'suggestions.calendarMissing',
        )}
      />
      {result.current && (
        <Disclosure
          title={t('planning.draftCrop')}
          description={
            <span data-draft-crop>
              <CropName candidate={result.current} />
            </span>
          }
        >
          <CropWindows candidate={result.current} {...context} />
          <AdviceReasons items={result.current.reasons} />
        </Disclosure>
      )}
      <GroundRotationHistory
        notices={result.notices}
        cover={result.cover}
        onEditMulch={area ? onEditMulch : undefined}
      />
      <CropCare care={result.care} />
      {area && (
        <CropChoices candidates={result.candidates} mixed={mixed} disabled={disabled} apply={apply} {...context} />
      )}
      {children}
    </>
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
  editor: ReturnType<typeof useBedEditor>;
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

export function BedSuggestions({
  editor,
  onEditMulch,
}: {
  editor: ReturnType<typeof useBedEditor>;
  onEditMulch?: () => void;
}) {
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
        {editor.suggestionLocation && (
          <p className="text-xs text-stone-600 dark:text-stone-400">{editor.suggestionLocation.displayName}</p>
        )}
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
          <p className="text-xs text-stone-600 dark:text-stone-400">{t('suggestions.keepArrangement')}</p>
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
