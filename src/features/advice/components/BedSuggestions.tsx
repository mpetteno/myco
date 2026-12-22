import { MAX_AREAS } from '@/domain/layout/areaPlan';
import type { BedAdvice } from '@/features/advice/types/bedAdvice';
import { mixedPattern } from '@/features/advice/utils/mixedPattern';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { DateField } from '@/shared/ui/DateField';
import { Hint } from '@/shared/ui/Hint';

import { AdviceContent } from './AdviceContent';
import { AdviceReasons } from './AdviceReasons';
import { AreaIdeas } from './AreaIdeas';
import { ComponentPicker } from './ComponentPicker';

export function BedSuggestions({ advice: bedAdvice, onEditMulch }: { advice: BedAdvice; onEditMulch?: () => void }) {
  const advice = bedAdvice.suggestions;
  const { t } = useI18n();
  if (!advice.enabled) return null;
  const { selected, areas } = bedAdvice;
  const pattern = mixedPattern(selected);
  const windowContext = { date: advice.date, location: bedAdvice.location, references: advice.references };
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
        {bedAdvice.location && <Hint>{bedAdvice.location.displayName}</Hint>}
        <AdviceReasons items={advice.result?.notices.location ?? []} />
      </div>
      {pattern && (
        <div className="space-y-2">
          <ComponentPicker
            id="suggestion-component"
            pattern={pattern}
            value={bedAdvice.componentId ?? ''}
            onChange={bedAdvice.selectComponent}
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
          key={selected ? `${selected.id}:${bedAdvice.componentId}` : 'bed'}
          result={advice.result}
          windowContext={windowContext}
          area={selected}
          mixed={!!pattern}
          apply={bedAdvice.apply}
          disabled={bedAdvice.busy || advice.loading}
          onEditMulch={onEditMulch}
        >
          {!selected &&
            (areas.length ? (
              <section className="space-y-2">
                <h3 className="font-semibold">{t('editor.areas')}</h3>
                {areas.map((area, index) => (
                  <AreaIdeas key={area.id} area={area} index={index} advice={bedAdvice} windowContext={windowContext} />
                ))}
              </section>
            ) : (
              <div className="space-y-2">
                <p>{t('suggestions.chooseArea')}</p>
                <Button
                  variant="secondary"
                  width="auto"
                  disabled={bedAdvice.busy || areas.length >= MAX_AREAS}
                  onClick={bedAdvice.addArea}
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
