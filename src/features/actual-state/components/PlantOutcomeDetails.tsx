import { plantSelectionKey } from '@/domain/layout/cropSnapshot';
import type { PlantOutcome } from '@/domain/records/plantOutcomes';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { formatDay } from '@/shared/units/days';
import { formatGrams } from '@/shared/units/mass';

const outcomeLabels = { harvested: 'plants.harvested', dead: 'plants.dead', picked: 'plants.picked' } as const;

export function PlantOutcomeDetails({
  outcome,
  notes,
  showDate = true,
}: {
  outcome: PlantOutcome;
  notes?: string;
  showDate?: boolean;
}) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  return (
    <div className="space-y-1 text-sm break-words">
      <p>
        {t(outcomeLabels[outcome.kind])}
        {showDate && (
          <>
            {' '}
            · <time dateTime={outcome.occurredOn}>{formatDay(outcome.occurredOn, locale)}</time>
          </>
        )}
      </p>
      <ul className="space-y-1">
        {outcome.groups.map((group) => (
          <li key={plantSelectionKey(group.crop)}>
            {display.plant(group.crop)} ·{' '}
            {group.count === 1
              ? t('plants.recordedPlant')
              : t('plants.recordedCount', { count: group.count.toLocaleString(locale) })}
            {group.weightGrams !== null && ` · ${formatGrams(group.weightGrams, locale)}`}
          </li>
        ))}
      </ul>
      {!!notes && <p className="whitespace-pre-wrap">{notes}</p>}
    </div>
  );
}
