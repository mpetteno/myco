import { useCatalogueText } from '../catalogue-localization/CatalogueTranslationsProvider';
import { SelectField } from '../../shared/ui/SelectField';
import { rowPattern } from '../area-editor/rowPatternEdits';
import { useI18n } from '../../shared/i18n/I18nProvider';
import { Button } from '../../shared/ui/Button';
import { MAX_AREAS } from '../area-editor/areaPlan';
import type { useBedEditor } from '../bed-editor/useBedEditor';
import { AdviceDate, AdviceReasons, CropCare, CropChoices, CropName, CropWindows } from './CropAdvice';

export function BedSuggestions({ editor, summary = false, onEditMulch }: {
  editor: ReturnType<typeof useBedEditor>; summary?: boolean; onEditMulch?: () => void;
}) {
  const advice = editor.suggestions;
  const { t } = useI18n();
  const display = useCatalogueText();
  if (!advice.enabled) return null;
  const result = summary ? advice.summary : advice.result;
  const selected = editor.draft.selected;
  const pattern = selected?.kind === 'rows' ? rowPattern(selected) : undefined;
  const mixed = pattern && pattern.kind !== 'single';
  const windowContext = { date: advice.date, location: editor.suggestionLocation, references: advice.references, broadcast: selected?.kind === 'broadcast' };
  const observations = result?.notices.filter(reason => reason.code === 'suggestions.componentHistoryEvidence' || reason.code === 'suggestions.historyEvidence') ?? [];
  const notices = result?.notices.filter(reason => !observations.includes(reason)) ?? [];
  return <section aria-label={t('suggestions.title')} className="space-y-4 text-sm">
    <AdviceDate date={advice.date} onChange={advice.setDate} onToday={advice.today} />
    {editor.suggestionLocation && <p className="text-xs text-stone-600 dark:text-stone-400">{editor.suggestionLocation.displayName}</p>}
    {!summary && selected && <p className="font-semibold">{t('editor.areaNumber', { number: editor.draft.plan.areas.indexOf(selected) + 1 })}{selected.name && ` · ${selected.name}`}</p>}
    {!summary && mixed && <div className="space-y-2">
      <SelectField id="suggestion-component" label={t('suggestions.component')} value={editor.suggestionComponentId ?? ''}
        onChange={event => editor.selectSuggestionComponent(event.target.value)}>
        {pattern.entries.map((entry, index) => <option key={entry.id} value={entry.id}>{t(pattern.kind === 'sections' ? 'suggestions.section' : pattern.kind === 'in-row'
          ? 'suggestions.sequenceEntry' : 'suggestions.rowEntry', { number: index + 1, plant: display.plant(entry.plant) || '—' })}</option>)}
      </SelectField>
      <p className="text-xs text-stone-600 dark:text-stone-400">{t('suggestions.keepArrangement')}</p>
    </div>}
    {advice.loading && <div role="status">{t('suggestions.loading')}</div>}
    {advice.referenceError && <div role="status">{t('suggestions.referencesFailed')}</div>}
    {advice.historyError && <div role="status">{t('suggestions.historyFailed')}</div>}
    {(advice.referenceError || advice.historyError) && <Button variant="secondary" onClick={advice.retry}>{t('suggestions.retry')}</Button>}
    {result && <>
      {!summary && result.current && <div className="space-y-2 rounded-xl bg-stone-100 p-3 dark:bg-stone-800">
        <h4 className="font-medium">{t('suggestions.current')} · <CropName candidate={result.current} /></h4>
        <CropWindows candidate={result.current} {...windowContext} />
        <AdviceReasons items={result.current.reasons.filter(reason => reason.caution)} />
        {result.current.reasons.some(reason => !reason.caution) && <details>
          <summary className="min-h-11 cursor-pointer content-center">{t('planning.currentDetails')}</summary>
          <AdviceReasons items={result.current.reasons.filter(reason => !reason.caution)} />
        </details>}
      </div>}
      <AdviceReasons items={notices} />
      {result.cover && <div className="space-y-2">
        <p>{t('suggestions.cover')}</p>
        {!summary && selected && onEditMulch && <Button variant="secondary" onClick={onEditMulch}>{t('suggestions.mulch')}</Button>}
      </div>}
      {!summary && !selected && <div className="space-y-2">
        <p>{t('suggestions.chooseArea')}</p>
        <Button variant="secondary" disabled={editor.leaving || editor.draft.loading || editor.draft.plan.areas.length >= MAX_AREAS}
          onClick={editor.draft.addArea}>{t('suggestions.add')}</Button>
      </div>}
      {!summary && selected && <CropChoices key={`${selected.id}:${editor.suggestionComponentId}`} candidates={result.candidates}
        mixed={mixed} disabled={editor.leaving || editor.draft.loading || advice.loading} apply={editor.applySuggestion} {...windowContext} />}
      {!!observations.length && <details>
        <summary className="min-h-11 cursor-pointer content-center font-medium">{t('planning.groundDetails')}</summary>
        <AdviceReasons items={observations} />
      </details>}
      <CropCare care={result.care} />
    </>}
  </section>;
}
