import { useId, useState } from 'react';

import { formatPlanningRange, regionalGrowingWindow, plantingActivityLabels } from '@/domain/advice/activityTiming';
import type { PlantingActivity } from '@/domain/advice/activityTiming';
import type { CareReference, PlantingSuggestion, SuggestionReason } from '@/domain/advice/suggestionEngine';
import { referenceSections, seedbedGrowingDayKeys } from '@/domain/catalogue/referenceModel';
import type { ReferenceData } from '@/domain/catalogue/referenceModel';
import type { GardenLocation } from '@/domain/gardens/gardenLocation';
import {
  useCatalogueText,
  useCatalogueTranslations,
} from '@/features/catalogue/localization/components/CatalogueTranslationsProvider';
import { referenceText } from '@/features/catalogue/reference/utils/referenceText';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { subduedText, warningText } from '@/shared/ui/classNames';
import { Disclosure } from '@/shared/ui/Disclosure';
import { Hint } from '@/shared/ui/Hint';
import { keyedByText } from '@/shared/ui/listKeys';

/** How many suggested crops are listed before "show more". */
const CANDIDATES_SHOWN = 5;

export function AdviceDate({
  date,
  onChange,
  onToday,
}: {
  date: string;
  onChange: (day: string) => void;
  onToday: () => void;
}) {
  const { t } = useI18n();
  const id = useId();
  return (
    <div className="flex flex-wrap items-end gap-2">
      <label className="min-w-0 flex-1 text-sm" htmlFor={id}>
        {t('suggestions.date')}
        <input
          id={id}
          type="date"
          value={date}
          onChange={(event) => onChange(event.target.value)}
          className="block min-h-11 w-full rounded-lg border border-stone-300 bg-transparent px-2 dark:border-stone-700"
        />
      </label>
      <div>
        <Button variant="secondary" onClick={onToday}>
          {t('suggestions.today')}
        </Button>
      </div>
    </div>
  );
}

function useAdviceText() {
  const { t } = useI18n();
  const display = useCatalogueText();
  const translations = useCatalogueTranslations();
  return {
    name: (candidate: PlantingSuggestion) =>
      candidate.category === 'green_manure' && candidate.id.startsWith('mixture:')
        ? display.field('seed_mixtures', candidate.id.slice(8), 'name', candidate.label)
        : candidate.plants.map(display.plant).join(', ') || candidate.label,
    reason: (reason: SuggestionReason) => {
      const values = { ...reason.values };
      if (reason.plant) values.plant = display.plant(reason.plant);
      if (reason.family)
        values.family = display.field(
          'plant_families',
          reason.family.familyId,
          'name',
          reason.family.familyName,
          reason.family.familyVersion,
        );
      const noteEntity =
        reason.code === 'suggestions.depth'
          ? 'plant_depths'
          : reason.code === 'suggestions.inSeason'
            ? 'plant_calendar_entries'
            : ['suggestions.companionGood', 'suggestions.companionCaution'].includes(reason.code)
              ? 'companion_rules'
              : ['suggestions.rotationGood', 'suggestions.rotationAvoid'].includes(reason.code)
                ? 'rotation_rules'
                : null;
      const noteEntries = translations.data.entries.filter(
        (entry) => entry.entity === noteEntity && reason.sourceIds?.includes(entry.entry_id) && entry.source.notes,
      );
      if (noteEntity && values.notes && noteEntries.length) {
        values.notes = noteEntries
          .map((entry) => display.field(noteEntity, entry.entry_id, 'notes', entry.source.notes ?? ''))
          .join(' ');
      }
      if (values.activity) values.activity = referenceText(t, String(values.activity));
      if (values.method) values.method = referenceText(t, String(values.method));
      return t(reason.code, values);
    },
  };
}

export function CropName({ candidate }: { candidate: PlantingSuggestion }) {
  const { name } = useAdviceText();
  return name(candidate);
}

export function AdviceReasons({ items }: { items: readonly SuggestionReason[] }) {
  const { reason } = useAdviceText();
  if (!items.length) return null;
  return (
    <ul className="list-disc space-y-1 pl-4 text-xs">
      {keyedByText(items, JSON.stringify).map(({ key, item }) => (
        <li key={key} className={item.caution ? warningText : ''}>
          {reason(item)}
        </li>
      ))}
    </ul>
  );
}

export type WindowContext = {
  references: ReferenceData | null;
  location?: GardenLocation;
  date: string;
  broadcast?: boolean;
};

export function CropWindows({
  candidate,
  references,
  location,
  date,
  broadcast,
}: WindowContext & { candidate: PlantingSuggestion }) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const directOnly = broadcast || candidate.category === 'green_manure';
  const activities: PlantingActivity[] = directOnly
    ? ['direct_sowing']
    : ['direct_sowing', 'seedbed_sowing', 'transplant'];
  const windows = candidate.plants.flatMap((plant) =>
    activities.flatMap((activity) => {
      const { windows } = regionalGrowingWindow(references, location, plant, activity, date);
      return windows[0] ? [{ plant, activity, range: windows[0] }] : [];
    }),
  );
  if (!windows.length)
    return (
      <Hint>{t(candidate.season === 'unavailable' ? 'planning.calendarUnavailable' : 'planning.calendarUnknown')}</Hint>
    );
  return (
    <ul className="space-y-1 text-xs">
      {windows.map(({ plant, activity, range }) => (
        <li key={`${plant.id}:${plant.cultivarId ?? ''}:${activity}`}>
          {candidate.plants.length > 1 && <span>{display.plant(plant)} · </span>}
          <span className="font-medium">{t(plantingActivityLabels[activity])}</span> ·{' '}
          {formatPlanningRange(locale, range)}
        </li>
      ))}
    </ul>
  );
}

