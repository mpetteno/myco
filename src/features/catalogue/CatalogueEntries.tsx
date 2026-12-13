import { useCatalogueText } from '../catalogue-localization/CatalogueTranslationsProvider';
import { useI18n } from '../../shared/i18n/I18nProvider';
import { CatalogueEntryRow } from './CatalogueEntryRow';
import type { ReactNode } from 'react';
import { Button } from '../../shared/ui/Button';
import type { Catalogue, CompanionRule, CompanionTarget, PlantFamily, PlantType } from './catalogue';

export type CatalogueSection = 'families' | 'plants' | 'companions';
export type CatalogueSelection = PlantFamily | PlantType | CompanionRule;
type CatalogueEntriesProps = { data: Catalogue; section: CatalogueSection; search: string;
  onRemove?: (entry: CatalogueSelection) => void;
  onOpen?: (entry: CatalogueSelection, siblings: CatalogueSelection[]) => void;
  onEdit: (entry: CatalogueSelection) => void; onGuidance?: (entry: PlantType) => void };

export function CatalogueEntries({ data, section, search, onEdit, onGuidance, onOpen, onRemove }: CatalogueEntriesProps) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const match = (text: string) => text.toLocaleLowerCase(locale).includes(search.trim().toLocaleLowerCase(locale));
  const familyName = (item: PlantFamily) => display.name('plant_families', item);
  const cropName = (item: PlantType) => display.name('plant_types', item);
  const card = (entry: CatalogueSelection, title: string, open = () => onEdit(entry)) => <CatalogueEntryRow key={entry.id} title={title}
    actions={<><Button variant="secondary" data-detail-entry={entry.id} aria-label={t(data.isAdmin ? 'translation.editNamed' : 'translation.viewNamed', { name: title })} onClick={open}>{t(data.isAdmin ? 'catalogue.edit' : 'translation.view')}</Button>
      {data.isAdmin && onRemove && <Button type="button" variant="danger" aria-label={t('catalogue.removeNamed', { name: title })} onClick={() => onRemove(entry)}>{t('catalogue.remove')}</Button>}
    </>} />;
  const targetName = (target: CompanionTarget) => target.kind === 'family'
    ? `${data.families.find((item) => item.id === target.id)?.name ?? t('catalogue.unknownFamily')} (family)`
    : target.kind === 'cultivar' ? `${data.cultivars?.find((item) => item.id === target.id)?.name ?? t('catalogue.unknownCultivar')} (cultivar)`
    : `${data.plants.find((item) => item.id === target.id)?.name ?? t('catalogue.unknownPlant')} (plant type)`;
  let cards: ReactNode[];
  if (section === 'families') {
    const matches = data.families.filter((item) => match(`${item.name} ${familyName(item)} ${display.field('plant_families', item.id, 'notes', item.notes)}`))
      .sort((a, b) => familyName(a).localeCompare(familyName(b), locale));
    cards = matches.map((item) => card(item, familyName(item), onOpen ? () => onOpen(item, matches) : undefined));
  } else if (section === 'plants') {
    const matches = data.plants.filter((item) => match(`${item.name} ${cropName(item)} ${display.field('plant_types', item.id, 'notes', item.notes)} ${item.scientificName ?? ''} ${data.families.find((family) => family.id === item.familyId)?.name ?? ''}`))
      .sort((a, b) => cropName(a).localeCompare(cropName(b), locale));
    cards = matches.map((item) => card(item, cropName(item), onOpen ? () => onOpen(item, matches) : onGuidance ? () => onGuidance(item) : undefined));
  } else {
    cards = data.rules.map((entry) => ({ entry, title: `${targetName(entry.first)} + ${targetName(entry.second)}` }))
      .filter(({ entry, title }) => match(`${title} ${entry.relationship} ${entry.notes}`))
      .sort((a, b) => a.title.localeCompare(b.title, locale))
      .map(({ entry, title }) => card(entry, title));
  }
  return cards.length ? <ul className="space-y-3">{cards}</ul>
    : <p className="text-sm text-stone-600 dark:text-stone-400">{search ? t('translation.noMatches') : t('translation.noEntriesYet')}</p>;
}
