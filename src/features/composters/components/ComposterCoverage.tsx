import { useEffect, useRef, useState } from 'react';

import type { Bed } from '@/domain/layout/bed';
import type { ComposterShape } from '@/domain/layout/composter';
import {
  DEFAULT_COMPOST_DEPTH_CM,
  compostWeightReference,
  estimateBedCoverage,
  COVERAGE_CAPACITY_FRACTION,
} from '@/domain/layout/composter';
import { createCompostQuantityFormatter } from '@/features/composters/utils/compostQuantity';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { useScopedId } from '@/shared/ui/FieldScope';
import { NumberField } from '@/shared/ui/NumberField';
import { SelectField } from '@/shared/ui/SelectField';
import { FULL_PERCENT } from '@/shared/units/percent';

// How the layer is given: as a depth, or as a weight on each square metre.
const layerUnits = ['cm', 'kg_m2'] as const;

// How long the typing stops before the new coverage is said.
const ANNOUNCEMENT_PAUSE_MS = 1000;

export function ComposterCoverage({ shape, beds }: { shape?: ComposterShape; beds: readonly Bed[] }) {
  const { t, locale } = useI18n();
  const [unit, setUnit] = useState<(typeof layerUnits)[number]>('cm');
  const [amount, setAmount] = useState(String(DEFAULT_COMPOST_DEPTH_CM));
  const layerInput = useRef<HTMLInputElement>(null);
  const headingId = useScopedId('composter-coverage');
  const listHeadingId = useScopedId('composter-coverage-list');
  const hintId = useScopedId('composter-depth-hint');
  const byWeight = unit === 'kg_m2';
  const unitLabel = byWeight ? 'kg/m²' : 'cm';
  const cmPerUnit = byWeight ? compostWeightReference.depthCm / compostWeightReference.kilogramsPerSquareMetre : 1;
  const estimate = shape ? estimateBedCoverage(shape, beds, Number(amount) * cmPerUnit) : null;
  const formatPercent = new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 0 });
  const formatQuantity = createCompostQuantityFormatter(locale);
  const options = estimate?.firstBedOptions;
  const maxAmount = options ? options.maxDepthCm / cmPerUnit : 0;
  const amountPlaces = options ? Math.max(2, 1 - Math.floor(Math.log10(maxAmount))) : 2;
  const amountScale = 10 ** amountPlaces;
  const suggestedAmount = Math.floor(maxAmount * amountScale) / amountScale;
  const amountFormat = new Intl.NumberFormat(locale, { maximumFractionDigits: amountPlaces });

  // Outside the section, which goes while the size is not valid: the line stays, to say what a new size covers.
  const announcement = (
    <CoverageAnnouncement
      text={
        estimate && beds.length
          ? t('composter.coverageSummary', {
              needed: formatQuantity(estimate.totalRequiredLitres),
              remaining: formatQuantity(estimate.remainingLitres),
            })
          : ''
      }
    />
  );
  return (
    <>
      {announcement}
      {shape && (
        <section
          aria-labelledby={headingId}
          className="space-y-3 border-t border-stone-200 pt-4 text-sm dark:border-stone-800"
        >
          <h3 id={headingId} className="font-semibold">
            {t('composter.coverage')}
          </h3>
          {beds.length === 0 ? (
            <p>{t('composter.coverageNoBeds')}</p>
          ) : (
            <>
              <p>{t('composter.coverageBasis', { percent: formatPercent.format(COVERAGE_CAPACITY_FRACTION) })}</p>
              <div className="grid grid-cols-[minmax(0,1fr)_7rem] items-end gap-2">
                <NumberField
                  ref={layerInput}
                  id="composter-layer-depth"
                  label={t(byWeight ? 'composter.layerRate' : 'composter.layerDepth')}
                  unit={unitLabel}
                  step="any"
                  min={0}
                  value={amount}
                  aria-invalid={!estimate && amount !== ''}
                  aria-describedby={estimate ? undefined : hintId}
                  onChange={(event) => setAmount(event.target.value)}
                />
                <SelectField
                  id="composter-layer-unit"
                  label={t('composter.layerUnit')}
                  value={unit}
                  values={layerUnits}
                  onChoose={(nextUnit) => {
                    setUnit(nextUnit);
                    setAmount(
                      String(
                        nextUnit === 'kg_m2'
                          ? compostWeightReference.kilogramsPerSquareMetre
                          : DEFAULT_COMPOST_DEPTH_CM,
                      ),
                    );
                  }}
                >
                  <option value="cm">cm</option>
                  <option value="kg_m2">kg/m²</option>
                </SelectField>
              </div>
              {estimate ? (
                <div className="space-y-2">
                  <p className="flex items-baseline justify-between gap-3 font-medium">
                    <span>{t('composter.coverageTotal')}</span>
                    <span className="shrink-0 text-right tabular-nums">
                      {formatQuantity(estimate.totalRequiredLitres)}
                    </span>
                  </p>
                  <p id={listHeadingId} className="font-medium">
                    {options ? t('composter.coverageOnlyPart', { bed: options.bedName }) : t('composter.coverageList')}
                  </p>
                  <ul aria-labelledby={listHeadingId} className="list-disc space-y-2 pl-5">
                    {estimate.rows.map(({ bed, litres, fraction }) => {
                      const full = fraction === 1;
                      const partialPercent = Math.floor((fraction + Number.EPSILON) * FULL_PERCENT);
                      const percent = formatPercent.format(
                        full ? 1 : Math.max(1, Math.min(FULL_PERCENT - 1, partialPercent)) / FULL_PERCENT,
                      );
                      return (
                        <li key={bed.id}>
                          <span className="font-medium wrap-anywhere">{bed.name}</span>
                          <div className="flex flex-wrap gap-x-2 tabular-nums">
                            <span>{t('composter.coverageNeeded', { quantity: formatQuantity(litres) })}</span>
                            <span>{t(coverageMessage(fraction), { percent })}</span>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                  <p className="flex items-baseline justify-between gap-3 border-t border-stone-200 pt-2 font-medium dark:border-stone-800">
                    <span>{t('composter.coverageRemaining')}</span>
                    <span className="shrink-0 text-right tabular-nums">{formatQuantity(estimate.remainingLitres)}</span>
                  </p>
                  {options && (
                    <div className="space-y-2">
                      <p>
                        {t('composter.coverageAdd', {
                          bed: options.bedName,
                          quantity: formatQuantity(options.additionalLitres),
                        })}
                      </p>
                      <Button
                        type="button"
                        variant="secondary"
                        onClick={() => {
                          setAmount(String(suggestedAmount));
                          layerInput.current?.focus();
                        }}
                      >
                        {t('composter.coverageTryDepth', {
                          depth: `${amountFormat.format(suggestedAmount)} ${unitLabel}`,
                        })}
                      </Button>
                    </div>
                  )}
                </div>
              ) : (
                <p id={hintId}>{t('composter.depthInvalid', { unit: unitLabel })}</p>
              )}
            </>
          )}
        </section>
      )}
    </>
  );
}

// Says the coverage in one line once the typing stops, and nothing until it first changes.
function CoverageAnnouncement({ text }: { text: string }) {
  const [opening] = useState(text);
  const [changed, setChanged] = useState(false);
  const [said, setSaid] = useState('');
  if (!changed && text !== opening) setChanged(true);
  useEffect(() => {
    if (!changed) return;
    const timer = setTimeout(() => setSaid(text), ANNOUNCEMENT_PAUSE_MS);
    return () => clearTimeout(timer);
  }, [changed, text]);
  return (
    <p aria-live="polite" className="sr-only">
      {said}
    </p>
  );
}

// A bed the compost covers fully, by less than one percent, or in part.
function coverageMessage(fraction: number) {
  if (fraction === 1) return 'composter.coverageFull';
  return fraction < 0.01 ? 'composter.coverageSmallPart' : 'composter.coveragePart';
}
