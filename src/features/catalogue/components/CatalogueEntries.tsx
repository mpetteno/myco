import type { ReactNode } from 'react';

import type { Catalogue, CompanionRule, CompanionTarget, PlantFamily, PlantType } from '@/domain/catalogue/catalogue';
import { useCatalogueText } from '@/features/catalogue/localization/components/CatalogueTranslationsProvider';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { Hint } from '@/shared/ui/Hint';

import { CatalogueEntryRow } from './CatalogueEntryRow';

export type CatalogueSection = 'families' | 'plants' | 'companions';
export type CatalogueSelection = PlantFamily | PlantType | CompanionRule;

type CatalogueEntriesProps = {
  data: Catalogue;
  section: CatalogueSection;
  search: string;
  onRemove?: (entry: CatalogueSelection) => void;
  onOpen?: (entry: CatalogueSelection, siblings: readonly CatalogueSelection[]) => void;
  onEdit: (entry: CatalogueSelection) => void;
  onGuidance?: (entry: PlantType) => void;
};

export function CatalogueEntries({
  data,
  section,
  search,
  onEdit,
  onGuidance,
  onOpen,
  onRemove,
}: CatalogueEntriesProps) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const match = (text: string) => text.toLocaleLowerCase(locale).includes(search.trim().toLocaleLowerCase(locale));
  const familyName = (item: PlantFamily) => display.name('plant_families', item);
  const cropName = (item: PlantType) => display.name('plant_types', item);
  const card = (entry: CatalogueSelection, title: string, open = () => onEdit(entry)) => (
    <CatalogueEntryRow
      key={entry.id}
      title={title}
      actions={
        <>
          <Button
            variant="secondary"
            data-detail-entry={entry.id}
            aria-label={t(data.isAdmin ? 'translation.editNamed' : 'translation.viewNamed', { name: title })}
            onClick={open}
          >
            {t(data.isAdmin ? 'catalogue.edit' : 'translation.view')}
          </Button>
          {data.isAdmin && onRemove && (
            <Button
              type="button"
              variant="danger"
              aria-label={t('catalogue.removeNamed', { name: title })}
              onClick={() => onRemove(entry)}
            >
              {t('catalogue.remove')}
            </Button>
          )}
        </>
      }
    />
  );
  const targetName = (target: CompanionTarget) => {
    if (target.kind === 'family') {
      const item = data.families.find((row) => row.id === target.id);
      return `${item ? familyName(item) : t('catalogue.unknownFamily')} (${t('catalogue.label.family')})`;
    }
    if (target.kind === 'cultivar') {
      const item = data.cultivars?.find((row) => row.id === target.id);
      return `${item ? display.name('plant_cultivars', item) : t('catalogue.unknownCultivar')} (${t('catalogue.label.cultivar')})`;
    }
    const item = data.plants.find((row) => row.id === target.id);
    return `${item ? cropName(item) : t('catalogue.unknownPlant')} (${t('catalogue.label.crop')})`;
  };
  let cards: readonly ReactNode[];
  if (section === 'families') {
    const matches = data.families
      .filter((item) =>
        match(
          `${item.name} ${familyName(item)} ${display.field('plant_families', { id: item.id }, 'notes', item.notes)}`,
        ),
      )
      .sort((a, b) => familyName(a).localeCompare(familyName(b), locale));
    cards = matches.map((item) => card(item, familyName(item), onOpen ? () => onOpen(item, matches) : undefined));
  } else if (section === 'plants') {
    const matches = data.plants
      .filter((item) =>
        match(
          `${item.name} ${cropName(item)} ${display.field('plant_types', { id: item.id }, 'notes', item.notes)} ${item.scientificName ?? ''} ${data.families.find((family) => family.id === item.familyId)?.name ?? ''}`,
        ),
      )
      .sort((a, b) => cropName(a).localeCompare(cropName(b), locale));
    // A crop opens its detail where the list has one, else its guidance, else its editor.
    const openCrop = (item: PlantType) => {
      if (onOpen) return () => onOpen(item, matches);
      return onGuidance && (() => onGuidance(item));
    };
    cards = matches.map((item) => card(item, cropName(item), openCrop(item)));
  } else {
    cards = data.rules
      .map((entry) => ({ entry, title: `${targetName(entry.first)} + ${targetName(entry.second)}` }))
      .filter(({ entry, title }) => {
        const relationship = t(
          entry.relationship === 'companion' ? 'catalogue.companionSuggestion' : 'translation.caution',
        );
        const notes = display.field('companion_rules', { id: entry.id, version: entry.version }, 'notes', entry.notes);
        return match(`${title} ${relationship} ${entry.relationship} ${notes} ${entry.notes}`);
      })
      .sort((a, b) => a.title.localeCompare(b.title, locale))
      .map(({ entry, title }) => card(entry, title));
  }
  return cards.length ? (
    <ul className="space-y-3">{cards}</ul>
  ) : (
    <Hint size="sm">{search ? t('translation.noMatches') : t('translation.noEntriesYet')}</Hint>
  );
}
