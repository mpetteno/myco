import { useId } from 'react';

import { transplantBatchIssueMessages } from '@/domain/activities/transplantReadiness';
import type { TransplantSupply } from '@/domain/activities/transplantReadiness';
import { formatPlanningDay, formatPlanningRange } from '@/domain/advice/activityTiming';
import { useCatalogueText } from '@/features/catalogue/localization/components/CatalogueTranslationsProvider';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { warningText } from '@/shared/ui/classNames';
import { SelectField } from '@/shared/ui/SelectField';

export function TransplantSowingAdvice({
  batches,
  onSelect,
  disabled = false,
}: {
  batches: readonly TransplantSupply[];
  onSelect: (key: string, batchId: string) => void;
  disabled?: boolean;
}) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const id = useId();
  return (
    <section
      aria-label={t('planning.seedbedTiming')}
      className="space-y-3 rounded-lg bg-stone-100 p-3 text-sm dark:bg-stone-800"
    >
      {batches.map(({ key, plant, destination, options, selected, requiresSelection, window, issue }, index) => {
        const area = ({ bedName, areaNumber }: NonNullable<typeof destination>) =>
          `${bedName} · ${t('editor.areaNumber', { number: areaNumber })}`;
        const label = destination ? `${display.plant(plant)} · ${area(destination)}` : display.plant(plant);
        const showPicker = requiresSelection || !options.some((option) => option.destinations.length);
        return (
          <div key={key} className="space-y-1">
            {showPicker ? (
              <SelectField
                id={`${id}-${index}`}
                label={t('planning.seedbedBatchFor', { crop: label })}
                value={selected?.id ?? ''}
                disabled={disabled}
                onChange={(event) => onSelect(key, event.target.value)}
              >
                <option value="">
                  {t(requiresSelection ? 'planning.chooseSowingBatch' : 'planning.noLinkedSowing')}
                </option>
                {options.map((option) => (
                  <option key={option.id} value={option.id}>
                    {[
                      option.title,
                      option.date ? formatPlanningDay(locale, option.date) : t('planning.sowingDateUnset'),
                      option.destinations.map(area).join(', ') || t('planning.unassignedSowing'),
                    ].join(' · ')}
                  </option>
                ))}
              </SelectField>
            ) : (
              <p className="font-medium">{label}</p>
            )}
            {selected?.date && (
              <p>{t('planning.linkedSowingDate', { date: formatPlanningDay(locale, selected.date) })}</p>
            )}
            {window && <p>{t('planning.seedlingReadyWindow', { range: formatPlanningRange(locale, window) })}</p>}
            {issue && <p className={warningText}>{t(transplantBatchIssueMessages[issue])}</p>}
          </div>
        );
      })}
    </section>
  );
}
