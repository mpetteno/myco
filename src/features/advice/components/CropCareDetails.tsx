import type { CareReference } from '@/domain/advice/suggestionEngine';
import { seedbedGrowingDayKeys } from '@/domain/catalogue/referenceTables';
import type { CareValues } from '@/domain/catalogue/referenceTables';
import { careGroups, hasCareValue, careFields } from '@/features/advice/utils/cropCare';
import {
  useCatalogueText,
  useCatalogueTranslations,
} from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { storedOptionText } from '@/features/catalogue/reference/utils/storedOptionText';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { subduedText } from '@/shared/ui/classNames';

import { AdviceReasons } from './AdviceReasons';

export function CropCareDetails({ crop, guidance, reasons }: CareReference) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const translations = useCatalogueTranslations();
  const number = new Intl.NumberFormat(locale);
  const [minKey, maxKey] = seedbedGrowingDayKeys;
  const min = guidance[minKey],
    max = guidance[maxKey];
  const hasRange = typeof min === 'number' && typeof max === 'number' && min <= max;
  const groups = careGroups.map(({ title, keys }) => ({
    title,
    keys: keys.filter((key) => hasCareValue(guidance[key]) && !(hasRange && key === maxKey)),
  }));
  function renderValue(key: keyof CareValues) {
    const value = guidance[key];
    if (key === minKey && hasRange)
      return min === max
        ? t('planning.careDays', { days: number.format(min) })
        : t('planning.careDayRange', { min: number.format(min), max: number.format(max) });
    if (typeof value === 'number') return number.format(value);
    if (typeof value === 'string' && key === 'watering_notes') {
      const entries = translations.translations.entries.filter(
        (entry) =>
          entry.entity === 'plant_guidance' &&
          entry.context.crop_id === crop.id &&
          entry.source.watering_notes === value,
      );
      const entry =
        entries.find((entry) => crop.cultivarId && entry.context.cultivar_id === crop.cultivarId) ??
        entries.find((entry) => !entry.context.cultivar_id);
      return entry
        ? display.field('plant_guidance', { id: entry.entry_id, version: entry.source_version }, key, value)
        : value;
    }
    if (typeof value === 'boolean') return t(value ? 'catalogue.label.yes' : 'catalogue.label.no');
    return storedOptionText(t, String(value));
  }

  function careLabel(key: string): string {
    const label = careFields.get(key);
    return label ? t(label) : key;
  }

  return (
    <div className="space-y-3">
      {groups.map(({ title, keys }) => {
        const seasonal = title === 'planning.carePlantingHarvest' ? reasons : [];
        if (!keys.length && !seasonal.length) return null;
        return (
          <section key={title} className="space-y-2 rounded-lg bg-stone-50 p-3 dark:bg-stone-800/60">
            <h4 className="text-sm font-semibold">{t(title)}</h4>
            {keys.length > 0 && (
              <dl className="space-y-1.5 text-sm">
                {keys.map((key) => (
                  <div
                    key={key}
                    className={
                      key === 'watering_notes'
                        ? 'space-y-1'
                        : 'grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-2'
                    }
                  >
                    <dt className={key === 'watering_notes' ? 'sr-only' : subduedText}>
                      {key === minKey && hasRange ? t('planning.careTransplantTiming') : careLabel(key)}
                    </dt>
                    <dd
                      className={
                        key === 'watering_notes'
                          ? '[overflow-wrap:anywhere] whitespace-pre-line'
                          : 'text-right font-medium tabular-nums'
                      }
                    >
                      {renderValue(key)}
                    </dd>
                  </div>
                ))}
              </dl>
            )}
            <AdviceReasons items={seasonal} />
          </section>
        );
      })}
    </div>
  );
}
