import type { PlantCatalogue, PlantFamily, Crop } from '@/domain/catalogue/catalogue';
import { useCatalogueText } from '@/features/catalogue/localization/hooks/useCatalogueTranslations';
import { searchEntries } from '@/features/catalogue/utils/catalogueList';
import { useI18n } from '@/shared/i18n/I18nProvider';
import { Button } from '@/shared/ui/Button';
import { Hint } from '@/shared/ui/Hint';

import { CatalogueEntryRow } from './CatalogueEntryRow';

/** Which list of the plant catalogue a section shows. */
export type PlantListKind = 'families' | 'plants';

/** An entry of one of those lists. */
export type PlantListEntry = PlantFamily | Crop;

type Props = {
  readonly catalogue: PlantCatalogue;
  readonly kind: PlantListKind;
  readonly search: string;
  readonly isAdmin: boolean;
  /** Opens the entry's page, with the entries the list shows, for its previous and next links. */
  readonly onOpen: (entry: PlantListEntry, shown: readonly PlantListEntry[]) => void;
  readonly onRemove: (entry: PlantListEntry) => void;
};

/**
 * The families or the crops that the search finds, in the order of their names in the reader's
 * language, each with View or Edit and, for an administrator, Remove.
 */
export function CatalogueEntries({ catalogue, kind, search, isAdmin, onOpen, onRemove }: Props) {
  const { t, locale } = useI18n();
  const display = useCatalogueText();
  const table = kind === 'families' ? 'plant_families' : 'crops';
  const nameOf = (entry: PlantListEntry) => display.name(table, entry);
  const shown: readonly PlantListEntry[] =
    kind === 'families'
      ? searchEntries(catalogue.families, {
          search,
          locale,
          name: nameOf,
          texts: (item) => [item.name, nameOf(item), display.field(table, { id: item.id }, 'notes', item.notes)],
        })
      : searchEntries(catalogue.crops, {
          search,
          locale,
          name: nameOf,
          texts: (item) => {
            const family = catalogue.families.find((entry) => entry.id === item.familyId);
            return [
              item.name,
              nameOf(item),
              display.field(table, { id: item.id }, 'notes', item.notes),
              item.scientificName,
              ...(family ? [family.name, display.name('plant_families', family)] : []),
            ];
          },
        });
  if (!shown.length) return <Hint size="sm">{search ? t('catalogue.noMatches') : t('catalogue.noEntriesYet')}</Hint>;
  return (
    <ul className="space-y-3">
      {shown.map((entry) => {
        const title = nameOf(entry);
        return (
          <CatalogueEntryRow
            key={entry.id}
            title={title}
            actions={
              <>
                <Button
                  variant="secondary"
                  data-detail-entry={entry.id}
                  aria-label={t(isAdmin ? 'catalogue.editNamed' : 'catalogue.viewNamed', { name: title })}
                  onClick={() => onOpen(entry, shown)}
                >
                  {t(isAdmin ? 'catalogue.edit' : 'catalogue.view')}
                </Button>
                {isAdmin && (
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
      })}
    </ul>
  );
}
