import type { ReactNode } from 'react';

import type { Catalogue, PlantFamily, PlantType } from '@/domain/catalogue/catalogue';
import { useCatalogueText } from '@/features/catalogue/localization/components/CatalogueTranslationsProvider';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { Hint } from '@/shared/ui/Hint';

import { CatalogueEntryRow } from './CatalogueEntryRow';

export type CatalogueSection = 'families' | 'plants';
export type CatalogueSelection = PlantFamily | PlantType;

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
  const cropName = (item: PlantType) => display.name('crops', item);
  const card = (entry: CatalogueSelection, title: string, open?: () => void) => (
    <CatalogueEntryRow
      key={entry.id}
      title={title}
      actions={
        <>
          <Button
            variant="secondary"
            data-detail-entry={entry.id}
            aria-label={t(data.isAdmin ? 'translation.editNamed' : 'translation.viewNamed', { name: title })}
            onClick={open ?? (() => onEdit(entry))}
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
  } else {
    const matches = data.plants
      .filter((item) =>
        match(
          `${item.name} ${cropName(item)} ${display.field('crops', { id: item.id }, 'notes', item.notes)} ${item.scientificName ?? ''} ${data.families.find((family) => family.id === item.familyId)?.name ?? ''}`,
        ),
      )
      .sort((a, b) => cropName(a).localeCompare(cropName(b), locale));
    // A crop opens its detail where the list has one, else its guidance, else its editor.
    const openCrop = (item: PlantType) => {
      if (onOpen) return () => onOpen(item, matches);
      return onGuidance && (() => onGuidance(item));
    };
    cards = matches.map((item) => card(item, cropName(item), openCrop(item)));
  }
  return cards.length ? (
    <ul className="space-y-3">{cards}</ul>
  ) : (
    <Hint size="sm">{search ? t('translation.noMatches') : t('translation.noEntriesYet')}</Hint>
  );
}
