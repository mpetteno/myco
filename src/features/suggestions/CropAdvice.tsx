import { useId, useState } from 'react';
import { useI18n } from '../../shared/i18n/I18nProvider';
import { Button } from '../../shared/ui/Button';
import { useCatalogueText, useCatalogueTranslations } from '../catalogue-localization/CatalogueTranslationsProvider';
import { referenceText } from '../catalogue-reference/referenceText';
import { referenceSections } from '../catalogue-reference/referenceModel';
import type { ReferenceData } from '../catalogue-reference/referenceModel';
import type { GardenLocation } from '../gardens/gardenLocation';
import { formatPlanningRange, regionalGrowingWindow } from './activityTiming';
import type { PlantingActivity } from './activityTiming';
import type { CareReference, PlantingSuggestion, SuggestionReason } from './suggestionEngine';

export function AdviceDate({ date, onChange, onToday }: { date: string; onChange: (day: string) => void; onToday: () => void }) {
  const { t } = useI18n();
  const id = useId();
  return <div className="flex flex-wrap items-end gap-2">
    <label className="min-w-0 flex-1 text-sm" htmlFor={id}>{t('suggestions.date')}
      <input id={id} type="date" value={date} onChange={event => onChange(event.target.value)}
        className="block min-h-11 w-full rounded-lg border border-stone-300 bg-transparent px-2 dark:border-stone-700" />
    </label>
    <div><Button variant="secondary" onClick={onToday}>{t('suggestions.today')}</Button></div>
  </div>;
}