export function CropChoices({
  candidates,
  mixed,
  apply,
  disabled,
  ...windowContext
}: WindowContext & {
  candidates: readonly PlantingSuggestion[];
  mixed?: boolean;
  apply?: (candidate: PlantingSuggestion) => void;
  disabled?: boolean;
}) {
  const { t } = useI18n();
  const { name } = useAdviceText();
  const [expanded, setExpanded] = useState(false);
  return (
    <div className="space-y-3">
      <h4 className="font-medium">{t(mixed ? 'suggestions.componentCandidates' : 'suggestions.candidates')}</h4>
      {!candidates.length && <p>{t('suggestions.empty')}</p>}
      {(expanded ? candidates : candidates.slice(0, CANDIDATES_SHOWN)).map((candidate) => (
        <article
          aria-label={name(candidate)}
          key={candidate.id}
          className="space-y-2 rounded-xl border border-stone-200 p-3 dark:border-stone-700"
        >
          <h5 className="font-semibold">{name(candidate)}</h5>
          {candidate.category === 'green_manure' && <p className="text-xs">{t('suggestions.greenManure')}</p>}
          <CropWindows candidate={candidate} {...windowContext} />
          <AdviceReasons items={candidate.reasons.filter((reason) => reason.caution)} />
          {candidate.reasons.some((reason) => !reason.caution) && (
            <Disclosure inline title={t('planning.why')}>
              <AdviceReasons items={candidate.reasons.filter((reason) => !reason.caution)} />
            </Disclosure>
          )}
          {apply && candidate.action && (
            <Button variant="secondary" disabled={disabled} onClick={() => apply(candidate)}>
              {t(
                mixed
                  ? 'suggestions.replaceComponent'
                  : candidate.category === 'green_manure'
                    ? 'suggestions.useMixture'
                    : 'suggestions.use',
              )}
            </Button>
          )}
        </article>
      ))}
      {!expanded && candidates.length > CANDIDATES_SHOWN && (
        <Button variant="secondary" onClick={() => setExpanded(true)}>
          {t('suggestions.more')}
        </Button>
      )}
    </div>
  );
}

const careFields = new Map(referenceSections.plant_guidance.fields.map((field) => [field.key, field.label]));
const careGroups = [
  { title: 'planning.careGrowingConditions', keys: ['sun_requirement', 'tolerates_shade'] },
  {
    title: 'planning.careWatering',
    keys: ['reduce_water_before_harvest', 'stop_water_before_harvest', 'watering_notes'],
  },
  { title: 'planning.careFeeding', keys: ['organic_feed_level', 'feed_in_planting_hole', 'monthly_feed'] },
  { title: 'planning.carePlantingHarvest', keys: [...seedbedGrowingDayKeys, 'rotation_years'] },
] as const;

function hasCareValue(value: unknown): boolean {
  return typeof value === 'string' ? value.trim().length > 0 : value != null;
}

function CropCareDetails({ plant, guidance, reasons }: CareReference) {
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
  function renderValue(key: string) {
    const value = guidance[key];
    if (key === minKey && hasRange)
      return min === max
        ? t('planning.careDays', { days: number.format(min) })
        : t('planning.careDayRange', { min: number.format(min), max: number.format(max) });
    if (typeof value === 'number') return number.format(value);
    if (typeof value === 'string' && key === 'watering_notes') {
      const entries = translations.data.entries.filter(
        (entry) =>
          entry.entity === 'plant_guidance' &&
          entry.context.plant_type_id === plant.id &&
          entry.source.watering_notes === value,
      );
      const entry =
        entries.find((entry) => plant.cultivarId && entry.context.cultivar_id === plant.cultivarId) ??
        entries.find((entry) => !entry.context.cultivar_id);
      return entry ? display.field('plant_guidance', entry.entry_id, key, value, entry.source_version) : value;
    }
    if (typeof value === 'boolean') return t(value ? 'catalogue.label.yes' : 'catalogue.label.no');
    return referenceText(t, String(value));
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

export function CropCare({ care }: { care: readonly CareReference[] }) {
  const { t } = useI18n();
  const display = useCatalogueText();
  const entries = care.filter(
    ({ guidance, reasons }) =>
      reasons.length || careGroups.some(({ keys }) => keys.some((key) => hasCareValue(guidance[key]))),
  );
  const firstCrop = entries[0];
  if (!firstCrop) return null;
  const names = entries.map(({ plant }) => display.plant(plant));
  return (
    <Disclosure
      title={t('planning.careDetails')}
      description={entries.length === 1 ? names[0] : t('planning.careCropCount', { count: entries.length })}
    >
      {entries.length === 1 ? (
        <CropCareDetails {...firstCrop} />
      ) : (
        entries.map((entry, index) => (
          <Disclosure
            key={`${entry.plant.id}:${entry.plant.cultivarId ?? ''}`}
            inline
            title={names[index]}
            className="border-b border-stone-200 last:border-b-0 dark:border-stone-700"
          >
            <CropCareDetails {...entry} />
          </Disclosure>
        ))
      )}
    </Disclosure>
  );
}
