import { seedbedTiming } from '@/domain/activities/draftActivityTiming';
import {
  combineReadiness,
  sowingWindowIssueMessages,
  sowingWindowsForTransplant,
} from '@/domain/activities/transplantReadiness';
import type { SowingWindowIssue } from '@/domain/activities/transplantReadiness';
import type { ActivityTiming } from '@/domain/advice/activityTiming';
import { formatPlanningDay } from '@/domain/advice/activityTiming';
import { plantSelectionKey } from '@/domain/layout/plantingPlan';
import type { SeedbedPlanLine } from '@/domain/seedbed/recordedSeedbed';
import { seedbedRecommendation } from '@/domain/seedbed/seedbed';
import { usePlanner } from '@/features/planning/hooks/plannerContext';
import type { TransplantDay } from '@/features/planning/types/transplantDays';
import type { TranslationKey } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { detailCard, subduedText, warningText } from '@/shared/ui/classNames';
import { Select } from '@/shared/ui/Select';

type Props = {
  entry: TransplantDay;
  line: SeedbedPlanLine;
  /** How many of the day's plants come from the seedbed. */
  count: number;
};

/** The sowing behind one day of a transplant card: when to sow, the sowing it is linked to, and planning a new one. */
export function TransplantDaySowing({ entry, line, count }: Props) {
  const { t, locale } = useI18n();
  const {
    garden,
    today,
    reference,
    disabled,
    needsDraftSave,
    baseRows,
    sowings,
    newDatedSowing,
    changeRow,
    revealActivity,
    linkSowing,
  } = usePlanner();
  const [window] = sowingWindowsForTransplant(entry.date, [line], reference.references);
  const estimate =
    reference.loaded && window?.window
      ? seedbedTiming(garden, { type: 'seedbed_sowing', seedbedPlan: [line] }, reference.references, {
          from: today,
          readiness: combineReadiness([window]),
        })
      : undefined;
  const suggested = estimate?.suggestedDay;
  const missingKey = noSuggestionKey(window?.issue, estimate, reference.loaded);
  const noSuggestion = missingKey ? t(missingKey) : undefined;
  const cropKey = plantSelectionKey(line.plant);
  const options = sowings.filter(
    (sowing) => sowing.lines.length === 1 && plantSelectionKey(sowing.lines[0].plant) === cropKey,
  );
  const linked = options.find((sowing) => (sowing.batchId ?? sowing.id) === entry.batch.sowingBatchId);
  const outside =
    linked?.date && window?.window && (linked.date < window.window.start || linked.date > window.window.end);
  const source = line.sources[0];
  const recommendation = seedbedRecommendation(count, line.plant, reference.references);
  const canLink = !disabled && (entry.status === 'draft' || !needsDraftSave);
  return (
    <section className={detailCard} aria-label={t('timeline.sowingForTransplant')}>
      <p>
        {suggested
          ? t('timeline.suggestedSowingForTransplant', { date: formatPlanningDay(locale, suggested) })
          : t('timeline.sowingDateManual')}
      </p>
      {!suggested && noSuggestion && <p className={subduedText}>{noSuggestion}</p>}
      {outside && (
        <p role="status" className={warningText}>
          {t('timeline.linkedSowingOutsideWindow')}
        </p>
      )}
      {linked && (
        <Button
          type="button"
          width="auto"
          variant="secondary"
          disabled={disabled}
          onClick={() => revealActivity(linked.id)}
        >
          {linked.date
            ? t('timeline.openLinkedSowingDate', { date: formatPlanningDay(locale, linked.date) })
            : t('timeline.openLinkedSowing')}
        </Button>
      )}
      {entry.batch.sowingBatchId && !linked && <p role="status">{t('timeline.linkedSowingUnavailable')}</p>}
      {options.length > 0 && (
        <label className="block">
          {t('timeline.useExistingSowing')}
          <Select
            className="mt-1 w-full"
            disabled={!canLink}
            value={linked ? (linked.batchId ?? linked.id) : ''}
            onChange={(event) => {
              const id = event.target.value;
              const draft = baseRows.find((row) => row.activityType === 'seedbed_sowing' && row.id === id);
              if (draft && !draft.sowingBatchId)
                changeRow(draft.id, { sowingBatchId: draft.id, seedbedPlan: draft.seedbedPlan });
              void linkSowing(entry, id || undefined);
            }}
          >
            <option value="">{t('timeline.noLinkedSowing')}</option>
            {options.map((sowing) => (
              <option key={sowing.id} value={sowing.batchId ?? sowing.id}>
                {sowing.date ? formatPlanningDay(locale, sowing.date) : t('timeline.calendarUndated')} · {sowing.title}{' '}
                · {sowing.lines[0].planned}
              </option>
            ))}
          </Select>
        </label>
      )}
      {(!linked || options.length > 1) && source && (
        <>
          {reference.loaded && <p>{t('seedbed.survivalSuggestion', recommendation)}</p>}
          <Button
            type="button"
            width="auto"
            variant="secondary"
            disabled={!canLink || !reference.loaded}
            onClick={() => {
              const row = newDatedSowing({
                ...line,
                planned: recommendation.count,
                buffer: 0,
                sources: [{ ...source, count: recommendation.count, transplantTarget: count }],
              });
              void linkSowing(entry, row.sowingBatchId, row);
            }}
          >
            {t('timeline.planTransplantSowing')}
          </Button>
        </>
      )}
    </section>
  );
}

// Why no sowing day is suggested: the window, then the readiness, then a missing day.
function noSuggestionKey(
  issue: SowingWindowIssue | undefined,
  estimate: ActivityTiming | undefined,
  loaded: boolean,
): TranslationKey | undefined {
  if (issue) return sowingWindowIssueMessages[issue];
  if (estimate?.issue === 'noReadinessOverlap') return 'planning.sowingNoOverlap';
  return loaded ? 'planning.sowingNoSuggestedDay' : undefined;
}
