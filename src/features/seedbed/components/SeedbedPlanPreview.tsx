import { areaKey } from '@/domain/layout/areaPlan';
import type { SeedbedPlanLine, SeedbedPlanType } from '@/domain/seedbed/recordedSeedbed';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { seedbedLineKey } from '@/features/seedbed/utils/seedbedLineKey';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { keyedByText } from '@/shared/ui/listKeys';

export function SeedbedPlanPreview({ lines, type }: { lines: readonly SeedbedPlanLine[]; type: SeedbedPlanType }) {
  const { t } = useI18n();
  const display = useCatalogueText();
  if (!lines.length)
    return <p className="text-sm">{t(type === 'transplant' ? 'seedbed.noTransplantPlan' : 'seedbed.empty')}</p>;
  return (
    <section aria-label={t('seedbed.plannedQuantities')} className="space-y-2">
      <h3 className="text-sm font-semibold">{t('seedbed.plannedQuantities')}</h3>
      <ul className="space-y-2 text-sm">
        {keyedByText(lines, seedbedLineKey).map(({ key, item: line }) => (
          <li key={key}>
            <strong>{display.plant(line.crop)}</strong> ·{' '}
            {t(type === 'transplant' ? 'seedbed.plannedTransplants' : 'seedbed.total', { count: line.planned })}
            {line.buffer > 0 && line.sources.length > 0 && (
              <span> · {t('seedbed.bufferCount', { count: line.buffer })}</span>
            )}
            {line.sources.length > 0 && (
              <ul className="pl-3">
                {line.sources.map((source) => (
                  <li key={areaKey(source)}>
                    {t(type === 'seedbed_sowing' ? 'seedbed.sowingSourceArea' : 'seedbed.sourceArea', {
                      bed: source.bedName,
                      area: source.areaNumber,
                      count: source.count,
                    })}
                  </li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
