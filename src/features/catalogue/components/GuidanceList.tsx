import { referenceSections, seedbedGrowingDayKeys } from '@/domain/catalogue/referenceTables';
import type { CareValues } from '@/domain/catalogue/referenceTables';
import type { CropSnapshot } from '@/domain/layout/cropSnapshot';
import {
  useCatalogueText,
  useCatalogueTranslations,
} from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { storedOptionText } from '@/features/catalogue/reference/utils/storedOptionText';
import { hasGuidance } from '@/features/catalogue/utils/guidanceFields';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { subduedText } from '@/shared/ui/classNames';

const fieldLabels = new Map(referenceSections.plant_guidance.fields.map((field) => [field.key, field.label]));

/**
 * What the catalogue says of a crop for the keys asked, a line each in the reader's language. A
 * key without a value is left out, and nothing is drawn when the crop has none.
 */
export function GuidanceList({
  crop,
  guidance,
  keys,
}: {
  crop: CropSnapshot;
  guidance: CareValues;
  keys: readonly (keyof CareValues)[];
}) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const translations = useCatalogueTranslations();
  const number = new Intl.NumberFormat(locale);
  const [minKey, maxKey] = seedbedGrowingDayKeys;
  const min = guidance[minKey],
    max = guidance[maxKey];
  const hasRange = typeof min === 'number' && typeof max === 'number' && min <= max;
  const shown = keys.filter((key) => hasGuidance(guidance, [key]) && !(hasRange && key === maxKey));
  if (!shown.length) return null;

  function renderValue(key: keyof CareValues) {
    const value = guidance[key];
    if (key === minKey && hasRange)
      return min === max
        ? t('planning.careDays', { days: min })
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
    const label = fieldLabels.get(key);
    return label ? t(label) : key;
  }

  return (
    <dl className="space-y-1.5 text-sm">
      {shown.map((key) => (
        <div
          key={key}
          className={
            key === 'watering_notes' ? 'space-y-1' : 'grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-2'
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
  );
}
