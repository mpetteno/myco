import { seedbedTiming } from '@/domain/activities/draftActivityTiming';
import {
  combineReadiness,
  sowingWindowIssueMessages,
  sowingWindowsForTransplant,
} from '@/domain/activities/transplantReadiness';
import type { SowingWindowIssue } from '@/domain/activities/transplantReadiness';
import type { ActivityTiming } from '@/domain/advice/activityTiming';
import { cropSelectionKey } from '@/domain/layout/cropSnapshot';
import type { SeedbedLine } from '@/domain/seedbed/recordedSeedbed';
import { seedbedRecommendation } from '@/domain/seedbed/seedbed';
import { usePlannerActions, usePlannerView } from '@/features/planning/hooks/plannerContext';
import type { TransplantDay } from '@/features/planning/types/transplantDays';
import type { TranslationKey } from '@/shared/i18n/i18n';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { detailCard, subduedText, warningText } from '@/shared/ui/classNames';
import { Select } from '@/shared/ui/Select';
import { StatusText } from '@/shared/ui/StatusText';
import { formatDay } from '@/shared/units/days';

type Props = {
  entry: TransplantDay;
  line: SeedbedLine;
  /** How many of the day's plants come from the seedbed. */
  count: number;
};

/** The sowing behind one day of a transplant card: when to sow, the sowing it is linked to, and planning a new one. */
export function TransplantDaySowing({ entry, line, count }: Props) {
  const { t, locale } = useI18n();
  const { garden, today, reference, disabled, needsDraftSave, projectedRows, sowings, newDatedSowing } =
    usePlannerView();
  const { changeRow, openActivity, linkSowing } = usePlannerActions();
  const [sowingWindow] = sowingWindowsForTransplant(entry.date, [line], reference.references);
  const estimate =
    !reference.loading && sowingWindow?.window
      ? seedbedTiming(garden, { type: 'seedbed_sowing', seedbedLines: [line] }, reference.references, {
          from: today,
          readiness: combineReadiness([sowingWindow]),
        })
      : undefined;
  const suggested = estimate?.suggestedDay;
  const missingKey = noSuggestionKey(sowingWindow?.issue, estimate, !reference.loading);
  const noSuggestion = missingKey ? t(missingKey) : undefined;
  const cropKey = cropSelectionKey(line.crop);
  const options = sowings.filter(
    (sowing) => sowing.lines.length === 1 && cropSelectionKey(sowing.lines[0].crop) === cropKey,
  );
  const linked = options.find((sowing) => (sowing.batchId ?? sowing.id) === entry.batch.sowingBatchId);
  const outside =
    linked?.date &&
    sowingWindow?.window &&
    (linked.date < sowingWindow.window.start || linked.date > sowingWindow.window.end);
  const source = line.sources[0];
  const recommendation = seedbedRecommendation(count, line.crop, reference.references);
  const canLink = !disabled && (entry.status === 'draft' || !needsDraftSave);
  return (
    <section className={detailCard} aria-label={t('planning.sowingForTransplant')}>
      <p>
        {suggested
          ? t('planning.suggestedSowingForTransplant', { date: formatDay(suggested, locale) })
          : t('planning.sowingDateManual')}
      </p>
      {!suggested && noSuggestion && <p className={subduedText}>{noSuggestion}</p>}
      <p role="status" className={`empty:sr-only ${warningText}`}>
        {outside && t('planning.linkedSowingOutsideWindow')}
      </p>
      {linked && (
        <Button
          type="button"
          width="auto"
          variant="secondary"
          disabled={disabled}
          onClick={() => openActivity(linked.id)}
        >
          {linked.date
            ? t('planning.openLinkedSowingOn', { date: formatDay(linked.date, locale) })
            : t('planning.openLinkedSowing')}
        </Button>
      )}
      <StatusText>{entry.batch.sowingBatchId && !linked && t('planning.linkedSowingUnavailable')}</StatusText>
      {options.length > 0 && (
        <label className="block">
          {t('planning.useExistingSowing')}
          <Select
            className="mt-1 w-full"
            disabled={!canLink}
            value={linked ? (linked.batchId ?? linked.id) : ''}
            onChange={(event) => {
              const id = event.target.value;
              const draft = projectedRows.find((row) => row.activityType === 'seedbed_sowing' && row.id === id);
              if (draft && !draft.sowingBatchId)
                changeRow(draft.id, { sowingBatchId: draft.id, seedbedLines: draft.seedbedLines });
              void linkSowing(entry, id || undefined);
            }}
          >
            <option value="">{t('planning.noLinkedSowing')}</option>
            {options.map((sowing) => (
              <option key={sowing.id} value={sowing.batchId ?? sowing.id}>
                {sowing.date ? formatDay(sowing.date, locale) : t('planning.undated')} · {sowing.title} ·{' '}
                {sowing.lines[0].planned}
              </option>
            ))}
          </Select>
        </label>
      )}
      {(!linked || options.length > 1) && source && (
        <>
          {!reference.loading && <p>{t('seedbed.survivalSuggestion', recommendation)}</p>}
          <Button
            type="button"
            width="auto"
            variant="secondary"
            disabled={!canLink || reference.loading}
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
            {t('planning.planSowing')}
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