function useAdviceText() {
  const { t } = useI18n();
  const display = useCatalogueText();
  const translations = useCatalogueTranslations();
  return {
    name: (candidate: PlantingSuggestion) => candidate.category === 'green_manure' && candidate.id.startsWith('mixture:')
      ? display.field('seed_mixtures', candidate.id.slice(8), 'name', candidate.label)
      : candidate.plants.map(display.plant).join(', ') || candidate.label,
    reason: (reason: SuggestionReason) => {
      const values = { ...reason.values };
      if (reason.plant) values.plant = display.plant(reason.plant);
      if (reason.family) values.family = display.field('plant_families', reason.family.familyId, 'name', reason.family.familyName, reason.family.familyVersion);
      const noteEntity = reason.code === 'suggestions.depth' ? 'plant_depths' : reason.code === 'suggestions.inSeason' ? 'plant_calendar_entries'
        : ['suggestions.companionGood', 'suggestions.companionCaution'].includes(reason.code) ? 'companion_rules'
          : ['suggestions.rotationGood', 'suggestions.rotationAvoid'].includes(reason.code) ? 'rotation_rules' : null;
      const noteEntries = translations.data.entries.filter(entry => entry.entity === noteEntity && reason.sourceIds?.includes(entry.entry_id) && entry.source.notes);
      if (noteEntity && values.notes && noteEntries.length) {
        values.notes = noteEntries.map(entry => display.field(noteEntity, entry.entry_id, 'notes', entry.source.notes ?? '')).join(' ');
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

export function AdviceReasons({ items }: { items: SuggestionReason[] }) {
  const { reason } = useAdviceText();
  if (!items.length) return null;
  return <ul className="list-disc space-y-1 pl-4 text-xs">{items.map((item, index) =>
    <li key={index} className={item.caution ? 'text-amber-800 dark:text-amber-300' : ''}>{reason(item)}</li>)}</ul>;
}

type WindowContext = { references: ReferenceData | null; location?: GardenLocation; date: string; broadcast?: boolean };

export function CropWindows({ candidate, references, location, date, broadcast }: WindowContext & { candidate: PlantingSuggestion }) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const directOnly = broadcast || candidate.category === 'green_manure';
  const activities: PlantingActivity[] = directOnly ? ['direct_sowing'] : ['direct_sowing', 'seedbed_sowing', 'transplant'];
  const windows = candidate.plants.flatMap(plant => activities.flatMap(activity => {
    const { windows } = regionalGrowingWindow(references, location, plant, activity, date);
    return windows[0] ? [{ plant, activity, range: windows[0] }] : [];
  }));
  if (!windows.length) return <p className="text-xs text-stone-600 dark:text-stone-400">{t(
    candidate.season === 'unavailable' ? 'planning.calendarUnavailable' : 'planning.calendarUnknown',
  )}</p>;
  return <ul className="space-y-1 text-xs">{windows.map(({ plant, activity, range }) => <li key={`${plant.id}:${plant.cultivarId ?? ''}:${activity}`}>
    {candidate.plants.length > 1 && <span>{display.plant(plant)} · </span>}
    <span className="font-medium">{t(`planning.${activity}`)}</span> · {formatPlanningRange(locale, range)}
  </li>)}</ul>;
}

export function CropChoices({ candidates, mixed, apply, disabled, ...windowContext }: WindowContext & {
  candidates: PlantingSuggestion[]; mixed?: boolean; apply?: (candidate: PlantingSuggestion) => void; disabled?: boolean;
}) {
  const { t } = useI18n();
  const { name } = useAdviceText();
  const [expanded, setExpanded] = useState(false);
  return <div className="space-y-3">
    <h4 className="font-medium">{t(mixed ? 'suggestions.componentCandidates' : 'suggestions.candidates')}</h4>
    {!candidates.length && <p>{t('suggestions.empty')}</p>}
    {(expanded ? candidates : candidates.slice(0, 5)).map(candidate => <article aria-label={name(candidate)} key={candidate.id}
      className="space-y-2 rounded-xl border border-stone-200 p-3 dark:border-stone-700">
      <h5 className="font-semibold">{name(candidate)}</h5>
      {candidate.category === 'green_manure' && <p className="text-xs">{t('suggestions.greenManure')}</p>}
      <CropWindows candidate={candidate} {...windowContext} />
      <AdviceReasons items={candidate.reasons.filter(reason => reason.caution)} />
      {candidate.reasons.some(reason => !reason.caution) && <details className="text-sm">
        <summary className="min-h-11 cursor-pointer content-center">{t('planning.why')}</summary>
        <AdviceReasons items={candidate.reasons.filter(reason => !reason.caution)} />
      </details>}
      {apply && candidate.action && <Button variant="secondary" disabled={disabled} onClick={() => apply(candidate)}>
        {t(mixed ? 'suggestions.replaceComponent' : 'suggestions.use')}
      </Button>}
    </article>)}
    {!expanded && candidates.length > 5 && <Button variant="secondary" onClick={() => setExpanded(true)}>{t('suggestions.more')}</Button>}
  </div>;
}

export function CropCare({ care }: { care: CareReference[] }) {
  const { t } = useI18n();
  const display = useCatalogueText();
  const translations = useCatalogueTranslations();
  const text = (value: unknown) => referenceText(t, String(value));
  if (!care.length) return null;
  return <details className="space-y-3">
    <summary className="min-h-11 cursor-pointer content-center font-medium">{t('planning.careDetails')}</summary>
    {care.map(({ plant, guidance, reasons }) => <div key={`${plant.id}:${plant.cultivarId ?? ''}`} className="space-y-2">
      <h4 className="font-medium">{t('suggestions.care', { plant: display.plant(plant) })}</h4>
      <dl className="space-y-1 text-xs">{referenceSections.plant_guidance.fields.filter(field => !field.reference && guidance[field.key] != null).map(field => {
        const value = guidance[field.key];
        const notes = field.key === 'watering_notes' ? translations.data.entries.filter(entry => entry.entity === 'plant_guidance'
          && entry.context.plant_type_id === plant.id && entry.source.watering_notes != null) : [];
        const entry = notes.find(entry => plant.cultivarId && entry.context.cultivar_id === plant.cultivarId)
          ?? notes.find(entry => !entry.context.cultivar_id);
        return <div key={field.key}><dt className="font-medium">{text(field.label)}</dt>
          <dd>{entry ? display.field('plant_guidance', entry.entry_id, field.key, String(value))
            : text(typeof value === 'boolean' ? value ? 'Yes' : 'No' : value)}</dd></div>;
      })}</dl>
      <AdviceReasons items={reasons} />
    </div>)}
  </details>;
}
