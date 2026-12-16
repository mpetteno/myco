import { MAX_AREAS } from '@/domain/layout/areaPlan';
import { mixedPattern } from '@/features/advice/utils/mixedPattern';
import type { BedEditor } from '@/features/layout-editor/bed/hooks/useBedEditor';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { DateField } from '@/shared/ui/DateField';
import { Hint } from '@/shared/ui/Hint';

import { AdviceContent } from './AdviceContent';
import { AdviceReasons } from './AdviceReasons';
import { AreaIdeas } from './AreaIdeas';
import { ComponentPicker } from './ComponentPicker';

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
        <DateField
          id="bed-advice-date"
          label={t('suggestions.date')}
          value={advice.date}
          onDay={advice.setDate}
          onToday={advice.today}
        />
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
